import type { StatementSync } from 'node:sqlite';
import { setImmediate as yieldToQueue } from 'node:timers/promises';
import type { ArtworkStore } from './store.ts';
import type { CatalogEntryV1, CoverCatalog } from './catalog.ts';
import { JellyfinClient, JellyfinError, itemId, type JellyfinConnection, type JellyfinDiagnostic, type JellyfinItem, type JellyfinImageType } from './jellyfin.ts';
import { normalizeJellyfinItem, revisionOf, type CatalogEpisode, type JellyfinRow } from './jellyfin-metadata.ts';
import type { MediaIdentity, CaseType } from './types.ts';
import { displayLabel, displaySourceTitle, displayTitle } from './display-metadata.ts';

type Settings = { selected: string[]; automatic: boolean; intervalMinutes: number; reviewedRunId?: number };
type Operation = 'test' | 'sync' | 'probe' | 'preview';
type Progress = { phase: 'checking' | 'reading' | 'committing' | 'publishing'; libraryId?: string;
  scanned: number; processed: number; detailed: number; failed: number; expected?: number;
  offset?: number; limit?: number; started: number; retries: number; cancelling?: boolean };
type RunDiagnostics = { events: JellyfinDiagnostic[]; quarantined: number; retries: number; discovered: number; processed: number };
const diagnosticLimit = 48;
type RunCounts = { failed: number; added: number; changed: number; removed: number; unchanged: number; detailed: number };
type RunMetrics = { durationMs: number; cpuMs: number; sampledPeakRss: number; databaseGrowthBytes: number; normalizationMs?: number; transactionMs?: number; requestCount?: number; pageP95Ms?: number };
const defaults: Settings = { selected: [], automatic: false, intervalMinutes: 30 };
const maxItems = 250_000;
const cases: CaseType[] = ['dvd', 'bluray', 'uhd', 'series_box', 'season', 'collection_box'];

export class JellyfinSync {
  readonly catalog: CoverCatalog;
  private entries = new Map<string, CatalogEntryV1>();
  private identities: Record<string, MediaIdentity> = Object.create(null);
  private connection?: JellyfinConnection;
  private settings: Settings;
  private timer?: NodeJS.Timeout;
  private scheduledAt: number | null = null;
  private active?: { controller: AbortController; promise: Promise<unknown>; kind: Operation };
  private progress?: Progress;
  private runDiagnostics?: RunDiagnostics;
  private ready = false;
  private closed = false;
  private lastError?: string;
  private readonly store: ArtworkStore;
  private readonly latestCompleted: StatementSync;
  private client?: JellyfinClient;
  onPublished?: (changed: boolean) => void;

  constructor(store: ArtworkStore, client?: JellyfinClient) {
    this.store = store;
    this.client = client;
    const self = this;
    this.catalog = { get identities() { return self.identities; }, get entries() { return self.entries; }, revision: 0, scoped: true };
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS jf_settings (id INTEGER PRIMARY KEY CHECK(id=1), settings TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS jf_manual_result (id INTEGER PRIMARY KEY CHECK(id=1), run_id INTEGER NOT NULL, scope TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS jf_binding (id INTEGER PRIMARY KEY CHECK(id=1), server TEXT NOT NULL, principal TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS jf_items (id TEXT PRIMARY KEY, revision TEXT NOT NULL, record TEXT NOT NULL, library_id TEXT);
      CREATE TABLE IF NOT EXISTS jf_membership (id TEXT NOT NULL, library_id TEXT NOT NULL, PRIMARY KEY(id,library_id));
      CREATE TEMP TABLE IF NOT EXISTS jf_stage_membership (id TEXT NOT NULL, library_id TEXT NOT NULL, PRIMARY KEY(id,library_id));
      CREATE TABLE IF NOT EXISTS jf_cases (id TEXT PRIMARY KEY, case_type TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS jf_runs (
        id INTEGER PRIMARY KEY, started INTEGER NOT NULL, finished INTEGER, state TEXT NOT NULL,
        full INTEGER NOT NULL, counts TEXT, error TEXT, diagnostics TEXT
      );
      CREATE TEMP TABLE IF NOT EXISTS jf_stage (id TEXT PRIMARY KEY, revision TEXT NOT NULL, record TEXT, library_id TEXT);
      CREATE INDEX IF NOT EXISTS temp.jf_stage_details ON jf_stage(id) WHERE record IS NOT NULL;
      UPDATE jf_runs SET state='interrupted', finished=unixepoch()*1000 WHERE state='running';
    `);
    if (!store.db.prepare('PRAGMA table_info(jf_items)').all().some(row => row.name === 'library_id')) {
      store.db.exec('ALTER TABLE jf_items ADD COLUMN library_id TEXT');
    }
    if (!store.db.prepare('PRAGMA table_info(jf_runs)').all().some(row => row.name === 'diagnostics')) {
      store.db.exec('ALTER TABLE jf_runs ADD COLUMN diagnostics TEXT');
    }
    this.latestCompleted = store.db.prepare("SELECT finished FROM jf_runs WHERE state='completed' ORDER BY id DESC LIMIT 1");
    const row = store.db.prepare('SELECT settings FROM jf_settings WHERE id=1').get();
    this.settings = row ? JSON.parse(String(row.settings)) as Settings : { ...defaults };
    if (this.settings.automatic && !this.settings.reviewedRunId) {
      this.settings.automatic = false;
      this.saveSettings();
    }
  }

  get configured() { return Boolean(this.client); }
  get catalogIdle() { return this.ready && !this.active; }
  get syncing() { return this.active?.kind === 'sync'; }

  async install(candidate: JellyfinClient, save: (client: JellyfinClient) => Promise<JellyfinClient>, expectedServerId?: string) {
    await this.begin('test', async signal => {
      const tested = await candidate.connect(signal, expectedServerId);
      this.bind(tested, false);
      signal.throwIfAborted();
      const saved = await save(candidate);
      this.bind(tested);
      this.client = saved;
      this.connection = tested;
      this.clear();
    });
    return this.status();
  }

  probe<T>(test: (signal: AbortSignal) => Promise<T>) {
    return this.begin('probe', test, false);
  }

  preview(libraryId: unknown) {
    if (typeof libraryId !== 'string' || !itemId(libraryId)) throw new JellyfinError('Choose one discovered library to preview.');
    return this.begin('preview', async signal => {
      const connected = await this.verify(signal);
      const library = connected.libraries.find(entry => entry.id === libraryId);
      if (!library) throw new JellyfinError('This library is unavailable to the dedicated Jellyfin account.', 403);
      const counts = await this.client!.scopeCounts(connected.userId, libraryId, signal);
      return { library, counts, eligibleRecords: Object.values(counts).reduce((sum, count) => sum + count, 0) };
    });
  }

  private saveSettings() {
    this.store.db.prepare('INSERT OR REPLACE INTO jf_settings VALUES(1,?)').run(JSON.stringify(this.settings));
  }

  private manualResult() {
    const row = this.store.db.prepare('SELECT run_id,scope FROM jf_manual_result WHERE id=1').get();
    return row?.scope === JSON.stringify(this.settings.selected) ? Number(row?.run_id) : undefined;
  }

  review(value: unknown) {
    if (this.active || !this.ready || typeof value !== 'number' || value !== this.manualResult()) {
      throw new JellyfinError('Review the successful manual synchronization for the current libraries.');
    }
    this.settings.reviewedRunId = value;
    this.saveSettings();
    this.schedule();
    return this.status();
  }

  private clear() {
    this.ready = false;
    this.identities = Object.create(null);
    this.entries = new Map();
    this.catalog.revision!++;
  }

  private async prepareCatalog(signal: AbortSignal, saved = false) {
    const rows = this.store.db.prepare(saved ? 'SELECT record,library_id FROM jf_items' :
      'SELECT COALESCE(s.record,i.record) AS record,s.library_id FROM jf_stage s LEFT JOIN jf_items i ON i.id=s.id').iterate();
    const overrides = new Map(this.store.db.prepare('SELECT id,case_type FROM jf_cases').all().map(row => [String(row.id), row.case_type as CaseType]));
    const episodes = new Map<string, CatalogEpisode[]>();
    const episodeCounts = new Map<string, number>();
    const entries = new Map<string, CatalogEntryV1>();
    const identities: Record<string, MediaIdentity> = Object.create(null);
    let processed = 0;
    for (const row of rows) {
      if (++processed % 512 === 0) await yieldToQueue(undefined, { signal });
      const item = JSON.parse(String(row.record)) as JellyfinRow;
      if ('episode' in item) {
        const { episode } = item;
        episodeCounts.set(episode.seasonId, (episodeCounts.get(episode.seasonId) ?? 0) + 1);
        if (!episodes.has(episode.seasonId)) episodes.set(episode.seasonId, []);
        const guide = episodes.get(episode.seasonId)!;
        if (guide.length < 500) guide.push(episode);
      }
      if ('entry' in item) {
        const entry = item.entry;
        const identity = entry.metadata.identity;
        if (saved) {
          identity.originalTitle = displaySourceTitle(identity.originalTitle);
          identity.title = displayTitle(identity.title, identity.originalTitle);
          const display = entry.jellyfin?.display;
          if (display) {
            display.title = identity.title;
            display.localizedTitle = displaySourceTitle(display.localizedTitle);
            display.originalTitle = displaySourceTitle(display.originalTitle);
          }
          for (const version of entry.jellyfin?.versions ?? []) version.name = displayLabel(version.name);
        }
        if (typeof row.library_id === 'string') entry.libraryIds = [row.library_id];
        identity.caseOverride = overrides.get(identity.itemId);
        entries.set(identity.itemId, entry);
        identities[identity.itemId] = identity;
      }
    }
    for (const row of this.store.db.prepare(saved ? 'SELECT id,library_id FROM jf_membership' : 'SELECT id,library_id FROM jf_stage_membership').iterate()) {
      const entry = entries.get(String(row.id));
      if (entry) (entry.libraryIds ??= []).push(String(row.library_id));
    }
    for (const entry of entries.values()) {
      if (!entry.seriesId) continue;
      const series = identities[entry.seriesId];
      if (series?.kind === 'series') entry.metadata.identity.seriesYear = series.year;
    }
    for (const [seasonId, guide] of episodes) {
      if (++processed % 512 === 0) await yieldToQueue(undefined, { signal });
      const season = entries.get(seasonId)?.metadata;
      if (!season || season.identity.kind !== 'season') continue;
      season.episodeCount = Math.min(10000, episodeCounts.get(seasonId) ?? guide.length);
      season.episodes = guide.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.itemId.localeCompare(b.itemId))
        .flatMap(({ number, title, synopsis, itemId: episodeId }) => number === undefined ? [] : [{ number, title, synopsis, itemId: episodeId }]);
    }
    signal.throwIfAborted();
    return { entries, identities };
  }

  private publish(next: Awaited<ReturnType<JellyfinSync['prepareCatalog']>>) {
    this.entries = next.entries;
    this.identities = next.identities;
    this.catalog.revision!++;
    this.ready = true;
  }

  private bind(connection: JellyfinConnection, create = true) {
    const row = this.store.db.prepare('SELECT server,principal FROM jf_binding WHERE id=1').get();
    if (row && (row.server !== connection.serverId || row.principal !== connection.userId)) {
      throw new JellyfinError('This data directory is already bound to a different Jellyfin server or account.', 403);
    }
    if (!row && create) this.store.db.prepare('INSERT INTO jf_binding VALUES(1,?,?)').run(connection.serverId, connection.userId);
  }

  private async verify(signal: AbortSignal) {
    if (!this.client) throw new JellyfinError('Save and test the Jellyfin connection first.');
    let tested;
    try {
      tested = await this.client.connect(signal);
      signal.throwIfAborted();
      this.bind(tested);
    } catch (error) {
      if (!signal.aborted && error instanceof JellyfinError && [401, 403].includes(error.status ?? 0)) this.connection = undefined;
      throw error;
    }
    this.connection = tested;
    const allowed = new Set(tested.libraries.map(library => library.id));
    if (this.settings.selected.some(id => !allowed.has(id))) {
      this.clear();
      throw new JellyfinError('A selected Jellyfin library is no longer accessible. Update the library selection.', 403);
    }
    return tested;
  }

  async poster(id: string, edge: 256 | 640, signal?: AbortSignal) {
    const client = this.client;
    const tag = this.entries.get(id)?.jellyfin?.imageTags?.Primary;
    if (!client || !this.ready || !tag) return undefined;
    const image = await client.primaryArtwork(id, tag, edge, signal);
    if (this.client !== client || !this.ready || this.entries.get(id)?.jellyfin?.imageTags?.Primary !== tag) return undefined;
    return image;
  }

  artworkTag(id: string, type: JellyfinImageType, index: number) {
    if (!this.ready || !this.client) return undefined;
    const image = this.entries.get(id)?.jellyfin;
    return type === 'Backdrop' ? image?.backdropTags?.[index] : image?.imageTags?.[type];
  }

  async artwork(id: string, type: JellyfinImageType, tag: string, edge: number, signal: AbortSignal, index: number) {
    const client = this.client;
    if (!client || this.artworkTag(id, type, index) !== tag) return undefined;
    const image = await client.itemArtwork(id, type, tag, edge, signal, index);
    return this.client === client && this.artworkTag(id, type, index) === tag ? image : undefined;
  }

  async tagline(id: string, signal: AbortSignal) {
    const client = this.client;
    const account = this.connection;
    const entry = this.entries.get(id);
    const library = entry?.libraryIds?.find(id => this.settings.selected.includes(id));
    if (!this.ready || !client || !account || !library) return undefined;
    const tagline = await client.tagline(account.userId, library, id, AbortSignal.any([signal, AbortSignal.timeout(3200)])).catch(() => undefined);
    return this.ready && this.client === client && this.entries.get(id) === entry ? tagline : undefined;
  }

  manifestStatus() {
    const row = this.latestCompleted.get();
    return { lastSuccessfulAt: row ? Number(row.finished) : null, syncing: this.syncing };
  }

  status() {
    const db = this.store.db;
    const last = db.prepare("SELECT MAX(finished) AS ts FROM jf_runs WHERE state='completed'").get()?.ts ?? null;
    const history = db.prepare('SELECT id,started,finished,state,full,counts,error FROM jf_runs ORDER BY id DESC LIMIT 20').all()
      .map(row => {
        const payload = row.counts ? { failed: 0, ...JSON.parse(String(row.counts)) } as RunCounts & { metrics?: RunMetrics } : undefined;
        const { metrics, ...counts } = payload ?? {};
        return { id: Number(row.id), started: Number(row.started), finished: row.finished === null ? null : Number(row.finished),
          state: String(row.state), error: typeof row.error === 'string' ? row.error : null,
          full: Boolean(row.full), counts: payload ? counts as RunCounts : null, metrics: metrics ?? null };
      });
    return { configured: this.configured, ready: this.ready, operation: this.active?.kind ?? null, error: this.lastError ?? null,
      serverName: this.connection?.serverName ?? null, serverUrl: this.client?.location ?? null, serverVersion: this.connection?.serverVersion ?? null, capabilities: this.connection?.capabilities ?? null,
      libraries: this.connection?.libraries ?? [], settings: this.settings, lastSync: last, nextSync: this.scheduledAt, history, progress: this.progress ? { ...this.progress, elapsedMs: Date.now() - this.progress.started } : null,
      manualReviewRunId: this.manualResult() ?? null, scheduleUnlocked: Boolean(this.settings.reviewedRunId), catalogSize: this.entries.size };
  }

  diagnostics() {
    const row = this.store.db.prepare('SELECT id,state,diagnostics FROM jf_runs ORDER BY id DESC LIMIT 1').get();
    return { runId: row?.id ?? null, state: row?.state ?? null, diagnostics: this.runDiagnostics ??
      (row?.diagnostics ? JSON.parse(String(row.diagnostics)) as RunDiagnostics : null) };
  }

  configure(value: Record<string, unknown>) {
    if (this.active) throw new JellyfinError('Wait for the current Jellyfin operation to finish.', 409);
    if (!Array.isArray(value.selected) || value.selected.length > 128 || typeof value.automatic !== 'boolean' ||
      typeof value.intervalMinutes !== 'number' || !Number.isInteger(value.intervalMinutes) || value.intervalMinutes < 5 || value.intervalMinutes > 1440) {
      throw new JellyfinError('Choose accessible libraries and a synchronization interval between 5 and 1440 minutes.');
    }
    const allowed = new Set(this.connection?.libraries.map(library => library.id));
    if (value.selected.some(id => typeof id !== 'string' || !allowed.has(id))) throw new JellyfinError('Test the connection and select only accessible libraries.');
    const selected = [...new Set(value.selected as string[])].sort();
    const changed = JSON.stringify(selected) !== JSON.stringify(this.settings.selected);
    const reviewedRunId = changed ? undefined : this.settings.reviewedRunId;
    if (value.automatic && (!selected.length || !reviewedRunId)) {
      throw new JellyfinError('Run and review the first manual synchronization before scheduling these libraries.');
    }
    if (changed) this.clear();
    this.settings = { selected, automatic: value.automatic, intervalMinutes: value.intervalMinutes, reviewedRunId };
    this.saveSettings();
    this.schedule();
    return this.status();
  }

  setCase(id: string, value: unknown) {
    const identity = this.identities[id];
    if (!identity || (value !== null && !cases.includes(value as CaseType))) throw new JellyfinError('Choose a valid case for a visible Jellyfin item.');
    if (value === null) this.store.db.prepare('DELETE FROM jf_cases WHERE id=?').run(id);
    else this.store.db.prepare('INSERT OR REPLACE INTO jf_cases VALUES(?,?)').run(id, value as CaseType);
    identity.caseOverride = (value ?? undefined) as CaseType | undefined;
    this.catalog.revision!++;
  }

  private begin<T>(kind: Operation, task: (signal: AbortSignal) => Promise<T>, clearOnFailure = true) {
    if (this.active || this.closed) throw new JellyfinError('A Jellyfin operation is already running or the service is stopping.', 409);
    const controller = new AbortController();
    this.lastError = undefined;
    const promise = task(controller.signal).catch(error => {
      if (!controller.signal.aborted) {
        this.lastError = error instanceof JellyfinError ? error.message : 'Jellyfin catalog operation failed.';
        if (clearOnFailure && error instanceof JellyfinError && [401, 403].includes(error.status ?? 0)) this.clear();
      }
      throw error;
    }).finally(() => { this.active = undefined; this.progress = undefined; this.schedule(); });
    this.active = { controller, promise, kind };
    return promise;
  }

  async testConnection() {
    try { await this.begin('test', signal => this.verify(signal)); }
    catch (error) { if (error instanceof JellyfinError) throw error; throw new JellyfinError('Connection test interrupted or failed.'); }
    return this.status();
  }

  async restore() {
    if (!this.client || this.ready || this.settings.selected.length !== 1 || this.manualResult() === undefined) {
      throw new JellyfinError('A saved manual synchronization of one library is required.');
    }
    await this.begin('test', async signal => {
      const db = this.store.db;
      const run = db.prepare('SELECT id,state FROM jf_runs ORDER BY id DESC LIMIT 1').get();
      if (!run || run.state !== 'completed' || Number(run.id) !== this.manualResult()) {
        throw new JellyfinError('Synchronize again to verify the saved catalog.');
      }
      const connection = await this.verify(signal);
      const library = this.settings.selected[0]!;
      const pending = new Set(db.prepare('SELECT id FROM jf_items').all().map(row => String(row.id)));
      for await (const { items } of this.client!.inventory(connection.userId, library, false, signal)) {
        for (const item of items) {
          if (!pending.delete(itemId(item.Id)!)) throw new JellyfinError('Jellyfin library contents changed. Synchronize again.');
        }
      }
      if (pending.size) throw new JellyfinError('Jellyfin library contents changed. Synchronize again.');
      const visible = await this.client!.views(connection.userId, signal);
      if (!visible.some(view => view.id === library)) throw new JellyfinError('Jellyfin library access changed during recovery.', 403);
      const next = await this.prepareCatalog(signal, true);
      signal.throwIfAborted();
      this.publish(next);
      this.onPublished?.(true);
    });
    return this.status();
  }

  sync(force = false, manual = true) {
    if (!this.client || !this.settings.selected.length) throw new JellyfinError('Select at least one accessible Jellyfin library.');
    return this.begin('sync', signal => {
      this.progress = { phase: 'checking', scanned: 0, processed: 0, detailed: 0, failed: 0, started: Date.now(), retries: 0 };
      return this.reconcile(force, signal, manual);
    });
  }

  private async reconcile(force: boolean, signal: AbortSignal, manual: boolean): Promise<RunCounts> {
    const client = this.client!;
    const db = this.store.db;
    const latestFull = Number(db.prepare("SELECT MAX(finished) AS ts FROM jf_runs WHERE state='completed' AND full=1").get()?.ts ?? 0);
    const full = force || Date.now() - latestFull >= 24 * 60 * 60 * 1000;
    const run = db.prepare("INSERT INTO jf_runs(started,state,full) VALUES(?,'running',?)").run(Date.now(), Number(full)).lastInsertRowid;
    const clock = performance.now();
    const cpuStart = process.cpuUsage();
    const pages = db.prepare('PRAGMA page_count');
    const initialPages = Number(pages.get()?.page_count ?? 0);
    const pageBytes = Number(db.prepare('PRAGMA page_size').get()?.page_size ?? 0);
    let sampledPeakRss = process.memoryUsage.rss();
    const sample = () => { sampledPeakRss = Math.max(sampledPeakRss, process.memoryUsage.rss()); };
    const sampler = setInterval(sample, 100).unref();
    const progress = this.progress!;
    const diagnostics: RunDiagnostics = { events: [], quarantined: 0, retries: 0, discovered: 0, processed: 0 };
    this.runDiagnostics = diagnostics;
    const latencies: number[] = [];
    let requestCount = 0;
    const remember = (event: JellyfinDiagnostic) => {
      if (diagnostics.events.length >= diagnosticLimit) {
        const routine = diagnostics.events.findIndex(prior => prior.stage === 'complete');
        diagnostics.events.splice(routine < 0 ? 0 : routine, 1);
      }
      diagnostics.events.push(event);
    };
    const previousObserver = client.onDiagnostic;
    client.onDiagnostic = event => {
      if (event.stage === 'request') {
        requestCount++;
        progress.offset = event.offset;
        progress.limit = event.limit;
        return;
      }
      if (event.retrying) progress.retries = ++diagnostics.retries;
      if (event.stage === 'complete' && event.endpoint === '/Items' && latencies.length < 256) latencies.push(event.elapsedMs);
      remember(event);
    };
    let normalizationMs = 0;
    const quarantine = (context: JellyfinDiagnostic, id: string, field: string, issue: string) => {
      progress.failed = ++diagnostics.quarantined;
      remember({ ...context, stage: 'record', item: id.slice(0, 8), field, issue });
    };
    const normalize = (item: JellyfinItem, context: JellyfinDiagnostic) => {
      const started = performance.now();
      const normalized = normalizeJellyfinItem(item);
      if ('unavailable' in normalized) quarantine(context, itemId(item.Id)!, normalized.field, normalized.reason);
      normalizationMs += performance.now() - started;
      return JSON.stringify(normalized);
    };
    try {
      db.exec('DELETE FROM jf_stage; DELETE FROM jf_stage_membership');
      const connection = await this.verify(signal);
      const stage = db.prepare('INSERT OR IGNORE INTO jf_stage VALUES(?,?,?,?)');
      const copy = db.prepare('INSERT OR IGNORE INTO jf_stage SELECT id,revision,NULL,? FROM jf_items WHERE id=? AND revision=?');
      const membership = db.prepare('INSERT OR IGNORE INTO jf_stage_membership VALUES(?,?)');
      const present = db.prepare('SELECT library_id FROM jf_stage WHERE id=?');
      let detailed = 0;
      let observed = 0;
      const ids = [...this.settings.selected];
      // One inventory request at a time. Detail batches are bounded and consumed before the next page.
      for (const libraryId of ids) {
        progress.phase = 'reading';
        progress.libraryId = libraryId;
        const previousTotal = observed;
        for await (const { items: page, total, diagnostic } of client.inventory(connection.userId, libraryId, full, signal)) {
          signal.throwIfAborted();
          observed += page.length;
          diagnostics.discovered = progress.scanned = observed;
          progress.expected = previousTotal + total;
          if (observed > maxItems) throw new JellyfinError('Selected libraries exceed the configured catalog safety limit.');
          const missing = new Map<string, string>();
          for (const item of page) {
            const id = itemId(item.Id)!;
            const revision = revisionOf(item);
            const primary = item.Type === 'Episode' ? null : libraryId;
            if (!full && revision && copy.run(primary, id, revision).changes) continue;
            const previous = present.get(id);
            if (previous) {
              if (primary && previous.library_id !== primary) membership.run(id, primary);
              continue;
            }
            if (full) {
              stage.run(id, revision, normalize(item, diagnostic), primary);
              detailed++;
            } else missing.set(id, revision);
          }
          const requested = [...missing.keys()];
          for (let offset = 0; offset < requested.length; offset += 64) {
            const batch = requested.slice(offset, offset + 64);
            const { items: rows, diagnostic: context } = await client.details(connection.userId, libraryId, batch, signal);
            for (const id of batch) {
              if (rows.has(id)) continue;
              // A missing scoped detail needs positive permission to re-enter the published catalog.
              quarantine(context, id, 'Id', 'scoped_detail_missing');
            }
            for (const [id, item] of rows) {
              const currentRevision = revisionOf(item);
              // Store only the revision of the fields actually fetched.
              stage.run(id, currentRevision, normalize(item, context), item.Type === 'Episode' ? null : libraryId);
              detailed++;
            }
          }
          progress.detailed = detailed;
          diagnostics.processed = progress.processed = observed;
        }
      }
      progress.offset = progress.limit = undefined;
      const confirmed = await client.views(connection.userId, signal);
      if (ids.some(id => !confirmed.some(library => library.id === id))) {
        this.connection = { ...connection, libraries: confirmed };
        throw new JellyfinError('Jellyfin library access changed during synchronization.', 403);
      }
      signal.throwIfAborted();
      sample();
      const scalar = (sql: string) => Number(db.prepare(sql).get()?.n ?? 0);
      const comparison = db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(i.id IS NULL),0) AS added,
        COALESCE(SUM(s.record<>i.record),0) AS changed,
        MAX(i.id IS NOT NULL AND s.library_id IS NOT i.library_id) AS moved
        FROM jf_stage s LEFT JOIN jf_items i ON s.id=i.id`).get();
      const added = Number(comparison?.added);
      const changed = Number(comparison?.changed);
      const removed = scalar('SELECT COUNT(*) n FROM jf_items i WHERE NOT EXISTS (SELECT 1 FROM jf_stage s WHERE s.id=i.id)');
      const counts = { added, changed, removed, failed: diagnostics.quarantined, unchanged: Number(comparison?.total) - added - changed, detailed };
      const movedPrimary = Boolean(comparison?.moved);
      const movedExtra = !!scalar(`SELECT
        EXISTS(SELECT id,library_id FROM jf_stage_membership EXCEPT SELECT id,library_id FROM jf_membership) OR
        EXISTS(SELECT id,library_id FROM jf_membership EXCEPT SELECT id,library_id FROM jf_stage_membership) AS n`);
      const needsPublish = !this.ready || Boolean(added || changed || removed || movedPrimary || movedExtra);
      progress.phase = 'publishing';
      const next = needsPublish ? await this.prepareCatalog(signal) : undefined;
      signal.throwIfAborted();
      progress.phase = 'committing';
      const transactionStarted = performance.now();
      db.exec('BEGIN');
      try {
        if (movedExtra) db.exec('DELETE FROM jf_membership; INSERT INTO jf_membership SELECT * FROM jf_stage_membership WHERE id IN (SELECT id FROM jf_stage);');
        if (removed) db.exec('DELETE FROM jf_items WHERE id NOT IN (SELECT id FROM jf_stage)');
        if (detailed) db.exec(`INSERT INTO jf_items SELECT * FROM jf_stage WHERE record IS NOT NULL ON CONFLICT(id) DO UPDATE
            SET revision=excluded.revision, record=excluded.record, library_id=excluded.library_id
            WHERE jf_items.revision<>excluded.revision OR jf_items.record<>excluded.record OR jf_items.library_id IS NOT excluded.library_id;`);
        if (movedPrimary) db.exec(`UPDATE jf_items AS i SET library_id=s.library_id FROM jf_stage s
          WHERE s.id=i.id AND s.library_id IS NOT i.library_id;`);
        if (manual) db.prepare('INSERT OR REPLACE INTO jf_manual_result VALUES(1,?,?)').run(run, JSON.stringify(ids));
        sample();
        const cpu = process.cpuUsage(cpuStart);
        latencies.sort((a, b) => a - b);
        const metrics: RunMetrics = { durationMs: Math.round(performance.now() - clock), cpuMs: Math.round((cpu.user + cpu.system) / 1000),
          sampledPeakRss, databaseGrowthBytes: (Number(pages.get()?.page_count ?? 0) - initialPages) * pageBytes,
          normalizationMs: Math.round(normalizationMs), transactionMs: Math.round(performance.now() - transactionStarted),
          requestCount, pageP95Ms: latencies[Math.max(0, Math.ceil(latencies.length * .95) - 1)] };
        db.prepare("UPDATE jf_runs SET finished=?,state='completed',counts=?,diagnostics=? WHERE id=?")
          .run(Date.now(), JSON.stringify({ ...counts, metrics }), JSON.stringify(diagnostics), run);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      if (next) this.publish(next);
      this.onPublished?.(Boolean(next));
      return counts;
    } catch (error) {
      const state = signal.aborted ? 'cancelled' : 'failed';
      db.prepare('UPDATE jf_runs SET finished=?,state=?,error=?,diagnostics=? WHERE id=?').run(Date.now(), state,
        state === 'cancelled' ? null : error instanceof JellyfinError ? error.message : 'Catalog synchronization failed.', JSON.stringify(diagnostics), run);
      throw error;
    } finally {
      clearInterval(sampler);
      this.runDiagnostics = undefined;
      client.onDiagnostic = previousObserver;
      db.exec('DELETE FROM jf_stage; DELETE FROM jf_stage_membership; DELETE FROM jf_runs WHERE id NOT IN (SELECT id FROM jf_runs ORDER BY id DESC LIMIT 40);');
    }
  }

  start() {
    if (this.client && this.settings.automatic && this.settings.reviewedRunId && this.settings.selected.length) void this.sync(false, false).catch(() => {});
  }

  private schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.scheduledAt = null;
    if (!this.closed && this.client && this.settings.automatic && this.settings.reviewedRunId && this.settings.selected.length) {
      this.scheduledAt = Date.now() + this.settings.intervalMinutes * 60_000;
      this.timer = setTimeout(() => {
        this.scheduledAt = null;
        if (!this.active) void this.sync(false, false).catch(() => {});
      }, this.settings.intervalMinutes * 60_000);
    }
  }

  cancel() {
    if (this.progress) this.progress.cancelling = true;
    this.active?.controller.abort();
  }

  async close() {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.cancel();
    await this.active?.promise.catch(() => {});
  }
}
