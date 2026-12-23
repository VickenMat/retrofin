# Cover Engine prototype

CE-0 through CE-5 establish local image processing, persistence, matching, a provider interface, watched-directory import, deterministic packaging generation and a localhost review API. The engine is independent of the Vite demo and makes no Jellyfin or external artwork requests.

Run `npm install`, `npm test`, `npm run cover:check`, `npm run build`, and `npm run cover:demo`. The demo generates fictional artwork in ignored `.cover-engine-data/`. Node 24 is used for its built-in SQLite module; that module still emits an experimental warning.

Run `npm run cover:serve`, then open **http://127.0.0.1:3210/admin** and enter the one-time token printed in the terminal. Choose a fictional media item, import a full-wrap image, inspect and adjust crop boundaries, reprocess, then confirm and optionally pin. "Load saved artwork" opens a prior import. The server binds to `127.0.0.1` and accepts no production Jellyfin credentials or media. Stop it with Ctrl+C. The token changes on each restart; imported data remains in ignored `.cover-engine-data/`.

To evaluate a personally held local reference without committing it, run `npm run cover:reference -- /absolute/path/to/wrap.webp`. The script writes derivatives under `.cover-engine-data/` as `local-reference`, where the admin page can load them. Do not redistribute retail scans. Run `npm run cover:bench` for a fictional repeated-job memory sample.

Use `ArtworkStore.open(dataDirectory)` and `importArtwork(store, { mediaItemId, kind, data, crop })` in an embedding service. The caller supplies bytes and an authorized media identity. The HTTP server currently accepts only a fixed development catalog; a real Jellyfin authorization adapter is future work. See [watched import](WATCHED_IMPORT.md) for the CE-4 directory layout and [generation](GENERATION.md) for CE-5 templates, provenance and queue behavior.

See [architecture](ARCHITECTURE.md), [providers](PROVIDERS.md), [matching](ARTWORK_MATCHING.md), [processing](IMAGE_PROCESSING.md), [API](API.md), [security](SECURITY.md), [performance](PERFORMANCE.md), and [roadmap](ROADMAP.md).

See [CE-6 administration](CE-6.md) for the Wanted workflow, basic artwork policy, versioned catalog handoff and Docker prototype.

For automatic local development sign-in, run `npm run cover:dev`. See [CE-7 administration](CE-7.md) for the session boundary, administration workflow, and catalog handoff.

For the read-only Jellyfin catalog and the path to a future NAS deployment, see [CE-8](CE-8.md).
