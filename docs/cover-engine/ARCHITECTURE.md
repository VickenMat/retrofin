# Cover Engine architecture

Cover Engine is an optional TypeScript service. The standalone RetroFin demo remains independent of it and of Jellyfin. The server exposes an authenticated admin application and versioned artwork reads. The renderer and catalog normalizer share types, not browser state or Jellyfin credentials.

## Catalog

The service can use a fictional catalog, a version 1 local snapshot, or the Jellyfin adapter. Jellyfin users and libraries are scoped at connection time and verified again on synchronization. The adapter requests one inventory page at a time, fetches changed details in batches of at most 64, and stages rows in SQLite by normalized item ID and metadata revision. A transactional reconciliation updates added, changed and removed records. Individual detail records missing from a batch are reported and excluded until a later run supplies authorized details.

Publication builds a fresh catalog view in bounded groups and yields between groups so queue requests can run. The catalog remains hidden during publication, and a completed view is installed atomically. Even with that yielding, some synchronous SQLite transactions can pause the event loop for large libraries. Unchanged runs reuse the active catalog and skip unnecessary writes. Watched matching uses locally built title and stable external identifier indexes. Episodes contribute guide metadata instead of ordinary packaging work.

## Artwork and processing

SQLite stores artwork, edition approvals, selection history, recovery state and cache accounting. Artwork imports keep immutable original bytes after successful derivative processing. Content-addressed outputs and media/kind/hash identity avoid duplicate images. Wrap segments are derived one at a time, and WebP encoding returns its output dimensions without a separate output probe. The renderer uses fixed templates and escaped text. Poster crops and palette sampling use supplied raster art. Approved surfaces resolve independently using [the CE-10 priority policy](CE-10.md).

The shared processing budget prioritizes one worker in Eco, bounds active jobs and allows cancellation at task boundaries. Import and generation can resume persistent work after restart. An administrator can reclaim unreferenced derivatives without removing originals or protected selections. No generation starts from catalog publication or browsing. Explicit thumbnails use a small in-memory cache. Scoped catalog and frontend reads use local state.

## Authorization

The administration cookie retains its existing login and same-origin mutation controls. A distinct server-to-server grant authorizes only approved texture reads for an individual item. Project A validates the viewing user's permissions before creating a grant. The service scopes grants to approved artwork associated with its currently published catalog. See [security](SECURITY.md), [the frontend contract](FRONTEND-CONTRACT.md) and [deployment](DEPLOYMENT.md).


CE-11 adds an anonymous, allowlisted origin probe, scoped library counts, progress reporting and durable manual-review gating for scheduling. Publication and image processing retain separate control paths from frontend artwork reads. Benchmarks collect engine and fixture counters from independent processes, and the image pipeline writes previews from a bounded raster only for large scans while keeping smaller sources on the direct Sharp path. A CLI volume lease prevents a second writer from running restart recovery against active work.
