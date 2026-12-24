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
    if (params.get('view') === 'ids') return { ids: rows.map(row => row.id) };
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
  const prefix = `SELECT a.id, a.media_id, a.record, s.artwork_id IS NOT NULL AS selected, r.artwork_id IS NOT NULL AS rejected,
    EXISTS(SELECT 1 FROM artwork_history h WHERE h.artwork_id=a.id) AS previous
    FROM artwork a LEFT JOIN selections s ON s.artwork_id=a.id LEFT JOIN artwork_rejected r ON r.artwork_id=a.id`;
  const results = mediaId
    ? store.db.prepare(prefix + ' WHERE a.media_id=? ORDER BY a.rowid').iterate(mediaId)
    : store.db.prepare(prefix + ' ORDER BY a.rowid').iterate();
  const rows = [];
  for (const row of results) {
    if (params.get('status') === 'candidate' && (row.selected || row.rejected || row.previous)) continue;
    const item = catalog.identities[String(row.media_id)];
    if (!item || (q && !item.title.toLocaleLowerCase().includes(q))) continue;
    const record = JSON.parse(String(row.record)) as ArtworkRecord;
    const preview = ['front', 'back', 'spine', 'disc', 'interior'].map(kind => `${kind}_400`)
      .find(variant => Object.hasOwn(record.derivatives, variant));
    rows.push({ id: record.id, mediaId: item.itemId, title: item.title, kind: record.kind,
      provider: record.provider, authenticity: record.authenticity, width: record.width, height: record.height,
      pinned: record.pinned, rejected: Boolean(row.rejected), selected: Boolean(row.selected), preview: preview ? `/v1/artwork/${record.id}/file/${preview}` : undefined });
  }
  return params.has('page') ? slicePage(rows.reverse(), params, 24) : rows;
}
