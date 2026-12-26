# RetroFin Live Psi · v1.0.0-rc.2

Live Psi packages three native Jellyfin Custom CSS themes, seven physical materials, three quality presets and the optional split-layer grip. The default retains 200 ms shelf lift and CSS-only Details inspection. The matched cold-scroll and stock-relative browsing gaps remain final-release blockers. A controlled read-only library trial can use the browser-local native override with owner approval. Production Jellyfin was outside this milestone.

## Candidate and review

- Baseline Live Chi `e2c1123a9397ca509ad5e9c7cd2c3f9881e8a32d`
- Pinned public RC2 stylesheet and assets `c2c80c4ec076e9143841b39bdeabceb062cc8a65`
- [Install, presets and uninstallation](NATIVE_CSS.md)
- [Matched benchmarks and traces](PERFORMANCE.md#live-psi-release-candidate)
- [Static asset sizes, rights and privacy](RC2_STATIC_ASSETS.md)
- [Accessibility checks and contrast](ACCESSIBILITY.md#native-jellyfin-css-in-rc2)
- [Controlled library trial and rollback](REAL_LIBRARY_TRIAL.md)

## Feature and compatibility matrix

| Feature | Native RC2 behavior | Evidence and limits |
| --- | --- | --- |
| Themes and installation | Video Store, Home Cinema Light and Home Cinema Dark each use one stylesheet. The offline form embeds imagery. | Stock Jellyfin Web 12.1.0 loaded each pinned theme. The Video Store import was tested in Chrome, Firefox and WebKit. Removing the import restores stock. |
| Shelf packaging | Molded silhouettes, one resting edge treatment and interaction-only bevel, sheen and lift. Native grid, carousel, pointer and card actions stay available. | Visible in matched stock, Chi and Psi screenshots. Cases are limited by native route, card shape and type. Movies, shows, seasons and set portraits use physical packaging. Episode and resume images keep a landscape presentation. |
| Room | Continuous wall, ceiling, floor and shelves use static decoration and responsive insets. | Desktop carousel checks reached the first, middle and final cases at peak lift. Browser TV directional focus and mobile layouts used native navigation. |
| Selected Details | Continuous six-sided shell and hinged front. The selected case turns, returns to front, opens over a seated disc, lifts and spins the disc, reseats and closes on departure. | All three engines passed 100 cycles plus interrupted turn, opening and lift, rapid pointer, resize, reload and back navigation. Drag-to-angle and persistent touch opening require interaction state that Jellyfin Web 12.1 lacks. |
| Materials | DVD, Blu-ray, UHD, SteelBook, Clear, Collector and VHS presets. VHS retains its closed slipcover. | CSS controls proportions, sleeve, edge, clear plastic appearance and depth. The native metadata does not identify a retail packaging edition. |
| Grip | One short opt-in layered gesture on a hovered movie card with a fine pointer. Goes dormant while using native card controls, selection, playback or reduced motion. | The hand uses the original CC0 static layers. The actual reference image was absent from the Live Psi attachment. Native screenshots and recordings demonstrate the current pose for owner review. Comparing eight gestures per batch kept p95 near 16.8 ms while style recalculation was higher with the grip enabled. |
| Disc and liner | Silver optical foil and center hole, seated hub, original liner and clips. Cinematic adds detail to the selected case. | Native poster remains on the cover. CSS cannot copy computed art from other Jellyfin elements or look up per-item artwork. Manual mappings require appropriate rights and user-controlled asset visibility. |
| Movie Details and people | Native title or logo, ratings, synopsis, Trailer, overflow, director, writers, technical metadata, cast and related titles. People use flat native portrait cards. | The fictional Details checks included an 87-character title, a 2,558-character synopsis, 22 cast and crew cards, missing portraits and a transparent-padded logo. The tested 1366 px layout retained the full native heading and avoided horizontal overflow. |
| Catalog, discovery and controls | Native Home, Movies, series, Seasons, Episodes, Collections, Favorites, Continue Watching, Next Up, Recently Added, filter, A–Z, sort, paging, selection and search. | Native catalog and UI use the existing actions. Chrome traversed all 100 pages of a 10,000-title fixture. Search follows the native route. Custom genre order, discovery algorithms and persistent mode switches require native application support. |
| Music, playlists and Live TV | Square album packaging and native track, playlist, channel and Guide navigation. | The isolated fixture rendered an album track and a native playlist. It also rendered a fictional Live TV channel and the native Guide view. The fixture supplied no live program feed. |
| Navbar and dialogs | Native names, controls and menu actions. Theme header layouts preserve logical focus order through supported CSS. | Chromium uses the styled order if `reading-flow` is supported. Other tested engines retain the native order. Generic confirmation dialog styling was removed to keep native confirmation surfaces safe. |
| Playback | Native Jellyfin film and episode playback, player controls, track options, next episode and return. | Stock and RC2 decoded visible movie and episode frames, paused, resumed, sought, changed volume and mute, entered fullscreen, switched audio and subtitle tracks, advanced to the next episode and returned to Details. RC2 repeated those checks with 78 decorative requests blocked. Firefox and WebKit each decoded a visible 320 × 180 fixture frame with a transparent video overlay. |
| Settings and accounts | Native user Display CSS, native login and server configuration remain available. | Native login, server selection, user settings and dashboard screens rendered on the isolated fixture. A test profile saved a browser-local override. Fresh context in the same account and a second account did not inherit it. Separate native apps need to consume the same Web stylesheet before the theme can apply. |
| Accessibility | Native names, visible browser focus, browser TV arrows, reduced motion and touch browsing. | Actual Firefox zoom passed at 80%, 90%, 100%, 110%, 125% and 150% without horizontal overflow. Browser and emulated layouts are covered. Physical remotes, WebViews and assistive technologies need separate validation. |
| Responsive layouts | Desktop 1280 × 720, 1366 × 768, 1920 × 1080, 2560 × 1440, 3440 × 1440, 3840 × 2160. Mobile and tablet tested in both orientations. | Native WebKit viewport checks plus the browser TV and reduced-motion paths. Touch keeps native navigation and the compact closed presentation. |
| Fault tolerance | CSS-only decoration can fall back to inactive or simplified styling. Native navigation and controls are still available. | Offline paste, a blocked stylesheet, blocked decorative assets, and interrupted, corrupt, missing and delayed native images preserved native routes and controls. The disposable server retained identical CSS on restart, rejected the revoked session with HTTP 401 and allowed a fresh login. |
| Release | Exact reproducible installation, audited public files and an offline ZIP. | The measured scroll targets and 10% stock browsing overhead still need work. Owner approval of the visual result and an authorized whole-library trial are independent gates. |

## Test evidence scope

The 112 unit tests, cover-engine type check, production build and dependency audit passed. The retained enhanced reference passed 79 configured browser cases after one timeout passed on a single-worker retry. Its remaining 28 cases were conditional skips. The standalone reference has no installed role in the native product.

The review uses isolated native Jellyfin Web 12.1.0 Docker instances and fictional clips. The enhanced renderer is retained as a design reference. Browser evidence and recordings are stored under the ignored `test-artifacts/live-psi/private/` tree. Those files may show locally authorized test artwork and should stay private. The public archive contains generated CSS, public decorations, provenance, checksums and release documents.

The CSS-only product retains native Jellyfin responsibilities. The installed experience consists of native Jellyfin Web and static CSS assets. Compatibility follows the Jellyfin Web build and the client’s CSS and resource-loading support. [Jellyfin Custom CSS](https://jellyfin.org/docs/general/clients/css-customization/)

## Two-hour native soak

Chrome 159.0.8154.113 browsed the isolated 774-film fixture for **120 min 8 s**. The Video Store stylesheet stayed byte-for-byte unchanged. The browser exercised 752 Movies visits, 564 Details visits, 564 complete inspections, 376 direct Back recoveries, 1128 wheel steps, 188 page switches, 188 searches, 188 selection flows, 188 menu interactions, 141 viewport resizes, 71 document reloads and 112 carousel advances.

| Resource | Start | Highest sampled | Finish |
| --- | ---: | ---: | ---: |
| JavaScript heap used | 15.8 MiB | 100.2 MiB | 25.7 MiB |
| JavaScript heap reserved | 16.9 MiB | 151.7 MiB | 29.0 MiB |
| DOM nodes | 1,926 | 48,406 | 2,957 |
| Compositor layers | 59 | 60 | 58 |

| Average CPU rate per sample interval | First interval | Peak interval | Last interval |
| --- | ---: | ---: | ---: |
| renderer | 36.7% | 39.0% | 28.4% |
| GPU | 14.8% | 15.7% | 12.4% |

CPU rates use one fully busy core as 100%. The browser’s GPU process CPU metric measures its time on the CPU. LayerTree supplies the separate observed compositor layer counts.

The warm-window median heap was 52.4 MiB during the first third and 52.1 MiB during the final third. Both endpoints were sampled after a forced collection on Home. The elapsed run included periodic reloads. Across 9 warm forced-collection samples, heap ranged from 33.3 to 39.2 MiB.
A typical warmed sample window measured 16.8 ms p95 and 50.0 ms p99, with a worst sampled frame of 933.3 ms. These are sample-window statistics, and tooling and concurrent local validation added contention during parts of the run. CDP observed approximately 2338 renderer CPU seconds and 877 GPU process CPU seconds.
The run recorded 0 recovered exceptions. Sampled hidden native pages recorded a maximum of 0 running RetroFin keyframe animations. Peak compositor layers include browser startup and transient route states.

Median post-collection heap was 37.6 MiB in the first half of the warmed forced-collection samples and 38.9 MiB in the second half. The post-collection samples and final Home recovery are the retained-memory checks. Periodic reloads limit the result to this browsing workload.

## Remaining release gates

The final-release gates are cached and uncached scroll performance, ordinary browsing overhead and owner review. Live Psi reduced warm-poster p95 from 167.5 to 138.3 ms and reduced GPU, paint and raster work in the matched cold-scroll trace. Cold p95 stayed near 33.3 ms while stock stayed close to 16.8 ms. More invasive Chrome selector profiling identifies repeated wrapped grid qualification and broad scoped room matching as the next places to investigate.
