# Architecture

The optional engine is a separate TypeScript module tree under `cover-engine/`. `types.ts` defines media identity, artwork provenance, packaging and case choice. `image.ts` validates and transforms images. `processor.ts` owns import and crop correction. `store.ts` persists records and content-addressed files. `matching.ts` gates identity and ranks candidates. `providers.ts` isolates provider failures. `queue.ts` stores retryable jobs in SQLite. This keeps frontend rendering independent.

SQLite stores artwork records, review decisions and job state. Originals and derivatives live under a configurable local data directory. Originals use SHA-256 content paths. Derivatives use a key incorporating image hash, kind and crop, so changing a crop cannot replace another derivative. Files are written to temporary files and renamed before records are committed. A repeated import for the same media item, kind and hash returns the existing record.

The queue supports bounded concurrency, deduplication of active jobs, cancellation of pending jobs, capped exponential retry, restart recovery and negative-result TTL. Event ingestion, scheduled scans and bulk scans remain future adapters. Browsing never starts provider searches. Provider rate limiting belongs in each eventual adapter. Do not assume `node:sqlite` is stable across Node versions without testing.

Packaging is visual: movies below 2160p or with unknown resolution suggest DVD; movies at or above 2160p suggest Blu-ray; series, seasons and collections get distinct cases. Manual case overrides win. A suggestion makes no claim about the source physical release.

Next deployment boundary: a small authenticated HTTP process or a trusted local plugin proxy. Authentication and per-user library authorization must be implemented before any artwork URL is exposed. The future service should run with low worker concurrency and a configurable data directory on the NAS; no Redis or cloud service is required.
