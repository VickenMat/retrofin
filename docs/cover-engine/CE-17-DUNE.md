# Dune: Part Two rear face diagnosis

Cover Engine serves the selected, opaque Dune back correctly. The black face was reproduced in an isolated browser fixture built from the committed Live Eta markup and styles at `403ce5c8927955d3aa1918abb13d344ccafb7be4`, with its ordinary approved-artwork URL and the exact signed back response. No Project A files or running processes were changed.

## Verified live delivery

- The saved read-only Movies account confirmed the server identity, Dune item and media source against Jellyfin. Both default and known edition resolved the existing approved back `70f3c508…` via the default mapping. The default selection revision began `694043cdf302` and the known edition revision began `c4340356793c`.
- The original is a 1200 × 1700 PNG with normal orientation and no saved rotation or flip. The original SHA-256 matched its record, with prefix `8b7d1c2a5a3e`. Its alpha channel is fully opaque.
- Every derivative below returned HTTP 200 with `image/webp`, a complete body matching the response Content-Length, and a matching ETag. Its bytes matched the stored derivative, the authenticated admin texture response, and Live Eta's unchanged bridge. Anonymous and expired requests returned 401, and the same grant could not read a different title or administrative route.

| Tier | Dimensions | Bytes | SHA-256 prefix |
| ---: | ---: | ---: | --- |
| 192 | 136 × 192 | 4,384 | `ca7b17c3ffd7` |
| 400 | 282 × 400 | 14,944 | `f3c1099122b6` |
| 640 | 452 × 640 | 30,226 | `0f8ff10f00ad4` |
| 1280 | 904 × 1280 | 77,650 | `4498924ee095` |

Sharp verified that the WebPs are opaque and contain bright pixels. Chrome, Firefox and WebKit each decoded the 640 variant as 452 × 640 with a maximum channel value of 255 and zero translucent pixels. For a local replay, compare `/v1/admin/review/:id` with a signed `/v1/media/:id/manifest?size=640` under a currently authorized Movies viewer. Read the returned back reference with that title's grant. Compare its byte count and hash with the admin preview and the source record. Keep grants and private item identifiers local.

## Exact Project A rendering cause

`src/styles/beta.css:266` applies the approved image as the background of the 3D `.viewer-back` plane. Its `.has-auth-back .back-art` rule hides the nested copy. A later, more specific connected-detail selector in `src/styles/epsilon.css:28` applies `background-image: none` even when the case has approved artwork. At 150°, 180° and 205°, the browser had decoded the nested WebP, but the back plane computed to `background-image: none` and its child computed to `visibility: hidden`. Disc and insert artwork use different elements and were not affected by this selector.

Removing only that declaration restored the computed back-plane URL in all three browsers. Chrome and Firefox displayed the approved image without a new manifest, re-encoding or approval change. Headless WebKit still painted a mirrored front plane in the isolated case even with the correct URL. That is a separate pending frontend compositing issue in this fixture. Both WebKit's direct WebP decode and the Cover Engine admin preview succeeded.

Project A can scope the connected-detail reset to cases without either approved back or wrap artwork, or explicitly display the decoded back image above the fallback. A separate, read-only replay of Project A's in-progress styling showed its decoded-image approach working in Chrome and Firefox. WebKit still showed the mirrored front. CE-17 did not exercise an authenticated viewer session in the already-running Project A process.
