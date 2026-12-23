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
