# CE-4 watched local artwork

The Cover Engine can scan one or more user-configured, read-only import directories. It listens for filesystem events where supported and reconciles each enabled directory on a timer. Events are debounced; a scan checks file size and modification time twice before processing. SQLite persists roots, file signatures and import jobs. An unchanged second scan creates no job. Restarted validating, matching and processing jobs return to pending. Removed source files do not remove retained originals, derivatives or selections.

Start the localhost prototype with `npm run cover:serve`. Open the printed `/admin` URL and enter the ephemeral terminal token. The Import directories section accepts an absolute directory path and scan interval. The default is five minutes. The server only reads imports; it writes cached art under `COVER_ENGINE_DATA` (default `.cover-engine-data`). Use separate import and cache directories. The UI can trigger a manual rescan. Filesystem event support may be absent or limited on some NAS mounts; the scheduled scan remains authoritative.

## Layout and names

Simple layouts require no sidecar:

```text
imports/movies/The Copper Planet (2024)/wrap.png
imports/movies/The Copper Planet (2024)/disc.png
imports/television/Signal Stories (2020)/Season 01/wrap.png
imports/collections/Space Collection/wrap.png
```

The supported top-level groups are `movies`, `television` (or `tv`), and `collections`. `Season NN` identifies a season. Optional `[item-id]` after the title and year provides a stable catalog ID. Recognized basenames are `wrap`, `full_wrap`, `cover` (complete wrap); `front`, `poster`; `back`; `spine`; `disc`, `discart`; and `interior`, `inside`. The `WatchedArtwork` constructor accepts custom basename arrays. Extensions: JPEG, PNG, WebP, AVIF and TIFF. Unknown names fail visibly in the job queue. No filename is executed or served directly.

Title/year and season matching use the CE-3 matching scorer. Exact catalog item IDs in a sidecar or directory name can resolve identity. A title-only suggestion goes to review. The fixed development catalog currently contains fictional movies, series, a season, a collection, and `local-reference`. It is a fixture, not a production Jellyfin catalog. Image resolution and suggested case do not establish a physical release. Physical format, region and edition conflicts prevent automatic approval. Automatic approval is opt-in per import root and never replaces an existing selection, including pinned artwork.

## Optional `artwork.json`

Put a version 1 JSON object beside the images. Unknown top-level fields, invalid types, unsafe names and paths are rejected. Omitted fields are allowed. Example:

```json
{
  "version": 1,
  "title": "Signal Stories",
  "originalTitle": "Signal Stories",
  "year": 2020,
  "mediaType": "season",
  "jellyfinItemId": "fictional-signal-stories-s1",
  "imdbId": "tt0000000",
  "tmdbId": "123",
  "tvdbId": "456",
  "seasonNumber": 1,
  "upcEan": "000000000000",
  "physicalFormat": "bluray",
  "region": "A",
  "language": "en",
  "edition": "standard",
  "packageType": "keepcase",
  "artwork": { "full_wrap": "wrap.png", "disc": "disc.png" },
  "crop": { "backEnd": 970, "spineEnd": 1078 },
  "provenance": "My own scan of a locally owned case",
  "rightsNotes": "Private household display",
  "authenticity": "unverified_retail"
}
```

The supported artwork keys are `full_wrap`, `front`, `back`, `spine`, `disc`, `interior`. `mediaType` is `movie`, `series`, `season` or `collection`. `physicalFormat` is `dvd`, `bluray` or `uhd_bluray`. `authenticity` is `verified_retail`, `unverified_retail`, `community`, `user_supplied` or `generated`. A `verified_retail` declaration requires a provenance note; the software does not independently authenticate a retail scan. Provenance, rights notes and physical edition facts are stored separately from authenticity. Sidecar filenames must be basenames within the image directory. Crop coordinates use original-image x positions and are validated by the CE-3 pipeline.

## Jobs and review

Jobs move through pending, validating, matching, processing, needs review, completed, failed, cancelled, duplicate and superseded states. The default is one processing worker, three attempts and capped exponential retry. Jobs are keyed by root, source and file signature. A changed image creates another candidate revision. Equal image content for the same media item and artwork kind becomes a duplicate. A vanished or changed source can supersede pending work. A failed job can be retried or a pending one cancelled in the admin page. A candidate in review can be inspected, approved and optionally pinned. The imported original is retained even if the watched source disappears. Do not use the import folder as a scratch directory for files still being copied.

## Acquisition order and external providers

The intended resolution order is: pinned artwork, approved local full wraps, approved external full wraps, individual artwork providers, generated fallbacks, then existing Jellyfin poster presentation. CE-4 implements the local source only. The providers view labels My Movies, Disq, fanart.tv and TMDB as unconfigured; no endpoints, credentials or network fetches are enabled. Provider configuration needs authorization and image-use terms before adapters can be added. [The provider feasibility report](PROVIDER_FEASIBILITY_2026-12-23.md) records that My Movies raw-wrap availability and usage rights remain unresolved.

## NAS and future Jellyfin integration

Keep imports and cache on storage mounted only for the engine account. Prefer read-only mount permissions for imports. Give the cache write access and exclude both from Git and public static serving. On a NAS, start with one worker and a five-minute reconciliation interval; measure before increasing load. The prototype binds to loopback and uses a fixed fictional catalog plus ephemeral admin token. Integration Alpha continues to consume the same v1 manifest. Production Jellyfin integration must replace the fixture with authenticated, permission-filtered catalog records and authorize each image request for the current user. It must not connect to a live Jellyfin installation during CE-4.

CE-6 serializes reconciliation across event, timer and manual scan requests. Reads open regular files with no-follow on the final component, compare file identity before and after reading and cap bytes at the inspected size. Changed or disappeared inputs are reconciled on subsequent scans. Producers should write to a sibling staging file with an unrecognized extension and rename it when complete. For NAS mounts, keep a polling scan scheduled even when filesystem events appear reliable.
