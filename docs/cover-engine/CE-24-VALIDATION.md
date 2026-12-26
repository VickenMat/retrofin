# CE-24 static asset and performance audit

The baseline is CE-23 `484fd7f632f9d1c584a63a30902e4828555a2af8`. The [CE-24 distribution](../../assets/physical-media/v2/README.md) contains 27 material designs, five hand poses with full, front and rear layers, and individually selectable high-resolution images. The hand follows the owner's written style brief with an original vector drawing. The existing production engine code stayed unchanged.

## Asset budget

| CSS file | Raw bytes | Gzip bytes | Purpose |
| --- | ---: | ---: | --- |
| `compact.css` | 44,325 | 29,643 | 14 default generic texture tokens |
| `variants.css` | 82,301 | 49,154 | Optional generic surfaces and alternative disc and booklet designs |
| `hand-inline.css` | 20,036 | 3,882 | All five complete poses, opt-in |
| `urls.css` | 2,433 | 526 | Relative references to individual files, including split layers |

The entire static distribution is approximately 662 KB including preview examples, documentation and both compact and detail encodings. An installation using only the inline defaults has a fixed 44,325-byte addition, independent of catalog size. The 14 compact binary dimensions would use 2,304,760 bytes of unpacked RGBA if every texture were decoded at those reference dimensions at the same time. All 27 would use 5,743,040 bytes. Browsers may size vector rasters differently and retain composited layers, so these figures are estimates from pixel bounds rather than measured browser memory. Only the current opened case needs the larger textures.

One complete local build of all derivatives took 2.75 s wall, 2.50 s CPU and 182.2 MiB peak process RSS on Apple Silicon. The builder uses one native image worker. The deterministic rebuild check compared the generated vectors, textures and manifests byte for byte on this machine. Run `npm run cover:release-assets` and `npm run cover:release-assets -- --check` to reproduce it.

## Image format measurements

The comparison pairs assets at matched compact pixel dimensions. Node/libvips decodes were measured separately from browser decode and canvas paint/readback. The browser column shows p95 of 14 repeated loads in Chrome at standard speed and with 4× CPU throttling. This is a synthetic browser slowdown, with no physical TV measurement. Use `node --experimental-strip-types cover-engine/release-assets-bench.ts` to repeat the encoding and Node decode test.

| Asset | Format | Encoded bytes | Decoded RGBA bytes | Node p95 ms | Chrome p95 ms | Chrome 4× p95 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Silver disc | SVG | 4,009 | 495,616 | 6.31 | 8.4 | 12.1 |
| Silver disc | PNG | 96,856 | 495,616 | 1.45 | 1.7 | 7.9 |
| Silver disc | **WebP** | **11,006** | 495,616 | 2.41 | 2.2 | 10.0 |
| Translucent blue shell | **SVG** | **1,618** | 352,000 | 5.53 | 2.0 | 7.9 |
| Translucent blue shell | PNG | 39,099 | 352,000 | 0.86 | 3.4 | 6.2 |
| Translucent blue shell | WebP | 15,584 | 352,000 | 2.85 | 4.1 | 7.6 |
| Closed hand | **SVG** | **2,918** | 329,760 | 1.64 | 2.6 | 6.1 |
| Closed hand | PNG | 16,954 | 329,760 | 0.63 | 1.2 | 5.8 |
| Closed hand | WebP | 8,710 | 329,760 | 1.65 | 1.9 | 5.0 |

Use WebP for the closely ruled optical disc and molded tray, and SVG for the hand, transparent shell, paper linework and molded hardware with simple geometry. The compact disc WebP delivered similar Chrome decode performance to PNG with about one ninth of the transfer bytes. Firefox and WebKit also decoded both successfully. Avoid embedding all optional encodings together. The full-quality optical disc is 704 pixels square, about 1.89 MiB of unpacked RGBA, and can be confined to a selected case.

## Browser and asset review

Chrome, Firefox and WebKit tested the standalone examples at 1440 px, 393 px and 960 px widths. The static pages made no HTTP requests. The hand test verified rear/cover/front stacking, transparent pointer behavior and inert reduced-motion rendering. Alpha checks confirmed all poses fit within the shared canvas and each disc has a clear bore and a translucent hub ring.

The same engines tested native posters, a native logo, same-element background inheritance with the scoped override, generic static materials, and literal Disc/BoxRear artwork in an ordinary signed-in Jellyfin 12.1 test instance. A separate unmapped movie kept its generic disc despite having a native label. An anonymous context returned HTTP 200 for the fixture branding stylesheet and disc URL, so these native URLs and global CSS are unsuitable for assumptions of per-viewer privacy. See [the CSS-only feasibility report](CE-24-CSS-FEASIBILITY.md).

The hand is a new interpretation of the written brief. The split foreground has meaningful depth at the contact edge. A single-image pose cannot hide just the fingers behind arbitrary art. Transparent film, metallic shading and the grip are flat textures with CSS layering, so bevel height and fit depend on the consuming case geometry. Older and non-Web Jellyfin clients and physical TV rendering remain unmeasured.

## Existing engine audit

The running loopback administration process on port 3210 was left on its existing CE-22 revision. Across 11 one-second samples while the queue was idle, RSS was 31.27–36.42 MiB and sampled process CPU was 0–0.5%. SQLite was 5,009,408 bytes. Existing records referenced 199,722,670 unique original bytes and 19,368,394 derivative bytes. All 774 movie entries and 211 artwork records matched the protected pre-work backup, as did the four approvals, pins, history, generation requests and processing settings. Scheduled synchronization and bulk generation remained off. No movie packaging job ran against that catalog.

For a separate controlled workload, the existing Eco benchmark runs the driver and engine in one process and seeds a fictional 774-title library. It then serves manifests and stored textures while a single worker completes five generation jobs. Warm filesystem caches mean the reported reads do not capture physical disk latency. Linux measurements use ARM64 Docker Desktop, 768 MiB memory, and changing CPU quotas with reverse-order trials. They do not represent a physical NAS.

| Measurement | macOS, one Eco worker | Linux 1.5 CPU, two runs | Linux 3 CPU, two runs |
| --- | ---: | ---: | ---: |
| Case p95 during generation (ms) | 20.44 | 7.26–48.99 | 8.93–14.43 |
| Warm manifest p95 (ms) | 0.29 | 0.32–1.21 | 0.37–2.78 |
| Warm texture p95 (ms) | 0.55 | 0.64–2.36 | 0.72–13.15 |
| Warm 100-title batch p95 (ms) | 0.98 | 1.72–4.63 | 1.79–4.84 |
| Generation wall (s) | 5.49 | 4.51–7.66 | 4.56–5.10 |
| CPU time during generation and reads (s) | 6.13 | 5.26–9.60 | 5.37–6.26 |
| Post-seed idle RSS (MiB) | 238.91 | 172.8–174.0 | 176.4–184.1 |
| Peak RSS, driver and engine (MiB) | 270.61 | 207.7–219.3 | 211.6–216.8 |
| Manifest cache hit rate | 86.0% | 85.2–87.8% | 85.2–85.8% |
| CPU throttle time during generation/read window (ms) | unavailable | 33.0–303.5 | 0 |

The 1.5-CPU run with 48.99 ms case p95 recorded 12 throttled periods, 303.5 ms of throttle time, 8.92 ms event-loop delay p95 and a 143.14 ms maximum case request. The other 1.5-CPU run recorded 33.0 ms of throttle time and a 7.26 ms case p95. At 3 CPUs neither run was quota-throttled. One of those controls still saw higher warm texture latency than the constrained samples. Mixed-load scheduling and other host variation remain measurable. Linux process counters recorded zero file reads and 32,504–32,568 reported file-write counter units in the warm probe, with no out-of-memory events. This points to CPU contention as one contributor and supplies no evidence that physical storage caused the tail. Keep Eco and run development asset builds separately from any interactive artwork sessions. The public stylesheet avoids this engine path entirely.

## Release verification

All 76 tests passed, including the hand registration and disc transparency checks. Strict TypeScript, production build, dependency audit, deterministic asset build, browser checks and a disposable Docker smoke verified the published code paths. The generic assets have per-item CC0 provenance. Private art, proof screenshots, credentials and the protected backup remain outside Git.
