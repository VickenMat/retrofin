import type { ArtworkStore } from './store.ts';
import { resolveSurface } from './artwork-policy.ts';
import { prepareShelfTier } from './processor.ts';
import { hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import type { ProcessingBudget } from './processing.ts';
import { textureRevision } from './manifest.ts';
import type { ArtworkRecord } from './types.ts';

const sides = ['front', 'spine'] as const;
type Kind = typeof sides[number];
type State = 'running' | 'paused' | 'cancelled' | 'complete';
type Result = 'ready' | 'prepared' | 'missing_derivative' | 'missing_source' | 'catalog' | 'failed' | 'unavailable';
type Work = { ids: string[]; next: number; results: Array<{ mediaId: string; front: Result; spine: Result }>; state: State };

export class ShelfPreparation {
  private active?: Work;
  private work?: Promise<void>;
  private lastSuccessfulAt: number | null = null;
  private closing = false;
  private readonly store: ArtworkStore;
  private readonly catalog: CoverCatalog;
  private readonly budget: ProcessingBudget;

  constructor(store: ArtworkStore, catalog: CoverCatalog, budget: ProcessingBudget) {
    this.store = store;
    this.catalog = catalog;
    this.budget = budget;
    store.db.exec(`CREATE TABLE IF NOT EXISTS shelf_preparation
      (id INTEGER PRIMARY KEY CHECK(id=1), work TEXT NOT NULL, last_success INTEGER)`);
    const saved = store.db.prepare('SELECT work,last_success FROM shelf_preparation WHERE id=1').get();
    if (saved) {
      this.active = JSON.parse(String(saved.work)) as Work;
      this.lastSuccessfulAt = typeof saved.last_success === 'number' ? saved.last_success : null;
      if (this.active.state === 'running') { this.active.state = 'paused'; this.save(); }
    }
  }

  private save() {
    if (this.active) this.store.db.prepare(`INSERT INTO shelf_preparation VALUES(1,?,?)
      ON CONFLICT(id) DO UPDATE SET work=excluded.work,last_success=excluded.last_success`).run(JSON.stringify(this.active), this.lastSuccessfulAt);
  }

  status() {
    const item = this.active;
    return { state: item?.state ?? 'idle', total: item?.ids.length ?? 0, completed: item?.next ?? 0,
      results: item?.results.filter(row => this.catalog.entries.has(row.mediaId)).map(row => ({ ...row, title: this.catalog.identities[row.mediaId]?.title })) ?? [], lastSuccessfulAt: this.lastSuccessfulAt };
  }

  start(ids: string[]) {
    if (this.closing || this.work || this.active?.state === 'paused') return false;
    this.active = { ids, next: 0, results: [], state: 'running' };
    this.save();
    this.drain();
    return true;
  }
  control(command: 'pause' | 'resume' | 'cancel') {
    const item = this.active;
    if (this.closing || !item) return false;
    if (command === 'pause' && item.state === 'running') item.state = 'paused';
    else if (command === 'cancel' && (item.state === 'running' || item.state === 'paused')) item.state = 'cancelled';
    else if (command === 'resume' && item.state === 'paused') item.state = 'running';
    else return false;
    this.save();
    this.drain();
    return true;
  }

  private async exists(record: ArtworkRecord, variant: string) {
    const ref = record.derivatives[variant];
    if (!ref) return false;
    try {
      const file = await this.store.openFile(ref.path);
      try { return file.size === ref.bytes; }
      finally { await file.handle.close(); }
    } catch { return false; }
  }

  async inspect(mediaId: string) {
    const { records, edition } = this.store.presentationRecords(mediaId);
    const surfaces = await Promise.all(sides.map(async kind => {
      const chosen = resolveSurface(records, kind, edition);
      const fallback = kind === 'front' && hasBasicArtwork(this.catalog, mediaId);
      if (!chosen) return { kind, status: fallback ? 'catalog' : 'missing_source', original: false };
      const [ready, original] = await Promise.all([this.exists(chosen, `${kind}_400`), this.exists(chosen, 'original')]);
      const derivative = ready ? chosen.derivatives[`${kind}_400`] : undefined;
      return { kind, artworkId: chosen.id, status: ready ? 'ready' : original ? 'missing_derivative' : 'failed',
        original, originalBytes: original ? chosen.derivatives.original.bytes : undefined,
        derivativeBytes: derivative?.bytes, revision: derivative && textureRevision(derivative.path), width: derivative?.width, height: derivative?.height };
    }));
    return { mediaId, title: this.catalog.identities[mediaId]?.title, surfaces };
  }

  private async prepare(mediaId: string, kind: Kind, running: () => boolean): Promise<Result> {
    if (!this.catalog.entries.has(mediaId)) return 'unavailable';
    const chosen = this.store.surface(mediaId, kind);
    if (!chosen) return kind === 'front' && hasBasicArtwork(this.catalog, mediaId) ? 'catalog' : 'missing_source';
    if (await this.exists(chosen, `${kind}_400`)) return 'ready';
    if (!chosen.derivatives.original || (chosen.kind === 'full_wrap' && !chosen.crop)) return 'missing_source';
    const revision = this.store.deliveryRevision(mediaId);
    const current = () => running() && this.catalog.entries.has(mediaId) && revision === this.store.deliveryRevision(mediaId);
    try {
      return await prepareShelfTier(this.store, chosen, kind, current) ? 'prepared' : 'unavailable';
    } catch { return 'failed'; }
  }

  private drain() {
    const item = this.active;
    if (this.closing || this.work || item?.state !== 'running') return;
    const running = () => !this.closing && item.state === 'running';
    this.work = (async () => {
      while (running() && item.next < item.ids.length) {
        const mediaId = item.ids[item.next]!;
        const results = await this.budget.run(async () => {
          if (!running()) return;
          const front = await this.prepare(mediaId, 'front', running);
          if (!running()) return;
          const spine = await this.prepare(mediaId, 'spine', running);
          return { mediaId, front, spine };
        });
        if (!results || !running()) break;
        if (results.front === 'prepared' || results.spine === 'prepared') this.lastSuccessfulAt = Date.now();
        item.results.push(results);
        item.next++;
        this.save();
      }
      if (running() && item.next === item.ids.length) { item.state = 'complete'; this.save(); }
    })().catch(() => {
      if (item.state === 'running') item.state = 'paused';
      // A database failure must leave the last persisted cursor recoverable.
      try { this.save(); } catch { /* Retry at restart or explicit resume. */ }
    }).finally(() => { this.work = undefined; this.drain(); });
  }

  async close() {
    this.closing = true;
    if (this.active?.state === 'running') { this.active.state = 'paused'; this.save(); }
    await this.work;
  }
}
