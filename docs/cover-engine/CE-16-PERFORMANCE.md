# CE-16 delivery and packaging validation

## Identical-fixture benchmark

The [delivery benchmark](../../cover-engine/delivery-bench.ts) uses 774 fictional catalog entries. It seeds 36 approved shelf titles from identical synthetic artwork, browses six waves of 24 concurrent items, and opens multiple case surfaces while five review-only generation jobs run in Eco. The benchmark sends signed HTTP requests and consumes response bodies. Cold means the first lookup per title after restarting the process. The OS page cache was left intact. Generation CPU and RSS include the loopback driver in the service process. Linux ran in Docker on ARM64 with 1.5 CPU and 768 MiB limits. The macOS and Linux figures are separate runs. These results do not characterize an Intel NAS, physical disks, or a network path.

Run with `node --experimental-strip-types cover-engine/delivery-bench.ts`. To repeat on CE-15, set `COVER_ENGINE_BENCH_CODE` to a checkout or archive of the verified baseline. No actual movies, credentials or image files are necessary.

| Measurement | macOS CE-15 | macOS CE-16 | Linux CE-15 | Linux CE-16 |
| --- | ---: | ---: | ---: | ---: |
| Cold manifest p95 | 1.30 ms | 1.49 ms | 1.79 ms | 1.76 ms |
| Warm manifest p95 | 0.57 ms | 0.31 ms | 0.41 ms | 0.36 ms |
| Cold texture p95 | 2.77 ms | 1.62 ms | 3.37 ms | 3.03 ms |
| Warm texture p95 | 0.58 ms | 0.53 ms | 0.62 ms | 0.66 ms |
| Conditional request p95 | 0.44 ms | 0.38 ms | 0.51 ms | 0.45 ms |
| Concurrent shelf p50 / p95 | 12.62 / 19.93 ms | 9.70 / 18.94 ms | 13.25 / 20.02 ms | 10.07 / 20.98 ms |
| Open case while generating p95 | 8.19 ms | 6.32 ms | 8.18 ms | 5.33 ms |
| Manifest representation cache | — | 86.3% hits | — | 86.8% hits |
| Generation wall time | 5.30 s | 5.21 s | 5.55 s | 5.48 s |
| Process CPU time during generation and case reads | 6.46 s | 6.48 s | 6.75 s | 6.59 s |
| Peak sampled RSS during generation | 361.8 MiB | 310.0 MiB | 217.9 MiB | 209.5 MiB |
| Original / derivative storage per generated fixture title | 0.949 / 0.210 MiB | 0.916 / 0.211 MiB | 0.941 / 0.215 MiB | 0.908 / 0.214 MiB |

CE-16 improved open-case latency under generation on both platforms. Linux concurrent shelf p95 rose by roughly 1 ms in this run, even as its median fell. macOS cold manifest p95 rose by 0.19 ms. Generation time in this fixture was similar. These are single-run measurements and small differences may vary with the host and run.

### Where the work went

- The signed manifest path skips candidate-row materialization, reads by title and edition, and keeps a bounded, redacted JSON representation server-side. The warm run measured 65 cached representations using about 116 KiB of payload. Per-title SQLite revisions invalidate a changed title without clearing other titles. The catalog revision and sync state keep catalog data fresh.
- Texture lookup selects the requested storage path in SQLite and uses the existing checked file-open and streaming path. Normal browsing performs no resizing. An authorized matching ETag avoids body transfer. Every run returned 72 conditional 304 responses.
- Shared source and crop objects avoid duplicate derivative encodes across titles. Seeding the deliberately repeated image took 11.64 to 0.47 seconds on macOS and 13.89 to 0.58 seconds on Linux. This tests the repeated-source case. It does not predict import speed for 36 unique scans.
- A small source image can share one native-size output across all larger URL tiers. Objects are counted by unique path when estimating disk needs. A cleanup pass can reclaim superseded wrap renditions alongside other unused derivatives. Originals and all currently referenced objects stay protected.

### Frontend request overhead

The 144 shelf views made 288 signed requests with about 586 KiB of response bodies in CE-15 and 582 KiB in CE-16. That is a manifest and one visible texture per item. The measured request count is unchanged. On this 24-item workload, a single batch would theoretically save 23 manifest exchanges per wave while preserving 24 independent permission decisions and the individual texture transfers. Local p95 was already around 20 ms. No batch endpoint was added. Revisit it if telemetry from a remote Project A installation shows manifest fan-out dominating latency. Live Zeta already shares concurrent per-viewer reads and reuses selections briefly for matching texture revisions. See [the Project A contract](CE-16-INTEGRATION.md).

## Live five-movie pilot

Spectre, Interstellar, The Godfather, The Dark Knight and Dune: Part Two were the only movies queued. Five review-only jobs completed in 44.3 seconds with 256.7 MiB sampled engine RSS and 96.3% sampled CPU. They fetched 15 bounded images, totaling 1,016,386 bytes, from the existing Jellyfin library. Review p95 was 1.3 ms over 30 warm requests. The CE-15 comparison pilot completed in 18.4 seconds, with more byte-identical renders available to reuse. This live comparison includes normal upstream and workload differences. The synthetic benchmark above is the controlled comparison.

The pilot stored 16 new distinct drafts and reused byte-identical candidates. Every movie has a current review set of four surfaces with two back and two spine treatments. The library still has 774 movies, scheduled sync stayed off, and Dune kept its four pre-existing default approvals. The table counts each file in the latest pilot candidate sets once, including any reused files. Previous variants, approved/pinned scans outside these sets, database overhead and volume metadata are excluded from the projection.

| Titles | High-quality originals | Delivery derivatives | Total |
| ---: | ---: | ---: | ---: |
| 5 measured | 28.63 MiB | 2.82 MiB | 31.45 MiB |
| 25 projected | 143.13 MiB | 14.12 MiB | 157.25 MiB |
| 774 projected | 4.33 GiB | 0.43 GiB | 4.75 GiB |
| 10,000 projected | 55.91 GiB | 5.52 GiB | 61.43 GiB |

## Packaging and Review

CE-16 revises the picture framing, title placement and print hierarchy for cinematic and collector backs, keeps the trimmed wordmarks and legible spine alternatives, and refines paper chapter-guide rows and disc hub details. A selected media source can contribute its own verified picture dimensions. Audio, subtitle, and chapter details that are only available across multiple editions are omitted from that edition's generated package.

Review now includes large wrap comparison, independent closed- and open-case previews, imported-wrap crop proportions, pinned and approved labels, and side-by-side comparisons at the 30 × 200 CSS pixel Live Zeta shelf size. The private gallery contains only artwork already available to this installation. The local Spectre scan informed the layout. Image files for the 127 Hours, L.A. Confidential and Avatar references were unavailable to this worktree. Verified authentic wrap acquisition still uses the recorded local or licensed import workflow described in the [provider report](CE-15-PACKAGING.md). No additional provider was enabled.

The isolated Linux container smoke test verified production token login, disabled development unlock, scoped artwork delivery after restart, and refusal of expired conditional requests. The production build and strict TypeScript checks passed. All 64 automated tests passed and npm reported zero known vulnerabilities.
