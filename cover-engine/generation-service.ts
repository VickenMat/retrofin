import { ArtworkStore } from './store.ts';
import { JobQueue, type Job } from './queue.ts';
import { importArtwork } from './processor.ts';
import { validateMetadata, type MetadataCatalogAdapter, type NormalizedMediaMetadata } from './generation-metadata.ts';
import { generationKey, renderSurface, suggestTemplate, templateVersion, templates, type GenerationArtwork, type TemplateId } from './generator.ts';
import { fixtureCatalog, hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import { type ProcessingBudget, paused, cancellationRequested, requestCancellation, clearCancellation } from './processing.ts';
import type { ArtworkRecord } from './types.ts';

export type GeneratedKind = 'front' | 'back' | 'spine' | 'disc' | 'interior';
const legacyKinds: GeneratedKind[] = ['front', 'back', 'spine', 'disc'];
const generatedKinds: GeneratedKind[] = [...legacyKinds, 'interior'];
interface GenerationOptions { template?: TemplateId; kinds?: GeneratedKind[]; explicit?: boolean; review?: boolean; useCatalogPoster?: boolean }
interface GenerationRequest { metadata: NormalizedMediaMetadata; template: TemplateId; kinds: GeneratedKind[]; explicit: boolean; review?: boolean; useCatalogPoster?: boolean; createdAt: string }
export class GenerationService {
  readonly store: ArtworkStore;
  readonly queue: JobQueue;
  readonly adapter?: MetadataCatalogAdapter;
  private work?: Promise<void>;
  private retryTimer?: NodeJS.Timeout;
  private closed = false;
  private readonly shutdown = new AbortController();
  private readonly workers: number;
  private readonly catalog: CoverCatalog;
  private readonly budget?: ProcessingBudget;
  catalogPoster?: (id: string, signal: AbortSignal) => Promise<Buffer | undefined>;
  constructor(store: ArtworkStore, adapter?: MetadataCatalogAdapter, workers = 1, catalog: CoverCatalog = fixtureCatalog, budget?: ProcessingBudget) {
    if (!Number.isInteger(workers) || workers < 1 || workers > (budget?.workers ?? 2)) throw new Error('Invalid generation worker count');
    this.budget = budget;
    this.workers = workers;
    this.catalog = catalog;
    this.store = store; this.queue = new JobQueue(store); this.adapter = adapter;
    store.db.exec(`CREATE TABLE IF NOT EXISTS generation_requests (job_id TEXT PRIMARY KEY, request TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS generation_pilot (id INTEGER PRIMARY KEY CHECK(id=1), started_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS generation_cache (cache_key TEXT PRIMARY KEY, media_id TEXT NOT NULL, kind TEXT NOT NULL, artwork_id TEXT NOT NULL, template TEXT NOT NULL, created_at TEXT NOT NULL);`);
  }
  private catalogMetadata(mediaId: string) {
    const entry = this.catalog.entries.get(mediaId);
    if (!entry) return undefined;
    return entry.jellyfin?.chapters?.length ? { ...entry.metadata, chapters: entry.jellyfin.chapters } : entry.metadata;
  }
  async metadata(mediaId: string) {
    return this.adapter ? this.adapter.getMetadata(mediaId) : this.catalogMetadata(mediaId);
  }
  async enqueue(mediaId: string, options: GenerationOptions = {}) {
    const job = await this.addRequest(mediaId, options);
    void this.drain();
    return job;
  }
  private async addRequest(mediaId: string, options: GenerationOptions) {
    if (this.closed) throw new Error('Generation service closed');
    const meta = await this.metadata(mediaId);
    if (!meta || meta.identity.itemId !== mediaId) throw new Error('Media item not found');
    if (this.closed) throw new Error('Generation service closed');
    const request = this.prepareRequest(meta, options);
    const existing = this.activeJob(mediaId);
    if (existing) return existing;
    this.checkCapacity(1);
    return this.transaction(() => this.insertRequest(request));
  }
  private prepareRequest(meta: NormalizedMediaMetadata, options: GenerationOptions): GenerationRequest {
    validateMetadata(meta);
    const template = options.template ?? suggestTemplate(meta);
    if (typeof template !== 'string' || !Object.hasOwn(templates, template)) throw new Error('Unknown template');
    const kinds = options.kinds ?? (options.review ? generatedKinds : legacyKinds);
    if (!Array.isArray(kinds) || !kinds.length || kinds.some(kind => !generatedKinds.includes(kind))) throw new Error('Invalid generation kinds');
    return { metadata: meta, template, kinds: [...new Set(kinds)], explicit: options.explicit ?? false, review: options.review, useCatalogPoster: options.useCatalogPoster, createdAt: new Date().toISOString() };
  }
  private activeJob(mediaId: string) {
    return this.store.db.prepare("SELECT * FROM jobs WHERE media_id=? AND status IN ('queued','running','retry')").get(mediaId) as Job | undefined;
  }
  private checkCapacity(size: number) {
    const pending = this.store.db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status IN ('queued','running','retry')").get()?.n;
    if (Number(pending) + size > 2000) throw new Error('Generation queue is full. Wait for active jobs to finish.');
  }
  private insertRequest(request: GenerationRequest) {
    const job = this.queue.enqueue(request.metadata.identity.itemId, true);
    this.store.db.prepare('INSERT INTO generation_requests VALUES(?,?)').run(job.id, JSON.stringify(request));
    return job;
  }
  private transaction<T>(run: () => T) {
    this.store.db.exec('BEGIN');
    try {
      const result = run();
      this.store.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.store.db.exec('ROLLBACK');
      throw error;
    }
  }
  pilotStartedAt() {
    return this.store.db.prepare('SELECT started_at FROM generation_pilot WHERE id=1').get()?.started_at ?? null;
  }
  enqueuePilot(movies: { mediaId: string; kinds: GeneratedKind[] }[]) {
    if (this.closed || !this.catalog.scoped || movies.length !== 5 || new Set(movies.map(movie => movie.mediaId)).size !== 5) {
      throw new Error('A pilot requires five distinct movies in the current Jellyfin catalog');
    }
    const jobs = this.transaction(() => {
      if (this.pilotStartedAt()) throw new Error('The five-movie pilot was already queued');
      this.checkCapacity(movies.length);
      const requests = movies.map(({ mediaId, kinds }) => {
        const metadata = this.catalogMetadata(mediaId);
        if (metadata?.identity.kind !== 'movie' || this.activeJob(mediaId)) throw new Error('A pilot movie is no longer eligible');
        return this.prepareRequest(metadata, { kinds, review: true, useCatalogPoster: true });
      });
      this.store.db.prepare('INSERT INTO generation_pilot VALUES(1,?)').run(new Date().toISOString());
      return requests.map(request => this.insertRequest(request));
    });
    void this.drain();
    return jobs;
  }
  async enqueueBulk(mediaIds: string[], options: GenerationOptions = {}) {
    if (!Array.isArray(mediaIds) || mediaIds.length > 100 || mediaIds.some(x => typeof x !== 'string')) throw new Error('Invalid bulk request');
    const jobs = [];
    try {
      for (const id of [...new Set(mediaIds)]) jobs.push(await this.addRequest(id, options));
    } finally {
      void this.drain();
    }
    return jobs;
  }
  listJobs(limit = 100) {
    return this.store.db.prepare('SELECT j.*,r.request FROM jobs j JOIN generation_requests r ON r.job_id=j.id ORDER BY j.rowid DESC LIMIT ?').all(Math.min(Math.max(limit, 1), 500)).map(row => ({ id: row.id, mediaId: row.media_id, status: row.status, attempts: row.attempts, nextAt: row.next_at, error: row.error, template: (JSON.parse(String(row.request)) as GenerationRequest).template }));
  }
  retry(id: string) {
    const job = this.queue.get(id); if (!job || job.status !== 'failed') throw new Error('Failed job not found');
    const active = this.store.db.prepare("SELECT 1 FROM jobs WHERE media_id=? AND status IN ('queued','running','retry')").get(job.media_id);
    if (active) throw new Error('Another job is active for this title');
    if (this.budget) clearCancellation(this.store, id);
    this.store.db.prepare("UPDATE jobs SET status='retry',attempts=0,next_at=?,error=NULL WHERE id=?").run(Date.now(), id); void this.drain();
  }
  cancel(id: string) {
    const job = this.queue.get(id);
    if (job?.status === 'running' && this.budget) requestCancellation(this.store, id);
    else this.queue.cancel(id);
  }
  async drain() {
    if (this.work) return this.work;
    if (this.closed || (this.budget && paused(this.store))) return;
    this.work = (async () => {
      try { await this.queue.run(async job => { if (this.budget) await this.budget.run(() => this.process(job)); else await this.process(job); return true; }, this.workers, this.shutdown.signal, 'generation'); }
      finally {
        this.work = undefined;
        if (this.retryTimer) clearTimeout(this.retryTimer);
        if (!this.closed && (!this.budget || !paused(this.store))) {
          const next = this.store.db.prepare("SELECT MIN(next_at) n FROM jobs WHERE status IN ('queued','retry') AND id IN (SELECT job_id FROM generation_requests)").get()?.n;
          if (typeof next === 'number') this.retryTimer = setTimeout(() => { this.retryTimer = undefined; void this.drain(); }, Math.max(10, next - Date.now()));
        }
      }
    })();
    return this.work;
  }
  close() { this.closed = true; this.shutdown.abort(); if (this.retryTimer) clearTimeout(this.retryTimer); }
  private async artwork(meta: NormalizedMediaMetadata, useCatalogPoster = false): Promise<GenerationArtwork> {
    const mediaId = meta.identity.itemId;
    const output: GenerationArtwork = {};
    if (this.adapter) {
      for (const role of ['poster','logo','backdrop','season','disc'] as const) output[role] = await this.adapter.getArtwork(mediaId, role);
      if (this.adapter.getBackdrops) output.backdrops = await this.adapter.getBackdrops(mediaId);
    }
    const selected = this.store.surface(mediaId, 'front');
    const localPoster = selected?.derivatives.front_640 ?? selected?.derivatives.front;
    if (!output.poster && selected?.authenticity !== 'generated' && localPoster) output.poster = await this.store.readFile(localPoster.path);
    if (!output.poster && useCatalogPoster) output.poster = await this.catalogPoster?.(mediaId, this.shutdown.signal);
    const disc = this.store.selected(mediaId, 'disc');
    if (!output.disc && disc && disc.authenticity !== 'generated' && disc.derivatives.disc_640) output.disc = await this.store.readFile(disc.derivatives.disc_640.path);
    return output;
  }
  private cached(key: string) {
    const row = this.store.db.prepare('SELECT artwork_id,media_id FROM generation_cache WHERE cache_key=?').get(key);
    if (!row) return undefined;
    const record = this.store.db.prepare('SELECT record FROM artwork WHERE id=?').get(row.artwork_id!);
    return record ? JSON.parse(String(record.record)) as ArtworkRecord : undefined;
  }
  private async process(job: Job) {
    const row = this.store.db.prepare('SELECT request FROM generation_requests WHERE job_id=?').get(job.id);
    if (!row) throw new Error('Generation request not found');
    const request = JSON.parse(String(row.request)) as GenerationRequest;
    const meta = request.metadata;
    if (this.catalog.scoped && !this.catalog.entries.has(meta.identity.itemId)) throw new Error('Media item is outside the current authorized catalog');
    const cancelled = () => this.budget && cancellationRequested(this.store, job.id);
    if (cancelled()) return;
    const art = await this.artwork(meta, request.useCatalogPoster);
    for (let index = 0; index < request.kinds.length; index++) {
      if (cancelled()) return;
      const kind = request.kinds[index]!;
      if (this.budget) this.store.db.prepare('UPDATE job_activity SET progress=?,total=? WHERE id=?').run(index, request.kinds.length, job.id);
      const basicFront = kind === 'front' && hasBasicArtwork(this.catalog, meta.identity.itemId);
      if ((basicFront || this.store.surface(meta.identity.itemId, kind)) && !request.explicit) continue;
      const count = kind === 'disc' ? Math.max(1, Math.min(12, meta.discCount ?? 1)) : 1;
      for (let discNumber = 1; discNumber <= count; discNumber++) {
        if (cancelled()) return;
        const key = generationKey(meta, art, request.template, kind, discNumber);
        let record = this.cached(key);
        if (!record) {
          const output = await renderSurface(meta, art, request.template, kind, discNumber);
          if (cancelled()) return;
          record = await importArtwork(this.store, { mediaItemId: meta.identity.itemId, kind, data: output.png, provider: 'generated', authenticity: 'generated', provenanceNote: `Deterministic ${templates[request.template].label} template v${templateVersion}`, generation: { template: request.template, templateVersion, cacheKey: key, discNumber: kind === 'disc' ? discNumber : undefined, sourceHashes: output.sourceHashes } });
          this.store.db.prepare('INSERT OR REPLACE INTO generation_cache VALUES(?,?,?,?,?,?)').run(key, meta.identity.itemId, kind, record.id, request.template, new Date().toISOString());
        }
        if (cancelled()) return;
        if (!request.review && discNumber === 1 && !basicFront && (!this.catalog.scoped || this.catalog.entries.has(meta.identity.itemId)) && !this.store.surface(meta.identity.itemId, kind)) this.store.select(meta.identity.itemId, record.id);
      }
    }
    if (this.budget) this.store.db.prepare('UPDATE job_activity SET progress=total WHERE id=?').run(job.id);
  }
  async generateNow(mediaId: string, options: GenerationOptions = {}) {
    const job = await this.enqueue(mediaId, options);
    await this.drain();
    return this.queue.get(job.id)!;
  }
  generatedRecords(mediaId: string): ArtworkRecord[] { return this.store.list(mediaId).filter(x => x.authenticity === 'generated'); }
}
