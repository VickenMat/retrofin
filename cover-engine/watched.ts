import { type ProcessingBudget, paused, cancellationRequested, requestCancellation, clearCancellation } from './processing.ts';
import { constants, watch, type FSWatcher, type Stats } from 'node:fs';
import { lstat, open, opendir, realpath } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { ArtworkStore } from './store.ts';
import { importArtwork } from './processor.ts';
import { compareMatches, indexMedia, providerIdentity, scoreCandidate } from './matching.ts';
import { defaultLimits } from './image.ts';
import type { ArtworkKind, Authenticity, MediaIdentity, Crop } from './types.ts';

const kinds: ArtworkKind[] = ['full_wrap', 'front', 'back', 'spine', 'disc', 'interior'];
const mediaKinds = ['movie', 'series', 'season', 'collection'] as const;
const auth: Authenticity[] = ['verified_retail', 'unverified_retail', 'community', 'user_supplied', 'generated'];
const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.tif', '.tiff']);
const normalized = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const inside = (root: string, path: string) => { const rel = relative(root, path); return rel !== '' && !rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel); };
const sameFile = (a: Stats, b: Stats) => a.dev === b.dev && a.ino === b.ino
  && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;

class SourceChanged extends Error {}

async function readStableFile(root: string, path: string, expected: Stats, limit: number) {
  if (!expected.isFile() || expected.size > limit || !inside(root, path) || await realpath(path) !== path) {
    throw new Error('Unsafe import file');
  }
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!sameFile(expected, await file.stat()) || await realpath(path) !== path) throw new SourceChanged();
    const bytes = Buffer.alloc(expected.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw new SourceChanged();
      offset += bytesRead;
    }
    if (!sameFile(expected, await file.stat()) || !sameFile(expected, await lstat(path)) || await realpath(path) !== path) {
      throw new SourceChanged();
    }
    return bytes;
  } finally {
    await file.close();
  }
}

export interface ImportDirectory { id: string; path: string; enabled: boolean; intervalMs: number; autoApply: boolean }
export interface ProviderSettings { id: string; enabled: boolean; priority: number; artworkTypes: ArtworkKind[]; authenticationRequired: boolean; rateLimit?: string; availability: 'available' | 'disabled' | 'unconfigured'; lastSuccess?: string; error?: string; usageNotes: string; credentialRef?: string }
export interface ImportJob { id: string; root_id: string; source: string; signature: string; status: 'pending' | 'validating' | 'matching' | 'processing' | 'needs_review' | 'completed' | 'failed' | 'cancelled' | 'duplicate' | 'superseded'; attempts: number; next_at: number; error: string | null; artwork_id: string | null; media_id: string | null; score: number | null; updated_at: number }
interface Sidecar { version: 1; title?: string; originalTitle?: string; year?: number; mediaType?: typeof mediaKinds[number]; jellyfinItemId?: string; imdbId?: string; tmdbId?: string; tvdbId?: string; wikidataId?: string; seasonNumber?: number; upcEan?: string; physicalFormat?: 'dvd' | 'bluray' | 'uhd_bluray'; region?: string; language?: string; edition?: string; packageType?: string; artwork?: Partial<Record<ArtworkKind, string>>; crop?: Crop; provenance?: string; rightsNotes?: string; authenticity?: Authenticity }
export interface WatchedOptions { concurrency?: number; retryLimit?: number; stableMs?: number; names?: Partial<Record<ArtworkKind, string[]>> }
const defaultNames: Record<ArtworkKind, string[]> = { full_wrap: ['wrap', 'full_wrap', 'cover'], front: ['front', 'poster'], back: ['back'], spine: ['spine'], disc: ['disc', 'discart'], interior: ['interior', 'inside'] };
const errorText = (error: unknown) => (error && typeof error === 'object' && 'code' in error ? `Filesystem error: ${String(error.code)}` : String(error instanceof Error ? error.message : error)).slice(0, 300);
function parseSidecar(raw: unknown): Sidecar {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid artwork.json object');
  const v = raw as Record<string, unknown>;
  const allowed = new Set(['version','title','originalTitle','year','mediaType','jellyfinItemId','imdbId','tmdbId','tvdbId','wikidataId','seasonNumber','upcEan','physicalFormat','region','language','edition','packageType','artwork','crop','provenance','rightsNotes','authenticity']);
  if (v.version !== 1 || Object.keys(v).some(k => !allowed.has(k))) throw new Error('Invalid artwork.json schema');
  for (const key of ['title','originalTitle','jellyfinItemId','imdbId','tmdbId','tvdbId','wikidataId','upcEan','region','language','edition','packageType','provenance','rightsNotes'] as const) if (v[key] !== undefined && (typeof v[key] !== 'string' || v[key].length > 500)) throw new Error(`Invalid ${key}`);
  for (const key of ['year','seasonNumber'] as const) if (v[key] !== undefined && (!Number.isInteger(v[key]) || (v[key] as number) < 0 || (v[key] as number) > 9999)) throw new Error(`Invalid ${key}`);
  for (const key of ['tmdb','imdb','tvdb','wikidata'] as const) {
    const value = v[`${key}Id`];
    if (typeof value === 'string' && !providerIdentity(key, value)) throw new Error(`Invalid ${key} identifier`);
  }
  if (v.mediaType !== undefined && !mediaKinds.includes(v.mediaType as typeof mediaKinds[number])) throw new Error('Invalid mediaType');
  if (v.authenticity !== undefined && !auth.includes(v.authenticity as Authenticity)) throw new Error('Invalid authenticity');
  if (v.physicalFormat !== undefined && !['dvd','bluray','uhd_bluray'].includes(String(v.physicalFormat))) throw new Error('Invalid physicalFormat');
  if (v.artwork !== undefined) {
    if (!v.artwork || typeof v.artwork !== 'object' || Array.isArray(v.artwork)) throw new Error('Invalid artwork map');
    for (const [kind, filename] of Object.entries(v.artwork)) if (!kinds.includes(kind as ArtworkKind) || typeof filename !== 'string' || !safeFilename(filename)) throw new Error('Unsafe artwork filename');
  }
  if (v.crop !== undefined && (!v.crop || typeof v.crop !== 'object' || !Number.isInteger((v.crop as Crop).backEnd) || !Number.isInteger((v.crop as Crop).spineEnd))) throw new Error('Invalid crop');
  return v as unknown as Sidecar;
}
const safeFilename = (name: string) => name.length <= 255 && !name.includes('/') && !name.includes('\\') && name !== '.' && name !== '..' && !isAbsolute(name);
function infer(path: string, root: string) {
  const parts = relative(root, dirname(path)).split(sep);
  const group = parts[0]?.toLowerCase();
  const kind: MediaIdentity['kind'] | undefined = group === 'movies' ? 'movie' : group === 'television' || group === 'tv' ? 'series' : group === 'collections' ? 'collection' : undefined;
  const folder = parts[1] ?? basename(dirname(path));
  const match = folder.match(/^(.*?)\s*\((\d{4})\)(?:\s*\[([\w:-]+)\])?$/);
  const season = parts.find(x => /^Season\s*\d+$/i.test(x));
  return { kind: season ? 'season' as const : kind, title: (match?.[1] ?? folder).trim(), year: match ? Number(match[2]) : undefined, seasonNumber: season ? Number(season.match(/\d+/)?.[0]) : undefined, stableId: match?.[3] };
}
export class WatchedArtwork {
  private readonly store: ArtworkStore;
  private readonly catalog: Record<string, MediaIdentity>;
  private readonly options: Required<WatchedOptions>;
  private watchers = new Map<string, FSWatcher>();
  private timers = new Map<string, NodeJS.Timeout>();
  private pending = new Map<string, NodeJS.Timeout>();
  private work?: Promise<void>;
  private scanTail: Promise<unknown> = Promise.resolve();
  private closed = false;
  private retryTimer?: NodeJS.Timeout;
  private readonly budget?: ProcessingBudget;
  private readonly allowedRoot?: string;
  private matchIndex?: ReturnType<typeof indexMedia>;
  constructor(store: ArtworkStore, catalog: Record<string, MediaIdentity>, options: WatchedOptions = {}, budget?: ProcessingBudget, allowedRoot?: string) {
    this.budget = budget;
    this.allowedRoot = allowedRoot;
    this.store = store; this.catalog = catalog;
    this.options = { concurrency: options.concurrency ?? 1, retryLimit: options.retryLimit ?? 3, stableMs: options.stableMs ?? 800, names: options.names ?? {} };
    if (!Number.isInteger(this.options.concurrency) || this.options.concurrency < 1 || this.options.concurrency > 4 || !Number.isInteger(this.options.retryLimit) || this.options.retryLimit < 1 || this.options.retryLimit > 10) throw new Error('Invalid import queue settings');
    store.db.exec(`CREATE TABLE IF NOT EXISTS import_roots (id TEXT PRIMARY KEY, path TEXT NOT NULL UNIQUE, enabled INTEGER NOT NULL, interval_ms INTEGER NOT NULL, auto_apply INTEGER NOT NULL, last_scan INTEGER, last_error TEXT);
      CREATE TABLE IF NOT EXISTS import_files (root_id TEXT NOT NULL, source TEXT NOT NULL, signature TEXT NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY(root_id,source));
      CREATE TABLE IF NOT EXISTS import_jobs (id TEXT PRIMARY KEY, root_id TEXT NOT NULL, source TEXT NOT NULL, signature TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL, next_at INTEGER NOT NULL, error TEXT, artwork_id TEXT, media_id TEXT, score REAL, updated_at INTEGER NOT NULL, UNIQUE(root_id,source,signature));
      CREATE INDEX IF NOT EXISTS import_jobs_state ON import_jobs(status,next_at);
      CREATE INDEX IF NOT EXISTS import_jobs_review ON import_jobs(media_id,status,updated_at);`);
    store.db.prepare("UPDATE import_jobs SET status='pending' WHERE status IN ('validating','matching','processing')").run();
  }
  directories(): Array<ImportDirectory & { lastScan: number | null; lastError: string | null }> {
    return this.store.db.prepare('SELECT * FROM import_roots ORDER BY path').all().map(r => ({ id: String(r.id), path: String(r.path), enabled: Boolean(r.enabled), intervalMs: Number(r.interval_ms), autoApply: Boolean(r.auto_apply), lastScan: r.last_scan as number | null, lastError: r.last_error as string | null }));
  }
  async addDirectory(path: string, intervalMs = 300_000, autoApply = false) {
    if (!isAbsolute(path) || !Number.isInteger(intervalMs) || intervalMs < 10_000) throw new Error('Absolute directory and interval >= 10000 ms required');
    const canonical = await realpath(path);
    if (!this.rootAllowed(canonical)) throw new Error('Choose a directory within the mounted import root');
    if (!(await lstat(canonical)).isDirectory()) throw new Error('Import root is not a directory');
    if (canonical === this.store.root || inside(canonical, this.store.root) || inside(this.store.root, canonical)) throw new Error('Import root must be separate from cache');
    const id = randomUUID();
    this.store.db.prepare('INSERT INTO import_roots VALUES(?,?,1,?,?,NULL,NULL) ON CONFLICT(path) DO UPDATE SET enabled=1,interval_ms=excluded.interval_ms,auto_apply=excluded.auto_apply').run(id, canonical, intervalMs, Number(autoApply));
    await this.scan(this.directories().find(x => x.path === canonical)!.id);
    this.start();
    return this.directories().find(x => x.path === canonical)!;
  }
  disable(id: string) { this.store.db.prepare('UPDATE import_roots SET enabled=0 WHERE id=?').run(id); this.stopWatch(id); }
  listJobs(limit = 100): ImportJob[] { return this.store.db.prepare('SELECT * FROM import_jobs ORDER BY updated_at DESC LIMIT ?').all(Math.min(Math.max(limit, 1), 500)) as unknown as ImportJob[]; }
  getJob(id: string): ImportJob | undefined { return this.store.db.prepare('SELECT * FROM import_jobs WHERE id=?').get(id) as unknown as ImportJob | undefined; }
  retry(id: string) { if (this.budget) clearCancellation(this.store, id); this.store.db.prepare("UPDATE import_jobs SET status='pending',attempts=0,next_at=?,error=NULL,updated_at=? WHERE id=? AND status IN ('failed','cancelled')").run(Date.now(), Date.now(), id); void this.drain(); }
  cancel(id: string) {
    const job = this.getJob(id);
    if (job && this.budget && ['validating','matching','processing'].includes(job.status)) {
      requestCancellation(this.store, id);
      return;
    }
    this.store.db.prepare("UPDATE import_jobs SET status='cancelled',updated_at=? WHERE id=? AND status IN ('pending','failed','needs_review')").run(Date.now(), id); }
  approve(id: string, mediaId: string, pin = false) {
    const job = this.getJob(id); if (!job || job.status !== 'needs_review' || !job.artwork_id || job.media_id !== mediaId) throw new Error('Review job not found');
    this.store.select(mediaId, job.artwork_id, pin);
    this.setJob(id, 'completed'); return this.getJob(id)!;
  }
  scan(id?: string) {
    const scan = this.scanTail.then(() => this.scanDirectories(id));
    this.scanTail = scan.catch(() => {});
    return scan;
  }
  private rootAllowed(directory: string) {
    return !this.allowedRoot || directory === this.allowedRoot || inside(this.allowedRoot, directory);
  }
  private async scanDirectories(id?: string) {
    if (this.closed) return { discovered: 0 };
    const roots = this.directories().filter(x => x.enabled && this.rootAllowed(x.path) && (!id || x.id === id));
    if (id && !roots.length) throw new Error('Import directory not found');
    let discovered = 0;
    let capacity = 2000 - Number(this.store.db.prepare(`SELECT COUNT(*) AS n FROM import_jobs
      WHERE status IN ('pending','validating','matching','processing')`).get()?.n);
    for (const root of roots) {
      const now = Date.now();
      try {
        let deferred = false;
        const walk = async (dir: string, depth: number): Promise<void> => {
          if (depth > 8) return;
          if (await realpath(dir) !== dir) return;
          for await (const entry of await opendir(dir)) {
            if (entry.isSymbolicLink()) continue;
            const path = join(dir, entry.name);
            if (entry.isDirectory()) await walk(path, depth + 1);
            else if (entry.isFile() && extensions.has(extname(entry.name).toLowerCase())) {
              const stat = await lstat(path);
              if (!stat.isFile() || stat.size > defaultLimits.maxBytes || stat.size === 0) continue;
              const signature = await this.signature(path, stat);
              const previous = this.store.db.prepare('SELECT signature FROM import_files WHERE root_id=? AND source=?').get(root.id, path);
              if (previous?.signature !== signature && capacity <= 0) {
                this.store.db.prepare('UPDATE import_files SET seen_at=? WHERE root_id=? AND source=?').run(now, root.id, path);
                deferred = true;
                continue;
              }
              this.store.db.prepare('INSERT INTO import_files VALUES(?,?,?,?) ON CONFLICT(root_id,source) DO UPDATE SET signature=excluded.signature,seen_at=excluded.seen_at').run(root.id, path, signature, now);
              if (previous?.signature !== signature) {
                const result = this.store.db.prepare('INSERT OR IGNORE INTO import_jobs VALUES(?,?,?,?,\'pending\',0,?,NULL,NULL,NULL,NULL,?)').run(randomUUID(), root.id, path, signature, now, now);
                const added = Number(result.changes);
                discovered += added;
                capacity -= added;
              }
            }
          }
        };
        await walk(root.path, 0);
        this.store.db.prepare('UPDATE import_jobs SET status=\'superseded\',updated_at=? WHERE root_id=? AND status IN (\'pending\',\'failed\') AND source IN (SELECT source FROM import_files WHERE root_id=? AND seen_at<?)').run(now, root.id, root.id, now);
        this.store.db.prepare('DELETE FROM import_files WHERE root_id=? AND seen_at<?').run(root.id, now);
        this.store.db.prepare('UPDATE import_roots SET last_scan=?,last_error=? WHERE id=?').run(now, deferred ? 'Import queue is full. Remaining files will be picked up on the next scan.' : null, root.id);
      } catch (error) { this.store.db.prepare('UPDATE import_roots SET last_error=? WHERE id=?').run(errorText(error), root.id); }
    }
    await this.drain();
    return { discovered };
  }
  private async signature(path: string, stat: Stats) {
    let sidecar = 'none';
    try { const info = await lstat(join(dirname(path), 'artwork.json')); sidecar = `${info.ino}:${info.size}:${info.mtimeMs}:${info.ctimeMs}`; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    return `${stat.ino}:${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}:${sidecar}`;
  }
  private setJob(id: string, status: ImportJob['status'], fields: { error?: string | null; artworkId?: string; mediaId?: string; score?: number } = {}) {
    this.store.db.prepare('UPDATE import_jobs SET status=?,error=?,artwork_id=COALESCE(?,artwork_id),media_id=COALESCE(?,media_id),score=COALESCE(?,score),updated_at=? WHERE id=?').run(status, fields.error ?? null, fields.artworkId ?? null, fields.mediaId ?? null, fields.score ?? null, Date.now(), id);
  }
  async drain() {
    if (this.work) return this.work;
    if (this.closed || (this.budget && paused(this.store))) return;
    this.work = this.runWorkers();
    return this.work;
  }
  private async runWorkers() {
    try {
      const worker = async () => { while (!this.closed && (!this.budget || !paused(this.store))) {
        const priority = this.budget ? 'COALESCE((SELECT priority FROM job_activity WHERE id=import_jobs.id),0) DESC,' : '';
        const job = this.store.db.prepare("SELECT * FROM import_jobs WHERE status='pending' AND next_at<=? ORDER BY " + priority + "next_at LIMIT 1").get(Date.now()) as unknown as ImportJob | undefined;
        if (!job) break;
        this.store.db.prepare("UPDATE import_jobs SET status='validating',attempts=attempts+1,updated_at=? WHERE id=? AND status='pending'").run(Date.now(), job.id);
        try { if (this.budget) await this.budget.run(() => this.process(job)); else await this.process(job); } catch (error) {
          if (this.budget && cancellationRequested(this.store, job.id)) { this.setJob(job.id, 'cancelled'); continue; }
          if (error instanceof SourceChanged || (error as NodeJS.ErrnoException)?.code === 'ENOENT') {
            this.setJob(job.id, 'superseded');
            continue;
          }
          const attempt = this.getJob(job.id)!.attempts;
          const failed = attempt >= this.options.retryLimit;
          this.store.db.prepare('UPDATE import_jobs SET status=?,next_at=?,error=?,updated_at=? WHERE id=?').run(failed ? 'failed' : 'pending', Date.now() + Math.min(3_600_000, 1000 * 2 ** (attempt - 1)), errorText(error), Date.now(), job.id);
        }
      } };
      await Promise.all(Array.from({ length: this.options.concurrency }, worker));
    } finally {
      this.work = undefined;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      const next = this.store.db.prepare("SELECT MIN(next_at) n FROM import_jobs WHERE status='pending'").get()?.n;
      if (!this.closed && (!this.budget || !paused(this.store)) && typeof next === 'number') this.retryTimer = setTimeout(() => { this.retryTimer = undefined; void this.drain(); }, Math.max(10, next - Date.now()));
    }
  }
  private async process(job: ImportJob) {
    const cancelled = () => this.budget && cancellationRequested(this.store, job.id);
    if (cancelled()) return this.setJob(job.id, 'cancelled');
    const root = this.directories().find(x => x.id === job.root_id);
    if (!root?.enabled || !this.rootAllowed(root.path)) return this.setJob(job.id, 'cancelled');
    if (!inside(root.path, job.source) || await realpath(job.source) !== job.source) throw new Error('Unsafe source path');
    const before = await lstat(job.source);
    if (await this.signature(job.source, before) !== job.signature) return this.setJob(job.id, 'superseded');
    await new Promise(resolve => setTimeout(resolve, this.options.stableMs));
    const after = await lstat(job.source);
    if (!sameFile(after, before)) return this.setJob(job.id, 'superseded');
    const sidecarPath = join(dirname(job.source), 'artwork.json');
    let sidecar: Sidecar | undefined;
    try {
      const info = await lstat(sidecarPath);
      sidecar = parseSidecar(JSON.parse((await readStableFile(root.path, sidecarPath, info, 16_384)).toString('utf8')));
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    if (sidecar?.authenticity === 'verified_retail' && !sidecar.provenance) throw new Error('Verified retail artwork requires provenance');
    const name = basename(job.source);
    const mapped = sidecar?.artwork && Object.entries(sidecar.artwork).find(([, filename]) => filename === name)?.[0] as ArtworkKind | undefined;
    const stem = basename(name, extname(name)).toLowerCase();
    const kind = mapped ?? kinds.find(k => (this.options.names[k] ?? defaultNames[k]).some(n => n.toLowerCase() === stem));
    if (!kind) throw new Error('Unknown artwork filename');
    const guessed = infer(job.source, root.path);
    const identity: MediaIdentity = { itemId: '', kind: sidecar?.mediaType ?? guessed.kind ?? 'movie', title: sidecar?.title ?? guessed.title, originalTitle: sidecar?.originalTitle, year: sidecar?.year ?? guessed.year, seasonNumber: sidecar?.seasonNumber ?? guessed.seasonNumber, ids: { imdb: sidecar?.imdbId, tmdb: sidecar?.tmdbId, tvdb: sidecar?.tvdbId, wikidata: sidecar?.wikidataId }, upcEan: sidecar?.upcEan, physicalFormat: sidecar?.physicalFormat, region: sidecar?.region, language: sidecar?.language, edition: sidecar?.edition };
    this.setJob(job.id, 'matching');
    const explicitId = sidecar?.jellyfinItemId ?? guessed.stableId;
    const explicit = explicitId ? this.catalog[explicitId] : undefined;
    const pool = explicitId ? (explicit ? [explicit] : []) : (this.matchIndex ??= indexMedia(this.catalog))(identity);
    const ranked = pool.map(media => ({ media, result: scoreCandidate(media, { id: job.id, provider: 'watched_local', mediaItemId: explicitId,
      media: identity, kinds: [kind], authenticity: sidecar?.authenticity ?? 'user_supplied', format: sidecar?.physicalFormat }) }));
    const matches = ranked.filter(match => match.result.eligible).sort((a, b) => compareMatches(a.result, b.result));
    const matched = explicitId ? explicit : matches[0]?.media;
    if (explicitId && !matched) throw new Error('Explicit media ID not found in catalog');
    if (!matched) throw new Error('No catalog match');
    const match = ranked.find(row => row.media.itemId === matched.itemId)!.result;
    const competing = matches[1] && match.confidence === matches[1].result.confidence &&
      match.release === matches[1].result.release && match.score - matches[1].result.score < 0.1;
    const { confidence, release, score } = match;
    if (cancelled()) return this.setJob(job.id, 'cancelled');
    const data = await readStableFile(root.path, job.source, before, defaultLimits.maxBytes);
    if (await this.signature(job.source, before) !== job.signature) return this.setJob(job.id, 'superseded');
    const hash = createHash('sha256').update(data).digest('hex');
    const duplicate = this.store.findDuplicate(matched.itemId, hash, kind);
    if (duplicate) return this.setJob(job.id, 'duplicate', { artworkId: duplicate.id, mediaId: matched.itemId, score });
    this.setJob(job.id, 'processing', { mediaId: matched.itemId, score });
    const record = await importArtwork(this.store, { mediaItemId: matched.itemId, data, kind, provider: 'watched_local', authenticity: sidecar?.authenticity ?? 'user_supplied', provenanceNote: sidecar?.provenance, rightsNotes: sidecar?.rightsNotes, matchEvidence: { confidence, release, score }, release: sidecar ? { upcEan: sidecar.upcEan, physicalFormat: sidecar.physicalFormat, region: sidecar.region, language: sidecar.language, edition: sidecar.edition, packageType: sidecar.packageType } : undefined, crop: kind === 'full_wrap' ? sidecar?.crop : undefined, caseFormat: sidecar?.physicalFormat === 'dvd' ? 'dvd' : sidecar?.physicalFormat ? 'bluray' : undefined });
    if (cancelled() || !this.catalog[matched.itemId]) return this.setJob(job.id, 'cancelled');
    const retail = record.authenticity === 'verified_retail' || record.authenticity === 'unverified_retail';
    const exact = match.action === 'apply' || Boolean(explicitId && match.eligible && !retail && normalized(matched.title) === normalized(identity.title));
    const cropUncertain = kind === 'full_wrap' && record.cropMethod !== 'manual' && (record.cropConfidence ?? 0) < .65;
    const needsEdition = match.release === 'conflict' || (matched.versionCount ?? 0) > 1 || (retail && match.release !== 'exact');
    const apply = root.autoApply && exact && !competing && !needsEdition && !cropUncertain && !this.store.surface(matched.itemId, kind);
    if (apply) this.store.select(matched.itemId, record.id);
    const warning = needsEdition ? 'Edition needs confirmation' : !match.eligible || competing ? match.reason :
      cropUncertain ? 'Confirm the wrap fold boundaries' : undefined;
    this.setJob(job.id, apply ? 'completed' : 'needs_review', { artworkId: record.id, mediaId: matched.itemId, score, error: warning });
  }
  catalogUpdated() {
    this.matchIndex = undefined;
    this.store.db.prepare(`UPDATE import_jobs SET status='pending', attempts=0, next_at=?, error=NULL
      WHERE status IN ('failed','pending') AND error IN ('No catalog match','Explicit media ID not found in catalog')`).run(Date.now());
    this.start();
    return this.scan();
  }
  start() {
    for (const root of this.directories().filter(x => x.enabled && this.rootAllowed(x.path))) {
      if (!this.timers.has(root.id)) this.timers.set(root.id, setInterval(() => void this.scan(root.id).catch(() => {}), root.intervalMs));
      if (!this.watchers.has(root.id)) {
        try { const watcher = watch(root.path, { recursive: true }, () => {
          const old = this.pending.get(root.id); if (old) clearTimeout(old);
          this.pending.set(root.id, setTimeout(() => { this.pending.delete(root.id); void this.scan(root.id).catch(() => {}); }, 500));
        }); watcher.on('error', () => { watcher.close(); this.watchers.delete(root.id); }); this.watchers.set(root.id, watcher); } catch { /* scheduled reconciliation remains available */ }
      }
    }
  }
  private stopWatch(id: string) { this.watchers.get(id)?.close(); this.watchers.delete(id); const timer = this.timers.get(id); if (timer) clearInterval(timer); this.timers.delete(id); const pending = this.pending.get(id); if (pending) clearTimeout(pending); this.pending.delete(id); }
  close() {
    this.closed = true;
    for (const id of [...this.timers.keys(), ...this.watchers.keys()]) this.stopWatch(id);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    return Promise.all([this.scanTail, this.work]);
  }
  overview() {
    const count = (sql: string) => Number(this.store.db.prepare(sql).get()?.n ?? 0);
    const roots = this.directories().filter(x => x.enabled);
    const next = roots.filter(x => x.lastScan).map(x => x.lastScan! + x.intervalMs);
    return { importedArtwork: count('SELECT COUNT(*) n FROM artwork'), pendingJobs: count("SELECT COUNT(*) n FROM import_jobs WHERE status IN ('pending','validating','matching','processing')"), failedJobs: count("SELECT COUNT(*) n FROM import_jobs WHERE status='failed'"), needsReview: count("SELECT COUNT(*) n FROM import_jobs WHERE status='needs_review'"), classifications: this.store.db.prepare('SELECT json_extract(record,\'$.authenticity\') authenticity,COUNT(*) count FROM artwork GROUP BY authenticity').all(), lastScan: Math.max(0, ...roots.map(x => x.lastScan ?? 0)) || null, nextScan: next.length ? Math.min(...next) : null, roots: roots.length };
  }
}
