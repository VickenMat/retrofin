# Local API v1

Default base: `http://127.0.0.1:3210`. The server binds only to loopback. The fixed fictional media IDs are `fictional-copper-planet`, `fictional-blue-orbit` and `local-reference`. Artwork routes require the `rf_cover` HttpOnly, SameSite=Strict session cookie. Each mutation additionally requires an exact same-origin `Origin` header and `X-Cover-Admin: 1`. The admin page handles these details after the terminal token is entered. The token is generated on every start and is never sent to the frontend demo.

| Method and route | Purpose |
| --- | --- |
| `GET /health` | Public process health only; no media data. |
| `GET /admin` | Local admin page. |
| `POST /v1/session` | JSON `{ "token": "..." }`; sets session cookie. |
| `GET /v1/media/{mediaId}/manifest` | Versioned artwork manifest. |
| `GET /v1/media/{mediaId}/artwork` | Alias for the manifest. |
| `POST /v1/media/{mediaId}/artwork?kind=full_wrap` | Raw image bytes, `application/octet-stream`; validates, stores and returns a review record. `kind` may also be front, back, spine, disc or interior. |
| `GET /v1/artwork/{artworkId}` | Review metadata, crop and available image variants. |
| `GET /v1/artwork/{artworkId}/file/{variant}` | Authorized original or derivative image bytes. |
| `PUT /v1/artwork/{artworkId}/crop` | JSON `{ "backEnd": 970, "spineEnd": 1078 }`; reprocesses a full wrap. Boundaries are source-image x coordinates. |
| `POST /v1/artwork/{artworkId}/confirm` | JSON `{ "pin": true }`; selects artwork for its kind and optionally pins it. |

The `version: 1` manifest contains `mediaId`, `suggestedCase`, `availability` (`missing`, `pending_review`, `ready`), `acquisitionStatus`, `selectedArtworkId`, `textures`, `authenticity`, `provenance`, `crop` and `alternates`. `textures` contains nullable `front`, `back`, `spine`, `disc` and `original`. Each texture has an opaque URL, pixel width/height, byte size, format, artwork ID, authenticity and provider. Full-wrap front/back/spine and an independently confirmed disc can coexist. `original` is the complete wrap only. Texture URLs are relative to the same authenticated API origin; never concatenate local filesystem paths.

The derivative suffix `_192`, `_400`, `_640` or `_1280` means maximum **longest edge in pixels**. The server never upscales. A missing texture is `null`. A consumer should time out or catch failed manifest/image requests and use its existing Jellyfin image and basic CSS case fallback. Browsing must not start provider searches. [Ready](../../cover-engine/fixtures/sample-ready-manifest.json) and [missing](../../cover-engine/fixtures/sample-missing-manifest.json) fictional examples are checked into the repo; their IDs and URLs are illustrative and do not reference real art.

The current token and fixed catalog are development controls, not Jellyfin permission enforcement. Before any non-loopback deployment, replace them with authenticated users and per-item authorization, including checks on each image route. Keep provider credentials server-side. CE-4 adds local rescan and candidate review routes below; automated cache eviction is not implemented.

## CE-4 additive admin routes

All routes below require the existing session cookie; mutations also require same-origin `Origin` and `X-Cover-Admin: 1`. The v1 media manifest shape and existing routes remain compatible. Import roots are shown by opaque ID and label; raw paths and job source paths are not returned.

| Method and route | Purpose |
| --- | --- |
| `GET /v1/admin/overview` | Actual artwork, job, review, catalog-missing and tracked cache counts; scan times. |
| `GET /v1/admin/import-directories` | Configured directory labels and scan state. |
| `POST /v1/admin/import-directories` | Add root with `{ "path": "/absolute/path", "intervalMs": 300000, "autoApply": false }`. |
| `POST /v1/admin/import-directories/{id}/scan` | Manual reconciliation. |
| `POST /v1/admin/import-directories/{id}/disable` | Stop watching/scanning a root. |
| `GET /v1/admin/jobs` | Import jobs without source paths. |
| `GET /v1/admin/library` | Safe metadata for imported artwork candidates and selections. |
| `POST /v1/admin/jobs/{id}/retry` | Retry a failed/cancelled job. |
| `POST /v1/admin/jobs/{id}/cancel` | Cancel a pending job. |
| `POST /v1/admin/jobs/{id}/approve` | `{ "mediaId": "...", "pin": false }` approves a review candidate. |
| `GET /v1/admin/wanted` | Missing kinds and authentic-art status for fixture catalog. |
| `GET /v1/admin/providers` | Local provider state and disabled external-provider placeholders. |

The optional `provenanceNote`, `rightsNotes` and `release` fields extend record and manifest provenance. Consumers that only read CE-3 fields continue to work. The `wanted` endpoint uses only the mock catalog until a permission-aware Jellyfin catalog adapter exists.

## CE-5 generation routes and manifest additions

Generation is an authenticated administrative operation. The existing session cookie, exact same-origin `Origin` and `X-Cover-Admin: 1` rules apply to mutations. The server returns `202` when a request is queued; browsing requests never start generation.

| Method and route | Purpose |
| --- | --- |
| `GET /v1/admin/generation/templates` | Available fixed templates and dimensions. |
| `GET /v1/admin/generation/jobs` | Persistent generation job status and errors. |
| `POST /v1/admin/generation` | Queue `{ "mediaId": "fictional-copper-planet", "template": "classic_dvd", "kinds": ["front","back","spine","disc"], "explicit": false }`. Template and kinds can be omitted. |
| `POST /v1/admin/generation/bulk` | Queue up to 100 fixture IDs in `mediaIds` with the same optional template/kinds/explicit fields. |
| `POST /v1/admin/generation/jobs/{id}/retry` | Retry a failed generation job. |
| `POST /v1/admin/generation/jobs/{id}/cancel` | Cancel a queued/retry job. |

The existing manifest remains `version: 1`. Its existing fields and texture URLs retain their meanings. Optional `surfaceProvenance` maps `front`, `back`, `spine` and `disc` to artwork ID, provider, authenticity, template and disc number. Optional `generation` reports the latest job status and template. `alternates` may contain template and disc number. The authenticated artwork detail route also exposes generation provenance. Consumers that ignore these fields remain compatible.

## CE-6 Wanted and catalog

The existing authenticated routes and v1 manifest remain in use. The manifest may add `presentation: "basic"` when the client should present its existing catalog poster. The front texture is nullable as before. Existing selected local and pinned textures remain available through the same routes. No manifest read starts a generation job.

- `GET /v1/admin/catalog` lists item IDs and labels for the admin picker.
- `GET /v1/admin/wanted` without parameters returns the legacy array shape with additive fields. With query parameters it returns `items`, `total`, `catalogTotal`, `page`, `pageSize`, `pages` and per-scope, per-kind open `counts`.
- Query parameters include `scope=usable|authentic`, `kind`, `q`, `mediaType`, `caseFormat`, `availability`, `reviewStatus`, `generationStatus`, `primaryGenre`, `sort=title|title_desc|year|missing`, `page`, `pageSize` (maximum 100), and `ignored=1`.
- `POST /v1/admin/wanted/ignore` takes `{ "mediaIds": ["fictional-copper-planet"], "kind": "full_wrap", "scope": "authentic", "ignored": true }`. Set `ignored` to `false` to restore the warning. Up to 100 IDs can be submitted per request. Session, origin and admin header checks apply.
- Confirming artwork that would replace a protected selected record returns an error and keeps the existing selection.

See [CE-6 administration and snapshot format](CE-6.md).

## CE-7 local session and paged admin resources

`POST /v1/session` retains its token request and authentication response. The `rf_cover` cookie now contains an opaque session ID issued by the server. Authenticated `GET /v1/session` returns the current mode. `POST /v1/session/local` issues the per-port development cookie only on the explicit loopback development launch, with exact origin, admin marker, Fetch Metadata, and direct socket checks. See [CE-7 administration](CE-7.md).

The v1 manifest and surface URLs retain their existing shape. Each of `front`, `back`, `spine`, and `disc` is independently nullable. A null front with `presentation: "basic"` lets the frontend use its own catalog poster while loading any other available textures. Per-surface provenance describes the actual available image.

- `GET /v1/admin/catalog` preserves the unpaged array. Query by `q`, `mediaType`, `seriesId`, or exact `id` and provide `page` and `pageSize` for a paged response. `view=ids` returns the catalog IDs for an administrator's bulk action.
- `GET /v1/admin/library` retains the legacy array and accepts `mediaId` and title search `q`. Supply `page` for `items`, `total`, `page`, and `pages`. A record can include a derived `preview` URL.
- `GET /v1/admin/wanted?view=ids` accepts existing Wanted filters and returns the full filtered set of IDs for a bulk action.

## CE-8 Jellyfin integration and Project A

The optional `catalog` object is additive within manifest version 1. The existing `suggestedCase`, `presentation`, `textures` and `surfaceProvenance` fields retain their meanings. In a Jellyfin-backed catalog, `catalog.source` is `jellyfin`. The object can contain `caseOverride`, `chapters` (`title`, `startMs`), `episodes` (Jellyfin ID, number, title and optional synopsis), `episodeCount`, `versions`, `imageTags`, `backdropTags` and `sync` (`lastSuccessfulAt` in epoch milliseconds and `syncing`). Movie, season and collection poster tags use the same representation. Chapters are data for a future insert layout. Backdrop tag array order is the image index. The object has no direct image URLs or credentials.

Project A should resolve image tags with its own authorized Jellyfin client and check the viewer's permission before serving Cover Engine textures. A basic front and independently available back, spine, or disc can be rendered together. Missing, deleted, or inaccessible IDs may return 404; callers should clear stale metadata or art for those IDs. Existing development token and local-unlock sessions retain their CE-7 behavior.

| Administrator route | Behavior |
| --- | --- |
| `GET /v1/admin/jellyfin` | Configuration state, tested capability and version, accessible libraries, settings, sync history, and artwork counts. |
| `POST /v1/admin/jellyfin/test` | Verify the configured server, scoped login and library access. |
| `POST /v1/admin/jellyfin/settings` | Save `selected` library IDs, `automatic` and `intervalMinutes` (5–1440). |
| `POST /v1/admin/jellyfin/sync` | Queue reconciliation and return 202. A body with `full: true` requests fresh details. |
| `POST /v1/admin/jellyfin/cancel` | Cancel an in-flight test or sync. |
| `PUT /v1/admin/jellyfin/case/{id}` | Set `caseType` on a visible item. Use `null` to restore the automatic case. |

Mutations require the existing Cover Engine session, exact Origin and admin request marker. Connection settings and credential files are configured server-side. [Setup and permission boundaries](CE-8.md)
