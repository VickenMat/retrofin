# Next milestones

CE-0: architecture, provider research and API contract documented. CE-1: local import, validation, hashing, segmentation, crop correction, derivatives and SQLite records implemented. CE-2: provider interface, local/mock providers, identity gates, ranking, review rows, pinned priority and persistent job foundation implemented.

CE-3: tested the private local reference, added heuristic edge detection, a localhost token-protected manifest and image API, and a minimal import/crop/confirm/pin admin page. Added fictional manifest samples and repeated-job memory measurements.

Next: add a permission-scoped HTTP API and local admin crop/review flow, then build a Jellyfin adapter against an explicitly approved test server. Implement provider adapters only after license and automation terms are verified. Calibrate edge-based crop detection against permitted sample wraps. Add storage quota/eviction, streaming download, rate limiting and batch resource benchmarks before production use.
