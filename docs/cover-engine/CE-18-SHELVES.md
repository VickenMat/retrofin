# CE-18 shelf delivery and cache ownership

## Ownership

Project A should own the viewer-facing cache for ordinary Jellyfin Primary images. That process already checks the active viewer, negotiates the size and format with Jellyfin, deduplicates in-flight image reads and keeps a bounded image cache. It can reuse JPEG or WebP without always re-encoding. A second persistent copy in Cover Engine would duplicate storage and introduce a separate scope and invalidation boundary. Cover Engine owns imported and generated artwork, its approved selections and the corresponding physical-case derivatives.

The local admin **Settings → Shelf artwork cache** panel checks the selected titles' original and 400-edge front and spine files. It distinguishes a ready derivative, a missing derivative, a missing approved source, an unavailable file, a temporarily failed operation, and a Jellyfin Primary image served by the gateway. The status and manifest-cache totals read bounded state on refresh. Selected-title file checks are opt-in and capped at 24. The panel shows rendition revision, dimensions, original and derivative bytes, last successful creation and preparation progress.

An administrator can explicitly prepare a group of up to 24 selected titles. The Eco worker shares the existing processing budget and creates only missing 400-edge derivatives of approved local fronts and spines. It reuses immutable outputs for identical inputs, never upscales, and uses the original storage quota and orphan-derivative cleanup. Approval and original file references stay intact. Pause and cancel stop further publication at a safe work boundary. A restarted worker does not automatically resume. After restoring the authorized catalog, an administrator can resume the last saved cursor. The worker verifies current scope and selection revision before publishing each derivative. It does not fetch Jellyfin posters or call external providers. The CE-18 live evaluation did not submit the library for preparation.

## Server-to-server shelf batches

`POST /v1/artwork/shelf-manifests` accepts a JSON object of the following shape. Use the current `issueArtworkGrant` helper once for each item after checking that the current viewer can access it and its requested edition in Jellyfin. Keep grants in Project A's server process.

```json
{
  "profile": "shelf",
  "items": [
    { "mediaId": "fictional-title", "grant": "<signed item grant>" }
  ]
}
```

- `profile` may be `shelf` or `hover`. The `shelf` default chooses the existing 400-edge front and spine. Hover chooses 640 for the front and 400 for the spine. Each item may include an `editionId` and an exact `etag` received previously.
- Batch size is 1–24 distinct item/edition pairs and the body limit is 16 KiB. Responses keep input order. A request with a missing, invalid or expired item grant fails before any results are returned. Cross-title and mixed-viewer batches fail with 403. The service serves only catalog-visible items and supported editions. An item outside the published scope receives an `unavailable` receipt with no artwork data.
- A `ready` receipt contains `mediaId`, optional `editionId`, selection `revision`, `etag`, nullable `front` and `spine` references, and front/spine `readiness`. It can describe a title whose textures are missing or whose front is supplied by Jellyfin. Project A uses the returned dimensions and source path when building its existing authorized viewer URL. Keep raw engine paths and grants on the server, and continue deriving the viewer proxy's per-surface revision as before.
- An `unchanged` receipt returns the identifier and validator after the same grant and scope checks. Project A can use it to retain a viewer-scoped in-memory result. An HTTP 200 batch has per-item cache outcomes and `Cache-Control: no-store`. Browser-origin requests are rejected. The endpoint does not enumerate titles or confer texture access. A warm cache does not confer authorization.
- Continue using the existing v1 endpoints for independent reads, edition handling and complete physical cases. If batch capacity is briefly exhausted, use a bounded retry or the existing single-item route. Each texture request still requires a current item grant. See the [CE-17 tier contract](CE-17-DELIVERY.md).

Page sizes of 100, 200 or 500 are metadata limits. For artwork, request the visible window, at most 24 items in a batch, and prefetch one bounded nearby window after navigation stabilizes. Cancel outstanding work when the view changes. Keep catalog paging, Jellyfin Primary image retrieval, and Cover Engine shelf delivery independent so a slow poster does not prevent an already approved spine from appearing.

## Live Theta integration evidence

The read-only Live Theta snapshot used for review identifies ordinary posters as gateway image URLs. Its non-focused managed artwork reads wait if any current candidate has a pending ordinary poster. The browser then requests one delegated manifest at a time per item, with up to two running requests. The gateway authorizes the item through Jellyfin before it forwards the manifest, and performs authorization on texture requests as well. Its bridge briefly coalesces equivalent per-viewer selections. These stages explain an avoidable dependency between Jellyfin image latency and managed shelf overrides. [Live Theta shelf client](https://github.com/VickenMat/retrofin/blob/5e32cf3fa4f26607ad53343325f979be14f9e4e2/src/artwork/shelfArtwork.ts) · [Live Theta gateway route](https://github.com/VickenMat/retrofin/blob/5e32cf3fa4f26607ad53343325f979be14f9e4e2/integration/jellyfin-gateway.ts)

The existing Live Theta bridge continues to work with numeric v1 manifests. To adopt the optional batch, Project A should use a bounded Jellyfin item authorization query with the active viewer's token, mint grants only for returned authorized IDs, and send their compact receipts to its shelf renderer. This preserves permission enforcement while eliminating repeated network exchanges. The Cover Engine benchmark isolates delivery and cannot attribute the entire library navigation delay. Project A's worktree and running process were untouched.
