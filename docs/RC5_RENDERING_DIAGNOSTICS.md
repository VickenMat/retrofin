# RetroFin RC5 rendering investigation

The work uses the RC4 distribution at `dd6cc14fa99347a0062b98e262ed94c7bea12f3d` and the `a41e017` production follow-up as the comparison baseline. Only the authorized non-admin Movies viewer was used for real-library reads. Browser-local CSS and offline reaction replays left server Branding intact. Production playback and all settings writes were blocked.

## Production selector trace

Chrome Selector Stats and invalidation tracking were enabled for diagnosis. They add overhead. Frame acceptance uses separate recordings without Selector Stats. Counts below are recorded activity in one 500-pixel native Movies scroll, with 16 poster requests per variant. Element visits may count the same element in several recalculations. [Chrome Selector Stats documentation](https://developer.chrome.com/docs/devtools/performance/selector-stats)

| Diagnostic | Stock | RC4 |
| --- | ---: | ---: |
| Selector matching over the trace | 1.66 ms | 43.80 ms |
| Recalculate Style callbacks with element counts | 50 | 26 |
| Sum of style element visits | 1,342 | 10,264 |
| Largest recalculation by affected elements | 1,086 | 3,324 |
| Layout invalidation events | 82 | 55 |
| Paint invalidator calls | 2,386 | 8,388 |
| Display item invalidation calls | 160 | 4,985 |

Three RC4 recalculations visited 3,316–3,324 elements each. The recorded invalidation sets reached the document root, Movies page and its grid. The native artwork trace included new image elements, removed placeholders and inline CSS mutations. In a follow-up trace the observer recorded 18 inline style changes across 16 poster nodes. No image class changes were captured in that same window. The native loading path therefore needs coverage for both attribute mutations and node replacement.

| Ranked selector or declaration group | Matching time | Attempts | Matches | Slow-path misses |
| --- | ---: | ---: | ---: | ---: |
| Portrait grid membership test applied to the grid's portrait cards | 2.409 ms | 303 | 303 | 0 |
| Same grid membership test applied again to each card box | 2.122 ms | 300 | 300 | 0 |
| Conditional room ceiling pseudo-element | 1.833 ms | 20,312 | 12 | 20,300 |
| Conditional room floor pseudo-element | 1.751 ms | 20,312 | 12 | 20,300 |
| Native desktop scrollbar selector | 1.379 ms | 10,156 | 9,077 | 1,076 |
| Selection panel card-box, face and caption selector group | 1.085 ms | 10,156 | 0 | 9,265 |

The largest invalidation sets identified two RC4 Details rules even during Movies scrolling. One ended in `.cardPadder > * > *`. The other selected an unqualified genre wrapper with `.itemDetailsGroup > :has(...)`. Both were attached to conditional Details ancestors. The follow-up prototype narrowed them, then showed remaining invalidations matching ordinary DIV, BUTTON and SVG elements through other conditional rule groups. Selector matching time alone does not account for the full rendering cost.

## Controlled module ablation

The isolated Jellyfin fixture used eight poster-state switches per batch on 16 nodes. It ran two forward/reverse comparisons of stock, exact RC4, and 26 add/remove configurations per page. Add arms include the theme tokens required by the isolated module. Removal can change the resulting presentation. The table reports median style time in milliseconds for the diagnostic configurations. The fixture had 2,862–2,926 native Movies descendants and 624 Details descendants at the sampled points.

| Module | Movies with module only | Movies without module | Details with module only | Details without module |
| --- | ---: | ---: | ---: | ---: |
| Stock reference | 5.7 | — | 6.4 | — |
| Exact RC4 reference | 124.9 | — | 59.7 | — |
| Artwork-dependent rules | 15.3 | 18.9 | 16.2 | 16.4 |
| Base tokens and theme | 9.4 | 15.4 | 10.0 | 54.6 |
| Shelves | 8.6 | 107.9 | 10.0 | 54.9 |
| Room | 9.9 | 122.8 | 10.2 | 60.4 |
| Closed cases | 6.6 | 126.7 | 12.0 | 57.6 |
| Native interface | 11.7 | 127.0 | 12.1 | 59.5 |
| Disc and booklet | 10.6 | 128.6 | 9.4 | 58.9 |
| Selection | 10.4 | 132.1 | 7.9 | 60.1 |
| Hover | 9.0 | 133.8 | 11.0 | 63.4 |
| Materials | 7.3 | 138.9 | 9.9 | 64.6 |
| Details layout | 10.1 | 141.1 | 9.7 | 59.2 |
| Inspection geometry | 10.6 | 142.6 | 10.6 | 60.9 |
| Optional hand | 5.8 | 130.7 with hand added to RC4 | 6.9 | 59.5 with hand added to RC4 |

A separate instrumented pass recorded the maximum affected elements in a single restyle. The uninstrumented timings above and these counts come from separate runs. Removing base rules also changed which native poster nodes the fixture probe selected. Treat that removal as a diagnostic control.

| Module | Movies only / removed | Details only / removed |
| --- | ---: | ---: |
| Stock reference | 16 | 20 |
| Exact RC4 reference | 3,420 | 806 |
| Artwork-dependent rules | 829 / 637 | 183 / 151 |
| Base tokens and theme | 434 / 619 | 139 / 802 |
| Shelves | 433 / 3,420 | 139 / 804 |
| Room | 431 / 3,418 | 135 / 806 |
| Closed cases | 126 / 3,376 | 63 / 768 |
| Native interface | 417 / 3,673 | 131 / 803 |
| Disc and booklet | 434 / 3,676 | 139 / 801 |
| Selection | 648 / 3,676 | 131 / 806 |
| Hover | 434 / 3,676 | 139 / 806 |
| Materials | 34 / 3,676 | 43 / 806 |
| Details layout | 434 / 3,676 | 120 / 803 |
| Inspection geometry | 434 / 3,676 | 134 / 803 |
| Optional hand (only / added to RC4) | 434 / 3,676 | 139 / 806 |

The artwork group has the strongest interaction with the full theme. No individual removal of the home image check, inline logo check, cast check or backdrop checks reproduced the group's effect. Removing the artwork group together lowered a focused follow-up to 3.1 ms in Movies and 6.9 ms in Details, at the cost of artwork-dependent behavior. A direct native logo state and adjacent sibling handoff preserved the title slot while removing the ancestor artwork query. The same local approach scoped category and cast presentation.

## Production reaction replay and candidate boundaries

A loaded production Movies page was measured after the browser blocked all further requests. The replay used the same 16 poster nodes, three alternating blocks, and eight changes per block. The following table shows median style work per block. These measurements isolate rendering and exclude both transport and native route latency.

| Temporary configuration | Inline style changes | Poster node replacement |
| --- | ---: | ---: |
| Stock | 7.3 ms | 4.5 ms |
| Exact RC4 | 127.1 ms | 104.5 ms |
| Native local artwork and title sibling | 6.5 ms | 94.4 ms |
| Direct artwork plus narrower portrait grid | 6.9 ms | 85.7 ms |
| Initial scope prototype, excluded from parity | 10.3 ms | 76.2 ms |
| Initial scope plus simpler room and header guards, excluded from parity | 9.7 ms | 78.1 ms |

Fresh production Chrome sessions with stock, exact RC4 and the local-artwork prototype all completed 16 artwork transfers per uncached scroll. Stock measured **16.8 ms p95 and 10.0 ms** style work. RC4 measured **33.3 ms and 131.2 ms**. The local-artwork prototype measured **33.3 ms and 126.5 ms**. The fast inline replay is real, and the native uncached path still includes poster-node work that it does not remove.

The initial scoping prototype was excluded after selector review found that it also moved cross-route case rules under the Details scope. The corrected prototype scopes only selectors whose target is the Details route or its descendants. Both of its production uncached passes retained the RC4 face aspect ratio, rounded corners and case shadow. All six measured passes transferred 16 poster responses per scroll.

| Configuration | Uncached p95, two passes | Style time, two passes |
| --- | ---: | ---: |
| Stock | 16.8 / 16.7 ms | 11.0 / 5.0 ms |
| Exact RC4 | 33.3 / 33.3 ms | 143.3 / 125.9 ms |
| Corrected Details-only prototype | 33.3 / 33.3 ms | 118.1 / 127.6 ms |

The corrected prototype reduced median style work by **8.7%** versus RC4 in this comparison. Its uncached p95 still ran approximately **99% above stock**. This prototype does not eliminate the production regression.

## Public HTTPS artwork and LAN reachability

The supplied direct LAN endpoint timed out during TCP connection establishment. It returned no HTTP response. No credentials were sent to it and the LAN comparison remains unavailable from this machine.

Six capped public HTTPS GETs used the exact rendition options of two already-observed posters. DNS took **2–4 ms** on fresh sockets. TCP took **346–395 ms** and TLS a further **356–402 ms**. From a new TLS session to the first response byte took **313–371 ms**. On reused sockets, full request-to-first-byte time was **335–384 ms**. Transfer took **4–363 ms** across the six observations. The two response sizes were roughly 15 and 35 kB. Both responses carried a nonzero Age and an immutable one-year cache directive.

This demonstrates significant public connection setup on these warm intermediary-cache responses. It cannot assign the earlier 3.64-second median to reverse proxy handling, Jellyfin image processing or NAS disk wait. Compare the same rendition from an authorized machine that can reach the LAN endpoint. Correlating requests with existing proxy and Jellyfin timing logs, if available to the owner, would separate edge-cache hits from origin work. The CSS timings are independent of that investigation.

Browser measurements also include time from fetching to request start, which can include queueing and connection work. In the separate fresh-browser stock and RC4 samples that median was 19.9 and 13.7 ms, with 9.2 and 8.4 ms between response start and end. Artwork was already queued before it entered the viewport. The median delay from viewport entry until the observed node was ready measured 34.2 and 29.4 ms. Chrome recorded 16 and eight decode tasks in the instrumented stock and RC4 windows. It did not link those tasks reliably enough to assign per-image decode durations to both arms. Node readiness is observable independently of a compositor paint. The small number of correlated paint events did not support a stable full-visibility comparison with the LAN.

## Cached scrolling, warm Details and memory

Production Chrome ran 30 alternating matched blocks in one authenticated context after a priming sweep. Each arm traversed the same 500 pixels. No poster transfers occurred in the 90 measured sweeps. The prototype had one completed API request in its first sweep. This comparison holds library, viewport, path and art cache constant through stylesheet swaps. The prototype retained the sampled Movies shelf finish and failed the Details checks below.

| Configuration | Frame time p95 | Frames longer than 25 ms | Median style time | Median layout time | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 16.7 ms | 0 of 1,009 | 3.34 ms | 0.14 ms | 0 |
| Exact RC4 | 16.8 ms | 14 of 995 | 18.92 ms | 0.59 ms | 0 |
| Details-only prototype | 16.7 ms | 1 of 1,012 | 5.22 ms | 0.64 ms | 0 |

Cached p95 meets the 10% target in both theme arms. RC4 adds **0.1 ms or 0.6%** at p95. The prototype removes **13.70 ms or 72.4%** of RC4's median cached style time and still spends **1.88 ms or 56%** more than stock. The trace records 34, 39 and 39 layers in the stock, RC4 and prototype uncached captures. Layer update events numbered 365, 407 and 368. The fixture sampled the Details case pseudo-element during eight mutation steps. It had generated content in all eight RC4 samples and none in stock. This is a presence measure, since the production trace did not provide a reliable event count for page-wide pseudo-element creation. The largest measured excess came from restyle scope and invalidation activity. The captured paint and layer events do not support attributing the whole cost to compositor layer count or disc motion.

One warm Details sweep completed for each arm after excluding the first stock entry, which populated the movie's cold Details cache. The measured entries were 85.0 ms stock, 143.4 ms RC4 (**+58.4 ms, +69%**) and 116.3 ms for the prototype (**+31.3 ms, +37%**). The prototype pass ran before the matched warm stock and RC4 passes. The per-context read cap interrupted the second prototype pass. These are limited measurements with native requests in flight. The earlier RC4 follow-up also missed the 10% target. This run cannot establish a stable warm p95. Six post-GC checks across the shared cached session moved from **25.82 to 26.00 MiB**. This brief observation does not establish sustained memory behavior or attribution to any one arm.

The final instrumented prototype trace still saw a top recalculation of **2,900 elements**, down from 3,324 in RC4, and **7,358 cumulative element visits**, down from 10,264. Paint invalidator calls dropped from 8,388 to 4,690. Selector matching remained **38.0 ms** versus **43.8 ms** RC4 and **1.7 ms** stock. The broader poster lifecycle still incurs work even after the improved inline replay. The final observer saw 32 inline style changes on 16 poster nodes and zero observed class changes in that window.

## Firefox confirmation

Firefox Profiler recorded content-process markers between the same start and end marks around one fixture sweep. Stock spent **9.0 ms** in 34 `Styles` markers, RC4 spent **14.6 ms** in 35, and the Details-only prototype spent **16.4 ms** in 37. The most expensive individual markers were **1.8, 9.0 and 9.2 ms**. This reproduces excess restyle work in Gecko and gives no evidence of an improvement there. The instrumented fixture run is separate from the production target measurements. The Gecko profile did not expose Blink-style per-selector attempts or fast rejects. [Firefox Profiler documentation](https://source.firefox.dev/docs/tools/profiler/code-overview.html)

## Release decision and coverage

**Retain RC4.** The prototype reduced cached restyle cost. Uncached p95 in both passes remained about 99% above stock, the sampled warm Details comparison missed its target, and the corrected prototype broke physical inspection. A real movie Details page retained all 12 native recommendations and its Play control, but the stage expanded from about 620 px in pinned RC4 to the 1,600 px viewport width and the closed-case transform was absent. The fixture inspection check also failed at the closed disc state in Chrome, Firefox and WebKit. The title lifecycle check did not reach the expected logo-only visual state in the three engines. The prototype was tested as a browser-only override and was excluded from distribution. The prior pinned RC4 production recordings demonstrate the full sequence in Chrome and Firefox. The Chrome recording also shows both layers of the optional cartoon hand.

Pinned RC4 decoded the isolated 320 × 180 native playback fixture with a transparent playback overlay in Chrome, Firefox and WebKit. On the same fixture, pinned RC4 also passed the category preset and the complete case, season and episode checks in all three engines. The rejected prototype decoded the fixture and kept the native playback overlay transparent in all three engines after retrying on that same fixture. Unit tests passed (112) and TypeScript checking passed. The existing pinned RC4 offline ZIP passed its integrity check. No distribution was rebuilt for this documentation-only change.

Broader production acceptance remains blocked by the Movies-only viewer. Both pages of the 199-series Shows library, the reported blur, actual seasons and episodes, Collections, Live TV, Favorites, Continue Watching and Recently Added across the library were outside this trial. No production playback was initiated. The supplied LAN address remained unreachable.

| Remaining issue | Priority | Evidence needed |
| --- | --- | --- |
| Uncached Movies frame time | High | Rework poster-node invalidation while retaining native shelf geometry and the entire Details inspection sequence. Retest both with the same sixteen transfers per arm. |
| Warm Details overhead | High | Repeat bounded same-title route comparisons after warming each arm. Collect enough matched observations to assess the 10% target. |
| Whole-library visual coverage and blurry TV posters | High | Use the broader authorized viewer when available. Measure TV artwork readiness before attributing the blur to CSS. |
| Intermittent public artwork latency | Medium | Match rendition, cache condition and concurrency on WAN and reachable LAN. Compare with existing proxy and server timestamps to isolate the origin path. |
| Sustained memory behavior | Medium | Measure longer sessions with matched runs per arm and enough post-GC samples to assess the slope. |

The next scoped experiment should leave Details rules in their original cascade order and isolate node replacement inside a stable native Movies container. Gate the prototype on closed-case and inspection checks before collecting more production timings. Keep native lazy loading and focus behavior in the test path. [Pinned RC4 installation and rollback](RC4_CORRECTIVE_CANDIDATE.md)

## Local evidence

The ignored directory `test-artifacts/rc5-investigation/private/` contains stock and RC4 traces (`stock-uncached-range-0-2-trace.json.gz` and `rc4-balanced-uncached-range-1-4-trace.json.gz`), the after trace (`details-only-after-experiment-uncached-range-0-2-trace.json.gz`), the matched performance summaries, fixture module counts, Gecko profiles and the prototype's production Details recording. These recordings include user-library content and stay local. The two previous pinned RC4 production recordings are in the ignored `test-artifacts/rc4-production-corrective/private/visual/` directory.
