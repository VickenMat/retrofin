# Video Store development preview

The current development preview uses the lightweight shelf and supports the private spine artwork. [Video Store Preview 2 installation and verification](VISUAL_PREVIEW_2.md)

Preview distribution commit `d6edfedb474268c0baaa4a265b09a3599cc5729f`. RC4 is the stable daily-use configuration.

## Try the native preview

In Jellyfin Web, open **Settings → Display → Custom CSS**. Save a copy of the current personal CSS and its **Disable server-provided custom CSS** setting. Replace the existing RetroFin import with the line below, save and reload. Retain other personal CSS as needed. If the server supplies a second theme, enable **Disable server-provided custom CSS** in your personal Display settings while reviewing. The preview needs only Jellyfin Web's personal CSS. [Jellyfin CSS customization](https://jellyfin.org/docs/general/clients/css-customization/)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/video-store.css");
```

For a fully offline installation, paste the complete [offline stylesheet](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/video-store.offline.css). It embeds all theme artwork. Jellyfin still supplies your library artwork.

| Configuration | Use after the preview import |
| --- | --- |
| Performance | Append the [Performance preset](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/performance.css). It pauses idle rotation and disc spin while preserving case opening. |
| Automatic rotation | Enabled by default. After Performance, append [Automatic rotation](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/auto-rotation.css) to restore the 11-second idle turn. Reduced motion still takes precedence. |
| Cartoon hand | Append the [hand preset](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/hand-grab.css) or paste its [offline equivalent](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/hand-grab.offline.css). |
| Video Store category art | Append [category artwork](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/category-art.css) or paste its [offline equivalent](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/category-art.offline.css). Native labels and links are retained. |

Keep CSS imports before other rules. For a fully offline preset combination, paste the stylesheet contents in the same order.

### Roll back to RC4

Replace the preview and its preview-specific presets with the following RC4 import, then restore your original Display setting and reload.

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/video-store.css");
```

The hosted preview SHA-256 is `9a6640aacd75efbd25a21fbf80885e8ab18eeec7ddb4d875cab6c19853d1a497`. The offline SHA-256 is `8ce7b72a421ff0b4ec156f9b0b18059719c98b6634874155a6107871536ceb6b`. [Pinned asset manifest](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d6edfedb474268c0baaa4a265b09a3599cc5729f/distribution/visual-preview-1/SHA256SUMS)

## What the preview shows

One visible desktop Details case spins upright about Y, linearly once per 11 seconds. It stays closed while idle. Hovering the picture column or reaching a native Details action with the keyboard holds the turn, aligns the face and opens the hinge. The disc lifts and rotates. The disc reseats and the case closes before the held rotation resumes. Chromium's stage style query and the inherited CSS pause fallback were checked against the offline distribution. A reduced-motion layout has no idle rotation. Losing the eligible Details route removes the animation.

The native Primary remains the front, and Jellyfin's own backdrop remains the page background. The universal rear uses an original printed sleeve with separate illustrated panels. The default disc has an opaque printed label, a transparent bore and a retaining ring. The booklet uses a separate printed design. These universal graphics present RetroFin branding and layout without inventing title facts. The authorized private three-title proof uses distinct Jellyfin artwork and actual metadata, embedded into static CSS outside the distribution. A personal mapping depends on the native Details poster reference staying available. The optional mapping does not need a server or a request at runtime. [Artwork and metadata limitations](NATIVE_PHYSICAL_UNIFICATION.md)

## Trial account access

The dedicated non-admin test viewer currently exposes Movies, Shows and Collections. If setting up another viewer, open **Dashboard → Users → [test viewer] → Library access** as the owner. Select the specific Movies, Shows and Collections libraries. In **Profile → Feature Access**, enable **Allow Live TV access** only if needed and keep recording management and server administration disabled. Save the account settings. For verification, sign into Jellyfin Web as the dedicated viewer. Share the signed-in tab and keep credentials private. [Jellyfin user and library permissions](https://jellyfin.org/docs/general/server/users/adding-managing-users/)

Live TV returned HTTP 403 for the current viewer. Continue Watching returned an empty result on this account. Testing a populated native Resume shelf needs a viewer with normal viewing history and permission to inspect it.

## Evidence and release decision

Chrome loaded the exact hosted stylesheet in the authorized native Web client. The local reproduction checked all 24 hosted files against the published SHA-256 manifest. Chrome, Firefox and WebKit exercised the exact offline CSS on the representative native DOM shape, including idle rotation, rear presentation, hover opening, delayed closing, keyboard activation, reduced motion and removal on an inactive route.

Production recordings show full inspection on a movie, series and season. Play stayed visible for each, and Series and Season retained Shuffle. The movie and series recommendations stayed native. The private static mapping was exercised on all three authorized titles and retained their native front covers. The movie proofs include three cast credits, director, genres, rating, year and runtime. The series metadata contains two cast credits and no creator credit, so the corresponding private insert reflects those limits. The private mappings and recordings are excluded from Git. The user-supplied server artwork is never part of the public stylesheet.

The non-admin production account exposed Movies, Shows and Collections. Both native Shows pages were reviewed with 100 and 99 series, and the authorized query found no overlap. At 2× display density, the ready images sampled from both pages were 400–401 px wide on 166 CSS px cards. Some cells still used placeholders at the sampling point. The sample confirms full-resolution delivery on the cards that loaded and does not establish that every reported blur is resolved. The trial also covered Recently Added Shows, Collections, movie shelf depth, active hover and both optional grip layers. Continue Watching and Live TV have the access or data limits described above. Production Branding hashes matched before and after.

## BlurHash and the minimal physical shelf

Stock, RC4 and the hosted preview all inserted and removed the same 16 canvas placeholders within stable native image wrappers during their matched uncached passes. The stock trace saw zero entries labelled `Affected by :has()` and a largest reported restyle of 1,094 elements. The minimal shelf trace also recorded zero such entries and peaked at 76 elements. It kept the native placeholder, poster and actions. The earlier full preview reached about 2,900 elements even after narrowing two generic Details leaves. Chrome previously attributed a broad invalidation set to the Details placeholder leaf `.cardPadder > * > *` and the genre wrapper `.itemDetailsGroup > :has(a[href^="#/list?"][href*="genreId="])`. Narrowing those leaves left further work from route-level room and selection checks and repeated portrait wall membership. The trace demonstrates broad restyling alongside node insertion and removal, with no evidence that any one remaining rule is solely responsible. Seeing an element in a restyle batch does not establish that an inherited property changed. The previous replay verified representative package properties around the same mutation. [Earlier selector attribution and Firefox findings](NATIVE_PHYSICAL_UNIFICATION.md) [Chrome Selector Stats](https://developer.chrome.com/docs/devtools/performance/selector-stats)

The new network-free replay compares the published preview and each staged addition on the native wrapper shape. The stock-based diagnostic CSS adds a rounded border, a six-pixel side, a static contact shadow and a local hover transform in that order. It applies only to the native Movies portrait wall. It neither moves the inspected case nor removes the inspection in the published preview. Running the diagnostic over stock is important. Appending it to the full preview will not remove the full theme's ancestor dependencies. [Minimal Movies shelf](../native-css/experiments/minimal-movie-shelf.css) [Replay script](../scripts/profile-native-poster-replacement.mjs)

| Production Movies arm | Cached p95 | Uncached p95 | Uncached style work | Late intervals over 25 ms in uncached sample |
| --- | ---: | ---: | ---: | ---: |
| Stock | 16.7 ms | 16.7–16.8 ms | 9.8–9.9 ms | 1 per pass |
| RC4 | 16.7 ms | 33.3 ms | 147.1 ms | 6 |
| Visual preview | 16.8 ms | 33.3 ms | 149.4 ms | 7 |
| Border | — | 16.7 ms | 6.5 ms | 0 |
| Border and side return | — | 16.7 ms | 4.5 ms | 0 |
| Add static contact shadow | — | 16.7 ms | 4.4 ms | 0 |
| Add hover, complete minimal shelf | 16.8 ms | 16.8 ms | 5.1 ms | 2 |

Each completed uncached pass had 16 native artwork responses and crossed the same 500 px. The two stock controls bracketed different runs. Median poster time to first byte varied from 123 to 227 ms across the completed themed and minimal passes. Compressed data stayed near 351 kB. The instrumented stock and minimal traces each recorded 16 image decodes. The browser reported about 339, 426, 399 and 326 ms of renderer CPU time in the first stock, RC4, visual preview and completed minimal samples. GPU process CPU time in those samples was about 144, 171, 141 and 151 ms. These short windows include native work. The uninstrumented frame timings are the acceptance measure. No long-running memory trend can be inferred from the cached session's three post-GC observations of 26.11–26.19 MiB.

The full preview is about 98% above stock at uncached p95. All four minimal additions remained near stock in this bounded series. This establishes that the observed regression is avoidable in a light native CSS shelf. The regression remains in the full visual composition and its cross-route invalidation, even after the canvas work and individual physical additions are isolated. The product decision is whether to retain the full room treatment for the visual preview or to approve a lighter browse treatment while retaining full Details. The stock-based specimen has no claim to full visual parity.

## Hand and idle Details costs

The nine cached blocks per arm showed p95 of 16.8 ms with the hand disabled and 33.3 ms with either the current hand or a narrower face-hover selector and longer dwell. Median style time increased from 18.15 ms to 72.22 ms with the hand and 75.20 ms with the narrower test. Both hand variants created 54 animation objects across the sampled blocks, including animations pending their delay. Dwell changes visible timing and still allow the browser to construct the two grip animations and the case animation as hover targets churn. On the isolated paint fixture, the hand increased the painted layer maximum from 16 to 19 and Paint events from 12 to 140–144. Raster tasks increased from 49 to 157–160. CSS has no reliable scrolling-state detector for this interaction. The hand remains optional.

A four-second warm Details profile using the exact pinned import and a single real movie recorded these renderer timings. The browser used the same cached movie and a stationary pointer outside the case. The GPU column counts compositor work submissions from the trace. It is not GPU utilization.

| Details arm | Idle p95 | Renderer tasks | Style work | GPU flush markers |
| --- | ---: | ---: | ---: | ---: |
| Stock, two passes | 16.7 ms | 67–107 ms | 0 ms | 0–2 |
| RC4, two passes | 16.7–16.8 ms | 898–1,017 ms | 564–642 ms | 496–497 |
| Auto-rotating preview, two passes | 16.7 ms | 829–902 ms | 249–288 ms | 481 |
| Preview with Performance | 16.7 ms | 137 ms | 26 ms | 34 |

Warm title readiness was 9–14 ms stock, 19–26 ms RC4 and 10–12 ms in the preview during these cached same-title visits. This measures heading availability rather than complete artwork loading. Prior measurements separate native poster, logo and backdrop requests and transfers. The preview still paints the native front and the loaded native backdrop, with its independent static sleeve, disc and booklet. Production opening and closing across the three recorded titles had p95 of 16.7–16.8 ms, with no sampled frame intervals above 25 ms. The named preview carousel count returned to zero on leaving Details. CSS has no tab-visibility selector. Reduced motion suppressed the idle animation in all three tested engines. The runs do not estimate sustained browser memory or physical GPU power. [Details artwork measurements and native image types](NATIVE_PHYSICAL_UNIFICATION.md)

The standard TypeScript and production build passed, with all 112 unit tests passing. Chrome, Firefox and WebKit decoded the isolated fictional video with transparent native playback controls using the exact distributed offline preview. The preview rebuild reproduced the published checksums. The RC4 rebuild matched its pinned offline CSS and produced a verified rollback archive.

The development preview remains available independently of the performance investigation. The full theme still misses the uncached target for a stable release. A populated production Resume shelf, Live TV access and sustained memory behavior remain unverified. Raw traces, private artwork, and the production recordings stay in the ignored local evidence directory.
