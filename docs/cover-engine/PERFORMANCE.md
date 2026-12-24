# Performance

The image pipeline uses Sharp/libvips and a maximum of four derivative sizes per part. Queue concurrency is bounded to 1–8 and should default to 1 on the UGREEN DXP4800 Plus until real NAS measurements justify more. SQLite and content hashes avoid repeated imports of unchanged art. The queue does no work during browsing.

The CE-3 local HTTP server serializes imports and crop corrections, sets Sharp concurrency to 2 and disables Sharp's operation cache. These are conservative development defaults, not measured NAS limits. Memory sampling uses 5 ms RSS polling; it may miss short peaks and includes the Node runtime and native allocator.

Run `npm run cover:demo` for a representative synthetic 3000×2000 wrap. It reports image processing duration, original bytes and RSS at the end of the operation. These are local process observations, not peak memory sampling or NAS benchmarks. Record platform and the actual numbers in the completion report. Tests use smaller deterministic images and should not be presented as throughput benchmarks.

On 2026-12-23, one run on the development machine (Node 24.8.0) processed the fictional 3000×2000 PNG in **682 ms**. The original was 166,115 bytes and process RSS after processing was **248,184,832 bytes**. The synthetic flat-color image compresses much better than photographic scans; these numbers do not predict real cover throughput.

CE-3 reference run (Node 24.8.0, default Sharp cache): the private 2048×1374 WebP was 713,754 bytes. Processing took **820 ms**; RSS went from **103.3 MB** baseline to a sampled peak/post value of **256.9 MB**. The 970×1374 back PNG was 3,262,412 bytes, 108×1374 spine PNG 344,322 bytes, and 970×1374 front PNG 3,036,289 bytes. At a 1280-pixel longest edge, their WebP sizes were 336,076, 32,250 and 238,778 bytes respectively. The original remains in ignored local storage.

Before reducing redundant image validation and extracting wrap panels sequentially, repeated fictional 3000×2000 patterned PNG runs produced:

| Setting | Baseline RSS | Eight sequential jobs, final RSS | Two more concurrent jobs, sampled peak/post RSS | Sequential duration | Duplicate import |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sharp default cache | 104.8 MB | 251.1 MB | 299.3 MB | 557–567 ms/job | 42 ms |
| Sharp cache disabled | 101.9 MB | 216.1 MB | 253.2 MB | 557–568 ms/job | 42 ms |

A separate **20 sequential job** run with cache disabled went from 105.5 MB baseline to 226.7 MB after job 20; the last two jobs had the same rounded RSS. Two concurrent jobs then raised sampled peak/post RSS to 252.1 MB. This short run suggests leveling after warm-up but does not prove the absence of a leak. Native allocator behavior and image content can change the result. The synthetic input was 397,877 bytes and is easier to compress than many real scans. Benchmark on the target NAS with real, permitted artwork before raising concurrency.

After that processing change, the same private 2048×1374 reference with Sharp cache disabled took **836 ms**, with **104.1 MB** baseline and **178.8 MB** sampled peak/post RSS. An eight-job patterned run with cache disabled went from **105.2 MB** baseline to **206.3 MB** after job eight; two concurrent jobs raised sampled peak/post RSS to **240.9 MB**. Sequential jobs took 520–531 ms each. These are separate-process observations, not a controlled statistical comparison. The HTTP server uses the optimized sequential extraction and processes only one image job at a time.

Future measurements: sample peak RSS throughout batch runs, derivative sizes, import throughput under 1/2/4 workers, SQLite hit rates, duplicates avoided and impact on concurrent Jellyfin transcoding. Add configurable cache limits and never evict pinned originals.

## CE-4 watched-import measurement

Run `node --experimental-strip-types cover-engine/watch-bench.ts` to reproduce a local synthetic check. On 2026-12-23, Darwin/Node 24.8.0, 1,000 non-image directories plus one flat-color 1600×1000 PNG (24,099 bytes), one-worker and 10 ms stabilization: initial scan plus processing **195 ms**; the image pipeline reported **139 ms**; unchanged incremental scan **25 ms** with zero new jobs; SQLite reopen **1 ms** with one job retained. Baseline RSS was **115,195,904 bytes**, sampled peak **141,852,672 bytes**, post **141,885,440 bytes**. Cache tree growth was **183,797 bytes**. The first job entered review. These are one-run development-machine observations, not NAS targets or photographic-art throughput. A concurrent processing benchmark was not recorded; keep the default at one worker until NAS measurements justify more.

## CE-6 sustained generation

Darwin with Node 24.8.0, Sharp cache disabled, two libvips threads per image and 60 synthetic catalog items per run. A single case was generated before the batch. Each batch ran in three waves of 20 with mixed movie, series, season and collection metadata and a flat-color poster. A repeat with the same inputs tested cache reuse. Reproduce with `node --experimental-strip-types cover-engine/generation-bench.ts 60 1` (or `60 2`).

| Generation workers | 60-item batch | Cache repeat | Baseline RSS | Sampled peak RSS | RSS after each wave | RSS after repeat | Cache tree |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| 1 | 54.77 s (65.7 items/min) | 67 ms | 108.6 MB | 262.1 MB | 194.1 → 254.6 → 239.7 MB | 243.8 MB | 28.2 MB |
| 2 | 26.92 s (133.7 items/min) | 52 ms | 108.4 MB | 358.2 MB | 306.6 → 282.0 → 288.7 MB | 292.2 MB | 28.5 MB |

One-worker timings were 116 ms for a front, 65 ms for a disc and 817 ms for a full case including storage. Both runs produced 252 records. The third wave finished below the earlier maximum in each run. RSS stayed above baseline after the cache repeat. These runs are too short to establish long-term stabilization. Test larger photographic inputs, import overlap and sustained Linux container workloads on the target NAS before increasing concurrency.

The watched-import benchmark on the same development machine scanned 1,000 directories and processed one fixture in 231 ms. The unchanged scan took 59 ms and created zero jobs. Reopening SQLite took 1 ms and retained the job. Tests also cover interrupted import and generation state, overlapping scans, changes during stabilization, symlinks and a staged rename.

## CE-7 catalog and generation

Run `node --experimental-strip-types cover-engine/catalog-bench.ts` to build a synthetic administrative catalog with 30,000 titles (movies, series, seasons and collections), a 5.39 MB JSON snapshot and 3,000 artwork metadata records. On Darwin and Node 24.8.0, snapshot parsing and validation took 53 ms. The first paged Wanted response took 77.8 ms. Across seven samples, the median was 19.5 ms for an unfiltered page and 23.1 ms for an authentic season search. The same fixture on the CE-6 commit gave medians of 422.5 ms and 422.0 ms. The page response sizes matched at 12.2 KB and 13.2 KB. Process RSS after the catalog runs was 315 MB for CE-7 and 533 MB for CE-6. These are separate-process, fixture-only results. The CE-7 inventory is recalculated after database writes.

A native 60-item CE-7 generation run with one worker took 50.0 seconds, with a 98 ms cache repeat. Sampled peak RSS was 284.5 MB, and RSS after the batch was 255.9 MB. The previous CE-6 one-worker run took 54.8 seconds and peaked at 262.1 MB. The separate runs do not isolate a performance change in the image pipeline. They exclude simultaneous real-library queries, NAS storage and container limits.

## CE-8 Jellyfin catalog

Run `node --experimental-strip-types cover-engine/jellyfin-bench.ts 1000 10000 30000 100000` with loopback binding available. Measurements below used separate Darwin/Node 24.8 processes per size. The process hosted both the isolated Jellyfin fixture and Cover Engine. Each library includes additional episode records. Incremental runs modify 1% of titles. Unchanged runs still enumerate the allowed inventory to detect removals. Disk includes SQLite, WAL and SHM while the store was open.

| Titles | Initial | Incremental | Unchanged | Sampled peak RSS | Disk | Dashboard cold / warm median |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 103 ms | 53 ms | 31 ms | 161 MB | 1.3 MB | 6 / 1 ms |
| 10,000 | 308 ms | 309 ms | 158 ms | 270 MB | 19.6 MB | 18 / 3 ms |
| 30,000 | 1.01 s | 939 ms | 794 ms | 420 MB | 58.0 MB | 59 / 8 ms |
| 100,000 | 3.02 s | 7.76 s | 5.93 s | 676 MB | 192.8 MB | 163 / 44 ms |

At 100,000 titles, 1,000 item details were read in 20 batches during the changed run, versus zero detail batches on the unchanged run. All runs downloaded zero artwork images. The large initial sync received full rows in inventory pages; incremental runs also stage a lightweight inventory, compare SQLite revisions and fetch changed detail batches. The 100,000-title result limits assumptions about speed gains from deltas. Fixtures and Cover Engine shared memory in these runs, and they exclude real network latency, actual Jellyfin database scans, Docker limits and concurrent image jobs. Check the NAS memory and disk budget with real workloads before scheduling large libraries.

## CE-9

Measurements used Node 24.8.0 on Darwin arm64. Each catalog size started in a separate process with Cover Engine and a fictional Jellyfin fixture. The fixture includes one extra episode per season, so the largest run enumerated 120,000 records to publish 100,000 titles. The incremental test changes 1% of titles. Figures are elapsed milliseconds. Warm requests are medians from six samples.

| Titles | CE-8 Overview cold / warm | CE-9 Overview cold / warm | CE-8 Jellyfin cold / warm | CE-9 Jellyfin cold / warm | CE-9 full / incremental / unchanged sync |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 1.0 / 0.4 | 2.1 / 0.4 | 2.7 / 0.5 | 1.2 / 0.3 | 33 / 22 / 15 |
| 10,000 | 2.6 / 1.0 | 7.5 / 0.4 | 15.6 / 1.7 | 0.3 / 0.2 | 568 / 250 / 161 |
| 30,000 | 11.3 / 2.0 | 12.0 / 0.4 | 45.9 / 3.4 | 0.3 / 0.2 | 817 / 748 / 427 |
| 100,000 | 12.9 / 8.1 | 35.5 / 0.4 | 126.9 / 21.0 | 0.2 / 0.2 | 2,198 / 6,781 / 4,812 |

CE-9 calculates more metrics on the first Overview request. The Jellyfin timings follow the Overview request, so CE-9 reuses the coverage snapshot. The 100,000-title CE-8 full, incremental and unchanged syncs took 2,268, 6,545 and 4,674 ms respectively. Three additional unchanged CE-9 syncs at that size took 4,874, 4,680 and 5,227 ms, each with zero detail and image requests. The combined fixture and service sampled 738 MB peak RSS for CE-9 and 862 MB for CE-8. CE-9 still exceeds the NAS memory budget for this combined large-catalog scenario. The 100,000-title CE-9 data directory held 197 MB during testing, including SQLite journals. The 10,000-title sample showed higher synchronization latency than CE-8. These are single measurements per configuration.

The processing run used 80 distinct fictional titles in four batches of 20, generating up to five surfaces per title. Default to Eco. Peak RSS is periodically sampled and excludes other processes. Idle CPU is measured over three seconds with no user work, and stabilized RSS is sampled three seconds after the repeated batch.

| Profile | Workers | 80 titles | Sampled peak RSS | Idle RSS | Idle CPU | RSS after settling | Repeat of 20 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Eco | 1 | 87.6 s | 284 MB | 128 MB | 0.4% | 121 MB | 32 ms |
| Balanced | 2 | 110.7 s | 343 MB | 100 MB | 0.6% | 288 MB | 43 ms |

Eco wave-end RSS was 234, 217, 260 and 186 MB. Balanced ended the waves at 198, 161, 301 and 283 MB. Balanced had higher sampled peak and final RSS and slower total time in this run, with its last two waves faster than Eco's. This comparison included local development workload variation. CE-6's 60-item run used different artwork inputs, four surface types and standalone generation, so its 54.8 s / 262 MB and 26.9 s / 358 MB results provide context only. The large-catalog and initial processing measurements preceded the final derivative quota accounting. They do not establish resource use on Linux, Btrfs or Intel, or performance alongside Jellyfin playback.

Reproduce catalog runs with `COVER_ENGINE_BENCH_REPEATS=3 node --experimental-strip-types cover-engine/jellyfin-bench.ts 100000` and choose the other sizes in separate processes. Reproduce processing with `node --experimental-strip-types cover-engine/processing-bench.ts eco 80` and `balanced 80`. Run one benchmark at a time for hardware comparisons.

SQLite query plans used `artwork_by_title_kind` for item artwork, the compound selection key plus artwork primary key for a selected surface, and `import_jobs_state` for watched claims. Generation uses `jobs_due` to filter eligible work and a temporary sort for priority, with a bounded active queue. On a coverage cache miss, the engine scans the selected artwork and catalog once. A warm response reads the existing aggregate.

### Final runtime check

A separate run on the build with storage quota accounting used 60 titles, up to five surfaces each, three waves of 20. Eco completed in 65.8 s with 355 MB sampled peak RSS and 133 MB idle RSS. Wave-end RSS reached 308, 330 and 354 MB, settling at 355 MB after three seconds without image work. Balanced completed in 30.1 s with 419 MB peak RSS and 124 MB idle RSS. Its waves ended at 338, 385 and 396 MB, settling at 321 MB. Both repeated the first 20 requests in 25 ms using cached outputs. Measured idle CPU was 0.9% in Eco and 1.0% in Balanced.

The final Eco sample exceeded the 350 MB processing target by 5 MB and had higher retained memory than the earlier 80-title run. Balanced exceeded the processing target by 69 MB. The samples bracket variability from native memory and other local workloads. They do not demonstrate stable memory on the NAS. Run a representative Linux test with a separate fixture, actual authorized scan sizes, and concurrent Jellyfin playback before deploying continuously.

## CE-10

Measurements used Darwin arm64 and Node 24.8.0. The benchmark ran Cover Engine and its fictional Jellyfin server in the same process, with a separate process per catalog size. The real-sized sample contains 774 movies, 193 series, 965 synthetic seasons, 106 collections and 9,942 episodes. The 30,000- and 100,000-title samples use a synthetic movie/series/season/collection mix. Only explicitly modified movie-side fixtures fetched new details. No upstream images were requested during synchronization or browsing.

| Titles / inventory records | Full / incremental / unchanged sync | Overview cold / warm median | Library cold / warm median | Idle RSS / CPU | Combined peak RSS | SQLite and journals |
| --- | --- | --- | --- | --- | --- | --- |
| 2,038 / 11,980 | 202 / 138 / 108 ms | 2.4 / 0.4 ms | 16.5 / 0.4 ms | 147 MB / 2.1% | 229 MB | 10.0 MB |
| 30,000 / 36,000 | 1,331 / 1,679 / 1,713 ms | 9.5 / 0.4 ms | 77.0 / 0.4 ms | 172 MB / 2.2% | 460 MB | 50.7 MB |
| 100,000 / 120,000 | 6,954 / 7,195 / 6,086 ms | 27.7 / 0.4 ms | 178.2 / 0.4 ms | 254 MB / 2.0% | 854 MB | 166.9 MB |

The final run repeated each unchanged sync once, at 125, 1,388 and 5,686 ms. Incremental sync fetched 7, 180 and 600 details. The maximum sampled queue endpoint latency during synchronization was 5.1, 55.5 and 165.0 ms by catalog size. The 100,000-title run sampled up to 376 ms of event-loop delay during the full sync despite yielding during publication. Warm administrative reads hit the cached projection. The event-loop sample includes the in-process fixture; it does not isolate Cover Engine's share.

The earlier parallel verification run peaked at 683 MB for the same 100,000-title fixture, with a 20.1-second initial sync and queue latency up to 508 ms. In the CE-9 sample, the 100,000-title catalog used 197.3 MB including SQLite journals, peaked at 738 MB RSS, and took 2.2 seconds for the initial sync. CE-10 stores fewer empty metadata fields, skips unused reconciliation writes, and held the final 100,000-title database and journals to 166.9 MB in both CE-10 runs. The measurements do not establish a large-catalog RSS or synchronization improvement. Full catalog reconciliation and cold Library projection remain the largest work in those runs.

### Eco artwork processing

A 60-title test ran in three waves of 20, with up to five generated surfaces per title and the default one-worker profile. CE-10 processes wrap segments sequentially, avoids a separate full-image stats pass before import, collects dimensions from the output encoder and uses bounded derivatives as local generation inputs. Decoder limits and strict malformed-image handling remain in place, and originals are stored after derivative processing succeeds. [Sharp input metadata and statistics](https://sharp.pixelplumbing.com/api-input/), [Sharp resize options](https://sharp.pixelplumbing.com/api-resize/).

| Run | 60-title elapsed time | Peak RSS | Idle RSS / CPU | RSS after settling | Cached repeat of 20 |
| --- | --- | --- | --- | --- | --- |
| CE-9 final Eco sample | 65.8 s | 355 MB | 133 MB / 0.9% | 355 MB | 25 ms |
| CE-10 Eco sample | 86.3 s | 343 MB | 127 MB / 0.9% | 238 MB | 58 ms |

CE-10 wave times were 13.0, 34.6 and 38.8 seconds, with differing local workload during the sample. CE-10 was below the 350 MB target in this run and took longer than the earlier CE-9 sample. Renderer changes and local workload variation prevent attributing the difference to a single change. These figures are not NAS measurements. Capture Linux container memory, including libvips behavior with authorized scans and active Jellyfin playback, before raising concurrency or enabling frequent synchronization.

Run `COVER_ENGINE_BENCH_REPEATS=1 node --experimental-strip-types cover-engine/jellyfin-bench.ts realistic` for the real-sized fixture. Substitute `30000` or `100000` in separate processes for the larger cases. Run `node --experimental-strip-types cover-engine/processing-bench.ts eco 60` for the image workload.

## CE-11

Catalog runs used a Darwin arm64 host and Node 24.8.0. The engine and the fictional Jellyfin server ran in different processes, with per-process RSS and CPU sampling. The driver requested queue status during each sync. The realistic fixture publishes 2,038 titles from 11,980 records, including 9,942 episodes. Its initial test includes the authorized Movies, Shows and Collections libraries, with restricted items and Live TV outside the physical catalog.

| Published titles / inventory | Full / incremental / unchanged | Engine idle RSS / CPU | Peak engine RSS | Peak fixture RSS | Warm Overview median | SQLite and journals |
| --- | --- | --- | --- | --- | --- | --- |
| 2,038 / 11,980 | 269 / 159 / 158 ms | 152 MB / 1.7% | 193 MB | 143 MB | 0.58 ms | 9.9 MB |
| 30,000 / 36,000 | 1,327 / 1,713 / 1,538 ms | 149 MB / 1.4% | 323 MB | 184 MB | 0.50 ms | 48.7 MB |
| 100,000 / 120,000 | 7,384 / 6,840 / 6,098 ms | 142 MB / 0.8% | 581 MB | 298 MB | 0.55 ms | 160.0 MB |

Idle values are sampled before the first sync. RSS is in decimal MB. Queue request p95 during full, incremental and unchanged sync was 16.2 / 0.8 / 0.8 ms at the realistic size, 98.4 / 29.0 / 34.0 ms at 30,000, and 12.7 / 14.2 / 22.0 ms at 100,000. The relatively small number of queue samples in the shortest runs limits the precision of those percentiles. The 100,000-title engine still exceeds the image-processing memory budget during catalog reconciliation. CE-10's catalog benchmark combined the engine and fixture in one process, so its RSS is not directly comparable with the separated readings.

### Eco image workload

The historical CE-9 and CE-10 runs took 65.8 and 86.3 seconds, respectively. A CPU-profiled rerun measured CE-10 at 41.7 seconds and 323 MB sampled RSS. The original 86.3-second result did not reproduce in this rerun. The Node main-thread profile was mostly idle while asynchronous native work was outstanding. System user CPU was 40.6 seconds. Among JavaScript hotspots, cache writes spent about 0.30 seconds in the SQLite/filesystem handoff itself. That does not include time awaiting native decode, encoding or disk operations.

The all-source raw pyramid ran in 36.8 seconds and reached 389 MB RSS. A two-thread libuv trial measured 36.5 seconds and 361 MB RSS. Both exceeded the target. CE-11 retains direct derivatives for sources up to four million pixels, uses a bounded pyramid for larger scans, and uses lossless PNG with lower compression effort in generation. Artwork dimensions, alpha and immutable originals are tested. Parallel Sharp workers remain disabled in Eco. These changes reduce repeated large-image decoding and avoid a raw raster lifetime for ordinary generated sources. [Sharp image construction](https://sharp.pixelplumbing.com/api-constructor/), [Sharp resize behavior](https://sharp.pixelplumbing.com/api-resize/).

A separate back-to-back repeat without the CPU profiler measured CE-10 at 59.2 seconds and 329 MB RSS, and CE-11 at 39.8 seconds and 331 MB RSS. The CE-11 repeat was below the 350 MB target. Both runs used one Eco worker and the same 60 synthetic titles. The change in the CE-10 baseline between runs is large enough that elapsed speedup should be treated as a range rather than a universal improvement.

The first final-path profile ran in 40.2 seconds, compared with 41.7 seconds for CE-10 in the same profiling configuration. It peaked at 353 MB RSS, about 3 MB over the 350 MB target, and repeated 20 cached items in 22 ms. Earlier isolated concurrent testing of the experimental pyramid processed 60 items in 39.3 seconds and 358 MB, with admin p95 of 3.4 ms and a combined manifest and texture p95 of 4.3 ms over 373 requests each. Its cache repeat completed in 30 ms. A job interrupted by terminating the isolated fixture engine finished within 995 ms of starting its replacement. This concurrent sample preceded the final hybrid image path. The final hybrid processed 60 titles in 41.9 seconds with concurrent requests and peaked at 376 MB RSS. Idle RSS and CPU were 129 MB and 0.5%. Admin p95 was 2.9 ms across 401 requests. A granted manifest plus texture request had p95 of 3.7 ms across 401 pairs. The cache repeat took 26 ms, and the interrupted job recovered in 973 ms. The standalone 331 MB result did not extend to this concurrent workload.

Run the separated benchmark with `node --experimental-strip-types cover-engine/isolated-bench.ts realistic`, `30000`, `100000`, or `processing 60`. Use `node --experimental-strip-types cover-engine/processing-bench.ts eco 60` for the historical comparable workload. The Linux/amd64 Docker smoke test ran under emulation. No measurements here establish performance on the Intel NAS or during its production Jellyfin playback.
