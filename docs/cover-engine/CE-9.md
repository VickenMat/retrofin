# Cover Engine CE-9

CE-9 is an optional, standalone artwork administration service. Run `npm run cover:dev` and open [the local administration page](http://127.0.0.1:3210/admin). The explicit development command unlocks the interface through a same-origin session on IPv4 loopback. Ordinary deployments require an administrator token file.

## Administrator workflow

1. Open **Jellyfin** to test the operator-configured server, inspect diagnostics, select the accessible libraries, and run or schedule a synchronization. A catalog snapshot or the built-in fictional catalog can also supply titles.
2. Use **Library** to browse the poster grid or compact table. The catalog includes titles with basic or missing artwork. Filters cover libraries, media type, genre, case format, edition, region, pinned state, review state, provenance and completeness. Title selection opens a physical case preview, surface-by-surface inspection and previous selections.
3. Use **Wanted** to find missing usable or authentic artwork. Additional views show generated surfaces, size and aspect warnings, edition mismatches, unconfirmed imports and processing failures. Filter by surface and dismiss a warning or an entire title in that view. Restore it from the ignored view. A Jellyfin Primary image is a usable front cover even when authentic packaging is missing.
4. Import artwork in **Import**, or explicitly request generation in **Library**, **Wanted** or **Queue**. Bulk requests confirm the affected count and are submitted in batches of 100, with at most 2,000 targets per operation. Generated candidates appear in **Review** for approval.
5. Inspect the original or a corrected preview. Zoom, rotate, mirror or adjust a wrap crop. Approve or reject the candidate, choose its edition and region, or pin the selection. Stored source bytes remain immutable. Prior approvals remain available for restoration subject to pin and authenticity protection.
6. Use **Queue** to pause or resume new work, change priority on queued jobs, inspect progress and errors, retry failed jobs, or cancel processing. Cancellation of active jobs is cooperative and may wait for the current image operation to finish. An interrupted job returns to the persistent queue after a restart.
7. Use **Settings** to check the derivative budget or reclaim unused derivatives. Cleanup scans content-addressed directories and retains every derivative referenced by an artwork record, including historic, rejected, selected and pinned records. It retains all originals.

Dark, light and system themes, the sidebar state and the library layout are local display preferences. Automatic overview refreshes run every 30 seconds while visible. Active Jellyfin synchronization updates its page about every 1.5 seconds. Background tabs suspend periodic browser refreshes.

## Artwork policy

Evaluate each selected surface in order.

| Priority | Source |
| --- | --- |
| 1 | Pinned artwork |
| 2 | Approved authentic packaging |
| 3 | Approved user-authorized artwork |
| 4 | Existing Jellyfin Primary artwork for the front |
| 5 | Administrator-approved generated candidates |
| 6 | Basic case geometry and a neutral placeholder for missing surface textures |

A selected wrap supplies front, spine and back independently. A disc or insert can be selected alongside a Jellyfin front. The engine passes Jellyfin image tags through its scoped manifest and Project A resolves the poster with the browsing user's own Jellyfin authorization. The standalone admin shows a basic case when only an upstream poster is available. Catalog synchronization does not download upstream images.

Generation keeps a 2D package layout and template version in its provenance. Backs use available synopsis, people, genres, runtime and file specifications. Inserts use real episode or chapter metadata when supplied, and use the available synopsis or title otherwise. Discs show a disc position only when a disc count is present. No retail barcode is generated. Templates contain no invented episode titles, chapters, certifications, special features or product IDs.

Wanted size and aspect checks are review hints. The longest edge threshold is 640 px, with a 35 px minimum width for spines. Cover aspect ratios outside 0.50–0.95, spine ratios above 0.28, and disc ratios outside 0.85–1.15 are flagged. Historical selections and rejected artwork remain accessible for explicit review or restoration, while the open review count excludes them.

## Jellyfin 12.1 contract

The published Server 12.1 schema identifies itself as 12.1.0 and documents `System/Info/Public`, `Users/AuthenticateByName`, `Users/Me`, `UserViews` and `Items`. The adapter reads the server's declared name and version and restricts title queries to the scoped user's accessible library IDs. Generic views include the reported Collections configuration, which can be represented as `unknown`, `folders` or an unset collection type. Catalog membership can include more than one library. Live TV types are excluded. The separate Jellyfin Web 12.1 release supplies the administration UI version and is outside the service API handshake. [Jellyfin Server 12.1 OpenAPI](https://sgp1.mirror.jellyfin.org/main/openapi/stable/jellyfin-openapi-12.1.json), [Server release](https://github.com/jellyfin/jellyfin/releases/tag/v12.1), [Web release](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.1).

On each sync, the adapter rechecks the credential and visible libraries, enumerates scoped inventory in pages, and requests details only when the upstream Etag changes or is absent. It does a full reconciliation after 24 hours or by request. Enumeration catches deletions and membership changes. The database is bound to the initial server and user. On startup, the Jellyfin catalog remains closed until the scope is verified. Authorize each browsing user independently in the RetroFin integration.

Fixture tests cover multi-library membership, changing Etags, Jellyfin-scope denial, restart, an Other-type Collections library, and the absence of unauthorized catalog and image requests. The actual VM-NAS deployment and its 774 movies, 193 series, 9,942 episodes, and 106 collections were outside this verification.

## Verification and remaining work

- The processing budget is shared by manual requests, watched imports, generation and exclusive cache maintenance. Eco uses one processing worker and one libvips thread. Balanced permits one or two workers. Performance permits up to four workers and raises the risk of memory pressure on the shared NAS. Active generation and watched discovery are capped at 2,000 queued/in-progress jobs each. Finished job history is periodically retained up to 10,000 entries per queue. Pending review is preserved.
- SQLite stores artwork revisions, selections, queue status, job activity, cache reservations and catalog synchronization state. Coverage is recomputed after changes to the catalog or artwork, then served from a revision-bound snapshot. The activity counts have a short refresh interval. Artwork responses stream files, and catalog thumbnails use 192 px WebP derivatives.
- Unconventional package proportions may trigger a review hint. An item exposes one selected result per surface, with edition labels and history. Independent simultaneous case manifests for multiple editions of a single Jellyfin item remain outside CE-9.
- Chrome, Firefox and WebKit exercised both local hostnames and all nine admin pages at desktop and phone widths. Additional browser flows covered theme/layout persistence, surface previews, rotation and queue pause/resume. The browser engine used the local installed Chrome and Playwright Firefox and WebKit.
- All 46 tests passed, including proxy authentication, local sessions, cancellation, quota protection, cleanup, v1 compatibility and restart recovery. Strict TypeScript checks and the production build passed. The npm audit reported zero vulnerabilities. No lint script is configured.
- The Docker Compose configurations passed validation. Building and exercising an isolated container require a running Docker daemon. Linux, Intel 8505, Btrfs and shared playback/transcoding performance remain unmeasured. The shared fixture and service exceeded 350 MB with a 100,000-title catalog.
- See [performance measurements](PERFORMANCE.md#ce-9), [v1 API additions](API.md#ce-9-additions), [fictional manifest examples](ce9-manifests.json) and [deployment instructions](DEPLOYMENT.md).
