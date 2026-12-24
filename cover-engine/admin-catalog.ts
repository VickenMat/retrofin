import type { CoverCatalog } from './catalog.ts';
import type { ArtworkStore } from './store.ts';
import type { ArtworkRecord } from './types.ts';

function slicePage<T>(entries: T[], params: URLSearchParams, fallback: number) {
  const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.get('pageSize')) || fallback)));
  const pages = Math.max(1, Math.ceil(entries.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
  return { total: entries.length, pages, page, items: entries.slice((page - 1) * pageSize, page * pageSize) };
}

export function catalogBrowser(catalog: CoverCatalog) {
  const project = () => {
    const rows = [...catalog.entries.values()].map(({ metadata, primaryGenre, seriesId }) => ({
      id: metadata.identity.itemId, title: metadata.identity.title, year: metadata.identity.year,
      mediaType: metadata.identity.kind, seasonNumber: metadata.identity.seasonNumber,
      edition: metadata.identity.edition, primaryGenre, seriesId
    }));
    const ordered = [...rows].sort((a, b) => a.title.localeCompare(b.title) ||
      (a.seasonNumber ?? -1) - (b.seasonNumber ?? -1) || a.id.localeCompare(b.id)).map(row => ({
      row, text: [row.title, row.id, row.year, row.edition, row.primaryGenre,
        row.seasonNumber === undefined ? '' : `season ${row.seasonNumber}`].join(' ').toLocaleLowerCase()
    }));
    return { rows, ordered };
  };
  let revision = catalog.revision;
  let projection = project();
  return (params: URLSearchParams) => {
    if (revision !== catalog.revision) {
      revision = catalog.revision;
      projection = project();
    }
    const { rows, ordered } = projection;
    if (!params.size) return rows;
    if (params.get('view') === 'ids') {
      const maximum = params.has('limit') ? Math.min(2000, Math.max(1, Number(params.get('limit')) || 1)) : rows.length;
      return { ids: rows.slice(0, maximum).map(row => row.id), total: rows.length };
    }
    const q = (params.get('q') ?? '').trim().toLocaleLowerCase();
    const type = params.get('mediaType');
    const id = params.get('id');
    const series = params.get('seriesId');
    const items = ordered.filter(({ row, text }) => (!q || text.includes(q)) && (!type || type === row.mediaType)
      && (!id || id === row.id) && (!series || series === row.seriesId)).map(({ row }) => row);
    return slicePage(items, params, 30);
  };
}

export function artworkLibrary(store: ArtworkStore, catalog: CoverCatalog, params: URLSearchParams) {
  const mediaId = params.get('mediaId');
  const q = (params.get('q') ?? '').trim().toLocaleLowerCase();
  const chosen = '(s.artwork_id IS NOT NULL OR EXISTS(SELECT 1 FROM edition_selections e WHERE e.artwork_id=a.id))';
  const previous = 'EXISTS(SELECT 1 FROM artwork_history h WHERE h.artwork_id=a.id)';
  const tables = 'FROM artwork a LEFT JOIN selections s ON s.artwork_id=a.id LEFT JOIN artwork_rejected r ON r.artwork_id=a.id';
  const bindings: string[] = [];
  const predicates = ['ce_visible(a.media_id)'];
  if (mediaId) { predicates.push('a.media_id=?'); bindings.push(mediaId); }
  if (q) { predicates.push("instr(lower(ce_title(a.media_id)),?)>0"); bindings.push(q); }
  if (params.get('status') === 'candidate') predicates.push(`NOT ${chosen}`, 'r.artwork_id IS NULL', `NOT ${previous}`);
  const filter = `${tables} WHERE ${predicates.join(' AND ')}`;
  const select = `SELECT a.media_id, a.record, ${chosen} AS selected, r.artwork_id IS NOT NULL AS rejected ${filter}`;
  const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.get('pageSize')) || 24)));
  const paged = params.has('page');
  const total = paged ? Number(store.db.prepare(`SELECT COUNT(*) AS n ${filter}`).get(...bindings)?.n ?? 0) : 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
  const records = paged
    ? store.db.prepare(`${select} ORDER BY a.rowid DESC LIMIT ? OFFSET ?`).all(...bindings, pageSize, (page - 1) * pageSize)
    : store.db.prepare(`${select} ORDER BY a.rowid`).all(...bindings);
  const items = records.map(row => {
    const item = catalog.identities[String(row.media_id)]!;
    const record = JSON.parse(String(row.record)) as ArtworkRecord;
    const preview = ['front', 'back', 'spine', 'disc', 'interior'].map(kind => `${kind}_400`)
      .find(variant => Object.hasOwn(record.derivatives, variant));
    return { id: record.id, mediaId: item.itemId, title: item.title, kind: record.kind,
      provider: record.provider, authenticity: record.authenticity, width: record.width, height: record.height,
      pinned: record.pinned, rejected: Boolean(row.rejected), selected: Boolean(row.selected), preview: preview ? `/v1/artwork/${record.id}/file/${preview}` : undefined };
  });
  return paged ? { items, total, pages, page } : items;
}
