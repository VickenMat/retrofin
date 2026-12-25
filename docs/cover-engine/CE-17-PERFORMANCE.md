# CE-17 performance and derivative report

## Identical-fixture comparison

The [reproducible benchmark](../../cover-engine/delivery-bench.ts) compares CE-16 and CE-17 with a 774-title synthetic catalog, 36 approved shelf titles, six waves of 24 concurrent items, and five generation jobs while five-surface cases continue opening. Both versions use the same fixture, grants, tier selection for the compatibility workload, and Eco configuration. Cold means first access to each title after restarting the service process. The operating-system page cache was not flushed. Timings include loopback HTTP, body consumption and the test driver's shared process.

| Measure | macOS CE-16 | macOS CE-17 | Linux Docker CE-16 | Linux Docker CE-17 |
| --- | ---: | ---: | ---: | ---: |
| Cold manifest p95 | 1.21 ms | 1.30 ms | 8.86 ms | 1.30 ms |
| Warm manifest p95 | 0.41 ms | 0.43 ms | 1.62 ms | 0.36 ms |
| Cold texture p95 | 1.37 ms | 1.90 ms | 13.28 ms | 2.51 ms |
| Warm texture p95 | 0.53 ms | 0.44 ms | 4.34 ms | 0.59 ms |
| Conditional request p95 | 0.40 ms | 0.35 ms | 2.24 ms | 0.41 ms |
| Concurrent shelf p95 | 16.51 ms | 15.49 ms | 33.53 ms | 19.07 ms |
| Complete case under generation p95 | 7.85 ms | 7.07 ms | 9.27 ms | 6.74 ms |
| Cache hits | 85.9% | 86.0% | 86.8% | 86.7% |
| Generation wall time | 5.12 s | 5.04 s | 5.75 s | 5.42 s |
| CPU time, generation plus case reads | 6.85 s | 6.17 s | 7.56 s | 6.34 s |
| Peak sampled RSS | 322.3 MiB | 322.6 MiB | 217.7 MiB | 217.6 MiB |
| Database growth | 172 KiB | 164 KiB | 112 KiB | 112 KiB |
| Original / derivative bytes per generated fixture title | 0.916 / 0.211 MiB | 0.919 / 0.212 MiB | 0.908 / 0.214 MiB | 0.911 / 0.216 MiB |
| Fixture restart | 4.14 ms | 4.23 ms | 8.94 ms | 2.32 ms |

Linux ran in an ARM64 Docker VM on the same workstation, limited to 1.5 CPUs and 768 MiB. These are local container measurements. Actual Intel NAS performance and production network latency remain unmeasured. Cold p95 was more variable than warm reads, especially the first Linux baseline run. macOS cold p95 was slightly higher in CE-17. The most consistent improvement in this pair was lower concurrent case latency and CPU time. In a reverse-order Linux repeat, cold textures measured 1.42 to 1.24 ms p95 (CE-16 to CE-17), shelf 19.29 to 20.91 ms, and open-case p95 during generation 44.01 to 15.84 ms. The larger, inconsistent tails and generation wall times are treated as host variability. CE-17 stayed below 350 MiB sampled RSS in both runs. Run with `node --experimental-strip-types cover-engine/delivery-bench.ts` and set `COVER_ENGINE_BENCH_CODE` to a CE-16 checkout for the baseline.

CE-17 avoids stream setup for small textures, keeps checked file-open and conditional handling, and reuses the prepared SQLite statement for live sync status. Larger objects continue to stream from disk. Existing content-addressed derivatives, atomic writes, duplicate-source reuse, one Eco worker, per-title active-job uniqueness, storage quotas and safe cleanup remain in use. A corrupt or truncated object cannot pass a validator just because the client presents a matching ETag.

## Payload and request overhead

Legacy shelf browsing made 288 signed requests for 144 item views in both versions. The direct compact shelf representation averaged **1,404 bytes**, compared with **2,635 bytes** for the full fixture manifest. Its two selected references totaled about **2.5 KiB** for this synthetic image, and the hover pair totaled about **3.9 KiB**. The full case profile kept all five references and reduced its projected texture payload from **28,654** to **26,508** bytes on this fixture. The complete-case p95 above uses the shared legacy workload, independent of the new profile's reduced transfer.

A batch of 24 authorized shelf items could save up to 23 manifest HTTP exchanges. It would still need 24 independent permission decisions and separate texture reads. The benchmark is loopback and cannot measure an actual frontend network bottleneck. A bulk route was deferred. Live Eta can use one lightweight manifest per selected case or shelf item, deduplicate by viewer and edition, and prefetch only the next visible shelf after its normal authorization check. Publication never triggers a catalog-wide artwork pass.

## File format decision

The same verified Dune back and printed disc were resized to the 640 tier on macOS. Eight Sharp/libvips encode and raw-decode samples per configuration included resize and source decode in encode time. JPEG and WebP used their quality-82 settings, PNG used default lossless color with level 6 compression, and AVIF used quality 50 and effort 4. Encoders are not calibrated to the same visual quality by these settings.

| Format | Back bytes | Back encode / decode median | Disc bytes | Disc encode / decode median | Preserves disc alpha |
| --- | ---: | ---: | ---: | ---: | --- |
| WebP | 30,226 | 43.95 / 4.79 ms | 46,106 | 47.58 / 5.23 ms | Yes |
| PNG | 422,669 | 27.08 / 3.58 ms | 522,602 | 20.16 / 4.21 ms | Yes |
| JPEG | 47,172 | 26.59 / 1.48 ms | 49,498 | 16.04 / 1.73 ms | No |
| AVIF | 17,408 | 400.53 / 8.87 ms | 26,043 | 678.04 / 12.23 ms | Yes |

WebP remains the delivery format for stored derivatives. In this sample it was smaller than JPEG and PNG and far cheaper to encode than AVIF, while retaining the disc hub and edge transparency. The approved originals remain untouched. Browser checks confirmed actual WebP decoding in Chrome, Firefox and WebKit. See [WebP format and compatibility](https://developers.google.com/speed/webp).

## Existing five-title pilot and Review

The pilot covered Spectre, Interstellar, The Godfather, The Dark Knight and Dune: Part Two. It requested only back and spine revisions, with cinematic and collector options. Paper inserts and printed discs were retained. The first group ran for 46.5 seconds from first start to last completion and produced 20 distinct candidates. A cache-reuse check of those same five titles took 6.1 seconds at 218.4 MiB sampled engine RSS. A source image that became available on retry changed one title's render inputs. The cache-reuse check therefore produced three additional distinct candidates. It did not queue more movies. Across the two groups the Jellyfin asset cache recorded 14 hits and 17 transfers totaling 1,072,450 bytes, and one failed request. This upstream-dependent run is separate from the controlled throughput comparison.

The latest five candidate sets occupy **28.49 MiB of originals** and **2.82 MiB of derivatives**, averaging **6.26 MiB per title**. That same mix would occupy about **4.73 GiB** at 774 titles. The estimate excludes older candidates and database allocations. The live cache-reuse check added 40 KiB of SQLite pages. Existing approvals, pins and previous candidates were preserved. Scheduled synchronization remained disabled.

Review now reports rendition dimensions, format, bytes and revision, and checks delivered files on request. Changing an individual candidate updates only its comparison and the assembled preview. Earlier designs defer their image request until opened. The private validation captures include 1440 px desktop, 2560 px ultrawide and 390 px mobile at normal zoom, with wrap comparison, approval cancellation, actual-size shelf spines and delivery diagnostics tested in Chrome, Firefox and WebKit.

All 64 tests, strict TypeScript checks, production build and the dependency audit passed. The separate Docker smoke test checked production token login, disabled local development unlock, persisted pinned artwork after restart, and validated signed profile delivery plus 304, expiry and cross-title behavior.
