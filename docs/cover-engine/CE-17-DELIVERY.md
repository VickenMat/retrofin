# CE-17 frontend artwork delivery

The existing `GET /v1/media/:mediaId/manifest` and single-item grant stay compatible with v1 clients. The default response and the four numeric `size` tiers keep their existing fields. Compact profiles return the same v1 envelope with the edition, revision and requested texture references. They omit catalog details, originals, alternates, and generation history. Use one manifest for the whole selected case and fetch its surface URLs independently.

| Optional profile | Stored tiers | Typical use |
| --- | --- | --- |
| `shelf` | Front 400, spine 400 | A portrait front is about 280–315 px wide at this tier. A spine is up to 400 px tall. |
| `hover` | Front 640, spine 400 | A larger focus or hover preview, about 450–510 px wide for portrait fronts. |
| `case` | Front, back and insert 1280. Spine and disc 640. | Selected rotating case, open case and standard Disc Launch. A DVD face is about 900 px wide. |
| Numeric `size=192|400|640|1280` | Same tier for all applicable surfaces | Legacy consumers, small tiles, or a higher-density disc or spine on demand. |
| Administrator inspection | Immutable original and existing wrap previews | Full-size scans remain available to authenticated administrators through the original-file inspection workflow. |

Tiers use the longest edge, preserve aspect ratio and stop at the native image dimensions. Older records use the nearest stored tier at or above the requested one, followed by the largest smaller tier or legacy unnumbered rendition. A valid profile takes precedence over `size`. Requests do no image decoding or resizing. Existing clients may keep their numeric suffix behavior. Clients using profiles should follow each exact returned URL.

`readiness` is keyed by front, back, spine, disc and interior for profile responses. `stored` means the saved selection has a derivative reference. `deferred` means that an approved surface was left out of this profile. A `catalog` front comes from the viewing user's Jellyfin Primary route. `missing` calls for the consumer's basic presentation. Storage failures still produce an HTTP error and the client should fall back for that surface. The admin Review delivery check verifies the selected case derivative's existence and byte count separately.

Pass the usual edition ID where applicable. The 24-character selection revision identifies the same selection across profiles and numeric tiers. Each texture has its own validator. Re-selecting or recropping artwork changes the effective revision on the next manifest request without a restart. Cover Engine verifies grant expiry, scope and live catalog membership before honoring an ETag. A texture with a mismatched file length returns a conflict instead of 304. Delegated responses stay `no-store`. See [HTTP conditional requests](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Conditional_requests).

Project A should authorize every item's manifest and texture against the current Jellyfin viewer before issuing the existing short-lived item grant. Deduplicate equivalent reads within the viewer and edition boundary, and reuse one authorized manifest for each case. Prefetch only the next visible shelf of authorized results, with low concurrency and cancellation on navigation. The contract exposes no title inventory or batch endpoint. The [performance report](CE-17-PERFORMANCE.md) explains the observed overhead and when a bounded, per-item authorized batch might help.

Keep the shared signing configuration described in the [CE-16 handoff](CE-16-INTEGRATION.md). Live Eta was confirmed to have the three settings in its local artwork configuration and its bridge implementation served the approved Dune bytes. The separate [Dune diagnosis](CE-17-DUNE.md) describes headless browser reproduction of Project A's black rear face.
