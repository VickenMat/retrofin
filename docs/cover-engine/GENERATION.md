# CE-5 deterministic packaging generation

CE-5 creates virtual front, back, spine and optional disc surfaces from authorized local raster artwork and normalized metadata. It uses Sharp/libvips, fixed SVG layout templates and text escaping. It does not use generative AI, remote image services, production Jellyfin or any unverified physical artwork provider. Generated surfaces are marked `generated` in each artwork record and in the optional v1 manifest provenance fields. They are not presented as retail scans.

## Metadata and artwork contract

`generation-metadata.ts` defines `NormalizedMediaMetadata` and `MetadataCatalogAdapter`. Fields cover title and original title; year; synopsis and season synopsis; runtime; genres; cast, crew, director and studios; content rating; episode counts and titles; digital resolution, video codecs, HDR, audio tracks and subtitle languages; `posterHasTitle`; and optional identifiers for poster, logo, backdrops, season image, disc image and existing surfaces. The adapter returns raster bytes for requested artwork roles. The development server uses a fictional metadata catalog and approved local Cover Engine selections. A future Jellyfin adapter must filter catalog records and image access by authenticated user permissions, supply real metadata, and never assume a digital file's format is an actual physical release format.

SVG is generated only from fixed template markup. All untrusted text is XML-escaped, control characters are replaced, and input art passes the existing byte, pixel and decode limits. Incoming SVG images are rejected. Long text is bounded and truncated where a surface cannot fit it. Template font rendering can differ across operating systems; byte-for-byte determinism is verified within one environment.

## Surface precedence

Each surface is resolved independently. Selected pinned and approved artwork stays in place. An approved full wrap supplies front, back and spine unless a specific surface is selected. Generation fills only missing surfaces by default. An explicit regeneration creates a candidate without replacing a selected authentic or pinned surface. The user can inspect, confirm and pin that candidate in the admin page. A generated disc is always marked generated; for multiple-disc seasons, each numbered disc has a separate alternate, and disc 1 is the selected texture. The v1 manifest still supplies front, back, spine, disc and original texture URLs as before. New optional `surfaceProvenance` and `generation` fields describe each surface and the latest generation job; alternates add optional template and disc number.

## Templates and composition

| Template | Surface size | Use |
| --- | --- | --- |
| `classic_dvd` | 1200×1700, 150 px spine | DVD-proportioned movie case |
| `modern_bluray` | 1200×1530, 115 px spine | Blu-ray-proportioned visual case |
| `minimalist` | 1200×1620, 125 px spine | Restrained neutral layout |
| `television_season` | 1200×1700, 180 px spine | Season case and episode summary |
| `collectors_edition` | 1200×1700, 200 px spine | Wider collection case |

Poster and season artwork are contained without stretching. When `posterHasTitle` is true, the front avoids duplicating the title. An optional raster logo can replace generated title lettering. The spine uses rotated, size-bounded lettering. The back has a bounded synopsis, credits and selected episodes, plus a clearly labeled **digital library file** specification panel. It does not invent reviews, awards, certification marks, legal notices, barcodes or retail claims. Disc art uses a circular mask and transparent center hole. Template suggestion uses media kind and digital resolution only to select a visual layout, never to claim a verified physical edition. The current templates are restrained visual starting points, not print-ready legal packaging.

## Jobs, cache and operations

The admin page supports generate missing, per-surface regeneration, bulk generation, template choice, job inspection, comparison, confirmation and pinning. Generation runs through the existing persistent `JobQueue` at one worker by default. Interrupted jobs recover as retries after restart. The cache key hashes normalized metadata, template ID and version, surface kind, disc number and source image bytes. Sharp writes originals and WebP derivatives through the existing content-addressed, atomic store. Cached requests reuse artwork records. The development API accepts only fixture media IDs; normal frontend browsing does not generate anything.

Run `npm run cover:serve` and open the printed localhost `/admin` URL. To create fictional visual samples, run `node --experimental-strip-types cover-engine/generation-samples.ts`; output goes to ignored `references/ce5-samples/{template}/` with `front.png`, `back.png`, `spine.png`, `disc.png` and assembled `wrap.png`. Samples are fictional and must not be treated as retail artwork. For a reproducible synthetic performance run, use `node --experimental-strip-types cover-engine/generation-bench.ts`.

## Measurement and limits

On 2026-12-23, Darwin/Node 24.8.0 with Sharp cache disabled and concurrency 2, one synthetic 700×1050 flat-color poster produced: single front 107 ms, disc 77 ms, full case 836 ms; 20 items completed in 15,931 ms (75.3 items/minute). Repeating the same batch from cache took 27 ms. The output tree was 11,895,805 bytes for 84 generated records. Sample front and disc PNGs were 61,118 and 60,075 bytes. Baseline RSS was 105,807,872 bytes; sampled peak 280,510,464; RSS after batch 280,477,696 and after cache-hit batch 281,657,344. This short synthetic run does **not** establish steady-state memory use or photographic artwork throughput. Test on the target NAS before changing worker count. The renderer currently uses installed system fonts and is not a print production pipeline.

My Movies remains optional pending written access and image-use terms. CE-5 requires no external artwork provider to produce complete virtual case surfaces.
