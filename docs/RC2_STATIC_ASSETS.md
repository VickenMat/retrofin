# RC2 static assets and privacy

The public distribution uses HTTPS at cdn.jsdelivr.net when installed with the pinned import. Each theme has a same-origin relative asset allowlist. The browser fetches the artwork it needs as themed native surfaces appear. The base themes have no dependency on the optional grip or Cinematic assets. The logo, three header icon masks and vector sleeve/tray layers are original static decoration. The theme uses local font fallbacks. The offline stylesheets embed the applicable images and make zero theme-origin requests. Jellyfin continues to make its own catalog, artwork, authentication and playback requests.

The distribution audit checked repository scope, all hosted CSS URL tokens, allowed relative asset paths and file extensions, and the exact response bytes and MIME types of all 46 pinned CSS and image files. The CSS and decorative files are free of credentials, tokens, private server URLs, private library identifiers, analytics and third-party tracking. Native viewer images stay on the viewer's Jellyfin server. CDN requests disclose standard request information to the CDN and may include referrer information according to the client and server policy. The offline paste removes that CDN contact. Keep manually assigned private artwork and CSS out of a publicly hosted bundle.

## Stylesheets

Gzip figures use local gzip over the content bytes. Actual network compression depends on client and server. The hosted size table excludes the separately cached static images.

| Theme | Hosted bytes | Hosted gzip | Offline bytes | Offline gzip |
| --- | ---: | ---: | ---: | ---: |
| video-store | 125873 | 15976 | 321360 | 162086 |
| home-cinema-light | 126275 | 16122 | 282436 | 132410 |
| home-cinema-dark | 126227 | 16131 | 284806 | 134177 |

## Shipped images

Dimensions are source dimensions. The memory column estimates one RGBA surface at those dimensions. SVGs rasterize at the rendered size. The estimate excludes compositor surfaces, decoded copies, GPU allocation and browser cache policy. Room display dimensions follow the user viewport. Brick tiles repeat at their configured CSS scale, the ceiling and floor span the viewport, category images fit their card, and the sleeve, disc, tray and liner take the dimensions of the selected case. The grip scales to the hovered case. Wall, ceiling and floor are WebP for photographic detail. Masks, logos, grip layers and geometric plastic use SVG where vector scaling keeps edges clean. Optical coatings use alpha WebP for smooth fine detail.

The matched Chrome cold-artwork window records paint, raster, decode, GPU and network data across the complete visible range. The capture cannot reliably attribute raster and GPU times to individual files. Browser resource timings record fetched decorations independently of private native artwork. Embedded offline images share the stylesheet transfer and eliminate independent CDN waterfalls. The brick source is 640 × 640 in RC2.

| File | Bytes | Gzip bytes | Intrinsic pixels | RGBA estimate MiB | Referencing stylesheets |
| --- | ---: | ---: | --- | ---: | --- |
| `booklet.svg` | 2207 | 889 | 180 × 250 | 0.17 | home-cinema-dark, home-cinema-light, video-store |
| `brick.webp` | 36418 | 36451 | 640 × 640 | 1.56 | video-store |
| `carpet.webp` | 6934 | 6957 | 256 × 256 | 0.25 | video-store |
| `cinema-booklet.webp` | 2402 | 2425 | 251 × 350 | 0.34 | cinematic |
| `collections.webp` | 20212 | 20240 | 320 × 467 | 0.57 | home-cinema-dark, home-cinema-light, video-store |
| `dark-ceiling.webp` | 6760 | 6783 | 1152 × 142 | 0.62 | home-cinema-dark |
| `dark-floor.webp` | 13434 | 13457 | 1120 × 89 | 0.38 | home-cinema-dark |
| `dark-wall.webp` | 1448 | 1471 | 1254 × 58 | 0.28 | home-cinema-dark |
| `grip-front.svg` | 2422 | 899 | 510 × 324 | 0.63 | hand-grab |
| `grip-rear.svg` | 590 | 364 | 510 × 324 | 0.63 | hand-grab |
| `light-ceiling.webp` | 2668 | 2691 | 1120 × 63 | 0.27 | home-cinema-light |
| `light-floor.webp` | 18206 | 18234 | 1120 × 100 | 0.43 | home-cinema-light |
| `light-wall.webp` | 1072 | 1095 | 1254 × 20 | 0.10 | home-cinema-light |
| `live.webp` | 17608 | 17636 | 320 × 466 | 0.57 | home-cinema-dark, home-cinema-light, video-store |
| `logo-ink.svg` | 1147 | 687 | 638 × 111 | 0.27 | home-cinema-light |
| `logo.svg` | 1147 | 688 | 638 × 111 | 0.27 | home-cinema-dark, video-store |
| `movies.webp` | 18840 | 18868 | 320 × 466 | 0.57 | home-cinema-dark, home-cinema-light, video-store |
| `optical-cinema.webp` | 28838 | 28852 | 704 × 704 | 1.89 | cinematic |
| `optical-silver.webp` | 11006 | 11029 | 352 × 352 | 0.47 | home-cinema-dark, home-cinema-light, video-store |
| `rear-sleeve.svg` | 1722 | 749 | 135 × 190 | 0.10 | home-cinema-dark, home-cinema-light, video-store |
| `shows.webp` | 20542 | 20570 | 320 × 466 | 0.57 | home-cinema-dark, home-cinema-light, video-store |
| `store-ceiling.webp` | 8078 | 8101 | 1280 × 87 | 0.42 | video-store |
| `tray.svg` | 926 | 436 | 270 × 380 | 0.39 | home-cinema-dark, home-cinema-light, video-store |
| `walnut.webp` | 2112 | 2135 | 320 × 320 | 0.39 | home-cinema-dark |

[Artwork provenance](../native-css/assets/CE-24-STATIC-HANDOFF.md) · [Benchmark method](PERFORMANCE.md#live-psi-release-candidate) · [Install and uninstall](NATIVE_CSS.md)


## Observed CDN load time

The local browser test used Chrome on the clean fixture with fresh contexts for all three rooms, Cinematic and the optional grip. The measurement spans request start to transfer completion and includes client-to-CDN latency. The asset bytes are identical across the two RC2 commits. Home and Details naturally request only the assets used by visible surfaces. Live TV category artwork was absent from this fixture and has an independently verified public response. The private browser waterfall preserves individual request timings.

| File | Transfers captured | Median ms | Max ms |
| --- | ---: | ---: | ---: |
| `booklet.svg` | 18 | 48.5 | 84 |
| `brick.webp` | 3 | 81 | 87 |
| `carpet.webp` | 3 | 76 | 77 |
| `cinema-booklet.webp` | 7 | 60 | 83 |
| `collections.webp` | 5 | 80 | 116 |
| `dark-ceiling.webp` | 2 | 57.5 | 72 |
| `dark-floor.webp` | 2 | 61 | 77 |
| `dark-wall.webp` | 2 | 61.5 | 78 |
| `grip-front.svg` | 1 | 46 | 46 |
| `grip-rear.svg` | 1 | 46 | 46 |
| `light-ceiling.webp` | 1 | 48 | 48 |
| `light-floor.webp` | 1 | 52 | 52 |
| `light-wall.webp` | 1 | 54 | 54 |
| `logo-ink.svg` | 1 | 54 | 54 |
| `logo.svg` | 6 | 71 | 88 |
| `movies.webp` | 5 | 89 | 123 |
| `optical-cinema.webp` | 9 | 62 | 83 |
| `optical-silver.webp` | 26 | 47.5 | 84 |
| `rear-sleeve.svg` | 25 | 49 | 82 |
| `shows.webp` | 5 | 88 | 121 |
| `store-ceiling.webp` | 3 | 77 | 77 |
| `tray.svg` | 25 | 53 | 86 |
| `walnut.webp` | 1 | 52 | 52 |


The three inline header masks share their parent stylesheet request and use a 24 × 24 native vector view box. At intrinsic resolution one RGBA surface would be about 2.25 KiB. The designed desktop control is 40 × 40 CSS pixels with a smaller glyph mask inside it.

| Inline mask | SVG bytes | Gzip SVG bytes |
| --- | ---: | ---: |
| Search | 276 | 215 |
| SyncPlay | 358 | 253 |
| Cast | 388 | 268 |


The stock-versus-RC2 artwork comparison exercised the same native Home, Movies and Details sequence in fresh Chrome contexts. Stock made 26 distinct native image requests and RC2 made 25. The two runs transferred about 528 kB and 502 kB respectively. Both runs recorded zero repeated unbounded requests. Repeat timing is workload-specific. The distributed CSS references decorative files only and issues no item artwork requests.
