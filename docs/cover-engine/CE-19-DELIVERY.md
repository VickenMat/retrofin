# CE-19 delivery, texture and cache contract

## Batch requests

The existing CE-18 batch endpoint and receipt fields remain compatible. `POST /v1/artwork/shelf-manifests` now accepts up to 100 items within a 96 KiB JSON body, with at most four active batches. Keep requests on the server side. For each item, Project A checks its current viewer's permission to the title and edition, issues the same existing 45-second item grant, and supplies it in that item's JSON object. All grants must belong to the same viewer. Unknown or revoked items return an unavailable receipt after validating the grant. A malformed, expired or mismatched grant still rejects the request. No batch type lists titles or grants access to texture files.

For a typical shelf, send only the visible 12–24 titles. The higher ceiling helps when merging several already-authorized visible groups. It does not mean the viewer should fetch every card on a 100-title or larger metadata page. Reuse connections and deduplicate by viewer, edition and requested profile. The `shelf` and `hover` profiles carry only front and spine references. Use exact quoted validators for conditional receipts, and keep any snapshots scoped to the viewer and profile. Each texture still needs a current grant. Delegated responses remain `no-store`.

Cover Engine resolves all title revisions for a window in one SQLite query and caches both the redacted v1 body and its serialized shelf receipt under the same invalidation key. An unchanged receipt still goes through authorization and does not repeat texture fields. The batch reports aggregate `Server-Timing` values for validation and grants, the title revision lookup, and receipt selection and serialization. Cache footprint accounting includes the cached receipt data.

## Textures and geometry

| Consumer | Suggested stored tier | Surfaces |
| --- | --- | --- |
| Small shelf and spine browsing | 400 longest edge | Front override or printed spine |
| Focused shelf case | 640 front, 400 spine | Face and spine previews |
| Selected rotating case | 1280 front and back, 640 spine | Independent textures on the three printed faces |
| Open case and Disc Launch | 640 disc, 1280 insert | Independent internal artwork, including disc transparency |
| High-resolution inspection | Administrator original | Immutable imported scan or generated original |

The `case` profile returns a whole selection once. The per-surface references report dimensions, format, encoded bytes, and their own revisions independent of the client's choice of molded material. They keep the approved viewing orientation recorded by import or correction and the stored pixel aspect ratio. A fallback Jellyfin front is provided through Project A's existing authorized poster path. Cover Engine does not encode derivatives during browsing or upscale low-resolution files.

When the approved front, spine and back all come from the same corrected full wrap, the case manifest may include `wrapGeometry` with `width`, `height`, `backEnd` and `spineEnd` in corrected-image pixels. The outside print runs left to right as back, spine and front. Back width is `backEnd`, spine width is `spineEnd - backEnd`, and front width is `width - spineEnd`. Use these when mapping the three independent textures to the shell. Mixed-source cases use each texture's own aspect ratio. No wrap geometry is asserted for independent surfaces.

Only the front, printed spine and back are printed artwork on the six-face shell. The top, bottom and opening edge are molded plastic surfaces owned by the renderer. Keep those faces in the client material model. Disc and paper insert remain separate interior surfaces. No poster textures were generated for the plastic faces.

## Ownership and scheduling

Project A owns its persistent cache for ordinary viewer-authorized Jellyfin Primary images. Cover Engine owns approved packaging originals, imported wraps, approved front overrides, generated candidates, and stored back, spine, disc and insert derivatives. CE-19 adds no second Jellyfin poster cache. The opt-in local shelf preparation workflow still operates only on approved local front and spine sources.

Eco stays at one processing worker by default. Generation yields the event loop before rendering and before encoding generated derivatives and briefly waits for in-flight signed delivery. Each such wait is bounded to 12 ms. This leaves room for foreground requests without starving generation. An encoder already running is allowed to finish. No prioritization is needed for old, already generated derivative reads. Existing queue cancellation, retries, cache quotas and atomic writes remain in effect.
