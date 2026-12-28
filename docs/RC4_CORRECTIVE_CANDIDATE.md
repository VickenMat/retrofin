# RetroFin v1.0.0-rc.4 corrective candidate

RetroFin remains a Jellyfin Web Custom CSS theme. RC4 is a corrective feature-branch candidate. The approved personal Display installation is the trial scope. Server Branding is outside that scope.

## Installation and rollback

For Video Store Balanced, paste this exact import into **Settings → Display → Custom CSS**, save and reload.

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/video-store.css");
```

The same style is available as `video-store.min.css` in the offline ZIP. Paste the entire file for an installation with embedded theme assets.

| Configuration | Pinned stylesheet |
| --- | --- |
| Home Cinema Light | [Replace the theme import](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/home-cinema-light.css) |
| Home Cinema Dark | [Replace the theme import](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/home-cinema-dark.css) |
| Performance | [Append the preset](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/performance.css) |
| Cinematic | [Append the preset](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/cinematic.css) |
| Cartoon hand | [Append the optional preset](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/hand-grab.css) |
| Custom category art | [Append the optional preset](https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/category-art.css) |

To opt into another configuration, append the matching preset after the theme. Use `performance.css` for lighter presentation, `cinematic.css` for richer interior materials, `hand-grab.css` for the split-layer cartoon hand, or `category-art.css` for the four supported native library tile types. The Home Cinema Light and Dark themes each use a single import. Offline users can append the corresponding `.min.css` files. Categories follow the native library type. The native image stays beneath the decorative overlay and is visible if a decorative image fails to load. Captions, navigation, permissions and metadata remain Jellyfin's.

Before changing personal CSS, save the current CSS and the **Disable server-provided custom CSS** setting. Restore both and reload to roll back. Details inspection uses the native desktop portrait wrapper and a playable Details action strip. Routes with the native Shuffle action retain closed packaging, so series and season actions that address a queue keep their native keyboard and touch behavior. Episode thumbnails retain their landscape proportions. A hover-capable pointer over the case or keyboard focus on the Details actions starts inspection. Reduced motion retains the static poses. Coarse-pointer layouts retain a native cover. Precision drag, persistent touch opening and automatic per-title disc or booklet imagery need state or data unavailable to CSS.

## RC3 Balanced and Performance declaration audit

Both presets share the same selectors, case geometry, hover trigger, transition timing, perspective, image-loading behavior, native backdrop and navigation. Performance overrides exactly nine custom properties in the base theme. It adds no new selector to a card or Details component.

| RC3 property | Balanced | Performance | Affected work |
| --- | --- | --- | --- |
| `--rf-rise` | 9px | 6px | Distance of the existing card-face transform |
| `--rf-roll` | −0.55° | −0.4° | Angle on the same transform, with the same origin and easing |
| `--rf-shelf-shadow` | Small blurred shadow | None | Decorative horizontal rail pseudo-element |
| `--rf-shelf-grain` | Repeating linear gradient | None | Horizontal rail background layer |
| `--rf-shelf-pattern` | Repeating radial gradient | None | Horizontal rail background layer |
| `--rf-beam-shadow` | Translucent color in the wrapped-grid beam | Transparent | One stop in the same repeated shelf gradient |
| `--rf-wall-light` | Linear wash | None | Fixed room background layer in Video Store |
| `--rf-ceiling-wash` | Linear wash | None | Ceiling pseudo-element in Video Store |
| `--rf-inspection-spin` | Running while inspecting | Paused | The same optical pseudo-element and animation declaration |

The horizontal rail declarations do not drive Movies wrapped-grid styles. The disc spin setting has no visible effect on a closed case. Both presets previously initialized the Details layers at rest, including a paused disc animation. Neither preset changes image priority, blur placeholders or Jellyfin's lazy-loader. Differences in artwork transfer or completion require measurement.

## Corrective changes

- Closed shelves use one shallow solid return and a contact shadow. Narrower plastic edges keep the native front artwork prominent. Series, seasons and collections have distinct materials without assigning a real retail edition.
- The rear panel, booklet, tray and optical disc stay hidden at rest. Pointer or keyboard interaction reveals them for the reversible sequence. A delayed visibility transition keeps them visible until the disc is reseated and the case has closed. Firefox testing found that discrete display transitions on these pseudo-elements removed the disc early, so the candidate uses the cross-browser visibility path.
- The brick wall and fluorescent ceiling remain. The store no longer paints redundant wash gradients over those assets. Details uses its existing scrim over the native backdrop without two intersecting image masks.
- Portrait Details layouts share a logo and text slot. The settled native logo replaces the visible text in the same slot while the heading remains available to assistive technology. Series details, season organization and episode lists retain their native links and actions.
- Native catalog status, Live TV controls and guide focus use warm-yellow and navy accents. Channels and guide entries keep native artwork, program times and proportions.
- Movie recommendations remain Jellyfin's. Two scoped production movies each returned 12 candidates and both rendered a populated native related section under the theme. More Like This depends on the selected title, the server response and Web rendering. No recommendation CSS fix was justified by those titles.
- Split-layer CE-25 hand assets remain opt-in. The theme has no runtime artwork generation.

## Production evidence and acceptance

The dedicated Movies viewer is authorized for public HTTPS test traffic. The broader viewing profile is required for the two Shows pages, season and episode acceptance, separate collections, Live TV guide, the owner's exact installed profile, and wider day-to-day acceptance. Direct LAN results require a confirmed, authorized Jellyfin LAN endpoint. Tests do not modify production metadata, artwork, favorites, watched status, permissions or viewing history.

Production evidence remains private. Use the worktree's ignored `test-artifacts/rc4-production-corrective/` directory for the captured screenshots, recordings and measurements. Fixture checks are reported separately from production observations. The performance gate requires an actual reproducible pass on the authorized library with browser-side rendering separated from network, server and decoding.

### Public HTTPS Movies measurements

The browser ran the same 500 px wheel path three times per preset in one warmed native Chrome context. The order alternated. The scenario used the existing 774-film scope, a 1600 × 900 viewport, the exact RC3 and a candidate build with the same Movies rules, and a **365 GET** stop. No artwork transfer was recorded during the matched warm scrolls.

| Variant | Frame p95 / p99 | Median style recalculation | Median renderer CPU time | Median / p95 observed ready poster |
| --- | ---: | ---: | ---: | ---: |
| Stock | 16.8 / 16.8 ms | 3.4 ms | 122 ms | 28.7 / 30.3 ms |
| RC3 Balanced | 16.8 / 16.8 ms | 18.0 ms | 145 ms | 29.5 / 47.1 ms |
| RC3 Performance | 16.8 / 33.3 ms | 17.3 ms | 147 ms | 27.2 / 47.5 ms |
| RC4 Balanced | 16.7 / 16.8 ms | 16.9 ms | 131 ms | 25.9 / 49.0 ms |

RC4 was about 0.6% below stock at cached scroll p95 on this path. No observed scroll recorded a long task over 50 ms. Renderer JavaScript heap at the end of the sampled windows ranged from 27.5–31.3 MiB across all modes. Those are snapshots, not sustained-memory results. Chrome reported 24 content-drawing layers during the themed samples. Stock reported a peak of 27 on the first repeat and 8 on the next two. This measures layer behavior in this scenario, not the memory used by those layers.

Each of the nine RC3 Balanced values was added separately after RC3 Performance. All nine trials recorded frame p95 between **16.7 and 16.8 ms**, with **15.4–17.6 ms** of style work. The tests did not reproduce the earlier 33.3 ms Balanced result or isolate one value as its cause. The measured style work also leaves a cost shared by both RC3 presets. The earlier production navigation run measured 850 ms stock, 2,016 ms Balanced and 870 ms Performance for Details. Balanced recorded about 141 ms more style recalculation than stock, and its median native Web response TTFB was also materially higher. The new test reached its read cap before collecting a matched RC4 Details result. The 10% Movies and Details navigation gate stays open.

On the first stock traversal, 20 of 52 observed poster intersections reached the native ready proxy before the window ended. These samples had visibility-to-ready median **823 ms**, p95 **1,227 ms** and p99 **1,227 ms**. For these completed samples, native image requests started before viewport entry. Resource Timing showed a **6 ms** median from fetch start to request send, **3,643 ms** median from request send to first response byte, and **367 ms** median transfer. A Chrome trace recorded **56 ms** of image-decode work across that scroll window. The native-ready proxy observes the selected image after the browser's frame callback. It does not match each poster to its exact decoder or compositor event. Times for the other intersections were right-censored. The warm rows report the comparable 78 completed observations per variant and exclude historical cache fetch timings.

This stock run establishes that some artwork delay occurs before the theme can paint it. It does not establish the same cause for all blurred Shows posters. The separate cold-variant, Shows and LAN comparisons remain open. An observed network response interval includes the NAS, proxy and transit. It cannot assign time separately to them without a comparable authorized route or server timing.

The exact pinned RC3 hosted stylesheet loaded in a scoped production Chrome context, with all five requested decorative assets returning HTTP 200 and no observed CSP violation. RC4's pasteable bytes were independently rendered against the same production titles. The native recommendation response and section were present in both scoped titles. The corrected pasteable CSS also completed the turn, hinge, lift, spin and reverse sequence on one production movie in a separate Firefox browser context. The exact CDN-pinned RC4 also completed the sequence in scoped production Chrome and Firefox sessions. The disc rendered 53 and 47 distinct spin samples respectively before the closing sequence returned the case to rest. The optional hand loaded both CE-25 assets and ran both animations on the native Movies card. Their widths matched at 69.6 px in the captured grip. All 47 pinned files matched committed bytes, declared content types and relative asset references. The owner's actual Firefox profile and its installed preferences are a separate verification gate.

### Automated regression checks

All 112 unit tests passed. The production build, TypeScript checks and native CSS compilation passed. Chrome, Firefox and WebKit verified the case sequence, category overlay, season layout and landscape episode artwork in isolated Jellyfin. The mixed-library fixture confirmed native album, playlist and Live TV channel navigation. Real TV coverage remains pending. Filename-like episode titles are native metadata issues and stay visible as supplied by Jellyfin.

### Acceptance decision

| Severity | Open item |
| --- | --- |
| High | Exact installation and controls in the owner's dedicated non-admin browser profile. |
| High | Both production Shows pages, populated Collections and Live TV, and installed personal CSS parity. |
| High | Reproducible within-10% Details and Movies/Shows navigation, plus matched uncached artwork results. |
| Medium | Direct LAN and sustained memory measurement are still open. |
| Cosmetic | Owner sign-off on optional cartoon-hand appearance. |

RC4 is suitable for scoped review in personal Display CSS. Production acceptance and public v1.0 remain open.
