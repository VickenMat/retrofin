# CE-16 Project A integration

## Stable server configuration

Keep the existing Cover Engine data directory and its owner-readable `COVER_ENGINE_ARTWORK_GRANT_SECRET_FILE`. The signing key stays distinct from the administrator token. Keep the same protected file or securely provision the same key to both servers. The three Project A settings are:

| Project A setting | Value |
| --- | --- |
| `RETROFIN_COVER_ENGINE_URL` | Cover Engine origin, such as `http://127.0.0.1:3210` when both development servers run on the same host |
| `RETROFIN_COVER_ENGINE_JELLYFIN_SERVER_ID` | Stable ID of the exact Jellyfin server authorized for this connection |
| `RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE` | Absolute path to the protected shared key on the Project A server |

On this workstation, load the existing private `.cover-engine-data/project-a.env` through Project A's server launch environment. The file holds the configuration and a path to the signing key. See the [CE-15 handoff](CE-15-INTEGRATION.md) for the launch command pattern. The running Live Zeta preview was checked and lacked these startup settings. Its operator must load the configuration and relaunch once to enable viewer delivery. The Project A process and worktree were left alone.

## Revisions and compatibility

The committed Live Zeta parser required 24 lowercase hexadecimal characters, so it rejected the longer base64url revision emitted by CE-15. Project A's in-progress parser accepts both upstream shapes and still emits a 24-character revision on its viewer routes. CE-16 emits the 24-character shape for compatibility with both. The opaque selection revision is independent of the requested resolution. Consumers should compare it for equality. Per-texture revisions and HTTP ETags identify distinct variants at their existing paths.

Keep the configured bridge alive across artwork changes. A successful recrop, replaced selection or changed catalog front is visible on the next manifest refresh. Live Zeta refreshes its selection on a manifest request and builds per-surface, revision-keyed proxy URLs. Its short server-side selection cache can then serve the matching textures. If a texture returns 404 after a selection changes, refresh the manifest and use the newly returned URL. No signing key is exposed to the browser.

Cover Engine checks each request's 45-second item grant and current scope before evaluating cache state. Project A authenticates and authorizes the viewing user's access to the item and requested edition before issuing a grant. Conditional requests stay permission-checked. A warm cache or matching validator confers no access. Delegated responses remain `no-store`. [HTTP conditional request semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.2)

## Verified delivery

The unchanged Live Zeta bridge was exercised using an isolated fictional title. It loaded a pinned wrap, saw a manual recrop immediately on the next manifest request, rejected the old proxy revision after refresh, and returned the same current revision after a Cover Engine restart.

The live verification uses the saved, non-admin Jellyfin Movies credential to confirm Dune: Part Two access and match the active server and its saved edition. Both default and edition manifests expose Dune's existing approved back, spine, disc and insert. The front continues to use the viewer-authorized Jellyfin Primary image. No Project A viewer session was created for these checks. The bridge implementation was run from an isolated archive of the Project A source.

## Delivery size selection

Choose a precomputed longest-edge tier. The contract remains additive. Existing readers may request the default manifest and replace the `_1280` suffix, making these tiers compatible with Live Zeta today.

| Presentation | Typical tier | Surfaces |
| --- | --- | --- |
| Small shelf | 192 | Front or spine, according to the visible layout |
| Large shelf and spine browsing | 400 | Front or spine |
| Showcase | 640 | Visible case face with other surfaces fetched when needed |
| Selected rotating case | 640, then 1280 for detail | Front, spine and back independently |
| Open case and Disc Launch | 640, then 1280 for detail | Disc and insert independently |

The optional `size=192|400|640|1280` argument selects stored variant URLs directly for consumers that follow each returned URL. Omission or another value preserves the default 1280 behavior. If an older record lacks the requested variant, the manifest returns its best available stored one. The service never decodes, rescales or resynthesizes artwork during this request path.
