# Native poster invalidation and physical media preview

Pinned Video Store RC4 at `dd6cc14fa99347a0062b98e262ed94c7bea12f3d` remains the daily-use build. The physical unification work is a development preview. It is available through the existing CSS builder's `--unification-preview` option, which writes to the ignored `test-artifacts/native-unification/preview/` folder. The tracked release distribution and normal RC4 build path continue using the pinned theme and public assets. [RC4 installation and rollback](RC4_CORRECTIVE_CANDIDATE.md)

## What native Movies mutated

A capped production Chrome recording captured 16 canvas insertions and 16 removals during the same 500 px scroll that completed 16 new artwork transfers. The new canvas had width, height and inline style. Its direct parent was an unclassed DIV. Its stable ancestors were `.cardImageContainer.coveredImage → .cardContent → .cardScalable → .cardBox → .card.portraitCard`. The card, its image container and the grid were retained. A trace also recorded inline CSS declaration mutations. The narrow DOM observer recorded no class or SRC transitions on the watched image elements in this window. This applies to the sampled React Movies path. Legacy Home and Details also expose native lazy classes and can use a different canvas structure.

Chrome recorded 218 nodes with the invalidation reason `Affected by :has()` and three restyles encompassing 3,316–3,324 elements. The full trace also recorded 32 insertion invalidation events. The separate canvas observer counted the actual insertions and removals within poster cards. The invalidation set reached the document root, grid and ordinary cards, even though its two broadest listed rules were intended for Details. The recorded selectors were the inspection placeholder leaf `.cardPadder > * > *` under the playable portrait state and the genre wrapper `.itemDetailsGroup > :has(a[href^="#/list?"][href*="genreId="])` under the portrait Details layout. Chrome identifies rules and the elements it revisits. It does not expose each inherited property's internal recomputation. The observer establishes the native mutation and styled ancestors without claiming that every visited element changed CSS values. [Chrome Selector Stats](https://developer.chrome.com/docs/devtools/performance/selector-stats)

| RC4 rule in the sampled trace | Matching time | Attempts | Matches | Slow misses |
| --- | ---: | ---: | ---: | ---: |
| Portrait wall membership applied to individual portrait cards | 2.531 ms | 303 | 303 | 0 |
| Same membership test applied to native card boxes | 2.132 ms | 300 | 300 | 0 |
| Room pseudo-element after active page | 1.795 ms | 20,264 | 12 | 20,252 |
| Room pseudo-element before active page | 1.557 ms | 20,264 | 12 | 20,252 |
| Desktop scrollbar rule | 1.339 ms | 10,132 | 9,073 | 1,056 |
| Selection panel card-box, face and captions | 1.091 ms | 10,132 | 0 | 9,245 |

These figures describe matching time. Whole-subtree invalidation and repainting can take longer than the matching of any one selector. The initial stocking effect is reproducible without changing source artwork, native application logic or network.

## Isolated reproduction and causal evidence

Run `node scripts/profile-native-poster-replacement.mjs chrome` or use `firefox` as the browser argument. The script renders the observed 100-card wrapper pattern and alternates changes to 16 canvas nodes across 30 cycles. It compares the stock fixture, exact pinned CSS, individual rule groups removed, and equivalent positive root versus card-level dependency controls. It blocks network access. Chrome reports restyle time and affected-element counts. Firefox reports end-to-end mutation and flush time, which includes layout work. The quoted replay timings were collected as diagnostics and are sensitive to browser scheduling.

| Chrome replay arm | Style time | Peak elements | Cumulative visits |
| --- | ---: | ---: | ---: |
| Stock fixture | 0.6 ms | 16 | 240 |
| Pinned RC4 | 76.6 ms | 1,931 | 29,130 |
| Remove placeholder selector only | 82.2 ms | 1,931 | 29,130 |
| Remove genre wrapper group only | 79.0 ms | 1,931 | 29,130 |
| Remove both Details leaves | 77.9 ms | 1,828 | 27,540 |
| Remove portrait wall membership | 61.8 ms | 1,931 | 29,130 |
| Root-level positive control | 29.4 ms | 716 | 21,240 |
| Card-level positive control | 5.3 ms | 128 | 3,600 |

The two Details leaves interact. Removing either alone leaves the same maximum invalidation. The wall rule lowered matching cost but retained the same broad scope when removed. Firefox's separate run showed the same direction for the root versus card controls at 53 and 13 ms wall time. RC4 took 32 ms versus 14 ms stock in that run. A second Firefox Profiler run counted 30 Stylo Styles markers per control. The stock, RC4, root-positive and card-positive arms spent 1.71, 9.49, 30.12 and 14.33 ms in those markers. The effect appears in Gecko as well. The representative case-edge, depth, pseudo-surface, shelf-start and row-pitch values were unchanged around the RC4 canvas insertion in the synthetic replay. The program exposes style traversal and final values, with no per-property engine-internal attribution. The fixture uses the native wrapper shape with a minimal reset and synthetic contents, so its times do not predict actual frame p95.

The targeted preview substitutes class and element constraints around the native Details placeholder and genre links. It keeps the original cascade order and does not move the inspection rules into `@scope`. The physical version adds a stationary molded return on the stable `.cardScalable` wrapper. The return is independent of the rotating canvas. It keeps native face artwork, overlays and events. Lift uses a transform on only the active face. A refinement keeps resting faces untransformed and lets the pinned selection override take precedence. Both the original measured design and the late refinement are identified in the local evidence.

| Instrumented production pass | Largest restyle | Total visits | Selector match time | Paint invalidations | Layer updates |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pinned RC4 | 3,324 | 10,226 | 42.52 ms | 4,713 | 400 |
| Two selector changes | 2,908 | 9,055 | 42.47 ms | 4,757 | 446 |
| Physical preview before the resting-transform refinement | 2,905 | 8,926 | 46.16 ms | 8,561 | 539 |

The targeted change lowered peak affected elements by **12.5%**. It did not eliminate the grid and document-scale work. The physical arm increased paint invalidations in this capture, prompting the resting-transform refinement. These traces enabled Selector Stats and invalidation tracking. Use separate frame measurements for performance acceptance.

## Real Movies benchmarks

Each completed uncached arm scrolled the same 500 px with a stationary pointer and transferred exactly 16 poster responses. The bounded trial stopped at the read limit during the eighth attempt. The seven complete passes use the same native account, browser, size and library route. The frame samples below exclude Selector Stats.

| Arm | Uncached p95 | Frames over 25 ms | Style time |
| --- | ---: | ---: | ---: |
| Stock | 16.7 ms | 1 | 13.6 ms |
| Pinned RC4 Balanced | 33.4 ms | 10 | 159.4 ms |
| Two selector changes | 33.3 ms | 7 | 148.4 ms |
| Physical Balanced, two passes | 33.4 / 33.4 ms | 11 / 9 | 178.3 / 137.2 ms |
| Physical Performance | 33.4 ms | 9 | 162.2 ms |
| Physical Balanced with the hand | 33.4 ms | 11 | 175.1 ms |

The physical and hand rows above precede the resting-transform refinement. The targeted arm still ran **99% above stock** at p95. Fewer affected elements and frame intervals above 25 ms did not bring it within the 10% target. The Performance preset paused disc rotation and reduced selected visual layers while retaining case geometry. The hand measurement is one bounded sample, with different artwork arrival timing. It does not establish a reliable hand-specific overhead.

The final untransformed-resting-face follow-up completed 16 poster transfers per arm. Stock measured **16.7 ms p95, 10.6 ms style**. RC4 measured **33.3 ms p95, 156.6 ms style**. The refined preview measured **33.3 ms p95, 157.9 ms style**. It kept its physical edges and selected lift in the final production recording, and still missed uncached acceptance.

Nine matched warm blocks per arm used one production session, an identical 500 px scroll and no requests after priming. The final preview and pinned RC4 met the cached frame target. The optional hand is a measured exception.

| Arm | Cached p95 | Median style | Frames over 25 ms |
| --- | ---: | ---: | ---: |
| Stock | 16.7 ms | 2.99 ms | 0 of 300 |
| RC4 Balanced | 16.8 ms | 22.56 ms | 7 of 298 |
| Two selector changes | 16.8 ms | 24.79 ms | 9 of 294 |
| Refined physical Balanced | 16.8 ms | 23.46 ms | 9 of 293 |
| Refined physical Performance | 16.8 ms | 24.66 ms | 10 of 293 |
| Refined physical Balanced plus hand | 33.3 ms | 95.02 ms | 36 of 265 |

The optional hand added **16.5 ms** at cached p95 and **71.56 ms** to median style time relative to the refined physical theme in the stationary-pointer scroll. Its grip looked correct in the selected-case recording. Its performance is a reason to keep it optional. No Long Tasks were reported in the nine matched warm blocks. Shared-session post-GC JS heap was **25.83, 25.88 and 25.92 MiB**. This short run does not establish long-term or per-preset memory behavior.

## Details artwork measurement

One authorized movie was used for all route observations. Cold arms disabled the browser network cache. Only the first stock navigation started with an empty native item query cache. Later cold arms reused the native item state and the logo. Treat artwork readiness, request timings and frame phases independently. Visible readiness came from the native painted box's first nonhidden image state sampled on animation frames. This is a browser presentation proxy. Chrome recorded eight image-decoding tasks in each matched instrumented Movies trace, but those task events could not reliably be joined to individual Details image IDs.

| Details navigation | Native heading present | Cover ready | Backdrop ready | Logo ready |
| --- | ---: | ---: | ---: | ---: |
| Stock, first route | 609 ms | 2,038 ms | 1,554 ms | 2,704 ms |
| RC4, browser cache disabled | 38 ms | 1,276 ms | 1,027 ms | 45 ms |
| Preview, browser cache disabled | 52 ms | 1,230 ms | 1,430 ms | 58 ms |
| Stock, warm | 14 ms | 61 ms | 244 ms | 44 ms |
| RC4, warm | 35 ms | 90 ms | 270 ms | 41 ms |
| Preview, warm | 31 ms | 68 ms | 1,118 ms | 37 ms |

The first native Details response took about **215 ms** to first byte after request start. The native primary image was about **100 kB**, the backdrop about **93 kB**, and the logo about **1.25 MB** in the first stock route. Logo transfer took about **1.91 s** in that first route. Cold primary request-to-response time was **588 ms stock, 833 ms RC4 and 541 ms preview**, with **802, 366 and 570 ms** transfer. The warm preview backdrop had **505 ms** before request start, **124 ms** to first byte and **227 ms** transfer. The preview used the same native cover rendition, with no added cover transfer attributable to the decorative stylesheet. A second primary Resource Timing entry in one preview visit showed zero transferred bytes. The amount of in-flight native work limits comparison of these navigations. The data supports neither a claim that the theme can accelerate fetching nor a stable warm 10% pass. The case shell remains available as artwork resolves. Native logo, artwork and backdrop retain their existing sources.

## Artwork mapping

| File or native image | Native Jellyfin use | CSS surface |
| --- | --- | --- |
| `folder.jpg` or `poster.jpg` on a supported series or movie | Primary when selected by the server's local image provider | Front when Jellyfin places that image on the current portrait card |
| `backdrop.jpg` or `fanart.jpg` | Backdrop | Native cinematic background when Jellyfin supplies it |
| `logo.png` | Logo | Native logo slot with accessible title fallback on Details |
| `landscape.jpg` or `thumb.jpg` | Thumb where supported | Native landscape cards where Jellyfin chooses or inherits a thumb |
| Season primary image | The selected season's Primary | Season card and native season hero when available |
| Episode still named after the episode | Episode Primary according to the episode naming rules | Native episode still or the native fallback selected by Web |

The current scanner documentation and verified native image types are the reference for the candidate. Legacy show-level `season01-poster.jpg` can appear in existing libraries. Recognition and precedence depend on the installed provider and existing image records. The fixture verifies a season Primary rendered, and no private media folders were inspected. [Jellyfin local images and external files](https://jellyfin.org/docs/general/server/media/external-files/) [Jellyfin TV shows](https://jellyfin.org/docs/general/server/media/shows/)

Jellyfin Web's native video Continue Watching builds a backdrop-shaped card and prefers Thumb. The Display preference **Use episode images in Next Up and Continue Watching** changes whether it inherits an episode thumbnail. That setting does not expose a portrait Home mode in the inspected implementation. The preview keeps the original aspect and uses the landscape case as a fallback. Native portrait surfaces keep their Primary. Where Recently Added uses portrait series cards, its native image can also come from a parent through Jellyfin's card builder. [Jellyfin Web Resume source](https://github.com/jellyfin/jellyfin-web/blob/master/src/components/homesections/sections/resume.ts) [Jellyfin Web Recently Added source](https://github.com/jellyfin/jellyfin-web/blob/master/src/components/homesections/sections/recentlyAdded.ts)

The front keeps native Primary and the backdrop stays on Jellyfin's own element. The rear is a generic designed sleeve, the spine uses molded material, and the disc and insert use separate original print designs. CSS cannot read unrelated native elements' computed images or metadata text. It cannot read NAS paths, choose cast records, calculate season runtimes, or make the previously hidden portrait asset appear. Native metadata remains in the right-hand column. The optional category preset uses local decorative artwork by native library type with its actual accessible name and underlying image. The pinned CSS supports the preset for Movies, Shows, Collections and Live TV. [Pinned optional category artwork installation](RC4_CORRECTIVE_CANDIDATE.md)

A personal mapping can prepare an embedded static insert offline from an authorized metadata export. The proof used one fictional series to render a titled booklet in a network-free browser. A selector in the fictional Details fixture matched only that card's existing artwork reference and assigned a separate embedded SVG to `--rf-booklet-image`. A disc can similarly use `--rf-disc-image` with an annular, transparent-center asset. The source metadata needs escaping before export. Other titles retain the generic design. A personal mapping would require confirming a stable item marker on the user's native Web version and keeping identifiers, assets, titles and exports private. Matching the native image attribute is a fallback with lifecycle and invalidation costs. The example does not establish a universal production item selector or require a runtime API call, gateway or Cover Engine. No bulk preparation was performed.

## Visual and native behavior

The movie hero uses the same native portrait structure as Series and Season. RC4's negative Shuffle predicate excluded both of the fixture's Shuffle-enabled pages. The unification preview keeps portrait and Play checks and permits Shuffle. A thicker series box and a slimmer season shell use stable native child types. This preview has a shared timed turn, hinge, disc lift and reseating. The case trigger remains the picture column or a native keyboard-visible Details action. The real movie retained twelve native recommendations and Play. Its closed stage measured about 620 px. A production recording sampled the full turn before opening, the hinge, the disc lift, spin and final reset. The separate grip recording observed both optional hand layers. Production Branding hashes matched before and after each completed check.

Chrome, Firefox and WebKit verified the full movie, series and season cases on the isolated Jellyfin fixture. All three browsers decoded 320 × 180 fixture video with a transparent native playback overlay using the final preview. They retained visible Play and Shuffle where present, native landscape episode rows and the series season list. Section headings use warm yellow without replacing native links. The TV preview keeps native section order and control layout. A larger rearrangement of Next Up or Seasons would require restructuring native containers and has no production proof. The styling for Live TV is scoped to the native guide, tabs and cards, uses a rounded channel frame, and preserves native logo elements. No live channel playback was automated.

| Surface | Validation |
| --- | --- |
| Movies shelf, movie Details and hand | Native production Chrome. Shelf depth, movie artwork, full case motion, printed disc, booklet and both grip layers were recorded. The real movie kept 12 recommendations. |
| Recently Added Movies | Native production Home and the isolated Home fixture. |
| Continue Watching | The production Movies viewer had no populated resume shelf. The isolated native Home fixture used browser-only fictional Resume responses. Its movie and episode boxes retained 1.77:1 faces, native play or resume controls, progress and captions. Hover moved only the selected box and returned to rest. |
| Recently Added Shows | Native isolated Home. The selected examples exposed a 7 px movie side and an 11 px series side at the tested desktop width. |
| TV Shows, Seasons and episode layouts | Native isolated Jellyfin in three browser engines. Play, Shuffle, the season grid and episode sizing were observed. Production Shows and season inspection are pending broader access. |
| Collections and Favorites | The preview styles supported native item types in its route rules. Whole-route production validation is pending. |
| Live TV | The channel frame, accent tabs and progress were verified against synthetic native class shapes. A live guide, playback, schedule and recordings were outside this authorized viewer's coverage. |

The saved production account still exposes Movies only. The two pages of the 199-series production library, reported TV blur, real Collections, viewing history and Live TV remain unverified. No production settings, media paths or viewing state were edited. The previously unreachable LAN path was outside the current test.

The standard build, including TypeScript, passed. All 112 unit tests passed. The exact pinned offline CSS matched its previous SHA-256 and the offline ZIP passed its integrity check. The repository does not configure a separate lint command.

## Decision and next experiment

**Keep RC4 pinned.** The release condition remains unmet because measured uncached browsing is outside 10% of stock and the overall styled experience has no complete authorized library comparison. This work does not generate a public CSS release or a version increment.

The next targeted test should change just the directly measured portrait wall dependency on a fixture with fixed Movies, mixed Search and native view changes. The unification proof already demonstrates that decorative depth belongs on the stable case face. The remaining work is the ancestor dependency chain, not a need to alter poster loading. If native browsing speed requires a visual concession, the owner can compare the pinned physical appearance with a lighter shelf preview. The removal probes demonstrate cost and cannot certify presentation or justify applying those removals on their own.

Evidence is local under `test-artifacts/native-unification/private/`. It includes `production-exact-mutations.json`, the stock or pinned diagnostic references, before and after Chrome traces, complete benchmark arms, movie artwork observations, fictional browser screenshots and the production movie recording. Production recordings include private library artwork and remain ignored.
