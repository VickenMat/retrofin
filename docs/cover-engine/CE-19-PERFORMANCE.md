# CE-19 performance and packaging validation

## Live catalog on macOS

The comparison used the same 100 titles from the 774-title Movies catalog, confirmed through the saved read-only Jellyfin account. The warm measurements cover loopback HTTP request and response time. Each row reports median / p95 / maximum in milliseconds, with existing HTTP connections and the full window completed. CE-18 splits requests at 24 items and runs at most four concurrently. CE-19 uses the same item grants and one request for each measured window. Catalog data, grants and artwork are excluded from this report.

| Authorized titles | HTTP requests CE-18 → CE-19 | CE-18 warm (ms) | CE-19 warm (ms) | CE-19 conditional (ms) | CE-19 ready / unchanged body (bytes) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 12 | 1 → 1 | 0.89 / 1.72 / 1.78 | 0.61 / 0.78 / 1.02 | 0.48 / 0.58 / 0.61 | 3,130 / 1,531 |
| 24 | 1 → 1 | 0.64 / 0.83 / 1.03 | 0.52 / 0.71 / 0.75 | 0.53 / 0.58 / 1.00 | 5,938 / 3,019 |
| 48 | 2 → 1 | 0.95 / 1.22 / 1.26 | 0.74 / 0.89 / 1.97 | 0.72 / 0.76 / 0.78 | 11,554 / 5,995 |
| 100 | 5 → 1 | 1.61 / 2.30 / 2.50 | 1.05 / 1.20 / 1.28 | 1.05 / 1.20 / 1.26 | 23,722 / 12,443 |

At 100 titles, the CE-18 warm and conditional response bodies were 23,894 and 12,615 bytes across five requests. CE-19's first window of that size completed in 2.04 ms after smaller windows warmed part of the cache. Four concurrent 100-title requests returned in 1.60 / 1.79 / 1.87 ms. Warm server-side median / p95 / maximum at that size was 0.29 / 0.32 / 0.32 ms for validation and grants, 0.04 / 0.04 / 0.05 ms for the SQLite revision lookup and catalog epoch, and 0.06 / 0.08 / 0.09 ms for cache lookup, receipt assembly and serialization. A standalone 100-grant verification pass took 0.27 ms median. The run recorded 11,124 hits and 100 misses, with 81,080 bytes resident across 100 cached receipts and their v1 bodies. “Hit” means a reused server projection. Each item is still authorized, including for conditional responses. Establishing the authorized sample via Jellyfin took 6.08 s outside these measurements.

## Controlled macOS benchmark

The same fictional fixture, operations and benchmark driver were used for CE-18 and CE-19 on Apple Silicon macOS (Node 24.8). The driver starts an isolated engine, restarts against its own database before cold measurements, uses already stored texture derivatives, browses 24 shelf titles concurrently, and browses complete cases during Eco generation. Cold here means a new process. The filesystem page cache is warmable and was not flushed. CPU time is process time for the contention phase, including both browsing and generation. RSS is a sampled process peak.

| Operation | CE-18 median / p95 / max (ms) | CE-19 median / p95 / max (ms) |
| --- | ---: | ---: |
| First manifest lookups | 0.38 / 0.49 / 1.59 | 0.38 / 1.05 / 1.75 |
| First texture lookups | 0.43 / 0.95 / 1.34 | 0.42 / 0.64 / 1.04 |
| Warm manifests | 0.25 / 0.34 / 0.97 | 0.23 / 0.92 / 1.02 |
| Warm textures | 0.42 / 1.14 / 1.68 | 0.40 / 1.13 / 1.49 |
| Conditional manifest and texture checks | 0.29 / 0.73 / 2.01 | 0.27 / 0.39 / 1.85 |
| Concurrent shelf | 9.00 / 17.74 / 19.24 | 8.43 / 15.52 / 16.29 |
| Complete cases during generation | 4.17 / 7.45 / 9.89 | 4.41 / 6.16 / 9.59 |
| Warm 100-title window | 1.91 / 6.35 / 6.35 | 0.73 / 0.93 / 0.93 |
| Conditional 100-title window | 1.13 / 2.95 / 2.95 | 0.86 / 1.22 / 1.22 |
| 100-title window with new connection per request | 1.33 / 1.50 / 1.50 | 0.76 / 2.98 / 2.98 |

In this run, generation took 5.13 → 5.21 s, CPU time was 6.22 → 6.38 s, sampled peak RSS was 321.2 → 328.0 MiB, and event-loop delay p95 / maximum was 5.92 / 7.47 → 5.99 / 8.69 ms. Synthetic generated originals occupied 4,840,746 → 4,924,177 bytes and their derivatives 1,110,164 → 1,119,764 bytes. SQLite grew 172,032 → 176,128 bytes. The macOS process I/O counters read zero in both phases. They do not measure shared page-cache or storage-device contention. Run-to-run variance is relevant for sub-millisecond lookups and reconnect tails.

The fixture's shelf, hover and case surfaces totaled 2,536, 3,970 and 26,508 encoded bytes per representative case respectively in both versions. The compact shelf and hover manifest each used 1,404 bytes. The case manifest with corrected wrap geometry was 2,720 bytes, up 73 bytes. The full-size originals remain available to administrators and never have to be decoded to answer shelf requests. See [the delivery contract](CE-19-DELIVERY.md) for the recommended tiers and cache ownership.

## Linux Docker contention

Both revisions used the same fixture and probe inside ARM64 Linux containers on the Apple Silicon host (Node 24.24, 1.5 CPUs and 768 MiB per container). The second pair reversed the execution order. CE-18 previously measured a 33.49 and 47.02 ms case p95 in its two Linux runs. Those results motivated the contention investigation. The contemporaneous CE-18 runs below are the control for CE-19. These measurements cover Docker Desktop's Linux VM. Physical Intel NAS performance remains unmeasured. [CE-18 performance report](CE-18-PERFORMANCE.md)

| First run | CE-18 median / p95 / max (ms) | CE-19 median / p95 / max (ms) |
| --- | ---: | ---: |
| First manifest lookups | 0.38 / 1.08 / 1.67 | 0.40 / 1.29 / 1.88 |
| First texture lookups | 0.55 / 0.65 / 1.00 | 0.58 / 1.17 / 1.54 |
| Warm manifests | 0.19 / 0.27 / 0.29 | 0.21 / 0.33 / 0.45 |
| Warm textures | 0.51 / 0.80 / 1.37 | 0.52 / 0.77 / 1.63 |
| Conditional manifest and texture checks | 0.32 / 0.45 / 0.97 | 0.35 / 0.46 / 1.27 |
| Concurrent shelf | 9.43 / 24.90 / 25.54 | 9.48 / 23.18 / 26.44 |
| Complete cases during generation | 4.47 / 10.09 / 41.93 | 5.40 / 15.59 / 96.47 |
| 12-title warm batch | 0.28 / 1.85 / 1.85 | 0.24 / 0.36 / 0.36 |
| 24-title warm batch | 0.36 / 0.47 / 0.47 | 0.27 / 0.37 / 0.37 |
| 48-title warm window | 0.67 / 0.98 / 0.98 | 0.40 / 0.65 / 0.65 |
| 100-title warm window | 1.51 / 1.64 / 1.64 | 0.59 / 2.13 / 2.13 |
| 100-title conditional window | 1.01 / 1.12 / 1.12 | 0.68 / 2.55 / 2.55 |
| 100-title window with new connection per request | 1.18 / 2.64 / 2.64 | 0.67 / 1.01 / 1.01 |

In reverse order, complete cases during generation measured 4.22 / 8.50 / 17.77 → 4.33 / 6.96 / 12.01 ms. The warm 100-title window went from 1.55 / 6.60 / 6.60 to 0.58 / 1.20 / 1.20 ms. The concurrent shelf was 11.07 / 19.47 / 20.19 → 10.43 / 83.93 / 85.09 ms in that run. Shelf samples finish before generation starts. Linux tails varied enough that these data do not establish a uniform improvement over CE-18. The 100-title median improved in both runs, with one HTTP request and 42,121-byte ready and 11,033-byte conditional bodies. CE-18 used five requests and 42,293 / 11,205 bytes for the equivalent fixture window. The first CE-19 run had 698 hits and 99 misses in the compatibility profile workload, following 668 and 99 on CE-18. The cache counter snapshot precedes the separate batch probes.

| Contention phase | CE-18 first | CE-19 first | CE-18 repeat | CE-19 repeat |
| --- | ---: | ---: | ---: | ---: |
| Generation (s) | 5.88 | 6.50 | 5.54 | 5.60 |
| Process CPU time (s) | 7.09 | 7.94 | 6.47 | 6.64 |
| Engine RSS peak (MiB) | 215.2 | 215.1 | 199.9 | 217.1 |
| Cgroup throttle periods | 2 | 6 | 0 | 1 |
| Cgroup throttle time (ms) | 5.42 | 96.94 | 0.00 | 0.61 |
| Event-loop delay p95 / max (ms) | 6.34 / 31.72 | 6.59 / 75.04 | 6.28 / 26.41 | 6.23 / 14.07 |
| Reported process file inputs / outputs | 6,664 / 21,664 | 0 / 21,808 | 0 / 21,664 | 0 / 21,808 |

The slowest case tail coincided with more CPU quota throttling and higher event-loop delay. The repeat had little quota throttling during generation and a much smaller case tail. There were no cgroup OOM events. CE-19's first 100-item SQLite revision pass took 0.07 ms. No SQLite busy errors surfaced, and the process I/O counters do not show a read spike on the run with the highest case latency. These measurements support CPU and scheduling contention as contributors. They do not isolate VM host scheduling, SQLite lock duration or physical disk wait. Eco keeps one generation worker and one libvips thread per image. The added checkpoints let foreground traffic run before the next render or derivative encode. They cannot preempt an active encode or guarantee a latency ceiling under a saturated quota.

A diagnostic pair at 2 CPUs kept the 768 MiB cap and Eco configuration. Neither run recorded quota throttling. Complete cases during generation measured 4.27 / 6.68 / 18.62 ms on CE-18 and 4.65 / 8.18 / 15.22 ms on CE-19. CE-19 generation took 5.66 s at 215.6 MiB RSS. Extra quota headroom removed the largest observed generation stalls in this diagnostic pair, while CE-19's case p95 still exceeded CE-18's. The deployment defaults remain one Eco worker and a 1.5-CPU container limit.

On Linux the fixture generated 4,793,808 → 4,880,773 original bytes and 1,134,062 → 1,141,100 derivative bytes. SQLite grew by 114,688 bytes for each milestone. The synthetic shelf sent 609,444 bytes in both versions. The largest measured CE-19 RSS across Linux and macOS was 328.0 MiB.

## Live Iota verification

The committed Live Iota bridge served the approved Dune case for the default and explicit disc release selections. At its 640-pixel case tier, the bridge's back texture matched the engine and stored derivative byte for byte. Chrome, Firefox and WebKit decoded that texture and opened the current/proposed comparison at desktop and phone widths. The in-progress Iota shelf adapter also consumed the existing shelf receipt from an isolated working-source copy. The engine's live Dune shelf returned a 1,051-byte manifest and a 1,912-byte spine. The full case returned a 2,385-byte manifest and 195,834 bytes of packaging. Jellyfin supplies the front through the viewer gateway. The stored Dune back is 30,226 bytes at 452 × 640 and 77,650 bytes at 904 × 1280.

Live checks rejected anonymous, expired and cross-title requests, including requests with existing validators. The regression suite removed a warmed title from a fictional delegated catalog and verified the existing grant and validator could no longer retrieve the item or its file. The test required no Jellyfin permission changes. Revision checks, retry of interrupted catalog processing, and protection for pinned records remain covered by the automated suite.

All 66 automated tests, both strict TypeScript projects, the production build and the dependency audit passed. Isolated production-style Docker Compose checks required the administrator token, rejected local automatic access and expired grants, and preserved a pinned fictional front and its shelf validator after restart. The container used a disposable data volume and no Jellyfin connection.

## Five-movie pilot

The existing five titles received 20 draft back and spine alternatives across the cinematic and collector compositions. CE-19 rebalanced the cinematic image, genuine title marks, legible synopsis, compact verified credits and retail-style footer. The spines keep the title mark dominant at shelf size. Existing paper insert and disc drafts were reused. No claims about special features, press, barcodes or edition specifications were added. The local Spectre reference guided the composition and wrap boundaries. The other mentioned reference images were unavailable in this workspace.

The pilot took 11.4 s across five Eco jobs at a sampled peak of 256.3 MiB RSS and a peak sampled CPU of 92.4%. Admin review p95 was 2.1 ms after completion. It added 19,157,583 bytes of original proposals and 1,658,200 bytes of derivatives, and SQLite grew by 147,456 bytes. For comparison, CE-18's 20 back and spine proposals accounted for 18,430,308 original bytes and 1,617,844 derivative bytes. The recorded CE-18 pilot wall time included different upstream transfer conditions. The controlled fixture above provides the direct timing comparison.

All four Dune approvals and the pre-existing selection rows were preserved. The local comparison gallery is stored in the ignored `references/ce19/` directory. It includes assembled wraps, open-case views, a 30 × 200 CSS pixel shelf comparison and the administrator-supplied Spectre wrap. All five proposals remain available in Review.
