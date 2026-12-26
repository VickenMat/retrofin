# CE-21 catalog coverage, pilot and performance

The private Movies library was assessed from the already authorized local catalog and current default selections. Jellyfin image tags indicate that the server advertises an image. They do not establish content, resolution or exact edition. External provider coverage was unverified for individual library titles and was excluded from these counts.

| Local assessment | Movies or groups |
| --- | ---: |
| Authorized movies | 774 |
| With a supported provider identifier | 768 |
| IMDb | 768 |
| TMDB | 752 |
| TVDB or Wikidata | 0 |
| Jellyfin Primary advertised | 769 |
| Jellyfin Logo advertised | 740 |
| Jellyfin Disc advertised | 0 |
| Titles with approved packaging selections | 1 |
| Verified authentic full wraps approved | 0 |
| Duplicate provider identifier keys | 2 |
| Colliding normalized title-and-year keys, including alternate titles | 1 |
| Items with multiple advertised media sources | 0 |
| Declared physical edition labels or approved edition-specific mappings | 0 |

The duplicate-key rows measure collisions in specific indexes. Two provider keys can refer to the same pair of films. The snapshot cannot rule out unseen release variants. Of the 774 titles, five lack a usable front (0 local approved front overrides). For each of spine, rear, disc and insert, one reconstructed surface is approved and 773 lack a usable approved surface. Zero verified authentic surfaces were selected. The guide uses the real catalog counts and does not infer remote providers' coverage.

## Five-title pilot

| Title | Front | Wrap evidence | Packaging retained | Optional CSS |
| --- | --- | --- | --- | --- |
| Spectre | Jellyfin Primary | Supplied scan, exact retail edition unverified | Existing rear, spine, disc and insert drafts | Base theme fallback |
| Interstellar | Jellyfin Primary | No verified wrap in local scoped records | Existing rear, spine, disc and insert drafts | Base theme fallback |
| The Godfather | Jellyfin Primary | No verified wrap in local scoped records | Existing rear, spine, disc and insert drafts | Base theme fallback |
| The Dark Knight | Jellyfin Primary | No verified wrap in local scoped records | Existing rear, spine, disc and insert drafts | Base theme fallback |
| Dune: Part Two | Jellyfin Primary | Mixed independent surfaces | Approved reconstructed rear, spine, disc and insert | Four optional surface variables and one rule |

The retained 2,048 × 1,374 Spectre wrap reference produced automatic fold boundaries at 970 and 1,078 pixels, matching the locally checked guide. The preflight surfaced no border or fold-perspective warning for that sample. Its exact retail release remains unverified and it was not imported or selected for the live movie. The private gallery compares the existing five pilots, includes the local wrap reference, and carries the 30 × 200 shelf sample. The exact signed Dune selections persisted across the CE-21 restart. Bulk generation and scheduled synchronization remained disabled. No live generation was needed.

## Live macOS reads

CE-20 and CE-21 were probed through loopback using the same scoped Movies account and the same 100 titles. Figures are median / p95 / maximum in milliseconds. The selected case and derivative probes used Dune's approved packaging. CE-20 was already running at measurement time, while CE-21 followed a fresh restore. Network verification of the sample precedes the benchmark and is excluded from these timings.

| Operation | CE-20 | CE-21 |
| --- | ---: | ---: |
| Warm Overview | 0.54 / 1.00 / 1.01 | 0.60 / 0.98 / 1.01 |
| Warm 100-title shelf batch | 1.10 / 1.19 / 1.25 | 1.11 / 1.26 / 1.37 |
| Warm Dune full case manifest | 0.24 / 0.48 / 0.77 | 0.29 / 0.43 / 0.44 |
| Warm Dune approved rear texture | 0.48 / 0.84 / 0.86 | 0.55 / 0.86 / 1.13 |

The 100-item window still uses one request with 23,722 bytes for the full response and 12,443 bytes with matching validators. The CE-21 restore of the saved 774-title scope took 6.32 seconds. The prior CE-20 delivery validation measured 6.18 seconds for the same scope. The warm-read sequence sampled 52.8 MiB on the long-running CE-20 and 130.9 MiB on the recently restored CE-21, with approximately 0% and 0.7% sampled CPU. For a more comparable recently restored CE-20 reference, the delivery validation measured 127.9 MiB. Sustained idle under 100 MiB remains unverified. No external provider download latency was measured because the pilot used already stored images.

## Controlled concurrent delivery

The fictional workload used the same 774-title fixture, stored surface tiers and five concurrent-to-browsing generation jobs on each version. Eco had one background worker. The macOS run used Node 24.8 on Apple Silicon. The ARM64 Linux Docker runs used Node 24.24, one worker and limits of 1.5 CPUs and 768 MiB. Each process runs the driver and the engine together, and the `fresh` reading follows fixture seeding in that same process. First-access timings follow an engine restart with ordinary filesystem caches retained.

| Latency, median / p95 / max (ms) | macOS CE-20 | macOS CE-21 | Linux CE-20 | Linux CE-21 |
| --- | ---: | ---: | ---: | ---: |
| First manifest | 0.36 / 1.03 / 1.61 | 0.43 / 0.68 / 2.09 | 0.46 / 1.45 / 2.83 | 2.01 / 8.64 / 13.59 |
| First texture | 0.42 / 0.49 / 1.01 | 0.58 / 1.33 / 1.62 | 0.68 / 1.80 / 2.98 | 2.54 / 4.54 / 6.59 |
| Warm texture | 0.37 / 0.74 / 0.94 | 0.45 / 1.42 / 1.99 | 0.56 / 1.03 / 1.05 | 1.88 / 3.82 / 23.38 |
| Warm case manifest | 0.15 / 0.20 / 0.25 | 0.18 / 0.99 / 3.33 | 0.35 / 1.08 / 3.95 | 0.16 / 0.68 / 1.08 |
| Warm 100-title batch | 0.85 / 1.36 / 1.36 | 0.90 / 1.22 / 1.22 | 0.69 / 2.56 / 2.56 | 0.58 / 0.83 / 0.83 |
| 24-title concurrent shelf | 7.08 / 11.00 / 14.10 | 8.82 / 15.70 / 20.99 | 9.18 / 39.03 / 39.32 | 26.74 / 53.78 / 65.04 |
| Complete case during generation | 4.65 / 8.17 / 13.13 | 4.92 / 10.28 / 15.04 | 5.93 / 29.86 / 60.38 | 6.14 / 32.64 / 56.63 |

| Resource measurement | macOS CE-20 | macOS CE-21 | Linux CE-20 | Linux CE-21 |
| --- | ---: | ---: | ---: | ---: |
| Generation wall time (s) | 5.11 | 5.43 | 6.76 | 7.54 |
| Process CPU time during generation and reads (s) | 6.28 | 6.63 | 8.22 | 9.27 |
| Fresh post-seed RSS (MiB) | 218.6 | 151.1 | 154.8 | 162.5 |
| Sampled generation peak RSS (MiB) | 320.6 | 289.0 | 221.6 | 216.2 |

In reverse Linux order the CE-20 vs CE-21 peak RSS was 231.3 vs 226.4 MiB. Warm 100-title p95 was 2.96 vs 1.95 ms. Concurrent complete-case p95 was 14.48 vs 22.71 ms, with worst observations of 22.11 vs 72.03 ms. The first Linux CE-21 run accrued 754.2 ms cgroup throttle time versus 252.7 ms for the baseline. The reverse order had similar throttle time in each process (94.1 and 91.5 ms), so quota pressure alone does not explain the tails. No cgroup OOM was reported. Foreground authenticated reads remained responsive in normal live browsing. Mixed-load tails remain a bottleneck under the modeled quota. This is Docker Desktop data, and physical Intel NAS performance remains unmeasured.

## CSS size

The live admin pilot contains five titles and one mapped title. Its grouped and individual CSS are each **311 bytes**, excluding the ending newline in the downloadable gallery file. For the projections below, IDs are fictional 32-character values and every mapped title has the same five approved surfaces. Sparse counts preserve the live observed ratio of one mapped title per 774. Dense figures model every title mapped with shared declaration blocks, and exact per-edition geometry or diverse surfaces can reduce grouping savings. Size is raw / gzip bytes. Run `node --experimental-strip-types cover-engine/native-css-bench.ts` to repeat the serialization comparison.

| Catalog | Matched titles | Individual rules | Grouped rules |
| ---: | ---: | ---: | ---: |
| 774 sparse | 1 | 356 / 157 | 356 / 157 |
| 774 dense | 774 | 276,317 / 3,000 | 63,091 / 2,408 |
| 10,000 sparse | 13 | 4,640 / 227 | 1,304 / 202 |
| 10,000 dense | 10,000 | 3,569,999 / 35,972 | 811,961 / 30,522 |
| 100,000 sparse | 129 | 46,052 / 680 | 10,746 / 536 |
| 100,000 dense | 100,000 | 35,699,999 / 357,232 | 8,117,395 / 305,621 |

For the dense 100,000-title probe, construction plus gzip took 279 ms individual and 228 ms grouped on local macOS. Compression does not eliminate DOM selector and parse cost. Use small scoped exports aligned to authorized subsets. No live endpoint enumerates or exports a dense bulk library.

## Storage projections

The currently authorized library references 181,012,813 unique original bytes and 17,352,242 unique derivative bytes across retained packaging history. The normalized Movies snapshot contains 2,146,642 bytes of JSON and the allocated SQLite main database used 4,882,432 bytes. The stored Dune approvals represent one reconstruction set at 4,487,376 original and 401,254 derivative bytes. The sparse model keeps the library's current average retained bytes per movie, including the pilot's candidate history. The dense model uses one Dune-sized approved set per title. Neither model includes ordinary Jellyfin poster storage, backups or WAL growth.

| Movies | Catalog JSON (MiB) | Sparse retained originals / derivatives (GiB) | Dense approved originals / derivatives (GiB) |
| ---: | ---: | ---: | ---: |
| 774 | 2.05 | 0.17 / 0.02 | 3.23 / 0.29 |
| 10,000 | 26.45 | 2.18 / 0.21 | 41.79 / 3.74 |
| 100,000 | 264.50 | 21.78 / 2.09 | 417.92 / 37.37 |

These projections are capacity estimates. The fixture added the same 4,944,698 original bytes and 1,163,944 derivative bytes per macOS run before and after CE-21. It has no supplied logo, so it does not exercise the revised compact-logo rendering. Cover Engine continues to count original and derivative files separately and preserve approved and pinned originals. No library-wide generation was requested or run.

## Release checks

All 71 tests, strict TypeScript checks, the production build and the dependency audit passed. Browser checks covered Chrome, Firefox and WebKit at desktop, ultrawide and phone widths. An isolated fictional same-origin browser proof confirmed three behaviors in each engine. The base theme works with no overlay. Without a binding the optional mapping falls back. With a session cookie, an authorized private CSS image can load and a subsequent request after revocation is denied. No native Jellyfin session binding was enabled or tested against production.

The Linux ARM64 production-mode restart check used fictional selections and confirmed non-root operation, token-only administration, stable pinned artwork and conditional shelf delivery after restart. The live engine was checked through the archived Live Tau bridge for signed Dune textures, expiry and cross-title denial. A fixture verifies previously warmed reads remain permission-bound after revocation. Project A's repository and process were used read-only. Local SQLite integrity and comparison with the protected backup confirmed unchanged artwork, selections, generations and all 774 library memberships.
