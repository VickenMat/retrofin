# Performance plan

Targets from the product brief are budgets, not measured results: 60 FPS on capable devices, hover response under 100 ms, details transition 250–350 ms, case open 400–600 ms, Disc Launch under 900 ms, and additional initial compressed JavaScript under 100 KB where practical.

The demo uses CSS transforms for shelf movement and one selected 3D case. It does not create a 3D object for each library item, run a perpetual animation loop or request artwork from providers. It renders a bounded set of fictional titles.

For real libraries, implement paginated or virtualized lists, responsive lazy images, abortable requests and cache limits before claiming 10,000-title support. Measure Chrome, Firefox and Safari/WebKit on desktop and mobile, including long titles, missing artwork, scroll memory and reduced motion. Use Performance panel traces and automated smoke metrics for frame timing, layout shifts, heap usage and bundle size. Record device, browser and data size with every result.

The Phase 1 baseline was approximately 7.55 KB gzip JavaScript and 7.13 KB gzip CSS. Phase 1.1 measured 9.73 KB gzip JavaScript and 11.86 KB gzip CSS, plus a 452 KB JPEG artwork sheet. The Phase 1.2 production build measures 13.68 KB gzip JavaScript and 14.94 KB gzip CSS: increases of 3.95 KB (41%) and 3.08 KB (26%). The image sheet is unchanged. The larger CSS file contains the full case geometry, responsive home sections and 10-Foot Mode; the JavaScript includes directional navigation and details data. Playwright is a development dependency and does not enter the production bundle.

The pure directional algorithm handled 10,000 mock items in its unit test. This measures focus selection logic, not rendering or scrolling a 10,000-item DOM. Chrome browser tests covered 1920 × 1080, 3840 × 2160 and a 390 × 844 emulated viewport. They do not prove 60 FPS, GPU memory, real-TV remote behavior or physical mobile performance; those need device traces. The case viewer has no continuous render loop while idle.

## Product refinement measurements (2026-12-23)

Environment: local headless Chrome via Playwright on this Mac, 1920×1080 viewport, Vite integration server, synthetic fictional titles. This is a development browser measurement, not a physical TV or mobile result. The benchmark uses the development-only catalog hook and directly times synchronous render and directional key handling in the page. Frame samples use 60 `requestAnimationFrame` callbacks while scrolling. The browser's ~16.7ms timestamp quantization makes a strict 16.67ms p95 judgment unreliable. Raw JSON is kept locally in ignored `test-artifacts/refinement/`.

| Catalog | Initial render | DOM nodes | Case elements | Directional focus | Scroll p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 | 8.7–9.4 ms | ~1,945 | 110 (multi-genre) | 1.0–1.4 ms | 16.7–16.8 ms |
| 1,000 | 14.3–15.9 ms | ~3,390 | 200 | 1.2–1.3 ms | 16.8 ms |
| 10,000 | 54.4–56.5 ms | ~3,390 | 200 | 0.9–1.2 ms | 16.7–16.8 ms |

The default grouped view caps each group at 40 cases and opens an incremental wall for the rest. The wall starts at 48 cases and grows in 48-case batches. The baseline before this milestone was 16.11 KB gzip JavaScript and 15.30 KB gzip CSS; the current build is 21.86 KB JavaScript and 16.44 KB CSS. The added query controls cost 5.75 KB JavaScript and 1.14 KB CSS. No comparable pre-milestone active-interaction trace was captured, so no before/after frame-time improvement is claimed.

Selected-case click took 9.3–10.3ms in the same browser. Rotation and opening p95 frame intervals measured 16.7–16.8ms. Rotation and scrolling had 0–1 frames over 20ms across runs. The observer recorded one long task at 10,000 items and none at 100 or 1,000. Idle added no new artwork requests during a 250ms window. The test observed two Cover Engine requests total. Browser heap stayed at approximately 2.12MB across three repeated back/open cycles, but this is too short to prove absence of leaks. Chrome's reported heap does not include decoded GPU image memory. Dedicated long-task and dropped-frame counters are in the browser benchmark artifacts; testing on capable physical hardware remains necessary for the 60 FPS acceptance target.

The authenticated integration browser run on the local Cover Engine measured Spectre shelf artwork ready at 106ms in an isolated run and 345ms with parallel browser workers; selected-case textures took 72–76ms. The 500ms idle window added zero requests. The browser made 6–10 Cover Engine requests and transferred 637,244–1,179,300 bytes, depending on the run. The private artwork and screenshots remain ignored and are not committed.

## Integration Beta measurements

Measured on an Apple M2 Mac with Node 24.8.0 and Chrome 159. The Vite integration server was local and Playwright ran one worker at 1920 × 1080. Tests populated a synthetic catalog and recorded synchronous render times and a separate series of active requestAnimationFrame intervals. Timing precision and display cadence put 16.7–16.8 ms in the same approximate 60 Hz band. These are desktop browser observations. The strict 16.67 ms target, 120 Hz, GPU memory and physical TV behavior remain unverified.

| Grouped catalog | Initial render | DOM nodes | Cases | Scroll p95 | Main-thread long tasks |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 | 9.4 ms | 1,788 | 100 | 16.8 ms | 0 |
| 1,000 | 15.2 ms | 2,752 | 160 | 16.7 ms | 0 |
| 10,000 | 21.8 ms | 2,752 | 160 | 16.8 ms | 0 |

The earlier 10,000-item run was 54–57 ms and recorded one long task with 200 cards and about 3,390 nodes. Beta uses one primary genre by default, a shared collator and a direct name-sort path. Those changes affect both the work performed and the number of cases shown, so the figures represent product-level results. A grouped page shows up to eight groups and 40 cases per group. Each filtered wall initially renders 48 cases. Card placement is based on complete width and gap measurements.

| Active interaction | Samples | p50 | p95 | p99 | Frame intervals over 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vertical and horizontal scroll | 75 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |
| Automatic case rotation | 90 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |
| Opening the lid | 24 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |
| Closing the lid | 24 | 16.7 ms | 16.7 ms | 16.7 ms | 0 |

The active test measured 0.6 ms p95 for the synchronous directional handler and 33.3 ms p95 for back-and-open round trips after reusing the browse DOM. Both measurements exclude input hardware and display latency. JavaScript heap readings changed from 8.01 MB to 4.73 MB over ten navigation round trips. Garbage collection and timing affect that snapshot, so it cannot establish steady-state memory or decoded image memory. The private Spectre shelf and detail textures were ready in 86 ms and 47 ms. Seven Cover Engine requests transferred 637,990 bytes in that flow. The 500 ms idle interval added zero requests.

Raw JSON and local screenshots stay in ignored `test-artifacts/`. To repeat the active benchmark, use the integration launch URL as `RETROFIN_TEST_URL` and run `RETROFIN_PERF_TEST=1 npm run test:browser -- --workers=1 beta-performance` with no other browser tests running. The fixture-based catalog rendering and timing results vary by browser, fixture and host.

The production build moved from 21.86 to 25.63 KB gzip JavaScript and from 16.44 to 18.51 KB gzip CSS. The added code covers appearance, shelf sizing, viewer controls and artwork reads. There is no additional runtime dependency. The browser suite passed in desktop Chrome, Playwright Firefox and Playwright WebKit, with mobile and 1080p/4K television viewports and a simulated directional controller. Physical Windows, iPhone, Android and Fire TV hardware were outside this run.

## Visual Polish measurements

Measured on the same Apple M2 Mac with Node 24.8.0 and local headless Chrome 159, one Playwright worker and a 1920 × 1080 viewport. The grouped synthetic test records the initial synchronous render alongside scrolling. The separate active-interaction run rendered 10,000 items in 25.4 ms and recorded zero long tasks.

| Grouped catalog | Initial render | DOM nodes | Cases | Scroll p95 | Main-thread long tasks |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 | 10.4 ms | 1,789 | 100 | 16.7 ms | 0 |
| 1,000 | 16.4 ms | 2,753 | 160 | 16.8 ms | 0 |
| 10,000 | 21.5 ms | 2,753 | 160 | 16.8 ms | 0 |

The final grouped run had zero scroll intervals over 20 ms. An earlier run had one such interval each at 1,000 and 10,000 items. Grouped runs ranged from 21.5 to 23.3 ms at 10,000 items, close to Integration Beta’s 22–24 ms range with the same 160 visible case elements and one additional DOM node.

| Active interaction | Samples | p50 | p95 | p99 | Frame intervals over 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Vertical and horizontal scroll | 75 | 16.7 ms | 16.8 ms | 50.0 ms | 1 |
| Automatic case rotation | 90 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |
| Opening the lid | 24 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |
| Closing the lid | 24 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |

The active trace measured 0.8 ms p95 for synchronous directional handling (Beta 0.6 ms) and 27.4 ms p95 for back-and-open round trips (Beta 33.3 ms). The ten-cycle JavaScript heap snapshot went from 6.15 MB to 5.89 MB and is sensitive to garbage collection. Neither test measures hardware input and display latency, steady-state memory, decoded image memory or physical-TV frame pacing. The single-worker traces and screenshots are in the ignored `test-artifacts/visual-polish/` and `test-artifacts/refinement/` directories.

The production build is 26.91 KB gzip JavaScript (+1.28 KB) and 22.01 KB gzip CSS (+3.50 KB) against Integration Beta. The walnut texture adds 1.92 KB when used. Ten fictional cast WebPs add about 21 KB total and load lazily as details enter view. The earlier Disc Launch budget was superseded by the product's 2.4 s Quick and 4.6 s Cinematic settings. Reduced motion and Disabled show the simulated playback result immediately.

## Interaction Refinement measurements

A single Playwright worker on the Apple M2 Mac measured local headless Chrome 159 at 1920 × 1080. Catalog rendering is timed synchronously. Active traces sample browser frame intervals, including a separate real-pointer hover run and the Quick Disc Launch timeline.

| Grouped catalog | Initial render | DOM nodes | Cases | Scroll p95 | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 | 9.4 ms | 1,825 | 100 | 16.7 ms | 0 |
| 1,000 | 15.6 ms | 2,785 | 160 | 16.8 ms | 0 |
| 10,000 | 22.5 ms | 2,785 | 160 | 16.8 ms | 0 |

The comparable 10,000-item Visual Polish run took 21.5 ms with 2,753 nodes and 160 cases. The new shelf headers account for the additional markup. Building the artwork lookup from existing shelf entries removes a full-catalog pass. The separate active run rendered 10,000 entries in 21.9 ms and recorded no long tasks.

| Active interaction | Samples | p50 | p95 | p99 | Intervals over 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Scroll | 75 | 16.7 ms | 16.8 ms | 33.4 ms | 1 |
| Pointer hover | 75 | 16.7 ms | 16.8 ms | 33.3 ms | 1 |
| Automatic case rotation | 90 | 16.7 ms | 16.7 ms | 16.8 ms | 0 |
| Opening the lid | 24 | 16.7 ms | 16.7 ms | 16.7 ms | 0 |
| Closing the lid | 24 | 16.7 ms | 16.7 ms | 16.7 ms | 0 |
| Quick Disc Launch | 138 | 16.7 ms | 16.8 ms | 16.8 ms | 0 |

Directional handling p95 was 1.6 ms (Visual Polish 0.8 ms). Browse-to-details round-trip p95 was 24.6 ms (Visual Polish 27.4 ms). The earlier Interaction Refinement run measured 38.1 ms, so these short samples show some variance. The JavaScript heap snapshot changed from 6.98 MB to 6.17 MB over ten round trips. Garbage collection, decoded image memory and actual device latency are outside these measurements. Browser zoom was emulated at 90%, 100% and 125%; final review used desktop, 390 × 844 mobile and 1080p TV Mode.

The build measured 30.25 KB gzip JavaScript (+3.34 KB) and 23.47 KB gzip CSS (+1.46 KB) against Visual Polish. A selected detail backdrop is 4.3–15.9 KB. The 15 derivatives total 144 KB and are fetched individually. Cast artwork remains lazy-loaded, and the spine preview has at most one active object URL. Raw timing JSON and private screenshots are under ignored `test-artifacts/`.
