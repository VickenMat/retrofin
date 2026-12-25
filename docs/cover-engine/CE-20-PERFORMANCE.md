# CE-20 validation, performance and storage

The live probes used the existing Movies-only Jellyfin account and the same 100 authorized titles in CE-19 and CE-20. Cover Engine was accessed over loopback. The timed reads exclude the separate upstream check of the viewer's catalog permissions. The controlled tests use fictional artwork, the same 774 metadata records, a restarted engine for first-access checks, 24 concurrent shelf titles and five generation jobs while repeatedly retrieving complete cases. Filesystem page caches were retained. Latencies are median / p95 / maximum in milliseconds unless stated otherwise.

## Live macOS catalog

| Operation | CE-19 | CE-20 | p95 goal |
| --- | ---: | ---: | ---: |
| Warm administrator Overview | 0.59 / 0.86 / 0.91 | 0.54 / 0.74 / 0.78 | <5 ms |
| Warm 12-title batch | 0.48 / 0.56 / 0.66 | 0.52 / 1.40 / 1.79 | |
| Warm 24-title batch | 0.55 / 0.62 / 0.86 | 0.54 / 0.74 / 0.91 | |
| Warm 48-title batch | 0.71 / 0.81 / 0.96 | 0.84 / 1.40 / 2.17 | |
| Warm 100-title batch | 1.11 / 1.19 / 1.19 | 1.23 / 1.73 / 1.81 | <5 ms |
| Warm Dune complete-case manifest | 0.28 / 0.43 / 0.48 | 0.29 / 0.48 / 0.61 | <10 ms |
| Warm Dune stored back texture | 0.57 / 0.83 / 0.90 | 0.55 / 0.72 / 1.28 | <20 ms |

The unchanged 100-title response used 12,443 bytes and the full response 23,722 bytes. Both versions used one request. All 774 Movies were available with scheduled sync disabled. Restoring the saved scope took approximately 5.6–5.8 seconds in the two CE-20 checks. The CE-20 process sampled at 111.2 MiB RSS after the live read sequence, above the 100 MiB idle goal. The CE-19 measurement was 61.6 MiB on its already-running process, with a different lifetime. Neither figure establishes steady-state allocator behavior after repeated large jobs.

## Controlled macOS comparison

This matched run used Node 24.8 on Apple Silicon. The process hosts the benchmark driver and the engine, and the engine restarts inside that process after seeding synthetic objects. Its pre-generation RSS therefore includes allocator memory retained from fixture seeding. It is useful as a workload high-water check and does not measure server-only idle RSS.

| Operation | CE-19 | CE-20 |
| --- | ---: | ---: |
| First manifest | 0.41 / 0.99 / 1.93 | 0.42 / 0.80 / 1.78 |
| First texture | 0.44 / 1.33 / 1.51 | 0.48 / 1.59 / 1.65 |
| Warm manifest | 0.27 / 0.50 / 0.62 | 0.25 / 0.37 / 0.75 |
| Warm texture | 0.45 / 1.25 / 1.30 | 0.42 / 1.35 / 1.76 |
| Warm Overview | 0.37 / 0.93 / 1.10 | 0.36 / 1.12 / 3.18 |
| Warm case manifest | 0.20 / 0.77 / 1.07 | 0.20 / 0.66 / 0.89 |
| Warm 100-title batch | 0.75 / 1.22 / 1.22 | 1.94 / 8.67 / 8.67 |
| 24-title shelf browsing | 11.66 / 28.66 / 31.01 | 7.51 / 15.32 / 18.08 |
| Complete cases during generation | 7.37 / 20.35 / 28.44 | 10.50 / 31.43 / 66.69 |

CE-19 → CE-20 generation wall time was 7.47 → 9.33 seconds and process CPU time was 8.41 → 9.11 seconds for generation and simultaneous case reads. Sampled peak RSS was 429.1 → 391.4 MiB. CE-20 exceeded the stress-workload memory and batch p95 goals in this run. Its event-loop delay peaked at 82.64 ms. An earlier matched development build run measured 389.8 → 310.6 MiB RSS and case p95 of 7.89 → 5.30 ms. The variation does not establish an improvement in complete-case tails or a stable peak below 350 MiB. The live five-title pilot is a separate workload.

## Controlled Linux Docker comparison

The Linux runs used ARM64 containers on the same Apple Silicon host with Node 24.24, 1.5 CPUs, 768 MiB and one Eco worker. The second pair reversed execution order. The related amd64 restore exercise verifies container operation under emulation. Neither test measures physical NAS performance.

| First matched run | CE-19 | CE-20 |
| --- | ---: | ---: |
| First manifest | 0.45 / 1.02 / 2.67 | 0.36 / 0.61 / 1.63 |
| First texture | 0.68 / 2.13 / 2.42 | 0.53 / 1.03 / 1.22 |
| Warm manifest | 0.27 / 0.94 / 3.65 | 0.22 / 0.28 / 0.82 |
| Warm texture | 0.74 / 2.68 / 3.43 | 0.53 / 0.71 / 1.27 |
| Warm Overview | 0.30 / 0.65 / 1.88 | 0.20 / 0.34 / 0.43 |
| Warm case manifest | 0.19 / 0.31 / 0.34 | 0.13 / 0.18 / 0.20 |
| Warm 100-title batch | 0.53 / 0.69 / 0.69 | 0.58 / 1.28 / 1.28 |
| 24-title shelf browsing | 14.32 / 30.23 / 31.01 | 6.41 / 15.28 / 16.81 |
| Complete cases during generation | 5.35 / 9.54 / 55.92 | 3.62 / 7.86 / 24.68 |

In reverse order, complete cases during generation measured 4.15 / 6.39 / 7.80 → 3.59 / 7.95 / 9.47 ms. Warm 100-title batches measured 0.54 / 2.23 / 2.23 → 0.55 / 0.80 / 0.80 ms. The final Linux candidate met the stated read p95 targets in both runs. Generation wall time was 6.23 → 5.31 and 5.52 → 5.11 seconds, with process CPU time of 7.54 → 6.28 and 6.42 → 6.06 seconds. On CE-20, Linux sampled generation peaks were **231.6 and 225.1 MiB** RSS. The measured pre-browse post-restart process retained 154–155 MiB after fixture seeding. This is a driver-plus-engine test. There was no cgroup OOM event.

Earlier CE-20 builds exhibited the inconsistent Linux tail reported in CE-19. In one pair with a 34.14 ms CE-20 case p95, cgroup throttling increased from 45.7 to 814.6 ms and the maximum event-loop delay increased from 31.0 to 47.7 ms. The final pair measured 28.3 → 119.6 ms CPU throttling, with an improvement in case p95. The reverse-order pair measured 22.2 → 24.4 ms throttle time and a small p95 regression. A separate candidate-only run at 2 CPUs measured case p95 9.30 ms, maximum 63.12 ms, and 29.8 ms of throttling. More CPU headroom did not remove all latency spikes. No process read spike or SQLite busy error was recorded in these mixed workloads. VM or host scheduling and the CPU cost of an encoder already running remain plausible contributors. The Eco worker keeps foreground checkpoints and every duplicate small texture shares one in-flight read. Conclusively isolating storage or host scheduling requires a longer test on the deployment hardware.

The latest Linux generated fixture occupied 4,921,926 original bytes and 1,208,146 derivative bytes, compared with 4,880,773 and 1,141,100 on CE-19. SQLite grew by 118,784 bytes, compared with 114,688 on CE-19. The shelf window and case data keep the same authenticated profile limits. The CE-20 ARM64 image is about 276.6 MB versus 293.4 MB for CE-19 as reported by Docker image inspection. The slim runtime copies Node from the dependency stage and installs only runtime libraries, certificates and fonts.

## Artwork storage projections

Live measurements provide three independent per-title inputs. The authorization catalog stores an average of 2,773 bytes of normalized JSON per title. Dune's current fully approved set uses 4,487,376 unique original bytes and 401,254 unique derivative bytes. The five CE-20 titles' two back/spine alternatives use about 3,499,670 original and 322,682 derivative bytes per title, counting reused objects once. The table projects those measured profiles over the given title counts. The artwork columns represent one approved Dune-sized set **and** two CE-20 back/spine draft alternatives on every title if both sets are retained. Ordinary Jellyfin posters remain in Project A's cache. The metadata column is the raw normalized catalog payload. SQLite indices, page overhead, WAL, other history, temporary objects and backups require additional room.

| Catalog titles | Metadata only (MiB) | Approved originals (GiB) | Approved derivatives (GiB) | Draft originals (GiB) | Draft derivatives (GiB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 774 | 2.05 | 3.23 | 0.29 | 2.52 | 0.23 |
| 2,000 | 5.29 | 8.36 | 0.75 | 6.52 | 0.60 |
| 10,000 | 26.45 | 41.79 | 3.74 | 32.59 | 3.01 |
| 30,000 | 79.35 | 125.38 | 11.21 | 97.78 | 9.02 |
| 100,000 | 264.50 | 417.92 | 37.37 | 325.93 | 30.05 |

These are projections. CE-20 generates no library-wide packaging. A poster-only title adds metadata to Cover Engine without a physical-art original or derivative. At the end of the pilot, the live SQLite main database was about 4.54 MiB. The private backup stores the database and artwork references, including selections, before the queue settings migration. A separate fictional full-volume archive exercised file and database restoration.

## Five-movie pilot

CE-19's reference run took 11.4 seconds with a 256.3 MiB peak and produced 20 distinct drafts. The final CE-20 wave took **10.7 seconds** with **225.6 MiB** sampled peak RSS and **84.5%** peak sampled process CPU. The 20 final back/spine outputs used 15 new objects and five identical existing renders. Those 15 additions accounted for 9,945,516 original bytes and 887,568 derivative bytes. The first CE-20 wave added 16 candidates, with 18,165,619 original bytes and 1,628,312 derivative bytes. Both waves were kept as review history. SQLite grew by 229,376 bytes across the waves. Differences in transfers and cache state affect wall time, so the fixture comparisons are the controlled timing evidence.

Only the five existing titles were queued for back and spine candidates. Previously approved selections, pins, reference originals and disc/insert choices were preserved. Artwork stays outside Git. The CE-20 gallery uses the same front in the assembled comparisons and includes CE-13 to CE-19 work when a historical candidate exists. It shows individual panels, the 30 × 200 CSS-pixel shelf slot, closed and open cases, and the locally supplied Spectre scan. The requested 127 Hours, L.A. Confidential and Avatar reference files were unavailable in the local workspace.

## Release checks

All 69 tests, both strict TypeScript projects, the production build and the npm dependency audit passed. Tests cover immutable trim and recrop invalidation, independent disc selections, incompatible verified-edition fallback, disabled-by-default bulk generation and protected cleanup. A fictional revocation fixture verifies that a previously warmed receipt and texture cease to be accessible. The live probe rejected cross-title and expired grants, including existing conditional validators. It verified the archived Live Kappa batch adapter and the approved byte-identical Dune back through Project A's bridge, without changing the Project A service or worktree. Chrome, Firefox and WebKit passed the Review and readiness checks in desktop, ultrawide and phone layouts.

The private pre-upgrade database comparison preserved each old artwork record, the default and edition approval rows, selection history and all 774 item-to-library mappings. Production-style Linux/amd64 Compose checks validated UID 1000, token administration, signed shelf delivery, volume backup, restart, fresh-volume restoration and database integrity. No real catalog or artwork was used in the container tests.
