import { ArtworkStore } from './store.ts';
import { JobQueue, type Job } from './queue.ts';
import { importArtwork } from './processor.ts';
import { validateMetadata, type MetadataCatalogAdapter, type NormalizedMediaMetadata } from './generation-metadata.ts';
import { generationKey, preparePackagingDesign, renderSurface, suggestTemplate, templateVersion, templates, type Composition, type GenerationArtwork, type TemplateId } from './generator.ts';
import { fixtureCatalog, hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import { type ProcessingBudget, paused, cancellationRequested, requestCancellation, clearCancellation } from './processing.ts';
import type { ArtworkRecord } from './types.ts';
import type { PackagingAssets } from './packaging-assets.ts';
import sharp from 'sharp';
import { inspectImage } from './image.ts';

export type GeneratedKind = 'front' | 'back' | 'spine' | 'disc' | 'interior';
const legacyKinds: GeneratedKind[] = ['front', 'back', 'spine', 'disc'];
const generatedKinds: GeneratedKind[] = [...legacyKinds, 'interior'];
interface GenerationOptions { template?: TemplateId; kinds?: GeneratedKind[]; explicit?: boolean; review?: boolean; useCatalogPoster?: boolean; alternate?: boolean; editionId?: string }
interface GenerationRequest extends GenerationOptions { metadata: NormalizedMediaMetadata; template: TemplateId; kinds: GeneratedKind[]; explicit: boolean; createdAt: string }
const featured = [['Spectre', 2015], ['Interstellar', 2014], ['The Godfather', 1972], ['The Dark Knight', 2008], ['Dune: Part Two', 2024]] as const;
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
  packagingAssets?: PackagingAssets;
  constructor(store: ArtworkStore, adapter?: MetadataCatalogAdapter, workers = 1, catalog: CoverCatalog = fixtureCatalog, budget?: ProcessingBudget) {
    if (!Number.isInteger(workers) || workers < 1 || workers > (budget?.workers ?? 2)) throw new Error('Invalid generation worker count');
    this.budget = budget;
    this.workers = workers;
    this.catalog = catalog;
    this.store = store; this.queue = new JobQueue(store); this.adapter = adapter;
    store.db.exec(`CREATE TABLE IF NOT EXISTS generation_requests (job_id TEXT PRIMARY KEY, request TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS generation_pilot (id INTEGER PRIMARY KEY CHECK(id=1), started_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS packaging_pilot (media_id TEXT PRIMARY KEY, job_id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS packaging_wordmarks (media_id TEXT PRIMARY KEY, path TEXT NOT NULL);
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
    let meta = await this.metadata(mediaId);
    if (meta && options.editionId && (meta.identity.versionCount ?? 1) > 1) {
      const selected = this.catalog.entries.get(mediaId)?.jellyfin?.versions?.find(version => version.id === options.editionId);
      if (selected) {
        // The catalog contains cross-version audio and chapter data. Only the
        // selected media source's own picture dimensions are edition-specific.
        meta = { ...meta, identity: { ...meta.identity, versionCount: 1 },
          resolution: selected.width && selected.height ? { width: selected.width, height: selected.height } : undefined,
          audioTracks: undefined, subtitleLanguages: undefined, chapters: undefined };
      }
    }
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
    return { metadata: meta, template, kinds: [...new Set(kinds)], explicit: options.explicit ?? false, review: options.review,
      useCatalogPoster: options.useCatalogPoster, alternate: options.alternate, editionId: options.editionId, createdAt: new Date().toISOString() };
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
  redesignPilot() {
    const existing = this.store.db.prepare('SELECT media_id,job_id FROM packaging_pilot').all();
    const known = this.store.db.prepare(`SELECT DISTINCT a.media_id FROM artwork a JOIN generation_requests r
      ON json_extract(r.request,'$.metadata.identity.itemId')=a.media_id
      WHERE json_extract(a.record,'$.authenticity')='generated'`).all();
    const ids = new Set(known.map(row => String(row.media_id)));
    return featured.flatMap(([title, year]) => {
      const matches = [...this.catalog.entries.values()].filter(({ metadata: { identity } }) =>
        identity.kind === 'movie' && identity.title === title && identity.year === year && ids.has(identity.itemId));
      if (matches.length !== 1) return [];
      const mediaId = matches[0]!.metadata.identity.itemId;
      const jobId = existing.find(row => row.media_id === mediaId)?.job_id;
      const kinds = generatedKinds.filter(kind => kind !== 'front' && !this.store.surface(mediaId, kind));
      return [{ mediaId, title, year, kinds, jobId }];
    });
  }
  enqueueRedesign(ids: string[]) {
    if (this.closed || !this.catalog.scoped) throw new Error('The authorized Jellyfin catalog is unavailable');
    const movies = this.redesignPilot();
    if (movies.length !== 5 || ids.length !== 5 || movies.some((movie, index) => movie.mediaId !== ids[index] || movie.jobId || this.activeJob(movie.mediaId))) {
      throw new Error('The original five-movie pilot is unavailable or a redesign was already queued');
    }
    const planned = movies.filter(movie => movie.kinds.length);
    if (!planned.length) throw new Error('The five movies already have selected packaging');
    const jobs = this.transaction(() => {
      this.checkCapacity(planned.length);
      return planned.map(movie => {
        const request = this.prepareRequest(this.catalogMetadata(movie.mediaId)!, { kinds: movie.kinds, explicit: true,
          review: true, useCatalogPoster: true, alternate: true });
        const job = this.insertRequest(request);
        this.store.db.prepare('INSERT INTO packaging_pilot VALUES(?,?)').run(movie.mediaId, job.id);
        return job;
      });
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
  private async artwork(request: GenerationRequest) {
    const mediaId = request.metadata.identity.itemId;
    const output: GenerationArtwork = {};
    const sources: NonNullable<NonNullable<ArtworkRecord['generation']>['sources']> = [];
    if (this.adapter) {
      for (const role of ['poster','logo','backdrop','season','disc'] as const) output[role] = await this.adapter.getArtwork(mediaId, role);
      if (this.adapter.getBackdrops) output.backdrops = await this.adapter.getBackdrops(mediaId);
    }
    const selected = this.store.surface(mediaId, 'front', false, request.editionId);
    const localPoster = selected?.derivatives.front_640 ?? selected?.derivatives.front;
    if (!output.poster && selected?.authenticity !== 'generated' && localPoster) {
      output.poster = await this.store.readFile(localPoster.path);
      sources.push({ role: 'front', provider: selected!.provider });
    }
    const disc = this.store.surface(mediaId, 'disc', false, request.editionId);
    if (!output.disc && disc && disc.authenticity !== 'generated' && disc.derivatives.disc_640) {
      output.disc = await this.store.readFile(disc.derivatives.disc_640.path);
      sources.push({ role: 'disc', provider: disc.provider });
    }
    if (request.useCatalogPoster) {
      const signal = this.shutdown.signal;
      const assets = this.packagingAssets;
      if (!output.poster) {
        output.poster = await (assets ? assets.get(mediaId, 'Primary', signal) : this.catalogPoster?.(mediaId, signal));
        if (output.poster) sources.push({ role: 'Primary', provider: 'jellyfin' });
      }
      if (assets && !output.logo) {
        output.logo = await assets.get(mediaId, 'Logo', signal);
        if (output.logo) sources.push({ role: 'Logo', provider: 'jellyfin' });
      }
      if (assets && !output.backdrops?.length && request.kinds.some(kind => kind !== 'disc')) {
        output.backdrops = [];
        for (let index = 0; index < 4; index++) {
          const image = await assets.get(mediaId, 'Backdrop', signal, index);
          if (!image) continue;
          output.backdrops.push(image);
          sources.push({ role: `Backdrop ${index + 1}`, provider: 'jellyfin' });
        }
        if (!output.backdrops.length && !output.backdrop) {
          output.backdrop = await assets.get(mediaId, 'Thumb', signal);
          if (output.backdrop) sources.push({ role: 'Thumb', provider: 'jellyfin' });
        }
        if (!output.backdrops.length) delete output.backdrops;
      }
    }
    if (!output.logo) {
      const saved = this.store.db.prepare('SELECT path FROM packaging_wordmarks WHERE media_id=?').get(mediaId);
      if (typeof saved?.path === 'string') {
        output.logo = await this.store.readFile(saved.path).catch(() => undefined);
        if (output.logo) sources.push({ role: 'title crop', provider: 'administrator' });
      }
    }
    return { art: output, sources };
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
    let meta = request.metadata;
    if (this.catalog.scoped && !this.catalog.entries.has(meta.identity.itemId)) throw new Error('Media item is outside the current authorized catalog');
    const cancelled = () => this.budget && cancellationRequested(this.store, job.id);
    if (cancelled()) return;
    const { art, sources } = await this.artwork(request);
    if (!meta.tagline && request.useCatalogPoster && request.kinds.includes('back')) {
      const tagline = await this.packagingAssets?.tagline(meta.identity.itemId, this.shutdown.signal);
      if (tagline) meta = { ...meta, tagline };
    }
    if (this.budget) await this.budget.yieldToDelivery();
    if (cancelled()) return;
    const design = await preparePackagingDesign(meta, art, templates[request.template]);
    for (let index = 0; index < request.kinds.length; index++) {
      if (cancelled()) return;
      const kind = request.kinds[index]!;
      if (this.budget) this.store.db.prepare('UPDATE job_activity SET progress=?,total=? WHERE id=?').run(index, request.kinds.length, job.id);
      const basicFront = kind === 'front' && hasBasicArtwork(this.catalog, meta.identity.itemId);
      const selected = this.store.surface(meta.identity.itemId, kind, false, request.editionId);
      if ((basicFront || selected) && !request.explicit) continue;
      const count = kind === 'disc' ? Math.max(1, Math.min(12, meta.discCount ?? 1)) : 1;
      for (let discNumber = 1; discNumber <= count; discNumber++) {
        if (cancelled()) return;
        const designs: Composition[] = request.alternate && ['back','spine'].includes(kind) ? ['cinematic', 'collector'] : ['cinematic'];
        for (const composition of designs) {
          if (cancelled() || (this.catalog.scoped && !this.catalog.entries.has(meta.identity.itemId))) return;
          const key = generationKey(meta, art, request.template, kind, discNumber, composition);
          let record = this.cached(key);
          if (!record) {
            if (this.budget) await this.budget.yieldToDelivery();
            if (cancelled()) return;
            const started = performance.now();
            const cpu = process.cpuUsage();
            const output = await renderSurface(meta, art, request.template, kind, discNumber, composition, design);
            const usage = process.cpuUsage(cpu);
            if (cancelled() || (this.catalog.scoped && !this.catalog.entries.has(meta.identity.itemId))) return;
            record = await importArtwork(this.store, { mediaItemId: meta.identity.itemId, kind, data: output.png, provider: 'generated', authenticity: 'generated',
              beforeEncode: this.budget ? () => this.budget!.yieldToDelivery() : undefined,
              provenanceNote: `Deterministic ${templates[request.template].label} template v${templateVersion}`,
              generation: { template: request.template, templateVersion, cacheKey: key, composition, discNumber: kind === 'disc' ? discNumber : undefined,
                sourceHashes: output.sourceHashes, sources, warnings: output.warnings, renderMs: Math.round(performance.now() - started),
                cpuMs: Math.round((usage.user + usage.system) / 1000) } });
            this.store.db.prepare('INSERT OR REPLACE INTO generation_cache VALUES(?,?,?,?,?,?)').run(key, meta.identity.itemId, kind, record.id, request.template, new Date().toISOString());
          }
          if (cancelled()) return;
          if (!request.review && discNumber === 1 && !basicFront && (!this.catalog.scoped || this.catalog.entries.has(meta.identity.itemId)) &&
            !this.store.surface(meta.identity.itemId, kind, false, request.editionId)) this.store.select(meta.identity.itemId, record.id, false, request.editionId);
        }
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
  async saveWordmark(mediaId: string, data: Buffer) {
    const info = await inspectImage(data, { maxBytes: 2 * 1024 * 1024, maxEdge: 2400, maxPixels: 3_000_000 });
    const metadata = await sharp(data).metadata();
    const alpha = (await sharp(data).stats()).channels[metadata.channels! - 1];
    if (info.format !== 'png' || !metadata.hasAlpha || !alpha || alpha.min >= 40 || alpha.max <= 220 || info.width < info.height) {
      throw new Error('Supply a horizontal PNG with an opaque title and a transparent background.');
    }
    if (!this.catalog.identities[mediaId]) throw new Error('Media item is outside the current authorized catalog');
    const path = await this.store.putFile(info.hash, 'original.png', data);
    this.store.db.prepare('INSERT OR REPLACE INTO packaging_wordmarks VALUES(?,?)').run(mediaId, path);
  }
}
