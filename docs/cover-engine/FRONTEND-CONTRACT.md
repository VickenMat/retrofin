# Project A artwork contract

Cover Engine remains optional. A missing service, denied item, absent selected surface or unavailable edition falls back to Project A's existing Jellyfin presentation. Client code can keep consuming the v1 manifest.

The CE-21 native theme overlay is a separate, optional mapping. See [native CSS mapping and security](CE-21-NATIVE-CSS.md) for the integration-owned attributes, CSS custom properties, viewer gateway boundary and fallback behavior.

## Per-user delivery

1. The Project A backend verifies the current Jellyfin user's permission to the stable item ID. Use that user's session and permission state, including current library restrictions. For an edition, also check that the requested media-source ID belongs to the authorized item.
2. After that verification, use `issueArtworkGrant(secret, mediaId, jellyfinUserId)` from `cover-engine/artwork-grant.ts` to produce the value for the `Authorization` header. The helper uses a versioned HMAC-SHA-256 format and issues a 45-second grant for one item and one stable Jellyfin user ID.
3. Send the grant from the Project A server to `GET /v1/media/:mediaId/manifest`. Pass the optional query `editionId` for the selected source. Cover Engine checks that the title is in its currently published scoped catalog. The grant cannot access admin operations, inspection records, unapproved candidates, original artwork or another item's textures.
4. Resolve any of `textures.front`, `textures.spine`, `textures.back`, `textures.disc` or optional `textures.interior`. Each contains a relative resource URL, dimensions, format and independent provenance. For the usual WebP variants, replace the `_1280` suffix with `_400` or `_192` for smaller delivery when that variant is present. Keep legacy non-suffixed resource URLs unchanged. To display the basic front cover, resolve the Jellyfin Primary image with the browsing user's Jellyfin authorization.
5. Deliver textures through the Project A server's user-authorized route. Check item access on each request, send a fresh item grant, and keep the Cover Engine response private and uncached across users. Keep the signing key and grant on the server. Use fixed approved Cover Engine addresses for the proxy.

Cover Engine verifies the integrity, expiry and item of each grant. Project A supplies and enforces the user permission decision. Cover Engine cannot infer a user's live access from its dedicated catalog account. For a Jellyfin library revoked at the engine account level, the catalog is cleared or updated when a connection check or synchronization detects the change. In the meantime, Project A must still use the browsing user's authorization on every route.

The grant stays distinct from the administrator cookie and token. Configure it with a shared operator-generated secret of at least 32 bytes, using `COVER_ENGINE_ARTWORK_GRANT_SECRET_FILE` or the [Compose integration override](../../cover-engine/compose.integration.yaml). Supply the same secret to Project A through its own protected server configuration. Use TLS for communication across a network boundary.

## Reusable contract tests

Run the item-grant tests from this repository with:

```sh
node --experimental-strip-types --test cover-engine/artwork-grant.test.ts
```

The fixture proves that approved front and insert textures load for the authorized item; another item, its texture, a draft, an original, other artwork routes, admin routes, altered grants and expired grants are rejected. Project A can reuse the request pattern and extend it with its own user ACL and proxy tests, including a denied user for the same catalog item.

The full [Cover Engine API](API.md) documents the administrator endpoints and existing v1 fields.

## Optional display metadata in CE-13

Jellyfin-backed v1 manifests may include `catalog.display`. Its `version: 1` shape provides `title`, optional `localizedTitle`, `originalTitle` and `releaseYear`, and optional normalized provider IDs shaped as `{ provider, source, value }`. `source` records the provider key Jellyfin supplied. `title` is the value suitable for display and generated packaging. `catalog.versions` keeps independent media-source IDs. Existing manifests, texture routes and viewer authorization keep the same v1 contract.

## Delivery revisions in CE-15

The v1 manifest adds a `revision` representing the effective selection, edition, display case and current Jellyfin front fallback. Each selected texture adds a `revision` that changes when its underlying object changes, including a manual recrop at the same URL. Readers may ignore these additive fields. Accept both default and edition-specific selections and keep URL shapes unchanged.

Manifest responses use `Cache-Control: no-store` and provide an ETag for the exact representation returned to that caller. Texture responses provide ETags and use `private, no-store` for viewer grants and `private, no-cache` for administrator sessions. A conditional request still requires current authorization and a readable file. The grant representation excludes drafts, private provenance and originals. For the live pilot and operator configuration, see [CE-15 live artwork delivery](CE-15-INTEGRATION.md).

## Stable CE-16 connection and size tiers

See [CE-16 Project A integration](CE-16-INTEGRATION.md) for the three server settings, the 24-character hexadecimal selection revision, tier selection, and tested Live Zeta refresh behavior. Keep the texture URL opaque when using the optional manifest `size` argument. A casing or tier change updates the representation ETag as needed. Current item authorization remains a prerequisite for all manifest and texture reads.

## CE-17 surface delivery profiles

Use one optional `profile=shelf|hover|case` manifest for the requested item and edition, then use the actual texture URLs in it. For tier details, readiness states and the Live Eta rear-face diagnosis, see [CE-17 frontend artwork delivery](CE-17-DELIVERY.md).

## Optional CE-18 shelf batches

The [CE-18 shelf delivery contract](CE-18-SHELVES.md) adds a bounded batch of individually authorized shelf or hover receipts. Existing v1 clients and case views are unchanged. Project A owns the viewer-side Jellyfin Primary cache. Cover Engine owns managed packaging and its derivatives.

## CE-19 batch window and six-face cases

See [CE-19 delivery and texture contract](CE-19-DELIVERY.md) for the larger signed shelf window, measured profile stages, cache ownership, material-independent texture references and optional corrected wrap geometry. The case shell's top, bottom and opening edge remain renderer-owned plastic.
## CE-20 additions

Use the existing item-scoped shelf and case requests. CE-20 adds optional physical package metadata, numbered approved disc references and bleed-trimmed wrap geometry to the case profile. Legacy texture URLs and `textures.disc` remain valid. See [CE-20 frontend integration](CE-20-INTEGRATION.md) for edition fallback rules, units and the native Jellyfin installation path.
