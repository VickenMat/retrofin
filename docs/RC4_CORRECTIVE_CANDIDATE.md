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
| High | Uncached Movies scrolling reproduced a roughly 99% p95 overhead. Warm Details remained above stock in the limited matched sample. Movies and Shows navigation acceptance remains open. |
| Medium | Direct LAN and sustained memory measurement are still open. |
| Cosmetic | Owner sign-off on optional cartoon-hand appearance. |

RC4 is suitable for scoped review in personal Display CSS. Production acceptance and public v1.0 remain open.

## December 30 production follow-up

These observations use the existing Movies-only non-admin viewer over public HTTPS, Chromium, a 1600 × 900 viewport, and the offline CSS equivalents of the immutable RC3 and RC4 builds. Each run was capped. Browser automation blocked production writes and playback. Production Branding matched before and after each run. This follow-up leaves the `dd6cc14` distribution pin intact.

### Uncached artwork and Movies navigation

The browser cache was disabled for each measured Movies pass. All four variants moved 500 px through the same list. Each scrolling window completed 16 network image requests, transferred approximately 351 kB in total, and recorded zero cache hits for those requests. The app was already running. The first variant still completed native API work at navigation, so one pass cannot establish a navigation median or a ranking.

| Variant | Movies shell | First / all 16 visible posters | Scroll frames p95 / p99 | Median TTFB for 16 scroll requests | Style / decode work in scroll trace |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 192 ms | 439 / 672 ms | 16.7 / 16.8 ms | 133 ms | 4.9 / 37.7 ms |
| RC3 Balanced | 168 ms | 727 / 2,424 ms | 33.3 / 33.4 ms | 478 ms | 221.0 / 47.7 ms |
| RC3 Performance | 925 ms | 1,135 / 1,315 ms | 33.3 / 33.4 ms | 137 ms | 137.9 / 39.6 ms |
| RC4 Balanced | 187 ms | 424 / 659 ms | 33.3 / 33.4 ms | 121 ms | 134.9 / 32.8 ms |

In this pass, the RC4 Movies shell was 2.7% faster than stock and its first screen of posters was ready 13 ms earlier. The **uncached-scroll target failed**. RC4 p95 was about **99% higher** than stock despite a slightly shorter median response time for the 16 scroll requests. Style recalculation was 130 ms higher. Aggregate decode was 5 ms lower, raster work was 3.2 ms higher, and Chrome GPU task time was 15.6 ms higher. No long task over 50 ms appeared in these scroll windows. The prior three-pass cached comparison remains valid for its repeated range.

The 26 completed native-ready observations per preset track the native image element and two animation frames after readiness. Their visibility-to-ready median / p95 / p99 was **29.7 / 79.5 / 79.6 ms** for stock, **27.1 / 513.8 / 598.5 ms** for RC3 Balanced, **31.0 / 77.4 / 97.6 ms** for RC3 Performance, and **32.7 / 97.8 / 97.8 ms** for RC4. The native-ready observations include artwork fetched before the measured scroll. They are separate from the 16 network requests that started and completed inside each scroll window.

| Lifecycle stage, median of the 26 ready observations | Stock | RC3 Balanced | RC3 Performance | RC4 Balanced |
| --- | ---: | ---: | ---: | ---: |
| Viewport entry to fetch start, negative means prefetched | −718 ms | −2,523 ms | −694 ms | −770 ms |
| Fetch start to request send | 5 ms | 6 ms | 13 ms | 6 ms |
| Request send to first byte | 353 ms | 979 ms | 332 ms | 253 ms |
| First byte to transfer complete | 19 ms | 146 ms | 9 ms | 9 ms |
| Transfer complete to native-ready observation, includes timing before viewport entry | 275 ms | 353 ms | 302 ms | 406 ms |

Chrome emitted URL-correlated paint events for 26 observations each in stock, RC3 Balanced, and RC4, and for 7 in RC3 Performance. Its decoder events in these traces did not identify individual URLs, so per-poster decode duration stays unmeasured. The decode column above is aggregate trace work. The measurements distinguish network wait from rendering and do not assign TTFB separately to the NAS, proxy, or connection. They do not reproduce the owner's Shows path.

### Details navigation and matched CSS cost

On one warmed movie, the measured stock shell opened in **49.0 ms**, RC3 Balanced in **131.8 ms**, and RC4 Balanced in **124.2 ms**. RC4 was **5.8% faster than RC3 Balanced** and **153.5% above stock** in that observation. Style recalculation was **4.0, 53.6, and 49.4 ms**, respectively. No new API response completed inside those timed readiness windows. Another stock visit after the same title had been visited took **81.9 ms**, so the warm baseline still varies. The first stock visit on the other run took **4.39 seconds** with a **3.22-second median native Web asset response TTFB** inside that window. The request cap cut off the repeated warm navigation sequence and the RC3 Performance navigation arm. These numbers do not certify the +10% target or the earlier 935 ms target under matched cold conditions.

To isolate browser cost, a separate test loaded one production movie, blocked further requests, and ran 42 batches of four hide-and-reveal cycles on the already-loaded native Details DOM. This measures rendering work under forced visibility changes. Navigation and transfer times are excluded.

| Presentation or diagnostic removal | Median style recalculation per four-cycle batch |
| --- | ---: |
| Stock | 12.3 ms |
| Exact RC3 Balanced | 40.2 ms |
| Exact RC3 Performance | 36.7 ms |
| Exact RC4 Balanced | 38.1 ms |
| RC4 modular source control | 42.2 ms |
| RC4 source with disc rules removed | 40.1 ms |
| RC4 source with Details rules removed | 37.8 ms |
| RC4 source with interface, room and selection rules removed | 34.7 ms |
| RC4 source with shelf and case rules removed | 31.1 ms |

Shelf and case geometry had the largest measured effect among these rule groups. Removing the group changes physical presentation and still leaves substantial rendering work. Turning off disc rules alone saves little in the resting view. The group results do not identify an individual declaration as the cause of the earlier RC3 Balanced navigation spike.

A second diagnostic kept the case presentation and measured four batches per arm. Moving hinge-specific pseudo-element rules out of ordinary cards gave **39.9 ms** of style work per batch versus **39.4 ms** for the RC4 source control. Registering interpolated case properties gave **40.2 ms**. Combining the edits gave **41.2 ms**. The Details content height was identical across those variants. None demonstrated a rendering improvement, so the shipping stylesheet stays at its verified pin.

The second production scroll run repeated stock and RC4 twice each with the order reversed. All repeats again transferred 16 poster responses in the scroll window. Stock stayed at **16.7 ms p95**. RC4 recorded **33.4 and 33.3 ms p95**, with **168.1 and 138.4 ms** of style work against **5.8 and 5.0 ms** for stock. Keeping the lift but disabling its transition for one diagnostic still recorded **33.3 ms p95** and **133.8 ms** of style work. The uncached scroll gap reproduced. The transition declaration alone does not explain it.

### Isolated offscreen-paint experiment

On the fixture, an experimental card rule skipped offscreen paint and reserved space for focused and hovered cases. Its median uncached style work fell from **102.7 to 93.5 ms** across three passes. Uncached p95 stayed **33.3–33.4 ms** with and without the rule. The fixture’s stock p95 was also **33.3 ms**. This experiment did not establish a benefit on the production path or verify focus-ring clearance across clients. The prototype stays out of the candidate.

### Status

Production Chrome and Firefox already verified the exact pinned RC4 case sequence on the scoped movie. The installed personal profile, two Shows pages, separate Collections, and Live TV still need the broader non-admin session. A direct LAN comparison still needs an authorized address. Current heap snapshots show allocation differences between presets. This follow-up does not establish sustained-memory behavior.
