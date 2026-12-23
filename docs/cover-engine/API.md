# Future API contract (design, not exposed)

All endpoints require an authenticated Jellyfin identity and a permission check for the requested item. The current prototype exports TypeScript functions only.

`GET /v1/media/{itemId}/artwork` returns `itemId`, `suggestedCase`, `acquisitionStatus`, `selectedArtworkId`, `alternates[]` and `artwork[]`. An artwork entry contains `id`, `kind`, `authenticity`, `pinned`, `provider`, `sourceUrl` when permitted, `acquiredAt`, `original: {url,width,height,format,bytes,hash}`, `crop: {backEnd,spineEnd,confidence}`, and `derivatives` keyed by target longest edge. Individual front, back, spine, disc and interior URLs are derived from the selected record; unavailable pieces are `null`. URLs must be opaque, permission-checked routes rather than local file paths.

`GET /v1/artwork/{id}/file/{variant}` streams an authorized image. Variants are `original`, `front`, `back`, `spine`, `disc`, `interior`, or `{part}_{longestEdge}`. The edge number is the **longest edge in pixels**, not width or height. Responses should support ETag and private cache control.

Administrative operations planned: `POST /v1/import`, `POST /v1/media/{id}/rescan`, `GET /v1/reviews`, `POST /v1/reviews/{id}/decision`, `POST /v1/artwork/{id}/select`, `POST /v1/artwork/{id}/pin`, `PUT /v1/artwork/{id}/crop`, `GET /v1/jobs`, and `GET /v1/cache`. Mutations need CSRF protection when cookie-authenticated, audit logs and owner/admin checks. No administration UI is implemented.
