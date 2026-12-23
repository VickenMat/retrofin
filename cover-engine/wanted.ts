import { hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import type { ArtworkStore } from './store.ts';
import { suggestedCase, type ArtworkKind, type ArtworkRecord } from './types.ts';

export const warnings = ['full_wrap', 'front', 'back', 'spine', 'disc', 'interior', 'season_packaging'] as const;
type Warning = typeof warnings[number];
type Scope = 'authentic' | 'usable';
const scopes: Scope[] = ['authentic', 'usable'];

export class WantedArtwork {
  private readonly store: ArtworkStore;
  private readonly catalog: CoverCatalog;
  constructor(store: ArtworkStore, catalog: CoverCatalog) {
    this.store = store;
    this.catalog = catalog;
    store.db.exec(`CREATE TABLE IF NOT EXISTS wanted_ignored (
      media_id TEXT NOT NULL, warning TEXT NOT NULL, scope TEXT NOT NULL,
      PRIMARY KEY(media_id, warning, scope)
    )`);
  }

  updateIgnored(ids: unknown, warning: unknown, scope: unknown, ignored: unknown) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 100 || ids.some(id => typeof id !== 'string' || !this.catalog.entries.has(id))
      || !warnings.includes(warning as Warning) || !scopes.includes(scope as Scope) || typeof ignored !== 'boolean') {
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
    const selections = db.prepare('SELECT a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id WHERE s.media_id=?');
    const review = db.prepare(`SELECT id FROM import_jobs WHERE media_id=? AND status='needs_review' ORDER BY updated_at DESC LIMIT 1`);
    const candidate = db.prepare(`SELECT a.id FROM artwork a WHERE a.media_id=? AND NOT EXISTS
      (SELECT 1 FROM selections s WHERE s.artwork_id=a.id) ORDER BY a.rowid DESC LIMIT 1`);
    const generation = db.prepare(`SELECT j.id,j.status FROM jobs j JOIN generation_requests r ON r.job_id=j.id
      WHERE j.media_id=? ORDER BY j.rowid DESC LIMIT 1`);
    return [...this.catalog.entries.values()].map(entry => {
      const media = entry.metadata.identity;
      const mediaId = media.itemId;
      const records = selections.all(mediaId).map(row => JSON.parse(String(row.record)) as ArtworkRecord);
      const wrapAsSurface = (kind: ArtworkKind) => ['front', 'back', 'spine'].includes(kind);
      const available = (kind: ArtworkKind, authentic: boolean) => records.some(record =>
        (record.kind === kind || (wrapAsSurface(kind) && record.kind === 'full_wrap'))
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
      const dismissed = ignored.get(mediaId);
      const reviewJobId = review.get(mediaId)?.id;
      const candidateId = candidate.get(mediaId)?.id;
      const job = generation.get(mediaId);
      const selectWarnings = (values: Warning[], scope: Scope) => values.filter(kind => !dismissed?.has(`${scope}:${kind}`));
      return {
        mediaId, title: media.title, year: media.year, mediaType: media.kind,
        seasonNumber: media.seasonNumber, edition: media.edition, primaryGenre: entry.primaryGenre,
        caseFormat: suggestedCase(media), basicArtwork: hasBasicArtwork(this.catalog, mediaId),
        availability: records.length ? 'ready' : candidateId ? 'pending_review' : 'missing',
        reviewStatus: reviewJobId || candidateId ? 'needs_review' : 'none',
        candidateId, reviewJobId, generationJobId: job?.id, generationStatus: job?.status,
        missing: missingUsable.filter(kind => kind !== 'season_packaging'),
        missingAuthentic: missingVerified.includes('full_wrap'),
        usable: selectWarnings(missingUsable, 'usable'),
        authentic: selectWarnings(missingVerified, 'authentic'),
        ignoredUsable: missingUsable.filter(kind => dismissed?.has(`usable:${kind}`)),
        ignoredAuthentic: missingVerified.filter(kind => dismissed?.has(`authentic:${kind}`))
      };
    });
  }

  query(params: URLSearchParams) {
    const rows = this.rows();
    // Keep the CE-4/5 array response for callers that omit query parameters.
    if (!params.size) return rows;
    const scope = params.get('scope') === 'authentic' ? 'authentic' : 'usable';
    const filter = params.get('kind');
    const q = (params.get('q') ?? '').trim().toLocaleLowerCase();
    const ignored = params.get('ignored') === '1';
    const field = ignored ? (scope === 'authentic' ? 'ignoredAuthentic' : 'ignoredUsable') : scope;
    const counts = Object.fromEntries(scopes.map(key => [key, Object.fromEntries(warnings.map(kind =>
      [kind, rows.filter(row => row[key].includes(kind)).length]))]));
    const filtered = rows.filter(row => {
      const searchable = [row.title, row.mediaId, row.year, row.edition, row.primaryGenre,
        row.seasonNumber === undefined ? '' : `season ${row.seasonNumber}`].join(' ').toLocaleLowerCase();
      return (!q || searchable.includes(q)) && (!filter || row[field].includes(filter as Warning))
        && row[field].length > 0
        && ['mediaType', 'caseFormat', 'availability', 'reviewStatus', 'generationStatus', 'primaryGenre'].every(key =>
          !params.get(key) || String(row[key as keyof typeof row]) === params.get(key));
    });
    const byTitle = (a: typeof rows[number], b: typeof rows[number]) =>
      a.title.localeCompare(b.title) || (a.seasonNumber ?? -1) - (b.seasonNumber ?? -1) || a.mediaId.localeCompare(b.mediaId);
    filtered.sort((a, b) => {
      if (params.get('sort') === 'missing') return b[field].length - a[field].length || byTitle(a, b);
      if (params.get('sort') === 'title_desc') return byTitle(b, a);
      if (params.get('sort') === 'year') return (b.year ?? 0) - (a.year ?? 0) || byTitle(a, b);
      return byTitle(a, b);
    });
    const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.get('pageSize')) || 25)));
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
    return { items: filtered.slice((page - 1) * pageSize, page * pageSize), total: filtered.length,
      catalogTotal: rows.length, page, pageSize, pages, counts };
  }
}
