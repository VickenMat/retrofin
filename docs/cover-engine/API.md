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

## CE-9 additions

The v1 manifest retains its existing fields and media access checks. `textures.interior` and `surfaceProvenance.interior` are optional and appear for selected inserts. Front, back, spine, disc and insert refer to independent records. A Jellyfin Primary poster is still represented by `presentation: "basic"` with an absent managed front texture. Clients should resolve that image using the browsing user's Jellyfin authorization. See [fictional manifest examples](ce9-manifests.json).

| Operation | Behavior |
| --- | --- |
| `GET /v1/admin/overview` | Catalog totals, advertised Jellyfin posters, approved titles, per-surface coverage, recent activity, resource metrics and deduplicated storage by artwork status. SQLite size excludes uncheckpointed WAL bytes. |
| `GET /v1/admin/native-css/pilot` | Private version 1 mapping for the existing five-title pilot. Only approved supported surfaces get CSS rules. The mapping contains no artwork URLs. |
| `POST /v1/admin/native-css/export` | Admin-only `{items:[{mediaId,editionId?}]}` for up to 24 accessible pairs. Returns grouped and individual CSS with revision and availability metadata. |
| `GET /v1/admin/native-css/audit` | Aggregate movie identity, duplicate identifiers, edition evidence and artwork coverage from the in-scope local snapshot. No provider requests. |
| `PUT /v1/artwork/:id/disc-mask` | Admin-only `{enabled:boolean}`. Apply or undo the centered circular mask for a near-square unapproved and unpinned disc. Original bytes are preserved. |
| `GET` and `POST /v1/admin/generation/policy` | Read or change the persistent `{ "bulk": boolean }` setting. Bulk generation is disabled until an administrator enables it. Existing single-title operations and the explicit five-title pilot remain available. |
| `GET /v1/admin/library/catalog` | Twenty-four catalog titles per page. Filters include `q`, `libraryId`, `mediaType`, `primaryGenre`, `edition`, `region`, `caseFormat`, `provenance`, `pinned`, `complete`, `reviewStatus` and `sort`. `view=ids` returns up to 2,000 IDs and the full match count. |
| `GET /v1/admin/wanted` | Accepts `issue=generated\|resolution\|aspect\|edition\|unconfirmed\|failed`. Existing usable and authentic coverage views remain available. |
| `POST /v1/admin/wanted/ignore` | Use `kind: "item"` to suppress or restore all warnings of the given scope on a selected title. An issue name can be used as the scope for non-missing warnings. |
| `GET /v1/admin/activity` | Unified paginated queue and history, filtered by `q` and `status`. Returns timestamps, progress where available and a `hasNext` flag. |
| `POST /v1/admin/activity` | Set `paused`, or provide up to 100 IDs and either `action: "retry"`, `action: "cancel"` or `priority: 0\|1`. Running cancellation completes at a processing boundary. |
| `POST /v1/admin/generation` or `/bulk` | Requests missing surfaces as review candidates by default, with optional `interior` kind. Trusted callers can explicitly preapprove gap filling with `review: false`. Existing and protected selections retain priority. |
| `GET /v1/media/:id/artwork-history` | Returns the last 25 prior selections. Reuse the confirm endpoint to restore one, subject to protection on the current selection. |
| `PUT /v1/artwork/:id/orientation` | Accepts `rotation: 0\|90\|180\|270` and boolean `mirror`. Refreshes derivatives while preserving the original. |
| `PUT /v1/artwork/:id/release` | Accepts `edition` and `region` strings. Empty strings clear each label. |
| `POST /v1/artwork/:id/reject` | Removes an unselected candidate from open review while retaining the artwork. |
| `POST /v1/admin/cache` | Use `remove: false` to preview reclaimable derivatives and `remove: true` to remove only unreferenced derivative files. |

All these routes require an authorized administrator session. Mutations enforce the configured request origin and the administrator request header. Project A may continue to consume v1 manifests without implementing the admin routes.

## CE-10 additions

Read responses preserve the version 1 field names. `displayCase` adds a precise case preference while `suggestedCase` retains existing case categories. `editionId` identifies an optional scoped edition selected from `catalog.versions`. A title's declared production countries, audio languages and digital dimensions remain separate from its physical case preference.

| Operation | Behavior |
| --- | --- |
| `POST /v1/admin/jellyfin/connection` | Tests `url`, `username` and `password` against an operator-approved origin. Persists only the verified scoped session credential. |
| `GET /v1/admin/jellyfin` | Keeps existing connection data and adds setup availability and per-run failed-detail counts. Use the existing test, settings, sync and cancel operations. |
| `GET /v1/media/:id/manifest?editionId=…` | Resolves the current title's approved edition artwork using the default selections as additional eligible choices. Unknown edition IDs are rejected. |
| `GET /v1/media/:id/artwork-history?editionId=…` | Reads prior selections in the requested scope. Omit the query for default history. |
| `POST /v1/artwork/:id/confirm` | Accepts optional `editionId` alongside `pin`. |
| `POST /v1/admin/posters` | Admin-only, explicit cache fill for up to 24 visible media IDs. A following Library or Wanted page can reference the resulting admin-only thumbnails. |
| `GET /v1/admin/library/catalog` | Adds production `country` and audio `language` filters and per-surface status. |
| `GET /v1/admin/generation/estimate` | Returns the median of recent visible successful job durations when at least three are available. This is observed work per title, with no guarantee about a new batch. |
| `POST /v1/admin/generation` and `/bulk` | Accept optional `useCatalogPoster: true` to use authorized source artwork during an explicitly requested job. |

For non-admin delivery, use a short-lived item artwork grant with the media manifest or selected texture GET routes. The grant view omits original URLs, unapproved alternate records and administrative provenance notes. The Project A server performs its individual-user authorization before issuing that grant. [Project A artwork contract](FRONTEND-CONTRACT.md)


## CE-11 administrator onboarding additions

| Endpoint | Purpose |
| --- | --- |
| `POST /v1/admin/jellyfin/connection/test` | Accepts `url` and `approvedOrigin`. The exact origin must be configured by the deployment operator. Tests public server identity without credentials and returns a short-lived `probeId` plus name and version. |
| `POST /v1/admin/jellyfin/connection` | The CE-10 fields remain accepted. The CE-11 UI adds `probeId`, tying credential verification to the tested URL and server identity. |
| `POST /v1/admin/jellyfin/scope` | Accepts the ID of one discovered library and reports estimated counts within that user's access. It does not publish or generate artwork. |
| `POST /v1/admin/jellyfin/review` | Accepts the successful manual `runId` for the current library selection, allowing the administrator to schedule sync after review. |
| `GET /v1/admin/jellyfin` | Adds run IDs, progress, the eligible manual review ID and the schedule-unlocked flag. `?summary=0` omits artwork aggregates for progress polling. |

The existing v1 manifest and artwork grant routes keep their established contract. See [Project A contract tests](FRONTEND-CONTRACT.md#reusable-contract-tests).

## CE-13 synchronization diagnostics

`GET /v1/admin/jellyfin/diagnostics` returns a bounded report for the active or most recent run. It requires administrator authentication. It contains the run ID, outcome, discovered and processed counts, retry and quarantine counts, and sanitized request or validation events. It must be fetched separately from lightweight progress polling. A conflicting mutation can return HTTP 409 while the current operation finishes or cancels.

The existing history `counts.failed` counts quarantined items and retains its numeric shape. Progress adds `processed`, `expected`, `offset`, `limit`, `elapsedMs`, `retries` and `cancelling`. Successful history records may add normalization, transaction and request timing metrics.

`POST /v1/admin/jellyfin/restore` can make the last manually synchronized one-library catalog available again after restart. It checks the current authorized Jellyfin library and item IDs against the saved inventory. A difference requires a fresh synchronization. Recovery does not start artwork jobs, enable scheduling or create a sync run.

## CE-14 packaging review and acquisition

The v1 manifest keeps independently selected front, spine, back, disc, and optional interior textures. The review and acquisition routes require the administrator session and the existing mutation origin checks. Edition selectors accept a known Jellyfin source ID for the requested title. Delegated artwork grants cannot use these routes.

| Route | Behavior |
| --- | --- |
| `GET /v1/admin/review/titles` | Group approved artwork and outstanding candidates by visible catalog title. |
| `GET /v1/admin/review/{id}` | Return candidate provenance and preview derivatives, the active manifest, edition choices and prior approval history. Accepts `editionId`. |
| `POST /v1/admin/review/{id}` | Atomically `approve`, `reject`, or `restore` selected `artworkIds`. Optionally accepts `editionId` and `pin`. Restore requires a prior selection for the active edition. |
| `POST /v1/admin/review/{id}/wordmark` | Stage administrator-supplied transparent PNG title lettering using the binary upload format. Used for generation when no Jellyfin logo is available. |
| `POST /v1/admin/artwork/import-url` | Acquire an approved direct raster URL into the selected title's review candidates. Requires `mediaId`, `kind`, `url` and `authorized: true`. |
| `GET` / `POST /v1/admin/generation/redesign` | Return the existing five-title redesign plan or explicitly queue it by media ID. Produces review-only candidates and retains prior versions. |

`generation.composition`, `sources`, `warnings`, `renderMs`, `cpuMs`, and `qualityWarnings` are optional administrator record fields. They do not change the delegated v1 texture format. An uncertain automatic wrap crop requires manual confirmation before approval.

### CE-15 artwork delivery and import

- v1 media manifests include the effective `revision`, per-texture revisions, and a `selection` value of `edition` or `default` on surface provenance. ETags validate exact responses after authorization. Texture URL paths stay compatible with existing readers.
- `GET /v1/admin/review/:mediaId` includes whether the server accepts viewer grants and any explicitly recorded case format for preview geometry.
- File import accepts the optional `physicalFormat` query parameter. Approved direct URL import accepts the same field in JSON. Valid values are `dvd`, `bluray` and `uhd_bluray`. This is operator-supplied physical format and guides initial crop suggestions.
- The release metadata update accepts an optional `upcEan` string. Valid lengths are 8, 12, 13 and 14 digits with a GS1 check digit. An empty string removes the value and omission preserves it. The value records an administrator-supplied identifier for corroboration during edition review.

### CE-16 delivery

- `GET /v1/media/:mediaId/manifest?size=192|400|640|1280` selects a precomputed rendition, including independent back, spine, disc and insert textures. The default remains 1280 and the selection revision stays identical across sizes. The ETag validates the exact response.
- Delegated manifests omit originals, alternates and private provenance. The server reuses only the redacted representation, keyed by title, edition, size and current revision. Entry and byte limits bound memory use. Authorization precedes reuse and conditional response evaluation.
- `GET /v1/admin/overview` reports the server-local viewer manifest cache's hits, misses, entries and payload bytes. `GET /v1/admin/review/:mediaId` provides effective selection metadata for pinned indicators and authentic wrap geometry.
- Cache maintenance removes only unreferenced recognized derivatives, including unused wrap previews. Referenced objects and originals remain available to current selections and review history.

### CE-17 readiness and integrity

- The optional single-title manifest `profile` projects shelf, hover or complete case surfaces and adds `readiness`. The earlier numeric tiers and default v1 fields remain available. Profiles are compact representations and still require normal item authorization.
- The admin-only `GET /v1/admin/review/:mediaId/delivery` accepts the existing optional `editionId`. It returns the selection revision, status, dimensions, format and byte count for the case renditions. Status is `readable`, `unavailable`, `size_mismatch`, `catalog` or `missing`. No filesystem path is returned.
- Texture reads check saved byte length before returning content or 304. A mismatch yields HTTP 409. The engine does not silently select a different candidate.

### CE-18 bounded shelf delivery and preparation

- `POST /v1/artwork/shelf-manifests` accepts one existing item grant per requested title and returns ordered shelf or hover receipts. It is limited to 24 title/edition pairs and supports per-item validators. See the [CE-18 shelf contract](CE-18-SHELVES.md).
- `GET /v1/admin/shelf` returns bounded preparation state, manifest-cache counters and tracked derivative bytes. Adding up to 24 `id` query parameters checks the current title's default front and spine and reports their source and rendition state.
- `POST /v1/admin/shelf` uses the normal administrator authentication and origin checks. Send `{ "action": "prepare", "mediaIds": [...] }` for up to 24 authorized titles, or `pause`, `resume` or `cancel` as the action. The worker creates only missing 400-edge local front and spine derivatives for already approved artwork.

### CE-19 delivery additions

- The existing `POST /v1/artwork/shelf-manifests` accepts up to 100 items with at most 96 KiB of JSON and returns CE-18 receipts unchanged. `Server-Timing` reports aggregate grants, index and projection stages.
- The `case` profile may add `wrapGeometry` when the front, spine and back share one cropped wrap. It reports corrected image width, height and seam positions as pixel counts. Plastic shell faces have no artwork references. See the [CE-19 contract](CE-19-DELIVERY.md).
