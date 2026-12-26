# CE-23 validation and performance

The baseline is CE-22 `e3785def8672bf16094126d908bc6e1c7d303e0a`. The development toolkit runs outside the optional Cover Engine web process. Port 3210 kept its existing service during the work. Project A and production Jellyfin were left in place.

## Packaging pilot

The six-title pilot used the existing authorized Movies account to get local inputs. It reused five saved posters and read 13 tagged images for the six selected titles, totaling 1,020,234 bytes. The actual renderer then ran offline. No authenticated viewer, browser or artwork service was involved in generating the review files.

| Movie | Proposed case | Preferred design for comparison | Review evidence |
| --- | --- | --- | --- |
| Spectre | DVD | Classic rental | Owner-supplied wrap remains a local comparison with unverified exact edition. |
| Interstellar | Blu-ray | Cinematic | Jellyfin imagery and original title logo, with generated packaging drafts. |
| The Godfather | DVD | Classic rental | Jellyfin imagery and original title logo, with generated packaging drafts. |
| The Dark Knight | Blu-ray | Collector | Jellyfin imagery and original title logo, with generated packaging drafts. |
| Dune: Part Two | UHD | Cinematic | Original local approvals remain intact and appear alongside the new drafts. |
| Arrival | Collector | Collector | Generic reflective disc and blank insert are compared with the personalized proposals. |

Each set contains 16 WebP textures, including the sleeves, a shelf-scale spine and desktop/compact variants across three printed discs and three booklets. No authentic printed disc was available in the named pilot sources. All six booklets use source-verified catalog credits and community scores. Five had a corresponding critic score, labeled as Jellyfin catalog data. Franchise facts were omitted where an authorized source did not establish them. The private gallery labels the generated textures as decorative, and the renderer never approves them.

The six-title offline run took **18.62 seconds** total, **16.23 seconds** of process CPU and **242.1 MiB** peak RSS on Apple Silicon macOS with one libvips worker. Individual projects took 2.40–3.75 seconds wall time. They wrote **4,484,050 bytes** of generated textures across six private directories. SQLite integrity passed and the live copies of catalog, artwork, selections, edition selections, approval history, generation requests and processing settings compared equal to the pre-work backup. All 774 titles, 211 artwork records and four approvals were present. Scheduled sync and bulk generation remained off.

## Static CSS and image cost

The final library contains 12 original generic materials. The pasteable stylesheet is **38,762 bytes raw** and **28,333 bytes gzip**. The compact WebP files occupy 33,854 bytes, and five individually supplied high-resolution files add 66,008 bytes. The combined compact WebP pixel bounds are approximately 1.61 MiB of RGBA if all 12 were decoded simultaneously. Actual per-browser caching, vector rasterization and compositor allocations depend on the rendered size and page. In the 352 × 352 compact disc, a single RGBA surface is 484 KiB. The 704 × 704 detail disc requires approximately 1.89 MiB at native resolution, before compositor overhead.

Format comparisons use matching compact dimensions, a common SVG master and independent encoded loads. The p95 columns measure decoded DOM image plus local canvas draw/readback on Chrome. CPU throttling is a desktop proxy, with no measured result on a physical TV. Use the numeric thresholds to choose the texture tier and keep optional high-detail images scoped to the opened case.

| Asset | Format | Encoded bytes | Chrome p95 ms | Chrome 4× throttle p95 ms |
| --- | --- | ---: | ---: | ---: |
| Optical disc | SVG | 5,273 | 3.8 | 12.6 |
| Optical disc | PNG | 136,578 | 2.6 | 9.3 |
| Optical disc | WebP | 11,052 | 2.3 | 12.3 |
| Molded tray | SVG | 2,128 | 4.6 | 13.3 |
| Molded tray | PNG | 42,657 | 1.2 | 6.5 |
| Molded tray | WebP | 3,616 | 2.2 | 5.6 |

SVG is used for the simple blank sheet and sheen. WebP keeps the visually complex disc and compact tray light while avoiding vector rasterization on repeated case rendering. Near-lossless WebP retains the plastic grain and brushed steel without shipping hundreds of inline vector marks. PNG provided fast decode in this sample and remains suitable for editing or transparency-sensitive interchange. A compact CSS-native gradient is also viable when only shading is needed.

Use `node --experimental-strip-types cover-engine/static-materials-bench.ts` for local source, encoding and first-decode comparison. The final static preview worked at desktop, 390 px mobile and 960 px compact widths in Chrome, Firefox and WebKit with no HTTP requests. The stock Jellyfin CSS proof confirmed native Disc and BoxRear URLs, explicit static spine/paper images, and an unmapped title with a Disc tag falling back as expected. See [the scope and ordinary-browser steps](CE-23-CSS-FEASIBILITY.md).

## Existing engine latency investigation

The public static theme incurs no Cover Engine runtime requests, including during disc or booklet preparation. The optional engine keeps the CE-22 processing policy and approved texture delivery code. The comparisons below are a separate mixed-load diagnostic with a fictional 774-title catalog, five generation jobs, one Eco worker and ongoing case requests. Linux runs were on Docker Desktop ARM64 with 1.5 CPUs and 768 MiB. No physical Intel NAS was measured.

| Measurement | macOS CE-22 | macOS CE-23 | Linux CE-22, two runs | Linux CE-23, two runs |
| --- | ---: | ---: | ---: | ---: |
| Case p95 during generation (ms) | 22.53 | 31.29 | 25.38–29.15 | 24.24–172.52 |
| Warm texture p95 (ms) | 3.95 | 0.86 | 5.82–12.19 | 12.47–24.95 |
| Warm 100-title p95 (ms) | 1.15 | 1.17 | 7.06–9.73 | 3.08–3.35 |
| Generation wall (s) | 6.00 | 6.27 | 6.68–8.76 | 6.81–17.41 |
| Process CPU during generation and reads (s) | 6.52 | 6.66 | 8.26–10.83 | 8.15–21.19 |
| Peak RSS, engine and driver (MiB) | 300.2 | 357.0 | 227.4–228.0 | 216.6–237.1 |

The first Linux CE-23 run returned 24.24 ms case p95, comparable to its CE-22 run at 25.38 ms. In reverse order, the CE-23 outlier recorded 67 quota-throttled intervals, 4.18 seconds of aggregate throttling, 18.04 ms event-loop delay p95 and 999.88 ms worst case completion. The other CE-23 run recorded seven throttled intervals and 0.11 seconds of throttling. Linux fixture file-write counters matched at 18,944, recorded zero reads in this warm-page-cache probe and reported no cgroup OOMs. Both versions produced the same total encoded output bytes on each platform. Manifest cache misses were 104 in each run, and mixed-load run lengths explain varying counts of hits.

The regression is sensitive to compute contention and quota on this host. These data do not isolate a code-level cause for the outlier. The CE-23 print layouts are separate from the exercised server generation path, and the production container excludes the offline entry points. Keep Eco and a separate local preparation batch to avoid contention with interactive reads. The 350 MiB benchmark reference was exceeded in one sampled Mac mixed-load run by the combined driver/engine. Standalone offline generation stayed below that level.

## Storage projections

The public package remains one constant asset set at any catalog size. The hypothetical private columns use the six-title mean for 16 WebP textures per title and for a single compact disc-and-booklet pair per title. They omit incoming artwork originals, database data, caches and backups. The CSS cost illustrates the approximate base64 size of manually including every pair, before selectors and CSS container overhead.

| Movies | Public CSS (raw) | Private 16-texture drafts (GiB) | One compact disc and booklet (GiB) | Inline compact pairs (MiB) |
| ---: | ---: | ---: | ---: | ---: |
| 774 | 38,762 B | 0.539 | 0.050 | 68.7 |
| 10,000 | 38,762 B | 6.960 | 0.650 | 887.3 |
| 100,000 | 38,762 B | 69.602 | 6.499 | 8,872.8 |

The measurements support one reusable material set, ordinary Jellyfin Primary art, a generic optical disc and blank paper for the public theme. Use per-movie packaging only for bounded offline review or literal mappings where the artwork is suitable for disclosure to the entire stylesheet audience.

## Verification

The full 74-test suite, strict TypeScript checks, the production build, deterministic asset rebuild check and npm audit passed. Audit returned zero vulnerabilities. Chrome, Firefox and WebKit verified the standalone assets and the fictional native Jellyfin proof. The production Docker image was rebuilt and checked for operation in a disposable smoke fixture. Private images, runtime state, proof CSS and screenshots stay excluded from Git.
