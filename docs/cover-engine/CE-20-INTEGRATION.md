# CE-20 frontend integration and pilot review

Cover Engine is an optional service. RetroFin's native Jellyfin Custom CSS installation continues to use Jellyfin artwork. Enhanced installations can consume the version-1 authenticated artwork API. Build the trusted origin, viewer checks and signing setup from the existing [frontend contract](FRONTEND-CONTRACT.md). The Cover Engine process and the frontend can remain independently deployed.

## Delivery

- A shelf request can carry up to 100 already-authorized items. The client still supplies a current signed grant per item and scope-checks the requested edition. Typical windows can remain at 12–24 visible cards. Persist ordinary Jellyfin posters in Project A's existing cache.
- Continue to request `profile=case` after a title is selected. It bundles references to stored front, spine, back, disc and insert textures. Each URL is independently readable with a current item grant. Fetch only the needed surfaces in parallel. The case shell uses separate molded materials for the top, bottom, opening edge and trays.
- Approved derivatives are generated at import, correction or an explicit preparation request. CE-20 joins concurrent reads of the same small immutable file while each request independently checks access. No new persistent viewer cache appears in Cover Engine. Delegated responses still use `private, no-store` or `no-store`, and matching ETags go through authorization and file validation.
- Approval and crop changes invalidate the manifest and the affected file validators. Do not treat receipt revisions or object URLs as credentials. Continue to check viewer and edition access on the server before forwarding a request, including after a cached receipt. A title grant alone conveys no edition eligibility.

The following case-only fields are optional additions to v1.

| Field | Interpretation |
| --- | --- |
| `wrapGeometry` | `width`, `height`, `backEnd`, and `spineEnd` describe the printed area after outer bleed trim, with both folds rebased to the printable origin. Units are unscaled pixels. Layout from left to right is back, spine, front. The legacy admin `crop` remains in corrected-source coordinates, with optional `trim` distances. |
| `packaging` | `format` describes a declared physical DVD, Blu-ray or UHD release. Optional `packageType` describes `standard`, `steelbook`, `collector`, `transparent`, `digipak`, `multi_disc`, `season_set` or `franchise`. `selection` identifies the approved source as `edition` or `default`. The independent legacy `displayCase` remains available, and source-file resolution does not imply a physical package. |
| `discs` | Array of approved `{ number, texture }` entries, in order, when supplementary disc art is selected or the only approved image has a number other than one. The array describes approved artwork and does not assert the number of discs in the release. `textures.disc` remains the first available image for legacy open-case views and Disc Launch. |

Edition-specific selections stay separate from defaults. A verified requested-edition release suppresses verified default surfaces with a known conflicting physical format, product barcode or package type. An unresolved surface can still use an approved title-generic image or the viewer-authorized Jellyfin poster. Per-surface provenance identifies the selection. Package metadata does not create entitlement to a different title or edition. No new client rendering support for the package values is assumed.

## Import and review

1. In **Import**, choose the exact title and surface, then choose a local file or a direct image from a deployment-approved HTTPS origin. Use one full-sleeve scan per wrap and separate files for discs and paper inserts. Review the provider's permission before acquiring the original.
2. In **Review**, choose the candidate and optionally **Crop, orientation and source details**. Keep the back on the left. Rotate or mirror when required, confirm the actual fold marks, and enter the four bleed margins in corrected-image pixels. The complete image, boundary guides and extracted surfaces are available for comparison. Crop and rotation create derived files while retaining the original bytes.
3. Enter the known physical format, package type, region, artwork language and release identifiers. Only use verified retail status when the exact release and rights are confirmed. For a numbered disc import, enter the verified disc number before approval. Each approved disc number is a separate slot.
4. For the local pilot, open **Review** at `http://127.0.0.1:3210/admin#review`. Choose **Spectre**, **Interstellar**, **The Godfather**, **The Dark Knight**, or **Dune: Part Two**. Use **Artwork edition** to choose the active release. Select the latest **CE-20 · Cinematic** or **CE-20 · Collector** back and spine. In **Preview artwork**, use **Compare full wraps**, **Spines at shelf size**, or **Proposed with current selections** to inspect the paper and disc in the open case. The action bar remains visible while comparing candidates. Use **Previous approvals** to see restoration choices.

The pilot proposals are drafts. Existing Jellyfin imagery supplies the basic front, and previously approved selections keep priority. The private comparison gallery covers the retained CE-13 through CE-19 material where available and the CE-20 drafts, including actual-size shelf, closed-case and open-case previews. The only locally verified reference file for comparison was the supplied Spectre scan. Its exact retail edition was not certified.
