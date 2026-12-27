# RetroFin v1.0.0-rc.3

Omega starts from the RC2 milestone at `42c2d194a28520111af6142eca6e03b17eb2fe37` on `feature/live-omega`. The three complete themes and 19 optional presets ship as native Jellyfin Web CSS. The public files are pinned at `6b3e9069ea38b8ae115ccb3b52f33941b989648d`.

The base Video Store stylesheet is available as a single immutable import or as a self-contained CSS file. The offline theme bundles contain their artwork. The hosted variant requests only the static artwork listed in the distribution. [Install, customize and roll back](NATIVE_CSS.md) · [Artwork provenance](RC3_STATIC_ASSETS.md)

## Rendering changes

- A shelf card now lifts and tilts its existing native face with one transform. Balanced rises 9 px and tilts 0.55° over 180 ms. The beveled edge and contact shadow are permanently painted on that face. The resting and active transform declarations address the face directly. Details continues to use the separate six-surface inspection, hinge, disc lift, spin and closing sequence.
- On playable portrait Details, Jellyfin exposes the primary `h1.itemName` and may expose a separate `h4.itemName.originalTitle`. Both accessible text nodes remain in the page. A ready native logo replaces them visually. While the logo is missing, pending or failed, the title slot prefers the readable native original title when available and otherwise shows the primary title. Other texture and artwork come from Jellyfin or original generic assets.
- Home keeps the blue brick, ceiling and continuous shelf. Native library thumbnails use their landscape proportions and their exact configured captions. The category artwork is a visual fallback. Movie and series posters keep physical shells, while episodes, people and music retain their native card geometry.
- Search, SyncPlay, Cast and Profile follow the preferred order where the browser supports `reading-flow`. Elsewhere the visual order follows Jellyfin's keyboard sequence. The optional CE-25 hand remains opt-in.

## Performance

### Test protocol

The 774-title loopback fixture uses Jellyfin Web 12.1, Chrome 159.0.8154.113 on Apple M2 and a 1600 × 900 browser viewport. Comparisons use the self-contained variants to match asset delivery. A separate clean test uses the public import and a byte-identical loopback copy. In each block, the same Chrome executable and server run stock, RC2, exact RC2 diagnostic, RC3 Balanced, RC3 Performance and RC3 Cinematic. Variant order rotates and reverses. Each starts with a fresh browser context. A cache-disabled first pass loads the new artwork range. The cache is then enabled, the same range is primed, and a stationary pointer remains over it on the repeat pass. The harness records actual scroll displacement, artwork timings, frame intervals, long tasks, renderer metrics and sampled CPU. It keeps one raw Chrome trace per variant and records Details navigation, back navigation, inspected frames and visible poster readiness. Chrome frame intervals measure responsiveness, including frames that are missed while rendering or servicing input.

The production Movies comparison is a bounded, separate validation through the authorized non-admin viewer. Browser-local CSS overrides leave server Branding intact. Network time is measured independently of renderer style, layout and frame time. Production media streams and playback mutations are blocked.

### Controlled findings

RC2's exact diagnostic writes a vertical translation directly onto `.cardScalable` and resolves the resting face to `none`. In the original production evidence, feeding the same translation through the inherited hover property did not recover the frame time. Removing just the perspective function also retained 33 ms windows. This implicated the way hover changes reach the native face and its painted descendants.

In the fictional warm-range ablations, parking the pointer off the cards reduced RC2's peak drawn compositing layers from 31 to 7–8. Suppressing its transform transition reduced that peak to 16. Removing the hover-generated surfaces reduced it to 27. Removing the perspective function, flattening the cases or narrowing one relational selector still produced occasional 33 ms windows. The individual ablations isolate effects on this fixture. They do not identify a single rendering operation that explains every missed frame.

The final production Movies test repeated a warmed range four times for each alternative. Shipping Balanced reached 16.7–16.8 ms p95, with two 33.4 ms p99s. The exact translation override reached 16.7–16.8 ms p95 and 16.8 ms p99 on all four. Delayed tilt had the same p95 and one 33.3 ms p99. A permanently transformed resting face added 33 ms tails in all four. The delayed tilt and resting-face experiments did not consistently improve on the shipping lift. Both remain experimental.

A marked Chrome trace also showed that image decode and style work are distinct. In the sampled new-range windows, stock spent 19.3 ms summed on style updates and 49.0 ms on image decode. RC2 recorded 202.2 ms and 41.6 ms. RC3 Balanced recorded 55.5 ms on style updates with no decode event in that window. These sums span recorded threads and illustrate individual windows. The larger matched run measures recurring frame behavior across many samples.

### Final measurements

All six variants completed 30 matched samples each, for 180 total. Columns show p50, p95, p99 and worst frame interval in milliseconds. The traces were recorded separately so profiling overhead did not affect these distributions.

| Variant | Cache-disabled range | Cached range | Details inspection |
| --- | ---: | ---: | ---: |
| Stock Jellyfin | 16.7 / 33.3 / 49.9 / 66.7 | 16.7 / 16.8 / 33.4 / 33.4 | 16.7 / 16.7 / 16.8 / 33.4 |
| RC2 Balanced | 16.7 / 49.9 / 50.1 / 100.0 | 16.7 / 33.4 / 33.4 / 50.0 | 16.7 / 16.8 / 16.8 / 50.1 |
| RC2 exact direct override | 16.7 / 33.4 / 50.1 / 83.3 | 16.7 / 16.8 / 33.3 / 66.6 | 16.7 / 16.8 / 16.8 / 66.7 |
| RC3 Balanced | 16.7 / 33.4 / 50.1 / 83.4 | 16.7 / 16.8 / 33.4 / 50.0 | 16.7 / 16.8 / 16.8 / 50.0 |
| RC3 Performance | 16.7 / 33.4 / 66.6 / 100.0 | 16.7 / 16.8 / 33.4 / 50.0 | 16.7 / 16.8 / 16.8 / 50.0 |
| RC3 Cinematic | 16.7 / 33.4 / 50.1 / 83.3 | 16.7 / 16.8 / 33.4 / 50.0 | 16.7 / 16.8 / 16.8 / 66.5 |

Estimated missed 60 Hz frames across the 30 cold windows were **123 stock**, **377 RC2** and **297 RC3 Balanced**. Across the cached windows they were **71 stock**, **198 RC2** and **80 RC3 Balanced**. Neither the cold nor the cached Balanced windows contained a frame at 100 ms or above. The RC2 and RC3 Performance cold windows each contained one 100 ms frame. Artwork transfer, response timing, decode and compositor work are available in the local evidence. Native request timing is distinct from sampled browser frame intervals.

All 30 warm poster passes tracked the visible, loaded native images. Times below run from navigation click until every tracked visible poster is ready. Units are milliseconds.

| Variant | Warm visible posters p50 | p95 | p99 | Worst |
| --- | ---: | ---: | ---: | ---: |
| Stock Jellyfin | 204.3 | 1867.0 | 2136.6 | 2136.6 |
| RC2 Balanced | 282.3 | 3336.9 | 4363.2 | 4363.2 |
| RC2 exact direct override | 290.5 | 1900.8 | 3546.4 | 3546.4 |
| RC3 Balanced | 262.6 | 2025.1 | 2298.3 | 2298.3 |
| RC3 Performance | 269.3 | 2047.9 | 2091.2 | 2091.2 |
| RC3 Cinematic | 272.2 | 2233.0 | 2378.2 | 2378.2 |

Balanced meets the cached target on the 30-sample fixture and improves the RC2 warm poster median and tail. On that fixture, stock and Balanced cold p95 were 33.3 and 33.4 ms. Stock did not meet the 20 ms condition in this run. Balanced's inspection p95 was 16.8 ms. Ordinary browsing remains outside the 10% target on two navigation steps. Median warm Movies navigation was **241.6 ms** against **185.3 ms** for stock. Median Details navigation was **229.6 ms** against **161.4 ms**. Median Home and Back were within or faster than stock at **611.5 ms** and **142.5 ms**, respectively.

The final production navigation pass measured **33.4 ms** cached Balanced p95 against **16.8 ms** for stock, and **66.6 ms** on the new Balanced range against **33.3 ms** for stock. The four stationary-pointer repeat ablations later reached **16.7–16.8 ms** cached p95 with shipping Balanced. These paths have different initial artwork and browsing state. The final production performance gate remains open because the navigation pass did not reproduce stock parity.

## Real Jellyfin coverage

The owner authorized the existing Movies viewer while access to other libraries is pending. The final RC3 trial found 774 movies and reached all six native Movies pages. The grouped list held 567 entries. The final page showed 501–567 and rendered 67 cards. Grouped collections inside Movies and a dedicated Collections library are different views. A broader non-admin viewer is required to certify any additional library on the real server. [RC2 trial scope](https://github.com/VickenMat/retrofin/blob/42c2d194a28520111af6142eca6e03b17eb2fe37/docs/REAL_LIBRARY_TRIAL.md)

| Surface | Real viewing account | Isolated coverage |
| --- | --- | --- |
| Movies and native pagination | Pass. 774 films, 567 grouped entries, six pages. | Stock and RC variants benchmarked on 774 fictional titles. |
| Movie Details and native artwork | Pass. The 2024 Dune case and title logo were verified. | Five logo states in three engines, cast and case screenshots, exact long library captions. |
| Grouped collections | Pass for the previously verified Movies grouping and RC3 page counts. | Native Collections row and browser controls exercised. |
| Favorites and Continue Watching | Authorized queries returned zero entries. | Native commands and the fixture's playback resume path remain available. |
| TV, seasons, episodes and Next Up | Pending a broader viewing account. | Native TV browser layout and fictional episode playback and queue. |
| Music, albums, artists and playlists | Pending a broader viewing account. | Album and playlist layouts confirmed. |
| Separate Collections library | Pending a broader viewing account. | Native library tile and its fallback artwork confirmed in the clean fixture. |
| Live TV and guide | Pending a broader viewing account. | Fictional channel navigation confirmed. Populated guide coverage remains open. |
| Search, genres, person pages and user menus | Prior RC2 Movies trial covered these native surfaces. | RC3 browser navigation checks covered native Search, genres, sort and tab order. |

The RC3 trial used read-only navigation and in-memory theme overrides. The 2024 Dune Details capture verified one visible logo, an accessible primary heading, the native original title retained for assistive technology, and a visible open case. The production Branding stylesheet matched the protected RC2 backup by SHA-256 after the trial. The backup remains outside the branch and archives. Production installation awaits the owner's approval. Jellyfin's server Custom CSS affects clients that use Jellyfin Web. [Official Jellyfin CSS scope](https://jellyfin.org/docs/general/clients/css-customization/)

## Browser and visual evidence

Chrome and WebKit completed 100 observed inspection sequences each, including the intermediate turn, hinge and disc states. Installed Firefox completed 100 opening and closing cycles. It sampled the intermediate turn in 93, opening hinge in 82, and disc reseat in 78 under the concurrent test load.

Actual Firefox zoom at 60%, 80%, 90%, 100%, 110%, 125% and 150% opened the complete native Details inspection without horizontal overflow. Desktop, ultrawide, phone, tablet and browser TV checks use real Jellyfin Web markup. Delayed native logos moved the Play control by 0 px from the visible fallback to the settled logo in each browser. No measured frame showed both at once. The private gallery contains the exact-build native recording, comparison stills and the optional hand capture. The clean Home view verified four loaded native library images, a Collections fallback, exact captions and 16:9 panels.

Chrome, Firefox and WebKit played the fictional movie and episode on native Jellyfin. Each passed pause, volume, mute, subtitle selection and disablement, audio selection, seek, fullscreen, next episode and return to Details. Pixel sampling verified video behind the transparent on-screen controls. The fullscreen check sampled the painted video bounds so Firefox's virtual display padding kept its native proportions.

The mixed-media fixture verified the native album, playlist and Live TV channel pages. The scoped real Movies inventory does not establish availability or feature parity for those other libraries.

The CE-25 front and rear hand layers share the same measured anchor and box at the grip pose. Two eight-gesture runs clocked about 617–624 ms of browser style work with the hand and 65–72 ms with Balanced alone. Their p95 frame intervals were 16.7–16.8 ms. Both leave pointer hit testing to Jellyfin and suppress their animation during native selection and reduced motion. The exact approved reference image was unavailable for comparison.

## Two-hour native soak

The first attempt recorded 461 inspections before a 15-minute system sleep interrupted the next Details inspection. The second run provides the uninterrupted measurement below.

The isolated large fixture completed **120 minutes 2.5 seconds** using the exact pasteable Video Store CSS. Chrome recorded **577** complete inspections, **192** pagination exercises, **193** searches, **192** selection exercises, **192** native menus and **115** carousel movements. It recorded **0** interaction recoveries and **0** running theme animations in inactive pages. The fixture returned the same stylesheet bytes at the beginning and end. The macOS power log recorded no sleep or wake events during this run.

Forced-collection JavaScript heap measured **15.7 MiB** at Home before the run, **31.3–40.4 MiB** during the browsing loop and **26.0 MiB** after the final return to Home. These readings describe the browser JavaScript heap. Across the continuous run, sample-window p95 frame intervals ranged from **16.8–33.4 ms**. The single longest observed interval was **566.7 ms** across loading, navigation and interaction. The matched scroll windows above provide the controlled comparison.

Shipping pasteable CSS SHA-256

```text
2f558ee3c55525abf0cca85c740771a2f3c4c654fddeef756217fe0d681ee3f3
```

## Development checks

The full suite finished with 112 passing tests. The frozen Cover Engine watcher failed its timer-sensitive stabilization assertion during the earlier concurrent runs, then passed in isolation and on the final full rerun. TypeScript, the production build, native CSS compilation, dependency audit and tracked-file security checks passed.

## Release readiness

| Area | Status | Evidence or remaining gate |
| --- | --- | --- |
| CSS-only installation | Pass | One static import or one embedded asset bundle per complete theme |
| Runtime dependencies | Pass | Jellyfin Web and theme assets |
| Overall performance | Fail | Matched warm fixture and Details frames reach the target. Real Movies cached parity remains inconsistent, and two navigation medians exceed the 10% overhead limit. |
| Two-hour exact-build soak | Pass | Verified shipping CSS SHA, 0 interaction recoveries, 0 running theme animations on inactive pages. |
| Visual approval | Pending owner approval | Video Store and Home Cinema on native Jellyfin; exact optional hand reference unavailable |
| Physical packaging and animated inspection | Pass | Seven material presets, native turn, hinge, disc lift, rotation and closing |
| Free rotation and persistent touch controls | CSS architectural limitation | The current Jellyfin DOM exposes hover and focus for the predefined inspection. It supplies neither a drag angle nor a persistent case-open control. |
| Native navigation and menus | Pass | Chrome, Firefox and WebKit exercised native search, Genres, pagination, sorting, library filters, selection and keyboard order. |
| Whole-library coverage | Pending owner approval | Authorized Movies scope only. TV Shows, music, separate Collections, playlists and Live TV are unverified on the real server. |
| Native playback | Pass | Fictional movie and episode on Chrome, Firefox and WebKit. Real-media playback is outside the read-only production trial. |
| Accessibility | Pass | Accessible native title, keyboard interaction, browser zoom and reduced-motion presentation |
| Browser compatibility | Pass | Chrome, installed Firefox and WebKit cover the native Web surface. Browser TV layout is included. |
| Independent native clients | Not applicable | RetroFin targets Jellyfin Web. Packaged clients and physical TV hardware require separate verification. |
| Security | Pass | Static assets only, no runtime account access, no production updates |
| Licensing | Pass | Original decorative artwork and CC0 CE-25 snapshot. Native Jellyfin artwork remains with the server and its rights holders. |
| Install and removal | Pass | All themes installed from the static distribution, and the isolated Jellyfin Branding removal test restored stock. |
| Rollback | Pass | Restore the exact saved CSS in Branding or remove the personal import. |
| Documentation and archives | Pass | Verified stylesheet distribution, installation guide, scope and limitations, licensing and support matrix |
| Production release | Pending owner approval | Requires successful performance acceptance, broader authorization and explicit installation approval. |

The result is a feature-branch release candidate. The immutable import and offline files are available for review. Production installation, a merge and the final release remain separate owner decisions.
