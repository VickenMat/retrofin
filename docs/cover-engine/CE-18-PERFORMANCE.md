# CE-18 shelf delivery measurements

## Actual authorized Movies catalog

Tests used the saved non-admin Movies account. Each run enumerated Jellyfin's read-only inventory to confirm that all 774 benchmark item IDs were in scope before minting grants. That was a benchmark setup step, separate from a normal shelf request. A live poster transfer sample covered only one 24-title visible shelf. No library-wide preparation or packaging generation ran.

| Metric | CE-17 | CE-18 |
| --- | ---: | ---: |
| Whole-catalog signed manifest sweep, 774 requests at 8 in flight | 102 ms | 103 ms |
| First-manifest p95 | 2.32 ms | 2.34 ms |
| Repeat sweep wall time / p95 | 65 / 1.40 ms | 64 / 1.53 ms |
| Repeat manifest representation cache hits | 0 / 774 | 774 / 774 |
| Compact single manifest payload, 774 titles | 441,586 B | 441,586 B |
| Visible-window manifest payload, 24 single views | 14,161 B | 14,161 B |
| Visible-window payload, one batch | — | 5,938 B |
| Visible-window payload, unchanged batch | — | 3,019 B |
| Managed 400-edge spine, first request | 0.90 ms | 1.14 ms |
| Managed 400-edge spine, warm p95 | 0.30 ms | 0.46 ms |
| Visible shelf with 23 Jellyfin posters and one managed spine | 6.72 s | 2.18 s |
| Jellyfin poster p95 in that sample | 3.57 s | 1.61 s |
| Sampled engine peak RSS during shelf reads | 89.4 MiB | 104.2 MiB |

The real 774-title sweep sustained about 7,500 signed manifests per second. Enlarging the bounded JSON cache from 512 to 1,024 entries prevented a sequential scan from evicting its own working set. The fully retained 774-title payload occupied approximately 431 KiB. The larger hit rate did not materially change the end-to-end single-manifest sweep. At 24 visible titles the batch cut 23 HTTP requests and 58% of response bytes. Across 100-, 200- and 500-title page configurations, only the same 24 visible titles were requested. The batch medians were 0.58, 0.44 and 0.46 ms. The respective p95 values were 2.83, 0.70 and 0.69 ms over six samples per group. These are local engine results, without Project A's user authentication or browser rendering.

The local signing-and-verification probe took 11.3 ms for all 774 items. Jellyfin's scoped inventory check took 27.68 and 26.37 seconds in the two runs, and the account connection check took 1.65 and 3.37 seconds. A normal viewport must avoid catalog-wide checks of that kind. Live Theta's shelf layer currently gates non-focused managed requests on completion of ordinary posters and forwards item authorization separately. The fast Cover Engine timings and much slower upstream images establish separate costs. They do not determine the entire time spent entering Movies in Project A. The upstream shelf timing also varied between runs without a Jellyfin or Project A change. See the [cache contract and source trace](CE-18-SHELVES.md).

The managed spine transferred exactly 1,912 B per request, or 57,360 logical payload bytes across 30 reads. The filesystem page cache was left intact. No artwork decoding or encoding occurred on the managed delivery path. Peak sampled engine CPU over the visible-shelf runs was 20.2% and 18.8%. The operating system can satisfy the repeated reads from its page cache.

## Thumbnail ownership and storage projections

The 23 live Jellyfin posters at a 256-pixel longest edge totaled 250,480 bytes, averaging 10.63 KiB. Six of those already-authorized images were transiently reduced to 192-edge WebP in memory. The WebPs averaged 5.31 KiB. Encoding after receipt took 8.39 ms median (using the midpoint of the middle pair), with a 4.62–18.30 ms range. The probe left no duplicate persistent poster cache. These samples measure different resolutions and are not equal-quality encoder comparisons.

| Catalog size | One 256-edge gateway poster per title | One 192-edge WebP per title | One Dune-sized managed spine per title |
| ---: | ---: | ---: | ---: |
| 774 | 8.04 MiB | 4.01 MiB | 1.41 MiB |
| 10,000 | 103.86 MiB | 51.81 MiB | 18.23 MiB |
| 100,000 | 1,038.59 MiB | 518.07 MiB | 182.34 MiB |

These are one-variant extrapolations using the measured average and one measured spine. They exclude originals, cache metadata, extra tiers and filesystem overhead. Jellyfin owns its original posters. Project A should keep a single bounded, viewer-authorized derivative cache for those posters. Cover Engine should prepare only its approved local artwork, where it already owns the selection, original and derivative lifecycle. Keeping both poster caches would roughly double the cached bytes for the same variant and require two invalidation policies. Browse-time encoding also adds work precisely when the first shelf is visible.

## Live packaging pilot

The five authorized titles each received cinematic and collector back and spine drafts, producing 20 candidates in 41.3 seconds. The previous pilot took 46.5 seconds for its initial group. These live timings include upstream variation. Eco peaked at 244.9 MiB sampled RSS and 97.8% sampled CPU. The test fetched 15 bounded source images totaling 873,278 bytes and recorded one upstream failure. The existing suitable imagery remained usable. The latest five-title set used 28.37 MiB of originals and 2.83 MiB of derivatives. SQLite grew by 148 KiB during the pilot. The 774-title snapshot, four Dune approvals, previous candidates, printed inserts and discs remained intact. Scheduled sync was off.

## Controlled macOS and Linux Docker comparison

The [fictional benchmark](../../cover-engine/delivery-bench.ts) creates a fresh temporary database and a separate ephemeral listener for each run. Its seed data, credentials and artwork are synthetic. Both revisions use the same 774 metadata entries, 36 seeded shelf titles, 24 concurrent visible-title reads, and five review-only jobs with concurrent case reads. First-access timings follow a service restart. OS page caches were left intact. Linux was ARM64 Docker on an ARM64 Mac, with 1.5 CPUs and 768 MiB allowed. It was not a physical Intel NAS test.

| Metric | macOS CE-17 | macOS CE-18 | Linux CE-17 | Linux CE-18 |
| --- | ---: | ---: | ---: | ---: |
| Cold manifest p95 | 1.56 ms | 1.04 ms | 0.70 ms | 1.41 ms |
| Warm manifest p95 | 0.29 ms | 0.29 ms | 0.34 ms | 0.38 ms |
| Cold texture p95 | 0.99 ms | 0.49 ms | 1.23 ms | 1.44 ms |
| Warm texture p95 | 0.89 ms | 0.87 ms | 0.82 ms | 1.35 ms |
| Concurrent shelf p95 | 13.35 ms | 14.38 ms | 30.97 ms | 23.96 ms |
| Complete case under generation p95 | 6.34 ms | 6.29 ms | 16.22 ms | 33.49 ms |
| New 24-item batch p50 / p95 | — | 0.43 / 1.54 ms | — | 0.65 / 2.83 ms |
| Five-job generation wall time | 5.15 s | 5.09 s | 6.05 s | 8.55 s |
| CPU during generation and delivery | 6.25 s | 6.15 s | 7.27 s | 10.91 s |
| Peak sampled engine and driver RSS | 319.4 MiB | 336.7 MiB | 211.8 MiB | 219.3 MiB |
| Database growth after seeding | 164 KiB | 168 KiB | 112 KiB | 112 KiB |
| Fixture service restart | 5.39 ms | 5.52 ms | 4.40 ms | 5.10 ms |

The compatibility workload transferred the same 609,444 bytes on the shelf in all four runs. The synthetic batch payload was 18,705 bytes, or 2,673 with matching validators. First Linux filesystem counters showed 264,432 input operations for CE-17 and zero for CE-18, with 34,976 and 35,176 output operations. Both macOS counters were zero. These process counters include fixture setup and OS cache effects and do not measure physical NAS disk throughput.

The Linux mixed workload did not improve consistently. In reverse order, the shelf p95 was 43.08 ms for CE-17 and 81.98 ms for CE-18, and case p95 during generation was 40.29 and 47.02 ms. Linux generation took 13.20 and 14.33 seconds in that repeat, respectively. Both CE-18 runs stayed under 220 MiB RSS. These measurements show meaningful host and workload variability and a repeatable direction of regression for the Linux mixed-case test in this sample. They do not support a claim of faster general texture delivery. The measured CE-18 win is the visible-window reduction in request count and payload, with substantially more stable manifest-cache residency.

All 65 tests, strict TypeScript, production build and dependency audit passed. Isolated Linux Docker restart checks verified token-only administration, persisted pinned artwork and a signed batch with per-item validators. Scope revocation, expired grants and safe preparation cancellation and resume are covered by fixtures. Desktop and mobile readiness and review workflows were exercised in Chrome, Firefox and WebKit.
