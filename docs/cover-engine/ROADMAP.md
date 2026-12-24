# Next milestones

CE-0: architecture, provider research and API contract documented. CE-1: local import, validation, hashing, segmentation, crop correction, derivatives and SQLite records implemented. CE-2: provider interface, local/mock providers, identity gates, ranking, review rows, pinned priority and persistent job foundation implemented.

CE-3: tested the private local reference, added heuristic edge detection, a localhost token-protected manifest and image API, and a minimal import/crop/confirm/pin admin page. Added fictional manifest samples and repeated-job memory measurements.

Next: add a permission-scoped HTTP API and local admin crop/review flow, then build a Jellyfin adapter against an explicitly approved test server. Implement provider adapters only after license and automation terms are verified. Calibrate edge-based crop detection against permitted sample wraps. Add storage quota/eviction, streaming download, rate limiting and batch resource benchmarks before production use.


## After CE-10

- Validate the Docker image and signing-key override on an isolated Linux runtime.
- With the owner's authorization, connect a dedicated test account from the admin UI, validate a narrow library selection, and exercise excluded items through the Project A proxy.
- On the target NAS, measure default Eco memory and CPU during real scan sizes, repeated processing, and concurrent Jellyfin playback before setting a periodic schedule.
- If the 100,000-title workload becomes routine, profile the remaining synchronous SQLite reconciliation and catalog memory and evaluate a separate publication process or more database-backed projection.


## After CE-11

- With the owner's authorization, test one real Jellyfin 12.1 library through the staged admin workflow and verify Project A permissions independent of the dedicated account.
- Validate Compose on the actual Intel NAS with a dedicated volume and authorized assets, repeat memory and playback measurements, then acknowledge the first manual sync before enabling a schedule.
- Continue profiling large-catalog reconciliation and Eco native allocation variability before raising concurrency or recommending unattended 100,000-title syncs.
