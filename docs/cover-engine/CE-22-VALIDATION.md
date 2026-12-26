# CE-22 delivery and packaging validation

Baseline `4f56312d4a87a3ed25f91ea02c495155b5ca4b20` on `feature/cover-engine-ce21`. The 774-title Movies library was restored on port 3210. The existing Jellyfin account and project bridge were used for read-only requests. Scheduled synchronization and bulk generation stayed disabled. SQLite passed integrity checks, all existing 195 artwork records matched the backup, and catalog rows, Dune's four approvals, pins and approval history were preserved.

## Pilot

| Title | Source available | Physical release evidence | Review outcome |
| --- | --- | --- | --- |
| Dune: Part Two | Jellyfin Primary, Logo and Backdrop | Authenticated scope on source and the exact operator-linked native mirror item | Existing approved generated back, spine, disc and insert are delivered. Current front uses the native poster. New proposals stay in Review. |
| Spectre | Jellyfin Primary, Logo and Backdrop | Owner-supplied local wrap reference. Exact retail release remains unverified and the scan stays outside Git. | Compare supplied wrap with decorative disc, back, spine and insert candidates. |
| Interstellar | Jellyfin Primary, Logo and Backdrop | No verified press-specific scan or physical surfaces found within the authorized sources | Review decorative candidates. |
| The Godfather | Jellyfin Primary, Logo and Backdrop | No verified press-specific scan or physical surfaces found within the authorized sources | Review decorative candidates. |
| The Dark Knight | Jellyfin Primary, Logo and Backdrop | No verified press-specific scan or physical surfaces found within the authorized sources | Review decorative candidates. |

Five Eco review jobs produced 16 new surfaces. Original title logos and the catalog's movie imagery were used where available. All five titles received candidates. No authentic retail disc or insert was confirmed for the pilot. The gallery compares stored source posters, new drafts, the Spectre reference and Dune's unchanged approvals. The native proof used Spectre for the same-browser fallback comparison. A sixth title was unnecessary to validate fallback.

The full-library audit counted 752 TMDB IDs, 768 IMDb IDs, 769 advertised posters, 740 logos and zero advertised discs. There were two duplicate provider keys and one ambiguous title/year key. No title in the snapshot advertised multiple playable versions or edition labels. That leaves physical edition identity unverified. One title has approved local packaging, and no approved full wrap is present. Five movies lack a usable front through current scope and 773 each lack an approved back, spine, disc and insert. Prioritize the five-title pilot and hold ambiguous matches for review.

## Native proof and compatibility

Chrome, Firefox and WebKit each loaded actual Upsilon Jellyfin web Details in a disposable same-origin viewer gateway. The proof confirmed that the mirror item ID differs from the source ID, leaving the old CE-21 CSS unable to match. The test started with the native generic disc and paper. All four CE-22 images decoded from authorized same-origin requests and matched the existing signed case-tier texture bytes. The native poster rendered independently. Spectre remained on base fallbacks in the same signed-in browser. Revalidation returned 304 with the corresponding viewer session, and anonymous and expired requests were denied. Fixture tests also cover explicit editions, live revocation, cross-title denial and approval revision changes.

Linux ARM64 Docker production smoke passed with non-root UID, required administrator authentication, stable pinned artwork and conditional signed delivery after container restart. The macOS admin and signed bridge were tested against the local preview. The native serving module is optional and must be installed by the host for a deployed native flow. The proof does not measure production Jellyfin or physical Intel NAS performance.

## Controlled macOS and ARM64 Linux comparison

Both versions used the same 774-record fictional catalog, selected textures and five background generation jobs alongside shelf and case requests. Eco used one worker. Linux Docker Desktop was limited to 1.5 CPUs and 768 MiB. Two Linux pairs ran CE-21 then CE-22 and reversed that order. The figures report p95 wall-clock milliseconds. First reads follow an engine restart with ordinary filesystem caches retained. RSS includes the embedded test driver and retains fixture-seeding allocations.

| Measurement | macOS CE-21 | macOS CE-22 | Linux CE-21 (two runs) | Linux CE-22 (two runs) |
| --- | ---: | ---: | ---: | ---: |
| First manifest | 0.51 | 0.58 | 0.56–2.63 | 0.83–1.46 |
| Warm manifest | 0.32 | 0.30 | 0.34–0.46 | 0.33–0.94 |
| First texture | 1.02 | 1.26 | 1.36–2.75 | 0.81–1.48 |
| Warm texture | 0.98 | 0.70 | 0.75–2.79 | 0.83–1.50 |
| Warm 100-title signed batch | 2.52 | 1.07 | 2.25–5.28 | 2.14–2.24 |
| Concurrent shelf | 10.70 | 13.39 | 20.69–22.37 | 19.71–27.70 |
| Concurrent case during generation | 5.60 | 5.89 | 8.97–13.35 | 14.46–15.26 |
| Generation wall time (s) | 4.79 | 4.21 | 5.35–6.19 | 5.08–5.38 |
| Process CPU during generation and reads (s) | 5.76 | 5.06 | 6.37–7.73 | 6.08–6.72 |
| Idle RSS after fixture seeding (MiB) | 242.1 | 236.8 | 173.8–178.0 | 172.9–175.0 |
| Peak sampled RSS (MiB) | 312.5 | 295.0 | 220.7–230.0 | 213.4–230.2 |

The Linux case p95 rose during mixed load. The most delayed complete-case requests took 43.47 and 113.48 ms in the CE-22 runs. The slower Linux CE-22 run recorded 6 throttled periods and 100.6 ms of throttle time. The other run recorded 2 and 27.7 ms. One CE-21 run accrued 125.7 ms of throttling and still had a lower case p95. Event-loop delay p95 was 6.27–6.54 ms across the Linux runs and no OOM events were recorded. Scheduler effects are observable, but CPU quota alone does not explain the mixed-load tail. Keep encoding in the existing Eco background lane and serve precomputed tiers. Test longer workloads on the intended disk and CPU before increasing concurrency.

The live CE-22 restore took 8.70 seconds including upstream authorization for the saved catalog. A previous comparable CE-21 restore took 6.32 seconds. The private CE-22 pilot took 11.27 seconds, peaked at 241.0 MiB and 99.6% sampled process CPU on one worker. The combined activity, overview and review poll p95 was 23.7 ms. Warm review p95 was 2.5 ms. The pilot transferred 1,016,386 bytes in 15 scoped upstream image requests with no errors, leaving the 774-title catalog's remaining posters unloaded by the job.

The live 100-title signed batch used one request in both versions, with 23,722 bytes for a full response and 12,443 bytes with matching validators. Warm batch p95 moved from 2.08 to 1.24 ms, warm approved derivative p95 from 1.52 to 0.88 ms and warm case p95 from 0.72 to 0.44 ms. These are two local runs taken at different service uptimes. Idle CE-21 and CE-22 sampled 59.4 and 77.8 MiB, and 0% and 0.1% CPU in those runs.

## CSS sizing

Run `node --experimental-strip-types cover-engine/native-css-bench.ts`. The dense projection below models five unique approved URLs, revision and case proportions per title using fictitious IDs. Elapsed time measures CSS construction, excluding gzip. CE-21 grouped placeholders do not carry revisioned image URLs, which accounts for the major size difference.

| Titles | CE-21 grouped placeholders raw / gzip bytes | CE-22 native mapping raw / gzip bytes | CE-22 construction (ms) |
| ---: | ---: | ---: | ---: |
| 774 | 63,091 / 2,408 | 687,311 / 31,303 | 4.86 |
| 10,000 | 811,961 / 30,522 | 8,879,999 / 402,465 | 36.96 |
| 100,000 | 8,117,395 / 305,621 | 88,799,999 / 4,023,096 | 352.62 |

The live gallery uses a five-title metadata export and one native binding. Deploy a per-title stylesheet or a small private subset. The runtime caps configured bindings at 24. The dense figures are sizing tests and do not represent an available bulk-catalog route.

## Storage

The CE-22 pilot staged 18,709,857 original bytes and 2,016,152 derivative bytes. The 774-title normalized snapshot uses 2,146,642 bytes of JSON. The allocated SQLite file grew from 4,882,432 to 5,009,408 bytes. Retained packaging history now references 199,722,670 unique original bytes and 19,368,394 unique derivative bytes. The four Dune approvals account for 4,487,376 original and 401,254 derivative bytes.

The sparse model preserves the current average retained originals and derivatives per library item, including the pilot's history. The dense model assigns one Dune-sized approval to every title. Models exclude ordinary Jellyfin poster storage, database overhead beyond normalized JSON, WAL and backups. These are estimates, not batch instructions.

| Movies | Catalog JSON (MiB) | Sparse retained original / derivatives (GiB) | Dense approved original / derivatives (GiB) |
| ---: | ---: | ---: | ---: |
| 25 | 0.07 | 0.006 / 0.001 | 0.104 / 0.009 |
| 774 | 2.05 | 0.186 / 0.018 | 3.235 / 0.289 |
| 10,000 | 26.45 | 2.403 / 0.233 | 41.792 / 3.737 |
| 100,000 | 264.50 | 24.032 / 2.331 | 417.919 / 37.370 |

## Release checks

The 73 automated tests, strict TypeScript checks, production build, admin JavaScript syntax check and npm audit passed. The dependency audit returned zero vulnerabilities. Artwork originals, private CSS, screenshots, catalog state and credentials are excluded from Git. See [the native delivery contract](CE-22-NATIVE-DELIVERY.md) and [provider workflow](CE-22-PROVIDERS.md).
