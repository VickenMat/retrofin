# Cover Engine prototype

CE-0 through CE-2 establish local image processing, persistence, matching and a provider interface. The engine is independent of the Vite demo and makes no Jellyfin or external artwork requests.

Run `npm install`, `npm test`, `npm run cover:check`, `npm run build`, and `npm run cover:demo`. The demo generates fictional artwork in ignored `.cover-engine-data/`, prints original and extracted image paths, and reports measured processing time and RSS. Open those image paths in an image viewer to inspect the result. Node 24 is used for its built-in SQLite module; that module still emits an experimental warning.

Use `ArtworkStore.open(dataDirectory)` and `importArtwork(store, { mediaItemId, kind, data, crop })` in an embedding service. The caller supplies bytes and an authorized media identity. No HTTP server or Jellyfin adapter is active yet.

See [architecture](ARCHITECTURE.md), [providers](PROVIDERS.md), [matching](ARTWORK_MATCHING.md), [processing](IMAGE_PROCESSING.md), [API](API.md), [security](SECURITY.md), [performance](PERFORMANCE.md), and [roadmap](ROADMAP.md).
