import { basename } from 'node:path';
import { hasBasicArtwork, type CoverCatalog } from './catalog.ts';
import type { ArtworkStore } from './store.ts';
import type { ArtworkRecord } from './types.ts';

import { resolveSurface, surfaces, wrapSupplies, type Surface } from './artwork-policy.ts';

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
    const uniqueFiles = new Map<string, { bytes: number; original: boolean }>();
    const imported = new Set<string>();
    const reviews = new Set<string>();
    let importedArtwork = 0;
    for (const row of store.db.prepare(`SELECT a.record, s.artwork_id IS NULL AND r.artwork_id IS NULL AND NOT EXISTS
        (SELECT 1 FROM edition_selections e WHERE e.artwork_id=a.id) AND NOT EXISTS
        (SELECT 1 FROM artwork_history h WHERE h.artwork_id=a.id) AS candidate
      FROM artwork a LEFT JOIN selections s ON s.artwork_id=a.id LEFT JOIN artwork_rejected r ON r.artwork_id=a.id`).iterate()) {
      const record = JSON.parse(String(row.record)) as ArtworkRecord;
      if (!catalog.entries.has(record.mediaItemId)) continue;
      imported.add(record.mediaItemId);
      importedArtwork++;
      if (row.candidate) reviews.add(record.mediaItemId);
      for (const [variant, output] of Object.entries(record.derivatives)) {
        uniqueFiles.set(output.path, { bytes: output.bytes, original: variant === 'original' });
      }
    }
    let missingArtwork = 0;
    let complete = 0;
    for (const [id, entry] of catalog.entries) {
      counts[entry.metadata.identity.kind]++;
      const records = selected.get(id);
      const basic = hasBasicArtwork(catalog, id);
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
    for (const file of uniqueFiles.values()) {
      if (file.original) originalBytes += file.bytes;
      else derivativeBytes += file.bytes;
    }
    const catalogItems = catalog.entries.size;
    return { catalogItems, counts, coverage, importedArtwork, titlesWithArtwork: imported.size, missingArtwork,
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
    COALESCE(a.updated,0) AS updated, a.started, a.finished, COALESCE(a.priority,0) AS priority, a.progress, a.total, a.cancel_requested
  FROM jobs j JOIN generation_requests r ON r.job_id=j.id LEFT JOIN job_activity a ON a.id=j.id
  UNION ALL
  SELECT j.id,j.media_id,j.source,'import',
    CASE j.status WHEN 'pending' THEN 'queued' WHEN 'validating' THEN 'running' WHEN 'matching' THEN 'running'
      WHEN 'processing' THEN 'running' WHEN 'completed' THEN 'complete' WHEN 'duplicate' THEN 'complete' ELSE j.status END,
    j.attempts,j.error,j.updated_at,a.started,a.finished,COALESCE(a.priority,0),
    CASE j.status WHEN 'matching' THEN 1 WHEN 'processing' THEN 2 WHEN 'completed' THEN 3 WHEN 'needs_review' THEN 3 ELSE 0 END, 3, a.cancel_requested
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
