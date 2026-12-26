import { basename } from 'node:path';
import { catalogProviderIds, hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import type { ArtworkStore } from './store.ts';
import type { ArtworkRecord } from './types.ts';

import { resolveSurface, surfaces, wrapSupplies, type Surface } from './artwork-policy.ts';
import { normalizeTitle, providerKeys } from './matching.ts';

export function movieArtworkAudit(store: ArtworkStore, catalog: CoverCatalog) {
  const movies = [...catalog.entries.values()].filter(entry => entry.metadata.identity.kind === 'movie');
  const movieIds = new Set(movies.map(entry => entry.metadata.identity.itemId));
  const providers = Object.fromEntries(providerKeys.map(key => [key, 0])) as Record<typeof providerKeys[number], number>;
  const seenIds = new Map<string, number>();
  const names = new Map<string, number>();
  let identified = 0, posters = 0, logos = 0, discImages = 0, multipleSources = 0, editionLabels = 0;
  const tally = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const entry of movies) {
    const { identity } = entry.metadata;
    const tags = entry.jellyfin?.imageTags;
    if (entry.artwork?.poster || tags?.Primary) posters++;
    if (tags?.Logo) logos++;
    if (tags?.Disc) discImages++;
    if ((identity.versionCount ?? entry.jellyfin?.versions?.length ?? 0) > 1) multipleSources++;
    if (identity.edition) editionLabels++;
    const ids = catalogProviderIds(entry);
    if (Object.keys(ids).length) identified++;
    for (const key of providerKeys) {
      const id = ids[key];
      if (!id) continue;
      providers[key]++;
      tally(seenIds, `${key}:${id}`);
    }
    for (const title of new Set([identity.title, identity.originalTitle].map(normalizeTitle).filter(Boolean))) {
      if (identity.year) tally(names, `${title}:${identity.year}`);
    }
  }
  const approved = new Map<string, ArtworkRecord[]>();
  for (const row of store.db.prepare('SELECT a.media_id,a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id').iterate()) {
    const id = String(row.media_id);
    if (!movieIds.has(id)) continue;
    const record = JSON.parse(String(row.record)) as ArtworkRecord;
    const list = approved.get(id);
    if (list) list.push(record);
    else approved.set(id, [record]);
  }
  const editionMappings = new Set<string>();
  for (const row of store.db.prepare('SELECT DISTINCT media_id,edition_id FROM edition_selections').iterate()) {
    if (movieIds.has(String(row.media_id))) editionMappings.add(`${row.media_id}:${row.edition_id}`);
  }
  const advertised = { jellyfinFront: posters, jellyfinLogo: logos, jellyfinDisc: discImages };
  const surfaceCoverage = Object.fromEntries(surfaces.map(kind => {
    let stored = 0, authentic = 0, generated = 0, usable = 0;
    for (const entry of movies) {
      const record = resolveSurface(approved.get(entry.metadata.identity.itemId) ?? [], kind);
      if (record) stored++;
      if (record?.authenticity === 'verified_retail') authentic++;
      if (record?.authenticity === 'generated') generated++;
      if (record || (kind === 'front' && (entry.artwork?.poster || entry.jellyfin?.imageTags?.Primary))) usable++;
    }
    return [kind, { stored, authentic, generated, missingUsable: movies.length - usable }];
  }));
  const approvedWraps = [...approved.values()].filter(rows => rows.some(row => row.kind === 'full_wrap' && row.authenticity === 'verified_retail')).length;
  return { movies: movies.length, providers, identified, advertised, multipleSources, editionLabels,
    duplicateProviderKeys: [...seenIds.values()].filter(count => count > 1).length,
    ambiguousTitleYearKeys: [...names.values()].filter(count => count > 1).length,
    approvedTitles: approved.size, approvedWraps, editionMappings: editionMappings.size, surfaceCoverage };
}

export function coverageReader(store: ArtworkStore, catalog: CoverCatalog) {
  let cached: { revision: string; data: ReturnType<typeof compute> } | undefined;
  function compute() {
    const counts = { movie: 0, series: 0, season: 0, collection: 0 };
    const coverage = Object.fromEntries(surfaces.map(kind => [kind, { usable: 0, authentic: 0, generated: 0, missing: 0 }])) as
      Record<Surface, { usable: number; authentic: number; generated: number; missing: number }>;
    const selected = new Map<string, ArtworkRecord[]>();
    for (const row of store.db.prepare('SELECT a.record FROM selections s JOIN artwork a ON a.id=s.artwork_id').iterate()) {
      const record = JSON.parse(String(row.record)) as ArtworkRecord;
      if (!catalog.entries.has(record.mediaItemId)) continue;
      if (!selected.has(record.mediaItemId)) selected.set(record.mediaItemId, []);
      selected.get(record.mediaItemId)!.push(record);
    }
    const categories = ['rejected', 'candidate', 'previous', 'approved'] as const;
    const uniqueFiles = new Map<string, { bytes: number; original: boolean; category: number }>();
    const imported = new Set<string>();
    const reviews = new Set<string>();
    const approvals = new Set<string>();
    let rejectedArtwork = 0;
    let importedArtwork = 0;
    for (const row of store.db.prepare(`SELECT a.record, CASE
        WHEN a.pinned OR EXISTS(SELECT 1 FROM selections s WHERE s.artwork_id=a.id) OR EXISTS
          (SELECT 1 FROM edition_selections e WHERE e.artwork_id=a.id) THEN 3
        WHEN EXISTS(SELECT 1 FROM artwork_history h WHERE h.artwork_id=a.id) THEN 2
        WHEN r.artwork_id IS NULL THEN 1 ELSE 0 END AS category
      FROM artwork a LEFT JOIN artwork_rejected r ON r.artwork_id=a.id`).iterate()) {
      const record = JSON.parse(String(row.record)) as ArtworkRecord;
      if (!catalog.entries.has(record.mediaItemId)) continue;
      imported.add(record.mediaItemId);
      importedArtwork++;
      const category = Number(row.category);
      if (category === 3 && store.isApproved(record.id)) approvals.add(record.mediaItemId);
      if (category === 1) reviews.add(record.mediaItemId);
      if (category === 0) rejectedArtwork++;
      for (const [variant, output] of Object.entries(record.derivatives)) {
        if ((uniqueFiles.get(output.path)?.category ?? -1) < category) {
          uniqueFiles.set(output.path, { bytes: output.bytes, original: variant === 'original', category });
        }
      }
    }
    let missingArtwork = 0;
    let complete = 0;
    let jellyfinPosters = 0;
    for (const [id, entry] of catalog.entries) {
      counts[entry.metadata.identity.kind]++;
      const records = selected.get(id);
      const basic = hasBasicArtwork(catalog, id);
      if (entry.jellyfin?.imageTags?.Primary) jellyfinPosters++;
      let usable = 0;
      let coreUsable = 0;
      for (const kind of surfaces) {
        if (records?.some(record => record.authenticity === 'verified_retail' &&
          (record.kind === kind || (wrapSupplies(kind) && record.kind === 'full_wrap')))) coverage[kind].authentic++;
        const chosen = records ? resolveSurface(records, kind) : undefined;
        if (chosen?.authenticity === 'generated') coverage[kind].generated++;
        if (chosen || (kind === 'front' && basic)) {
          coverage[kind].usable++;
          usable++;
          if (kind !== 'interior') coreUsable++;
        } else coverage[kind].missing++;
      }
      if (coreUsable === 4) complete++;
      if (!usable) missingArtwork++;
    }
    let originalBytes = 0;
    let derivativeBytes = 0;
    const storage = Object.fromEntries(categories.map(category => [category, { originalBytes: 0, derivativeBytes: 0 }])) as
      Record<typeof categories[number], { originalBytes: number; derivativeBytes: number }>;
    for (const file of uniqueFiles.values()) {
      if (file.original) originalBytes += file.bytes;
      else derivativeBytes += file.bytes;
      storage[categories[file.category]!][file.original ? 'originalBytes' : 'derivativeBytes'] += file.bytes;
    }
    const catalogItems = catalog.entries.size;
    return { catalogItems, counts, coverage, importedArtwork, titlesWithArtwork: imported.size, missingArtwork,
      jellyfinPosters, approvedTitles: approvals.size, rejectedArtwork, storage,
      needsReview: reviews.size, originalBytes, derivativeBytes, trackedCacheBytes: originalBytes + derivativeBytes,
      summary: { total: catalogItems, complete, maximumSurfaces: 4, completePercent: catalogItems ? Math.round(complete / catalogItems * 1000) / 10 : null,
        missing: { front: coverage.front.missing, back: coverage.back.missing, spine: coverage.spine.missing, disc: coverage.disc.missing } } };
  }
  return () => {
    const revision = `${catalog.revision}:${store.artworkRevision()}`;
    if (cached?.revision !== revision) cached = { revision, data: compute() };
    return cached.data;
  };
}

const jobs = `SELECT j.id, j.media_id, NULL AS source, 'generation' AS type, j.status, j.attempts, j.error,
    COALESCE(a.updated,0) AS updated, a.started, a.finished, COALESCE(a.priority,0) AS priority, a.progress, a.total, a.cancel_requested,
    CASE WHEN j.status='running' AND a.progress<a.total THEN json_extract(r.request,'$.kinds[' || a.progress || ']') END AS surface
  FROM jobs j JOIN generation_requests r ON r.job_id=j.id LEFT JOIN job_activity a ON a.id=j.id
  UNION ALL
  SELECT j.id,j.media_id,j.source,'import',
    CASE j.status WHEN 'pending' THEN 'queued' WHEN 'validating' THEN 'running' WHEN 'matching' THEN 'running'
      WHEN 'processing' THEN 'running' WHEN 'completed' THEN 'complete' WHEN 'duplicate' THEN 'complete' ELSE j.status END,
    j.attempts,j.error,j.updated_at,a.started,a.finished,COALESCE(a.priority,0),
    CASE j.status WHEN 'matching' THEN 1 WHEN 'processing' THEN 2 WHEN 'completed' THEN 3 WHEN 'needs_review' THEN 3 ELSE 0 END, 3, a.cancel_requested, NULL
  FROM import_jobs j LEFT JOIN job_activity a ON a.id=j.id`;

export function activityReader(store: ArtworkStore, catalog: CoverCatalog) {
  store.db.function('ce_visible', value => Number(value === null || catalog.entries.has(String(value))));
  store.db.function('ce_title', value => catalog.identities[String(value)]?.title.toLocaleLowerCase() ?? '');
  const stats = store.db.prepare(`SELECT status, COUNT(*) AS n FROM (${jobs}) WHERE ce_visible(media_id) GROUP BY status`);
  const durations = store.db.prepare(`SELECT a.finished-a.started AS elapsed FROM job_activity a
    JOIN jobs j ON j.id=a.id JOIN generation_requests r ON r.job_id=j.id
    WHERE j.status='complete' AND ce_visible(j.media_id) AND a.started IS NOT NULL AND a.finished>a.started
    ORDER BY a.updated DESC LIMIT 21`);
  const newest = store.db.prepare(`SELECT * FROM (${jobs}) WHERE ce_visible(media_id)
    AND (?='' OR status=?) AND (?='' OR instr(lower(ce_title(media_id) || ' ' || COALESCE(media_id,'') || ' ' || COALESCE(source,'') || ' ' || COALESCE(error,'')),?)>0)
    ORDER BY updated DESC, id DESC LIMIT ? OFFSET ?`);
  const activityRevision = store.db.prepare('SELECT revision FROM activity_revision WHERE id=1');
  let cached: { revision: string; data: Record<string, number> } | undefined;
  return {
    counts() {
      const revision = `${catalog.revision}:${activityRevision.get()?.revision}`;
      if (cached?.revision !== revision) {
        cached = { revision,
          data: Object.fromEntries(stats.all().map(row => [String(row.status), Number(row.n)])) };
      }
      return cached.data;
    },
    estimate() {
      const samples = durations.all().map(row => Number(row.elapsed)).sort((a, b) => a - b);
      return samples.length < 3 ? null : { medianMs: samples[Math.floor(samples.length / 2)], samples: samples.length };
    },
    list(params = new URLSearchParams()) {
      const limit = Math.min(100, Math.max(1, Math.trunc(Number(params.get('limit')) || 25)));
      const page = Math.min(10000, Math.max(1, Math.trunc(Number(params.get('page')) || 1)));
      const state = params.get('status') ?? '';
      const search = (params.get('q') ?? '').trim().slice(0, 160).toLowerCase();
      const rows = newest.all(state, state, search, search, limit + 1, (page - 1) * limit);
      return { page, hasNext: rows.length > limit, items: rows.slice(0, limit).map(({ source, ...row }) => ({
        ...row, title: catalog.identities[String(row.media_id)]?.title, filename: source === null ? null : basename(String(source)),
        durationMs: typeof row.started === 'number' ? Math.max(0, (typeof row.finished === 'number' ? row.finished : Date.now()) - row.started) : null
      })) };
    }
  };
}
