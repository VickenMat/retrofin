# Local API v1

Default base: `http://127.0.0.1:3210`. The server binds only to loopback. The fixed fictional media IDs are `fictional-copper-planet`, `fictional-blue-orbit` and `local-reference`. Artwork routes require the `rf_cover` HttpOnly, SameSite=Strict session cookie. Each mutation additionally requires an exact same-origin `Origin` header and `X-Cover-Admin: 1`. The admin page handles these details after the terminal token is entered. The token is generated on every start and is never sent to the frontend demo.

| Method and route | Purpose |
| --- | --- |
| `GET /health` | Public process health only; no media data. |
| `GET /admin` | Local admin page. |
| `POST /v1/session` | JSON `{ "token": "..." }`; sets session cookie. |
| `GET /v1/media/{mediaId}/manifest?size=400` | Versioned artwork manifest; optional size 192, 400, 640 or 1280 selects derivative longest edge (default 1280). |
| `GET /v1/media/{mediaId}/artwork` | Alias for the manifest. |
| `POST /v1/media/{mediaId}/artwork?kind=full_wrap` | Raw image bytes, `application/octet-stream`; validates, stores and returns a review record. `kind` may also be front, back, spine, disc or interior. |
| `GET /v1/artwork/{artworkId}` | Review metadata, crop and available image variants. |
| `GET /v1/artwork/{artworkId}/file/{variant}` | Authorized original or derivative image bytes. |
| `PUT /v1/artwork/{artworkId}/crop` | JSON `{ "backEnd": 970, "spineEnd": 1078 }`; reprocesses a full wrap. Boundaries are source-image x coordinates. |
| `POST /v1/artwork/{artworkId}/confirm` | JSON `{ "pin": true }`; selects artwork for its kind and optionally pins it. |

The `version: 1` manifest contains `mediaId`, `suggestedCase`, `availability` (`missing`, `pending_review`, `ready`), `acquisitionStatus`, `selectedArtworkId`, `textures`, `authenticity`, `provenance`, `crop` and `alternates`. `textures` contains nullable `front`, `back`, `spine`, `disc`, `interior` and `original`. Each texture has an opaque URL, pixel width/height, byte size, format, artwork ID, authenticity and provider. Full-wrap front/back/spine and an independently confirmed disc can coexist. `original` is the complete wrap only. Texture URLs are relative to the same authenticated API origin; never concatenate local filesystem paths.

The derivative suffix `_192`, `_400`, `_640` or `_1280` means maximum **longest edge in pixels**. The server never upscales. A missing texture is `null`. A consumer should time out or catch failed manifest/image requests and use its existing Jellyfin image and basic CSS case fallback. Browsing must not start provider searches. [Ready](../../cover-engine/fixtures/sample-ready-manifest.json) and [missing](../../cover-engine/fixtures/sample-missing-manifest.json) fictional examples are checked into the repo; their IDs and URLs are illustrative and do not reference real art.

The current token and fixed catalog are development controls, not Jellyfin permission enforcement. Before any non-loopback deployment, replace them with authenticated users and per-item authorization, including checks on each image route. Keep provider credentials server-side. Future administrative endpoints for rescan, candidate review and cache management are not implemented.
