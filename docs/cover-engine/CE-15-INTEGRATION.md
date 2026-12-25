# CE-15 live artwork delivery

## Dune: Part Two

The live Movies snapshot has 774 items. The Cover Engine service matched the saved Jellyfin server identity, verified the dedicated non-admin account, and confirmed that the account can read Dune and its media source within Movies. Four default approvals were already present. The known Jellyfin edition has no artwork overrides, so it inherits all four default selections. An invalid edition returns HTTP 400.

| Surface | Current source | Live texture |
| --- | --- | --- |
| Front | Viewer-authorized Jellyfin Primary | Cover Engine front texture is empty |
| Back | Approved generated default, `2c970468…` | 904 × 1280 WebP |
| Spine | Approved generated default, `2a7c7c96…` | 113 × 1280 WebP |
| Disc | Approved generated default, `5cf29a6b…` | 1000 × 1000 WebP |
| Insert | Approved generated default, `f52c1826…` | 904 × 1280 WebP |

The Project A live development gateway on port 5175 was launched without the three `RETROFIN_COVER_ENGINE_*` bridge settings. At startup its artwork bridge initializer returns no bridge when these settings are absent, and the gateway reports `coverArtwork: false`. The Cover Engine on port 3210 also lacked a configured grant key before CE-15. With those startup conditions Project A uses its own case fallback. A separate fixture service on 3212 does not have the live catalog. There was no edition mismatch, missing file, or failed approval in the Cover Engine. This diagnosis comes from the running processes and their startup code. The owner's existing viewer session was outside this verification.

With the new local signing configuration, the live server returned v1 manifests and all four textures for the default and known edition. Manifest ETags and texture ETags returned 304 on authorized revalidation. The default revision began `UjXUQuZgW5pQ` and the selected-edition revision began `WU-zeEwLGOeH`. The unchanged Project A Live Delta bridge from `ce67e30eef7b81aa33281435a0f375ebb065e2df` successfully parsed both manifests, produced viewer proxy URLs and fetched every selected surface at 640 px. The validation used an authorized item read against the live server before issuing a grant. Anonymous and expired conditional requests returned 401. Another title, draft artwork, and administrative routes returned 403. Project A still enforces the viewing user's Jellyfin access on every manifest and texture request.

## Project A handoff

Cover Engine's local development environment now points to a separate, protected artwork signing key. The three Project A settings are in the owner-private, ignored `.cover-engine-data/project-a.env` in the Cover Engine worktree. The file contains a path to the key. Use this file on the Project A **server**, then relaunch the existing live preview with its current ports and other settings. Set `COVER_ENGINE_WORKTREE` to the Cover Engine worktree path. From the shell that launches Project A, load the file with `set -a`, `source "$COVER_ENGINE_WORKTREE/.cover-engine-data/project-a.env"`, and `set +a` before running its usual launch command. Keep the key local to the same operator and process boundary.

After relaunch, open Project A as an authorized Movies viewer. Its authenticated catalog session should report `coverArtwork: true`. Open Dune: Part Two and verify the back, spine, disc and insert requests through `/catalog-api/cover/` while the front remains the Jellyfin poster. The already-running Project A process needs this separate operator action. CE-15 verified the bridge implementation against the real Cover Engine, and left the Project A process and worktree alone.

## Wire compatibility

Existing v1 fields and texture routes remain valid. The new optional fields are described in the [Project A contract](FRONTEND-CONTRACT.md) and [API reference](API.md). The gallery was generated from the authorized local snapshot and remains in ignored local storage.
