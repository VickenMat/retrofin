import { resolveSurface, surfaces, wrapSupplies } from './artwork-policy.ts';
import { hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import type { ArtworkStore } from './store.ts';
import { suggestedCase, type ArtworkKind } from './types.ts';

export const warnings = ['full_wrap', 'front', 'back', 'spine', 'disc', 'interior', 'season_packaging'] as const;
type Warning = typeof warnings[number];
type Scope = 'authentic' | 'usable';
const wholeItem = 'item';
const issueNames = ['generated', 'resolution', 'aspect', 'edition', 'unconfirmed', 'failed'] as const;
type Issue = typeof issueNames[number];
const emptyWarnings: Warning[] = [];
const emptySurfaces = Object.fromEntries(surfaces.map(kind => [kind, 'missing']));
const posterSurfaces = { ...emptySurfaces, front: 'jellyfin' };
const emptyProvenance: string[] = [];
const posterProvenance = ['jellyfin'];
const noIssues: Partial<Record<Issue, string[]>> = {};
const scopes: Scope[] = ['authentic', 'usable'];
const preferredPilotMovies: ReadonlyArray<ReadonlyArray<readonly [string, number]>> = [
  [['spectre', 2015]], [['interstellar', 2014]], [['the godfather', 1972]],
  [['the dark knight', 2008], ['the dark knight rises', 2012]], [['dune part two', 2024]]
];
const comparableTitle = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const newCounts = () => ({ usable: Object.fromEntries(warnings.map(kind => [kind, 0])),
  authentic: Object.fromEntries(warnings.map(kind => [kind, 0])) });

export class WantedArtwork {
  private readonly store: ArtworkStore;
  private readonly catalog: CoverCatalog;
  private readonly libraryOrders = new Map<string, ReturnType<WantedArtwork['rows']>>();
  private inventory?: { revision: string; rows: ReturnType<WantedArtwork['rows']>; counts: ReturnType<typeof newCounts> };
  private readonly changes: ReturnType<ArtworkStore['db']['prepare']>;
  constructor(store: ArtworkStore, catalog: CoverCatalog) {
    this.store = store;
    this.catalog = catalog;
    store.db.exec(`CREATE TABLE IF NOT EXISTS wanted_ignored (
      media_id TEXT NOT NULL, warning TEXT NOT NULL, scope TEXT NOT NULL,
      PRIMARY KEY(media_id, warning, scope)
    );
      CREATE TABLE IF NOT EXISTS wanted_revision (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
      INSERT OR IGNORE INTO wanted_revision VALUES(1,0);`);
    for (const [table, events] of [
      ['wanted_ignored', ['INSERT', 'DELETE']],
      ['import_jobs', ['INSERT', 'UPDATE OF status,error,media_id,updated_at', 'DELETE']],
      ['jobs', ['INSERT', 'UPDATE OF status', 'DELETE']],
      ['artwork_history', ['INSERT', 'DELETE']]
    ] as const) {
      for (const event of events) store.db.exec(`CREATE TRIGGER IF NOT EXISTS wanted_${table}_${event.split(' ')[0]} AFTER ${event} ON ${table}
        BEGIN UPDATE wanted_revision SET revision=revision+1 WHERE id=1; END;`);
    }
    this.changes = store.db.prepare(`SELECT (SELECT revision FROM wanted_revision WHERE id=1) AS wanted,
      (SELECT version FROM artwork_revision WHERE id=1) AS artwork`);
  }

  updateIgnored(ids: unknown, warning: unknown, scope: unknown, ignored: unknown) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some(id => typeof id !== 'string' || !this.catalog.entries.has(id))
      || (warning !== wholeItem && !warnings.includes(warning as Warning)) || (!scopes.includes(scope as Scope) && !issueNames.includes(scope as Issue)) || typeof ignored !== 'boolean') {
      throw new Error('Invalid warning selection');
    }
    const statement = this.store.db.prepare(ignored
      ? 'INSERT OR IGNORE INTO wanted_ignored VALUES(?,?,?)'
      : 'DELETE FROM wanted_ignored WHERE media_id=? AND warning=? AND scope=?');
    this.store.db.exec('BEGIN');
    try {
      for (const id of new Set<string>(ids)) statement.run(id, warning as string, scope as string);
      this.store.db.exec('COMMIT');
    } catch (error) {
      this.store.db.exec('ROLLBACK');
      throw error;
    }
  }

  private rows() {
    const db = this.store.db;
    const ignored = new Map<string, Set<string>>();
    for (const row of db.prepare('SELECT * FROM wanted_ignored').iterate()) {
      const key = String(row.media_id);
      if (!ignored.has(key)) ignored.set(key, new Set());
      ignored.get(key)!.add(`${row.scope}:${row.warning}`);
    }
    type PhysicalArtwork = import('./types.ts').ArtworkRecord;
    const selections = new Map<string, PhysicalArtwork[]>();
    for (const row of db.prepare('SELECT a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id').iterate()) {
      const record = JSON.parse(String(row.record)) as PhysicalArtwork;
      const selected = selections.get(record.mediaItemId);
      if (selected) selected.push(record);
      else selections.set(record.mediaItemId, [record]);
    }
    const reviews = new Map(db.prepare(`SELECT media_id, id FROM (
      SELECT media_id, id, ROW_NUMBER() OVER (PARTITION BY media_id ORDER BY updated_at DESC, id) AS rank
      FROM import_jobs WHERE status='needs_review' AND media_id IS NOT NULL) WHERE rank=1`)
      .all().map(row => [String(row.media_id), row.id]));
    const candidates = new Map(db.prepare(`SELECT a.media_id, a.id FROM artwork a JOIN (
      SELECT a.media_id, MAX(a.rowid) AS latest FROM artwork a
      WHERE NOT EXISTS (SELECT 1 FROM selections s WHERE s.artwork_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM edition_selections e WHERE e.artwork_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM artwork_rejected r WHERE r.artwork_id=a.id)
        AND NOT EXISTS (SELECT 1 FROM artwork_history h WHERE h.artwork_id=a.id) GROUP BY a.media_id
    ) c ON c.latest=a.rowid`).all().map(row => [String(row.media_id), row.id]));
    const failedImports = new Set(db.prepare("SELECT DISTINCT media_id FROM import_jobs WHERE status='failed' AND media_id IS NOT NULL")
      .all().map(row => String(row.media_id)));
    const editionIssues = new Set(db.prepare(`SELECT DISTINCT media_id FROM import_jobs
      WHERE media_id IS NOT NULL AND status='needs_review' AND error='Edition needs confirmation'`).all().map(row => String(row.media_id)));
    const generations = new Map(db.prepare(`SELECT j.media_id, j.id, j.status FROM jobs j JOIN (
      SELECT j.media_id, MAX(j.rowid) AS latest FROM jobs j JOIN generation_requests r ON r.job_id=j.id
      GROUP BY j.media_id
    ) g ON g.latest=j.rowid`).all().map(row => [String(row.media_id), row]));
    return [...this.catalog.entries.values()].map(entry => {
      const media = entry.metadata.identity;
      const mediaId = media.itemId;
      const records = selections.get(mediaId) ?? [];
      const available = (kind: ArtworkKind, authentic: boolean) => records.some(record =>
        (record.kind === kind || (wrapSupplies(kind) && record.kind === 'full_wrap'))
        && (!authentic || record.authenticity === 'verified_retail'));
      const missing = (scope: Scope) => warnings.filter(kind => {
        const authentic = scope === 'authentic';
        if (kind === 'season_packaging') return media.kind === 'season'
          && !(['front', 'back', 'spine'] as const).every(part => available(part, authentic));
        if (kind === 'front' && !authentic && hasBasicArtwork(this.catalog, mediaId)) return false;
        return !available(kind, authentic);
      });
      const missingUsable = missing('usable');
      const missingVerified = missing('authentic');
      const basic = hasBasicArtwork(this.catalog, mediaId);
      const chosen = records.length ? surfaces.map(kind => [kind, resolveSurface(records, kind)] as const) : [];
      const front = chosen.find(([kind]) => kind === 'front')?.[1];
      const preview = front?.derivatives.front_192 ? `/v1/artwork/${front.id}/file/front_192` : undefined;
      const provenance = chosen.length ? [...new Set(chosen.flatMap(([kind, record]) =>
        record ? [record.authenticity] : kind === 'front' && basic ? ['jellyfin'] : []))]
        : basic ? posterProvenance : emptyProvenance;
      const selectedRelease = records.find(record => record.release?.edition || record.release?.region)?.release;
      const updated = records.reduce((latest, record) => Math.max(latest, Date.parse(record.acquiredAt) || 0), 0);
      const lowResolution: string[] = [];
      const incorrectAspect: string[] = [];
      for (const [kind, record] of chosen) {
        const derivative = record?.derivatives[`${kind}_1280`];
        if (!record || !derivative) continue;
        const { width, height } = record.kind === 'full_wrap' ? derivative : record;
        const ratio = width / height;
        if (Math.max(width, height) < 640 || (kind === 'spine' && width < 35)) lowResolution.push(kind);
        if (((kind === 'front' || kind === 'back') && (ratio < .5 || ratio > .95)) ||
          (kind === 'spine' && ratio > .28) || (kind === 'disc' && (ratio < .85 || ratio > 1.15))) incorrectAspect.push(kind);
      }
      const generated = chosen.filter(([, record]) => record?.authenticity === 'generated').map(([kind]) => kind);
      const dismissed = ignored.get(mediaId);
      const reviewJobId = reviews.get(mediaId);
      const candidateId = candidates.get(mediaId);
      const job = generations.get(mediaId);
      const suppressed = (scope: Scope | Issue, kind: string) => dismissed?.has(`${scope}:${kind}`) || dismissed?.has(`${scope}:${wholeItem}`);
      const selectWarnings = (values: Warning[], scope: Scope) => dismissed ? values.filter(kind => !suppressed(scope, kind)) : values;
      const problems: Record<Issue, string[]> = {
        generated, resolution: lowResolution, aspect: incorrectAspect, edition: editionIssues.has(mediaId) ? ['item'] : [],
        unconfirmed: candidateId ? ['item'] : [], failed: job?.status === 'failed' || failedImports.has(mediaId) ? ['item'] : []
      };
      let visibleIssues: Partial<Record<Issue, string[]>> | undefined;
      let ignoredIssues: Partial<Record<Issue, string[]>> | undefined;
      for (const issue of issueNames) {
        for (const kind of problems[issue]) {
          const target = suppressed(issue, kind) ? (ignoredIssues ??= {}) : (visibleIssues ??= {});
          (target[issue] ??= []).push(kind);
        }
      }
      return {
        mediaId, title: media.title, year: media.year, mediaType: media.kind,
        seasonNumber: media.seasonNumber, edition: selectedRelease?.edition ?? media.edition, region: selectedRelease?.region ?? media.region,
        primaryGenre: entry.primaryGenre, libraryIds: entry.libraryIds, preview, pinned: records.some(record => record.pinned),
        surfaces: chosen.length ? Object.fromEntries(chosen.map(([kind, record]) =>
          [kind, record?.authenticity ?? (kind === 'front' && basic ? 'jellyfin' : 'missing')])) : basic ? posterSurfaces : emptySurfaces,
        countries: media.productionCountries, audioLanguages: entry.jellyfin?.audioLanguages,
        updated, provenance, lowResolution, incorrectAspect, generated, issues: visibleIssues ?? noIssues, ignoredIssues: ignoredIssues ?? noIssues,
        complete: !missingUsable.some(kind => kind === 'front' || kind === 'back' || kind === 'spine' || kind === 'disc'),
        caseFormat: suggestedCase(media), basicArtwork: hasBasicArtwork(this.catalog, mediaId),
        availability: records.length || basic ? 'ready' : candidateId ? 'pending_review' : 'missing',
        reviewStatus: reviewJobId || candidateId ? 'needs_review' : 'none',
        candidateId, reviewJobId, generationJobId: job?.id, generationStatus: job?.status,
        missing: missingUsable.filter(kind => kind !== 'season_packaging'),
        missingAuthentic: missingVerified.includes('full_wrap'),
        usable: selectWarnings(missingUsable, 'usable'),
        authentic: selectWarnings(missingVerified, 'authentic'),
        ignoredUsable: dismissed ? missingUsable.filter(kind => suppressed('usable', kind)) : emptyWarnings,
        ignoredAuthentic: dismissed ? missingVerified.filter(kind => suppressed('authentic', kind)) : emptyWarnings
      };
    });
  }

  private currentInventory() {
    const changes = this.changes.get();
    const revision = `${changes?.wanted}:${changes?.artwork}:${this.catalog.revision ?? 0}`;
    if (this.inventory?.revision !== revision) {
      const rows = this.rows();
      const counts = newCounts();
      for (const row of rows) for (const key of scopes) for (const kind of row[key]) counts[key][kind]++;
      this.inventory = { revision, rows, counts };
      this.libraryOrders.clear();
    }
    return this.inventory;
  }

  pilotMovies() {
    const eligible = this.libraryRows('title').flatMap(row => {
      if (row.mediaType !== 'movie' || row.reviewStatus !== 'none' || ['queued', 'running', 'retry'].includes(String(row.generationStatus))) return [];
      const kinds = surfaces.filter(kind => row.missing.includes(kind));
      return kinds.length ? [{ mediaId: row.mediaId, title: row.title, year: row.year, kinds, surfaces: row.surfaces }] : [];
    });
    const movies = preferredPilotMovies.flatMap(choices => {
      for (const [title, year] of choices) {
        const matches = eligible.filter(row => row.year === year && comparableTitle(row.title) === title);
        if (matches.length === 1) return matches;
      }
      return [];
    });
    const preferred = new Set(movies.map(movie => movie.mediaId));
    for (const movie of eligible) {
      if (movies.length === 5) break;
      if (!preferred.has(movie.mediaId)) movies.push(movie);
    }
    return movies;
  }

  private libraryRows(sort: string): ReturnType<WantedArtwork['rows']> {
    const { rows } = this.currentInventory();
    let ordered = this.libraryOrders.get(sort);
    if (!ordered) {
      ordered = sort === 'title_desc' ? [...this.libraryRows('title')].reverse() : [...rows].sort((a, b) => (sort === 'year' ? (b.year ?? 0) - (a.year ?? 0) : sort === 'updated' ? b.updated - a.updated :
        sort === 'completeness' ? Number(b.complete) - Number(a.complete) : 0) ||
        a.title.localeCompare(b.title) || (a.seasonNumber ?? -1) - (b.seasonNumber ?? -1) || a.mediaId.localeCompare(b.mediaId));
      this.libraryOrders.set(sort, ordered);
    }
    return ordered;
  }

  library(params: URLSearchParams) {
    const q = (params.get('q') ?? '').trim().toLocaleLowerCase();
    const facets = ['mediaType', 'caseFormat', 'reviewStatus', 'primaryGenre', 'region', 'edition'] as const;
    const filter = facets.flatMap(key => params.get(key) ? [[key, params.get(key)!.trim().toLocaleLowerCase()] as const] : []);
    const library = params.get('libraryId');
    const provenance = params.get('provenance');
    const pinned = params.get('pinned');
    const country = params.get('country')?.trim().toLocaleLowerCase();
    const language = params.get('language')?.trim().toLocaleLowerCase();
    const complete = params.get('complete');
    const requestedSort = params.get('sort') ?? '';
    const ordered = this.libraryRows(['year', 'updated', 'completeness'].includes(requestedSort) ? requestedSort : 'title');
    const hasFilters = q || filter.length || country || language || library || provenance || pinned || complete;
    const items = hasFilters ? ordered.filter(row => (!q || [row.title, row.year, row.mediaId, row.primaryGenre, row.edition].join(' ').toLocaleLowerCase().includes(q))
      && filter.every(([key, value]) => String(row[key] ?? '').toLocaleLowerCase() === value)
      && (!country || row.countries?.some(value => value.toLocaleLowerCase() === country))
      && (!language || row.audioLanguages?.some(value => value.toLocaleLowerCase() === language))
      && (!library || row.libraryIds?.includes(library)) && (!provenance || row.provenance.includes(provenance))
      && (!pinned || row.pinned === (pinned === '1')) && (!complete || row.complete === (complete === '1'))) : ordered;
    if (params.get('view') === 'ids') return { ids: items.slice(0, 2000).map(row => row.mediaId), total: items.length };
    const pageSize = 24;
    const pages = Math.max(1, Math.ceil(items.length / pageSize));
    const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
    return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, pages, page };
  }

  query(params: URLSearchParams) {
    const { rows, counts } = this.currentInventory();
    // Keep the CE-4/5 array response for callers that omit query parameters.
    if (!params.size) return rows;
    const scope = params.get('scope') === 'authentic' ? 'authentic' : 'usable';
    const filter = params.get('kind');
    const facets = ['mediaType', 'caseFormat', 'availability', 'reviewStatus', 'generationStatus', 'primaryGenre'] as const;
    const selectedFacets = facets.flatMap(key => params.get(key) ? [[key, params.get(key)] as const] : []);
    const q = (params.get('q') ?? '').trim().toLocaleLowerCase();
    const ignored = params.get('ignored') === '1';
    const field = ignored ? (scope === 'authentic' ? 'ignoredAuthentic' : 'ignoredUsable') : scope;
    const issue = params.get('issue') as Issue | null;
    const rowWarnings = (row: typeof rows[number]) => issue && issueNames.includes(issue)
      ? (ignored ? row.ignoredIssues : row.issues)[issue] ?? [] : row[field];
    const sort = params.get('sort');
    const ordered = this.libraryRows(sort === 'year' || sort === 'title_desc' ? sort : 'title');
    const filtered = ordered.filter(row => {
      const searchable = q ? [row.title, row.mediaId, row.year, row.edition, row.primaryGenre,
        row.seasonNumber === undefined ? '' : `season ${row.seasonNumber}`].join(' ').toLocaleLowerCase() : '';
      const problems = rowWarnings(row);
      return (!q || searchable.includes(q)) && problems.length > 0 && (!filter || problems.includes(filter as Warning))
        && selectedFacets.every(([key, value]) => row[key] === value);
    });
    if (sort === 'missing') filtered.sort((a, b) => rowWarnings(b).length - rowWarnings(a).length);
    if (params.get('view') === 'ids') {
      const maximum = params.has('limit') ? Math.min(2000, Math.max(1, Number(params.get('limit')) || 1)) : filtered.length;
      return { ids: filtered.slice(0, maximum).map(row => row.mediaId), total: filtered.length };
    }
    const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.get('pageSize')) || 25)));
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length,
      catalogTotal: rows.length, page, pageSize, pages, counts };
  }
}
