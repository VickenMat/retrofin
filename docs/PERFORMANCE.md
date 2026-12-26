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

## Official Theme Collection measurements

Measured in local headless Chrome 159 on the Apple M2 Mac at 1920 × 1080 with one Playwright worker. The Interaction Refinement comparison uses the same grouped catalog and active tracing setup. Separate Firefox and WebKit runs cover the browser interactions.

| Theme | 100 titles | 1,000 titles | 10,000 titles | 10,000-title scroll p95 | 10,000-title JS heap snapshot |
| --- | ---: | ---: | ---: | ---: | ---: |
| Interaction Refinement | 9.4 ms | 15.6 ms | 22.5 ms | 16.8 ms | 6.81 MB |
| Video Store | 11.3 ms | 15.9 ms | 21.4 ms | 16.8 ms | 8.23 MB |
| Modern Collector | 10.2 ms | 14.8 ms | 21.1 ms | 16.7 ms | 8.22 MB |
| Private Theater | 10.2 ms | 16.0 ms | 22.0 ms | 16.8 ms | 8.24 MB |

All nine grouped runs recorded zero long tasks. The 100-title runs mounted 100 cases and 1,826 elements. The 1,000- and 10,000-title runs mounted 160 cases and 2,786 elements. The preceding milestone mounted 160 cases and 2,785 elements at 10,000 titles. One Vite style element accounts for the additional node. The synthetic test recorded zero scroll intervals over 20 ms in these runs.

| Active interaction p95 | Video Store | Modern Collector | Private Theater |
| --- | ---: | ---: | ---: |
| Scroll intervals | 16.7 ms | 16.7 ms | 16.7 ms |
| Pointer hover intervals | 16.8 ms | 16.7 ms | 16.8 ms |
| Automatic rotation intervals | 16.7 ms | 16.7 ms | 16.8 ms |
| Opening intervals | 16.7 ms | 16.7 ms | 16.8 ms |
| Closing intervals | 16.7 ms | 16.7 ms | 16.7 ms |
| Quick Disc Launch intervals | 16.8 ms | 16.7 ms | 16.8 ms |
| Directional handler time | 2.0 ms | 0.8 ms | 0.9 ms |
| Back-and-open round-trip time | 39.5 ms | 27.6 ms | 38.0 ms |

Each hover sample had one interval over 25 ms. Modern Collector also recorded one active scroll interval over 25 ms. The active 10,000-title renders took 22.7 ms, 23.5 ms and 21.3 ms respectively, with zero long tasks. After ten browse/detail round trips, JavaScript heap snapshots moved from 9.25, 9.23 and 9.10 MB to 6.79 MB in each theme. Interaction Refinement reported active directional p95 of 1.6 ms and a round-trip p95 of 24.6 ms, with a 38.1 ms round trip in an earlier run. The timings vary with short sample size and browser scheduling. Heap snapshots are affected by garbage collection and omit decoded image memory.

A warm follow-up sampled 20 round trips per theme with and without the wall layer painted. Normal p95 was 19.2 ms in Video Store, 21.6 ms in Modern Collector and 18.5 ms in Private Theater. Suppressing the wall gave 18.3, 19.3 and 14.9 ms. The large p95 samples above did not recur, so this check cannot attribute them to wall textures. Network inspection showed that Video Store requested its painted wall, Modern Collector requested no wall or shelf texture, and Private Theater requested only its fabric and walnut.

The production build measured 30.29 KB gzip JavaScript (+0.04 KB) and 24.50 KB gzip CSS (+1.03 KB). Video Store uses a 1.50 KB wall texture. Private Theater uses a 16.93 KB wall texture and the existing 1.92 KB walnut strip. Modern Collector uses CSS finishes. One reusable asset per wall and shared shelf geometry keep each catalog bounded.

Raw timing artifacts and the 30 review screenshots are in ignored `test-artifacts/theme-collection/`. Desktop, 390 × 844 mobile and 1080p TV Mode captures are browser views. Physical display hardware, mobile GPUs and remotes still need device testing.

## Physical Realism measurements

Measured in Chrome 159 on an Apple M2 Mac at 1920 × 1080 with one Playwright worker. The test used the existing grouped catalog and active browser timelines, including real pointer movement for hover. The default genre path now avoids building a normalized list of all genres when a title already has a primary genre and the library has no override for it.

| Theme | 100 titles | 1,000 titles | 10,000 titles | Theme Collection 10,000 | 10,000-title scroll p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Video Store | 10.7 ms | 16.5 ms | 22.0 ms | 21.4 ms | 16.8 ms |
| Modern Collector | 11.3 ms | 15.8 ms | 22.3 ms | 21.1 ms | 16.7 ms |
| Private Theater | 11.1 ms | 16.3 ms | 21.7 ms | 22.0 ms | 16.7 ms |

All nine runs recorded zero long tasks. Each 10,000-title run mounted 160 cases and 2,791 elements, five more elements than the preceding milestone. Video Store recorded one scroll interval over 20 ms at 10,000 titles. The initial 10,000-title JavaScript heap snapshots were 8.38 MB in each theme, compared with 8.22–8.24 MB in Theme Collection.

| Active interaction p95 | Video Store | Modern Collector | Private Theater |
| --- | ---: | ---: | ---: |
| Scroll intervals | 16.7 ms | 16.8 ms | 16.8 ms |
| Pointer hover intervals | 16.8 ms | 16.8 ms | 16.7 ms |
| Automatic rotation intervals | 16.7 ms | 16.7 ms | 16.7 ms |
| Opening intervals | 16.7 ms | 16.7 ms | 16.8 ms |
| Closing intervals | 16.7 ms | 16.7 ms | 16.8 ms |
| Quick Disc Launch intervals | 16.7 ms | 16.7 ms | 16.7 ms |
| Directional handler time | 1.1 ms | 0.5 ms | 0.3 ms |
| Back-and-open round-trip time | 27.6 ms | 28.3 ms | 21.4 ms |

Each 75-frame hover sample had one interval over 25 ms. Theme Collection also recorded one per theme. Video Store recorded one long task across its active test after a run with zero. Modern Collector and Private Theater recorded zero in the final run. JavaScript heap snapshots after ten browse/detail cycles moved from 9.49, 9.20 and 9.27 MB to about 7.08 MB in each theme. These snapshots depend on garbage collection and omit decoded images and GPU memory.

A separate 20-cycle navigation check measured p95 of 19.4, 18.9 and 18.3 ms with the normal finishes and 17.6, 22.1 and 20.1 ms with environmental background images suppressed. The difference varies by theme and does not isolate a consistent texture cost.

The production build measured 31.44 KB gzip JavaScript (+1.15 KB) and 26.63 KB gzip CSS (+2.13 KB). The two original materials add 10,280 bytes combined. With the default shelf material, Video Store requested 7,994 bytes of environmental images and Private Theater requested 29,132 bytes, including existing images. Modern Collector used CSS finishes exclusively. Performance mode suppresses the textured walls, niches, shelf fronts, ceiling and carpet. The cases retain transform-based lift without reserving a compositing layer per card. Only the active detail case rotates.

Raw timings, the before-fix pointer event trace, desktop/mobile/1080p review captures, and local recordings are kept under ignored `test-artifacts/physical-realism/`. Chrome, Firefox and WebKit exercise the interaction behavior. Physical phones, Fire TV and remotes still need device testing.

## Collection Wall measurements

Measured in local headless Chrome 159 on the Apple M2 Mac at 1920 × 1080 with one Playwright worker. The wall test mounts the new default alphabetical layout. The grouped test uses the same four visible groups and 160 mounted cases as Physical Realism, so it provides the direct comparison.

| Theme | Default wall, 100 | Default wall, 1,000 | Default wall, 10,000 | Grouped, 10,000 | Physical Realism grouped, 10,000 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Video Store | 16.2 ms | 16.9 ms | 19.5 ms | 22.5 ms | 22.0 ms |
| Modern Collector | 16.0 ms | 17.2 ms | 18.9 ms | 22.5 ms | 22.3 ms |
| Private Theater | 17.0 ms | 16.5 ms | 18.6 ms | 21.5 ms | 21.7 ms |

At 10,000 titles, the wall mounted 48 cases and 962–972 DOM elements. The grouped comparison mounted 160 cases and 2,780 elements. Across all 18 synthetic runs, scroll p95 was 16.7–16.8 ms and there were zero long tasks. Six runs recorded one interval over 20 ms each. The wall keeps at most 144 case elements as pages advance. Resizing reuses and redistributes the mounted case nodes. The related rail retains the existing genre order without sorting every item.

| Active interaction p95 | Video Store | Modern Collector | Private Theater |
| --- | ---: | ---: | ---: |
| Scroll intervals | 16.8 ms | 16.7 ms | 16.8 ms |
| Hover intervals | 16.7 ms | 16.8 ms | 16.8 ms |
| Automatic rotation intervals | 16.8 ms | 16.7 ms | 16.8 ms |
| Lid opening intervals | 16.8 ms | 16.7 ms | 16.7 ms |
| Lid closing intervals | 16.7 ms | 16.7 ms | 16.7 ms |
| Quick Disc Launch intervals | 16.7 ms | 16.7 ms | 16.7 ms |
| Directional handler time | 0.5 ms | 0.3 ms | 0.4 ms |
| Back-and-open round-trip time | 28.1 ms | 25.1 ms | 25.9 ms |

Active traces recorded zero long tasks. Each hover trace had one interval over 25 ms. Video Store and Modern Collector recorded one active scroll interval over 25 ms. Video Store recorded one Quick Disc Launch interval over 25 ms. Round-trip p95 compares with 27.6, 28.3 and 21.4 ms in Physical Realism. The first Collection Wall pass measured 42.1, 30.4 and 43.5 ms before reusing wall nodes and bounding related-item selection. Video Store, Modern Collector and Private Theater started their repeated navigation at 9.44, 9.51 and 9.25 MB of JavaScript heap and ended at 6.42, 6.39 and 6.40 MB. Garbage collection and decoded GPU resources are outside that comparison.

The production build is 34.15 KB gzip JavaScript (+2.71 KB) and 28.21 KB gzip CSS (+1.58 KB). The original room WebPs are 190,918 bytes for Video Store, 89,248 bytes for Modern Collector and 96,880 bytes for Private Theater. Only the selected room is requested. Performance mode suppresses the room image. The four category sleeves total 280,472 bytes and use lazy image loading. The three branding SVGs total 2,641 bytes. These asset payloads are separate from the JavaScript and CSS gzip sizes.

The ignored `test-artifacts/collection-wall/` directory holds raw measurements, the visual review and the case opening recording. Desktop, phone-size and 1080p/4K TV checks use browser viewports and simulated directional input. Physical mobile devices, Fire TV, remotes and GPU memory remain unmeasured.


## Experience Refinement measurements

Local headless Chrome on an Apple M2 Mac, 1920 × 1080 and one worker. Each synthetic size was measured for the alphabetical wall and grouped shelves across all three themes. Active traces use the same browser conditions. The Video Store trace additionally sampled the 100- and 1,000-title catalogs.

| Theme | Wall 100 | Wall 1,000 | Wall 10,000 | Grouped 100 | Grouped 1,000 | Grouped 10,000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Video Store | 17.2 ms | 16.5 ms | 20.2 ms | 13.0 ms | 17.9 ms | 24.5 ms |
| Modern Collector | 16.9 ms | 17.8 ms | 19.1 ms | 12.5 ms | 22.3 ms | 24.0 ms |
| Private Theater | 16.5 ms | 16.6 ms | 18.9 ms | 11.7 ms | 17.6 ms | 21.7 ms |

Compared with Collection Wall, the 10,000-title wall took 0.2–0.7 ms longer and the grouped render took 0.2–2.0 ms longer in the synthetic trace. At that size the ungrouped wall mounted 48 cases and 907–912 elements. Grouped shelves mounted 160 cases and 2,708 elements. The selected Showcase mounted at most five cases per feature shelf. Scroll p50 was 16.7 ms and p95 was 16.7–16.8 ms across all 18 synthetic traces. The p99 was 16.8–33.4 ms. Each trace had zero or one interval over 20 ms and zero long tasks.

| Active 10,000-title measurement | Video Store | Modern Collector | Private Theater |
| --- | ---: | ---: | ---: |
| Sort by release date handler | 20.2 ms | 19.1 ms | 20.0 ms |
| Open Filters | 26.2 ms | 28.7 ms | 28.6 ms |
| Apply genre filter | 28.3 ms | 29.2 ms | 27.5 ms |
| Switch filtered results to Showcase | 12.6 ms | 12.8 ms | 12.3 ms |
| Directional handler p95 | 1.2 ms | 0.4 ms | 0.2 ms |
| Back-and-open round-trip p95 | 22.2 ms | 19.1 ms | 18.7 ms |

For active scroll, hover, Showcase stepping, rotation, opening, closing and Quick Disc Launch, p50 was about 16.7 ms and p95 was 16.7–16.8 ms across the three themes. The p99 was 16.7–16.8 ms except for one 33.3 ms scroll interval in Video Store and 33.3 ms hover intervals in Video Store and Private Theater. The expanded traces counted one long task each across setup, navigation and control changes. After ten browse and detail round trips, heap snapshots moved from 8.90–8.98 MB to 6.67–6.71 MB. Heap values vary with garbage collection and exclude decoded image and GPU memory. Video Store sort took 6.3 ms at 100 titles and 8.1 ms at 1,000, while applying a genre took 9.2 and 14.9 ms.

The final production build measured 38.68 KB gzip JavaScript and 30.29 KB gzip CSS. Collection Wall measured 34.15 KB and 28.21 KB. The selected room loads one original photograph and one wall image. Their combined encoded sizes are 311,722 bytes for Video Store, 91,318 bytes for Modern Collector, and 104,512 bytes for Private Theater. The Performance preset suppresses those requests. Cold Home navigation transferred approximately 1.06 MB, 0.84 MB and 0.86 MB of public artwork in the three themes, including the room, covers and category cases. Theater Performance mode transferred 0.75 MB and requested no room images. The local reference derivative added about 28 KB in Balanced and 9 KB in Performance. The case renderer retains CSS 3D with a single animated viewer and no persistent compositing hint per shelf case.

Raw benchmark JSON, screenshots and recordings are in ignored `test-artifacts/experience-refinement/`. Screenshots cover desktop, a 390 × 844 phone viewport, 1080p and 4K TV viewports, and 125% layout zoom. Directional controller inputs were simulated. Native Fire TV playback, physical remotes, physical iPhones and production Jellyfin remain unmeasured.


## Integration Gamma measurements

The following development traces use headless Chrome on an Apple M2 Mac at 1920 × 1080 with one worker. The 10,000-title Experience Refinement baseline was 18.9–20.2 ms for the wall and 16.7–16.8 ms active frame p95.

| Theme | Wall 100 | Wall 1,000 | Wall 10,000 | Wall 30,000 | Grouped 10,000 | Grouped 30,000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Video Store | 17.2 ms | 17.1 ms | 19.9 ms | 24.2 ms | 23.2 ms | 32.5 ms |
| Modern Collector | 18.6 ms | 16.7 ms | 19.4 ms | 23.3 ms | 22.4 ms | 32.2 ms |
| Private Theater | 17.0 ms | 17.9 ms | 19.8 ms | 23.5 ms | 22.9 ms | 31.3 ms |

The initial wall still mounts 48 cases, with 908–913 elements at 30,000 titles. The four-group fixture mounts 160 cases and 2,713 elements before offscreen shelves become eligible for eviction. A separate 28-genre browser test reached the last genre by scrolling. All 24 synthetic wall and grouped samples held 16.7–16.8 ms frame p95 and reported zero long tasks.

During active scrolling, hover, Showcase navigation, rotation, lid motion and Disc Launch, frame p95 stayed at 16.7–16.8 ms. The 30,000-title Video Store trace had two intervals over 25 ms and one long task. The 10,000-title directional p95 was 0.6–1.3 ms. Browse-to-detail round-trip p95 was 24.3–38.9 ms, up from 18.7–22.2 ms in the earlier active sample. The benchmark exposed detached genre shelves losing their mounted cards, so the observer now pauses during detail navigation. The remaining round-trip variation includes browser work when restoring shelves and resuming observation.

Opening Filters at 30,000 synthetic titles initially took 76.4 ms. Skipping the four fixed boolean facets and eliminating per-title genre-set allocation brought it to 65.7 ms. Applying a genre took 48.4 ms after tuning, down from 52.4 ms. Release-date sorting took 52.8 ms. These are remaining large offline-catalog input costs. The connected path reads server-provided facets and sorts or filters upstream before requesting a page. JavaScript heap snapshots across ten round trips were 9.10–9.16 MB before and 6.94–6.99 MB after at 10,000 titles, and 15.84 MB before and 12.31 MB after at 30,000. These values depend on garbage collection and exclude decoded artwork and GPU memory.

| Connected loopback fixture | Connect to first Home shelf | Cold library | Warm library | Genre filter response |
| --- | ---: | ---: | ---: | ---: |
| 100 titles | 56.2 ms | 58.3 ms | 36.0 ms | 13.5 ms |
| 1,000 titles | 57.3 ms | 60.9 ms | 35.0 ms | 13.4 ms |
| 10,000 titles | 105.9 ms | 63.4 ms | 35.9 ms | 16.3 ms |
| 30,000 titles | 110.0 ms | 58.5 ms | 36.0 ms | 25.4 ms |

The connected fixture measured browser action-to-visible timings for login and library navigation. Filter timing ended on the local API response. Each cold library issued one upstream item-page request and each warm return reused it. Every page mounted 48 cases. Each scenario transferred 1,104 bytes across three small authorized placeholder artwork requests and 70–83 KB of catalog responses. Those synthetic images measure request behavior and do not represent full-sized catalog artwork or LAN latency.

The production build is 45.86 KB gzip JavaScript and 31.22 KB gzip CSS, up from 38.68 and 30.29 KB. The browser bundle includes the connected display and local transport without adding runtime dependencies. Local benchmarks and before-and-after review artifacts are under the ignored `test-artifacts/integration-gamma/` directory. Actual Fire TV, iPhone and Windows hardware and the owner's Jellyfin setup remain to be verified.


## Live Alpha measurements

The final traces use local headless Chrome on Apple M2 at 1920 × 1080 with one Playwright worker. Wall and grouped cells record synchronous render time in milliseconds with synthetic data. Gamma measured 19.4–19.9 ms for 10,000-title walls.

| Theme | Wall 100 | Wall 1,000 | Wall 10,000 | Wall 30,000 | Grouped 100 | Grouped 1,000 | Grouped 10,000 | Grouped 30,000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Video Store | 19.4 | 18.9 | 20.3 | 25.0 | 13.8 | 19.0 | 23.9 | 33.1 |
| Modern Collector | 18.1 | 18.3 | 20.4 | 25.0 | 13.2 | 19.0 | 23.3 | 33.9 |
| Private Theater | 18.0 | 18.5 | 20.1 | 25.1 | 13.8 | 18.8 | 23.4 | 33.9 |

At 10,000 titles, theme-by-theme wall deltas from Gamma were Video Store +0.4 ms, Modern Collector +1.0 ms, Private Theater +0.3 ms. Initial wall windows mounted 48 cases. The four-genre fixture mounted at most 160 cases. Scroll loading keeps at most 144 cases in a long ungrouped browse window. The final layout keeps horizontal track widths in the measurement pass and avoids requesting layout between shelf writes. The before/after layout-pass comparison for browse-to-detail round trips was Video Store 39.3 → 38.4 ms, Modern Collector 40.4 → 35.7 ms, Private Theater 22.2 → 39.4 ms. These individual traces show run-to-run variation.

| Active trace at 10,000 titles | Scroll / hover p95 (ms) | Lid opening p95 (ms) | Directional handler p95 (ms) | Browse and detail round trip p95 (ms) | JS heap across ten round trips (MB) | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Video Store | 16.8 / 16.8 | 16.7 | 0.3 | 38.4 | 9.32 → 7.08 | 1 |
| Modern Collector | 16.8 / 16.8 | 16.7 | 0.6 | 35.7 | 9.30 → 7.08 | 1 |
| Private Theater | 16.7 / 16.8 | 16.7 | 1.1 | 39.4 | 9.32 → 7.08 | 1 |

Frame timing is quantized around the browser's 60 Hz cadence. The JavaScript heap snapshots depend on garbage collection. GPU and decoded image memory remain unmeasured. The tested hardware is an Apple M2 Mac. Fire TV Stick 4K, iPhone 16 Pro, Windows desktop and their native input or playback behavior still require physical-device verification.

| Connected loopback fixture | Connect to first Home shelf (ms) | Cold library (ms) | Warm library (ms) | Genre filter response (ms) |
| --- | ---: | ---: | ---: | ---: |
| 100 | 53.5 | 63.9 | 35.8 | 16.8 |
| 1,000 | 59.0 | 60.4 | 35.4 | 12.9 |
| 10,000 | 100.6 | 46.5 | 35.5 | 16.8 |
| 30,000 | 108.1 | 74.5 | 36.6 | 23.7 |

The table shows medians from three runs. Cold and warm opens ranged from 42.3–82.2 ms and 34.8–58.1 ms respectively. The timing ends when the first connected shelf or library cards appear. Filter timing ends at the catalog response. Each cold open fetched one upstream item page, and warm returns reused the page. Each first page mounted 48 cases and the flow made 5 small placeholder-image requests. This measures bounded loading with local fixtures.

The Cover Engine synthetic import processed eight wraps with a median of 523 ms per import. The repeated import took 1 ms and two concurrent imports took 591 ms. Preview inspection reads approved derivatives. Imports and these benchmark writes used temporary stores.

The final production build is 47.81 KB gzip JavaScript and 31.59 KB gzip CSS, up by 1.95 KB and 0.37 KB from Gamma. The 84 model, backend and Cover Engine tests, TypeScript checks and production build passed. The full browser pass completed 74 tests per browser with seven opt-in benchmarks skipped in each of Chrome, Firefox and WebKit. The subsequent targeted recheck passed 30 tests per browser. The full Chrome performance run passed 43 tests and the npm advisory audit reported zero vulnerabilities.

At desktop scale, the measured Cover gap is 12 px and Spine gap is 3 px. Typical combined inter-shelf blank space decreased about 35% in the Gamma style comparison. Chrome measured a 15.1 px rise at peak lift versus 14.2 px on the original shelf and 27.2 px in Gamma. The current hover uses the original 200 ms ease and the same transform matrix at peak. Review screenshots, recordings and raw metrics are in ignored `test-artifacts/live-alpha/`.


## Live Beta measurements

The same profile harness ran at the Live Alpha starting commit and on the Live Beta preview. It used headless Chromium on an Apple M2 Mac at 1920 × 1080 with a fresh context per synthetic catalog. The tables compare development previews. Frame metrics come from 90 active scroll callbacks. A frame above 25 ms counts as a dropped-frame estimate. The browse round trip includes opening a selected case and returning to its shelf.

| Titles | Wall render (ms) | Grouped render (ms) | Active frame p95 (ms) | Active frame p99 (ms) | Browse round trip p95 (ms) | Frames >25 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 24.2 → 26.1 | 3.7 → 3.5 | 16.7 → 16.8 | 16.8 → 33.3 | 32.6 → 30.1 | 0 → 1 |
| 1,000 | 17.8 → 18.6 | 10.1 → 10.6 | 16.7 → 16.8 | 16.8 → 33.3 | 32.3 → 21.6 | 0 → 1 |
| 10,000 | 19.8 → 20.3 | 18.8 → 18.4 | 16.7 → 16.7 | 50.0 → 33.3 | 30.7 → 26.9 | 1 → 1 |
| 30,000 | 25.5 → 24.8 | 27.5 → 22.1 | 16.8 → 16.7 | 66.7 → 66.6 | 30.3 → 26.2 | 1 → 1 |
| 100,000 | 39.2 → 40.2 | 68.3 → 44.3 | 16.8 → 16.8 | 149.9 → 133.3 | 20.3 → 24.8 | 1 → 1 |

Deferring sort work for unmounted shelves reduced the grouped 100,000-title render by about 35%. Initial ungrouped pages still mount 48 cases, with at most 144 in the moving browsing window. The profiled four initially populated shelves mounted up to 160 total cases across the 42-genre fixture. The browser still had a large initial scroll interval at 100,000 records. The sample landed at 133.3 ms, compared with 149.9 ms on Alpha. Wall render at that size rose by about 1 ms. Cold and warm document load medians were 81.1 → 86.1 ms and 37.0 → 44.2 ms. Browse round-trip p95 improved at four sizes and regressed at 100,000 titles. These small runs show variance and do not establish an overall startup speedup.

The separate 180-round 100,000-title stress run included alternating scrolling, focus moves and repeated details. It held at 160 mounted cases and 2,941 elements in each 30-round snapshot. Observed JS heap across those snapshots ranged from 31.10 to 31.78 MB. Browse round-trip p95 was 20.1 ms. Chromium reported 5.12s of cumulative main-thread task time, including 1.00s of layout and 0.72s of script. The recorded active scroll window had one frame above 25 ms and the performance observer saw one 52 ms long task. The browser heap figures depend on garbage collection and exclude GPU and decoded artwork memory.

| Loopback catalog | Sign-in to first shelf (ms) | Cold library (ms) | Warm library (ms) | Filter response (ms) | Catalog bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 100 | 53.0 | 58.2 | 36.5 | 13.3 | 58,595 |
| 1,000 | 57.4 | 61.7 | 35.4 | 42.6 | 72,004 |
| 10,000 | 107.1 | 46.5 | 35.1 | 15.5 | 72,006 |
| 30,000 | 113.4 | 44.0 | 36.6 | 24.8 | 72,006 |
| 100,000 | 109.8 | 70.5 | 34.7 | 44.9 | 72,008 |

These are single-run loopback fixture measurements with small images. Each cold open issued one upstream item-page query and each warm open reused it. Every initial page mounted 48 cases. Five image requests transferred 1,840 bytes. At 10,000 titles, catalog transfer went from 83,471 bytes in the Alpha fixture to 72,006 bytes in Beta. The scope of the measurement includes the visible Home rails and a genre-filter request. Production images and network latency remain unmeasured.

Initial compressed JavaScript moved from 47.81 to 50.95 KB and CSS from 31.59 to 31.88 KB. The opt-in diagnostics chunk is 0.83 KB gzip and is fetched only when enabled. No runtime dependency was added. Eighty-seven automated tests passed. Chrome, Firefox and WebKit each passed 77 browser checks in the full suite and six checks after the final session change. One pre-existing timed Cover Engine watcher test failed under concurrent load and passed on the isolated rerun. TypeScript checks, the production build and the advisory audit passed. The default browser suite skipped seven opt-in or local-reference checks per browser.

Run the comparison harness against the relevant loopback preview with `RETROFIN_BENCH_PORT=5175 node scripts/live-beta-profile.mjs baseline` or label the new run `final`. Set `RETROFIN_STRESS=1` for the extended case. Raw measurements, screenshots and recordings are stored under ignored `test-artifacts/live-beta/`. Fire TV Stick 4K, iPhone 16 Pro, Windows and Android TV, their input devices, GPU usage and higher refresh rates require physical-device verification.

## Live Gamma search and details

The controlled comparison used headless Chrome on Apple M2, at 1440 × 900, with a 780-title Movies-only Jellyfin 12.1 fixture. A loopback proxy added 55 ms to each metadata read and 85 ms to each image read. Each phase used six fresh browser sessions. The second pass in each session repeated the same journey with warm caches. Measurements include Playwright input and browser scheduling. First visible result and details marks were taken in the page. With six samples, nearest-rank p95 equals the worst sample. Milliseconds below are p50 / p95 / worst.

| Milestone | Beta cold | Gamma cold | Beta warm | Gamma warm |
|---|---:|---:|---:|---:|
| Search UI activation | 36.8 / 56.2 / 56.2 | 31.4 / 33.4 / 33.4 | 30.4 / 37.2 / 37.2 | 35.1 / 40.7 / 40.7 |
| Search activation to first keystroke | 37.2 / 56.5 / 56.5 | 31.7 / 33.7 / 33.7 | 30.8 / 37.6 / 37.6 | 35.4 / 41.6 / 41.6 |
| Input to search dispatch | 244.6 / 246.2 / 246.2 | 174.0 / 174.5 / 174.5 | Cache hit | Cache hit |
| Search dispatch to response | 59.7 / 60.3 / 60.3 | 59.7 / 62.2 / 62.2 | Cache hit | Cache hit |
| Input to first visible result | 308.5 / 318.7 / 318.7 | 243.8 / 244.8 / 244.8 | 247.9 / 260.0 / 260.0 | 2.6 / 3.1 / 3.1 |
| Input to first decoded poster | 321.6 / 460.7 / 460.7 | 382.2 / 389.3 / 389.3 | 252.8 / 263.7 / 263.7 | 5.7 / 6.4 / 6.4 |
| Input to all visible posters | 322.4 / 462.8 / 462.8 | 383.0 / 390.6 / 390.6 | 253.5 / 264.3 / 264.3 | 6.3 / 7.0 / 7.0 |
| Selection to details route | 141.5 / 156.4 / 156.4 | 29.9 / 35.1 / 35.1 | 27.1 / 31.9 / 31.9 | 24.1 / 37.5 / 37.5 |
| Selection to details shell | 155.9 / 176.1 / 176.1 | 42.3 / 46.6 / 46.6 | 31.4 / 35.7 / 35.7 | 28.8 / 41.9 / 41.9 |
| Details request to response | 116.9 / 119.6 / 119.6 | 59.2 / 59.8 / 59.8 | Cache hit | Cache hit |
| Selection to decoded backdrop | 300.4 / 321.3 / 321.3 | 185.9 / 190.8 / 190.8 | 32.0 / 36.0 / 36.0 | 29.3 / 42.4 / 42.4 |
| Selection to decoded case front | 301.2 / 322.3 / 322.3 | 186.0 / 190.8 / 190.8 | 32.1 / 36.1 / 36.1 | 29.3 / 42.4 / 42.4 |
| Selection to decoded cast portrait | 301.7 / 322.7 / 322.7 | 186.3 / 191.1 / 191.1 | 32.1 / 36.2 / 36.2 | 29.3 / 42.4 / 42.4 |

Live Beta debounced for 240 ms before replacing the main view with full results. A warm result still paid that debounce. Details waited for sequential permission and metadata reads before mounting. Gamma uses a 170 ms debounce only for uncached suggestions, paints from the selected card, and overlaps independent catalog reads. Artwork still incurs its own authorization, image transport and decode time. The cold median for a decoded suggestion poster increased even as the result text and cold poster tail improved.

Cold median browser requests fell from seven to six. Median transferred bytes fell from 4,977 to 4,609. The cold median moved from five to four image requests and from 340 to 272 image body bytes. The cold maximum increased from six to seven images and from 408 to 461 image bytes. The warm Gamma run made one browser image request per journey, transferring 353 bytes with no upstream fetch. The warm Beta run made zero. These small placeholder PNGs measure request behavior. Production image sizes and decode costs depend on the actual source art.

The primary comparison had Cover Engine disconnected. A separate synthetic failure run delayed its manifest by 350 ms. The manifest arrived at 396.2 / 410.2 / 410.2 ms cold and 381.4 / 382.6 / 382.6 ms warm. The corresponding details shell arrived at 47.9 / 61.5 / 61.5 ms and 29.4 / 30.5 / 30.5 ms. An independent partially populated Cover Engine fixture verified that approved surfaces could replace their fallbacks. Use `scripts/live-gamma-journey.mts` with `RETROFIN_BENCH_PORT` for a saved trace. `RETROFIN_CE_DELAY_MS=350` simulates the delayed failure.

Compressed production JavaScript rose from 50.95 to 54.31 KB and CSS from 31.88 to 33.14 KB. The figures exclude images.

### Large catalog and memory

The prior profile was repeated at 1920 × 1080 with 100 to 100,000 synthetic titles. The active frame p95 was 16.7–16.8 ms. At 100,000 titles, the initial wall rose from 40.2 to 42.0 ms, grouping from 44.3 to 45.1 ms, and the profile's largest frame from 133.3 to 166.7 ms. The 100,000-title browse round-trip p95 rose from 24.8 to 25.4 ms in that sample. The grouped view mounted 160 cases and 2,942 elements.

An isolated repeat found that the long interval landed on the first scroll frame after three consecutive 100,000-title rebuilds. Three Beta trials measured 149.9–150.0 ms and three Gamma trials measured 150.0–166.7 ms. The scroll calls themselves took 0.5–0.9 ms. Giving the browser six composition frames after setup held every sampled interval to 16.8 ms or lower in both builds. A single grouped rebuild also stayed under 28 ms per sampled scroll interval. The evidence localizes the spike to the immediate rebuild-to-scroll transition. It does not identify the browser's exact style, paint or compositor contribution.

Across six snapshots in a 180-round Gamma stress run, JS heap was 31.43–32.05 MB and mounted cases stayed at 160. Browse round-trip p95 was 20.6 ms. JS heap excludes decoded artwork and GPU allocations. The results describe a desktop browser trace and emulated layouts. Physical TV responsiveness and production network performance remain unmeasured.

## Live Delta poster delivery

The matched Gamma and Delta journeys used the same Movies-only Jellyfin fixture in headless Chrome with six fresh browser contexts and six warm repeats per build. The loopback proxy added 55 ms to catalog metadata and 85 ms to images. Each entry reports p50 / p95 / worst in milliseconds. The nearest-rank p95 equals the largest sample in a six-trial group.

| Milestone | Gamma cold | Delta cold | Gamma warm | Delta warm |
|---|---:|---:|---:|---:|
| Search opens | 26.6 / 34.4 / 34.4 | 25.0 / 35.7 / 35.7 | 34.1 / 43.4 / 43.4 | 36.9 / 38.4 / 38.4 |
| Input to first result | 245.3 / 261.2 / 261.2 | 245.5 / 263.1 / 263.1 | 2.4 / 4.7 / 4.7 | 2.4 / 2.7 / 2.7 |
| Input to first decoded poster | 392.7 / 405.3 / 405.3 | 335.3 / 339.7 / 339.7 | 5.3 / 14.2 / 14.2 | 5.3 / 6.1 / 6.1 |
| Input to all visible posters | 394.9 / 407.7 / 407.7 | 336.9 / 341.1 / 341.1 | 5.8 / 16.0 / 16.0 | 5.7 / 6.7 / 6.7 |
| Selection to details shell | 45.5 / 70.6 / 70.6 | 54.9 / 66.5 / 66.5 | 28.4 / 33.1 / 33.1 | 29.5 / 30.4 / 30.4 |
| Selection to decoded case front | 191.6 / 213.2 / 213.2 | 198.5 / 211.5 / 211.5 | 28.9 / 34.6 / 34.6 | 29.9 / 30.9 / 30.9 |

Gamma performed the item check and thumbnail fetch sequentially. Delta overlaps those two upstream reads for a small item-owned Primary thumbnail and still waits for the viewer authorization before returning any bytes. The median cold search response was 62.8 ms on Gamma and 65.4 ms on Delta. Cold poster improvements came after the response. Cold details network p50 was 61.0 and 60.8 ms. Delta's median shell and case artwork arrived slightly later, while their cold worst samples improved.

Cold browser medians held at six catalog requests and four image requests. Total median transfer held at 4,689 bytes, including 272 bytes of encoded fixture artwork. Warm medians were zero for both builds. These figures use small synthetic PNGs. They describe request behavior, separate from the size or decoding costs of production images.

The artwork queue allows ten ordinary requests in flight with two places reserved for priority work and up to 64 pending requests per viewer session. Requests waiting on a closed browser or revoked session are cancelled. Artwork variants and preview textures stay bounded. Narrow landscape artwork uses a correctly sized image inside a composed sleeve.

### Large catalog and first scroll

| Synthetic catalog | Wall, Gamma → Delta (ms) | Grouping, Gamma → Delta (ms) | Active frame p95, Gamma → Delta (ms) | Largest frame, Gamma → Delta (ms) |
|---:|---:|---:|---:|---:|
| 100 | 18.3 → 19.4 | 3.3 → 3.4 | 16.7 → 16.8 | 16.8 → 16.8 |
| 1,000 | 18.5 → 19.7 | 10.1 → 9.9 | 16.7 → 16.7 | 33.3 → 16.8 |
| 10,000 | 19.8 → 21.9 | 17.6 → 17.7 | 16.8 → 16.7 | 49.9 → 49.9 |
| 30,000 | 24.8 → 27.6 | 27.9 → 22.8 | 16.8 → 16.8 | 66.7 → 66.6 |
| 100,000 | 44.2 → 41.1 | 46.9 → 43.2 | 16.8 → 16.8 | 133.2 → 150.0 |

Both builds reproduced the long interval on the first scroll frame immediately after three consecutive 100,000-title rebuilds. Three isolated trials recorded 149.9–150.0 ms on Gamma and 147.9–150.0 ms on Delta. Scrolling calls cost about 0.5–0.6 ms. After giving the browser six frames to settle, both peaks were 16.8 ms. The earlier 167 ms measurement fits this setup-sensitive pattern. Exact compositor and paint contributions remain unresolved.

The 180-round Delta stress run held at 160 mounted cases. Sampled heap ranged from 31.30 to 32.39 MB, with 20.6 ms p95 for repeated detail round trips. Heap excludes decoded images and GPU memory. Compressed production JavaScript went from 54.31 to 56.98 KB and CSS from 33.14 to 34.33 KB.

Use `scripts/live-gamma-journey.mts` with `RETROFIN_BENCH_PORT` for the matched end-to-end trace, and `scripts/live-beta-profile.mjs` for the large-catalog profile. Neither profiler requires a live server or persists viewer credentials.

## Live Epsilon approved artwork delivery

The first comparison used the same Movies-only loopback fixture, 55 ms metadata delay and 85 ms image delay in both builds. The second enabled the same archived CE-14 instance and approved synthetic Dune textures for both builds. Each cold or warm group has six Chrome samples. Values are p50 / p95 in milliseconds. With six samples, nearest-rank p95 also equals the worst observed value.

| Milestone | Delta cold | Epsilon cold | Delta warm | Epsilon warm |
| --- | ---: | ---: | ---: | ---: |
| First search result | 245.8 / 260.4 | 244.5 / 245.7 | 2.4 / 2.6 | 2.6 / 4.2 |
| First decoded search poster | 335.6 / 340.0 | 327.7 / 335.0 | 5.4 / 5.6 | 5.6 / 8.8 |
| Details shell, Jellyfin only | 59.1 / 64.6 | 53.1 / 55.2 | 30.5 / 30.9 | 30.3 / 40.4 |
| Details shell with CE-14 | 51.0 / 59.8 | 47.6 / 55.2 | 42.7 / 43.9 | 42.5 / 44.0 |
| Decoded back | 76.9 / 80.3 | 75.2 / 76.1 | 59.5 / 61.1 | 42.5 / 44.0 |
| Decoded spine | 80.7 / 94.9 | 75.2 / 76.1 | 59.5 / 61.1 | 42.5 / 44.1 |
| Decoded printed disc | 87.3 / 94.9 | 75.3 / 92.3 | 59.5 / 61.1 | 42.5 / 44.1 |
| Decoded paper insert | 87.3 / 94.9 | 73.8 / 76.1 | 59.5 / 61.1 | 42.5 / 44.1 |

Cold Jellyfin-only medians stayed at six requests and 4,689 bytes. Warm medians were zero, with one additional 353-byte request in the slowest Epsilon sample. Connected Dune details issued one manifest request per visit in both builds. The broader cold connected journey rose from four to eight median texture requests and from 17.6 to 29.2 kB of artwork-route transfer as visible shelves began loading approved fronts. Warm transfer fell from 4.64 to 0.30 kB. All six warm Epsilon visits revalidated conditionally and downloaded no textures. The runtime diagnostic exports aggregate manifest cache hits and revalidations per session.

Median cold connected JS heap rose from 5.61 to 6.43 MB. Warm median heap fell from 6.98 to 6.49 MB. The sampled mounted decoded RGBA estimate stayed at 3.52 MB. This estimate uses decoded image dimensions and excludes GPU allocations and unmounted images. Sampled case frame p95 was 16.7–16.8 ms. The production catalog, real Dune texture sizes, network variability and physical hardware remain unmeasured.

At 100,000 synthetic titles the initial wall was 41.1 ms on Delta and 42.9 ms on Epsilon. Grouping was 43.2 and 44.2 ms respectively, with 160 mounted cases in both runs and 16.8 / 16.7 ms active frame p95. In three isolated immediate scroll trials after three consecutive rebuilds, first-frame intervals were 150.0–150.1 ms on Delta and 150.0–166.6 ms on Epsilon. The scroll calls took 0.4–0.6 ms. Waiting six browser composition frames held every sampled interval to 16.8 ms or lower in both builds. The evidence localizes the delay to the immediate rebuild-to-scroll transition. The exact paint and compositor costs remain open. Epsilon's 180-round stress run kept 160 cases mounted, used 31.21–32.07 MB of sampled JS heap and measured a 22.2 ms navigation p95.

The compressed production entry grew from 56.98 to 59.09 kB of JavaScript and from 34.33 to 34.73 kB of CSS. Diagnostics is a separate 1.03 kB compressed chunk loaded on demand.

## Live Zeta navigation and artwork

The matched category test used a 774-title synthetic Movies catalog in desktop Chrome. Both builds used the same 55 ms metadata delay, 85 ms artwork delay and valid 320 × 465 fixture poster. Each group had five browser trials. Times are p50 / p95 in milliseconds. With five trials, p95 is the highest observed value. Zeta mounted a genre slice and Epsilon mounted an alphabetical wall, so the visible-poster completion figures cover different numbers of cases.

| Category milestone | Epsilon cold | Zeta cold | Epsilon warm | Zeta warm |
| --- | ---: | ---: | ---: | ---: |
| First visible shelf | 89.1 / 99.7 | 74.5 / 80.1 | 52.3 / 53.7 | 49.2 / 51.3 |
| First decoded poster | 251.4 / 273.4 | 187.5 / 196.9 | 52.4 / 53.8 | 57.2 / 58.1 |
| Visible posters decoded | 1332.3 / 1358.0 | 520.3 / 540.0 | 52.4 / 53.8 | 73.0 / 74.3 |
| Mounted cases | 48 | 24 | 48 | 24 |
| Measured visible posters | 44 | 19 | 44 | 19 |
| Browser catalog and image requests | 49 | 20 | 0 | 1 |
| Measured transfer | 202.0 kB | 85.4 kB | 0 | 19.0 kB |
| Sampled JS heap | 6.59 MB | 6.09 MB | 7.38 MB | 6.71 MB |

Warm Zeta visits reused the first-page catalog and image bytes in all five fixture trials. The extra request revalidated category data. Higher warm image completion times are visible in the table. The 19 mounted visible fixture images correspond to about 11.3 MB if each uses its own uncompressed RGBA allocation. The equivalent estimate for 44 is 26.2 MB. These are upper estimates from dimensions. Browser decode sharing and GPU allocations were not measured.

### Real authorized HTTPS reads

The existing Movies-only account returned 774 titles. These measurements go from Project A's server through Jellyfin over verified HTTPS. They exclude browser scheduling and image decode. The first recorded 24-item read took 2,422 ms. Three repeats took 767, 1,312 and 2,196 ms. Earlier 48-item reads took 1,944 ms initially and a median of 3,560 ms across three repeats. Those two series used the same account but were run at different times. They do not isolate a causal throughput improvement from the smaller page.

The four search calls took 170–668 ms. The first Dune JPEG byte read took 1,769 ms and the repeat median was 470 ms. The detail read took 479–1,558 ms. The default approved set took 323–1,302 ms to authorize, select and fetch. The known edition took 664–1,488 ms. Each four-texture trial transferred roughly 104 kB. This sample identifies remote catalog retrieval and independent image authorization as bottlenecks in the live path. It does not meet the proposed cold LAN targets, and it was not obtained on a LAN. The synthetic proxy results describe the controlled fixture path.

### Larger catalogs and animation

| Synthetic titles | Epsilon grouped build (ms) | Zeta grouped build (ms) | Epsilon / Zeta mounted cases | Epsilon / Zeta largest frame (ms) |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 4.5 | 3.9 | 12 / 12 | 16.8 / 16.8 |
| 774 | 10.0 | 10.3 | 76 / 76 | 16.8 / 16.8 |
| 1,000 | 11.6 | 10.8 | 96 / 96 | 33.3 / 33.3 |
| 10,000 | 25.1 | 20.9 | 160 / 160 | 66.7 / 50.0 |
| 30,000 | 39.8 | 22.4 | 160 / 160 | 116.7 / 66.8 |
| 100,000 | 55.4 | 35.0 | 160 / 160 | 149.9 / 133.3 |

Active frame p95 stayed within 16.7–16.8 ms in both runs. In the matched first-scroll isolation after three 100,000-title rebuilds, Epsilon recorded 166.7–183.3 ms and Zeta recorded 116.7–150.1 ms. The scroll calls cost 0.5–0.9 ms. Giving the compositor six frames after the rebuild reduced the peak in both builds to 16.8 ms. Lower grouping overhead did not eliminate the rebuild-to-composition spike.

In one full synthetic Chrome run per preset, Disc Launch frame p95 was 16.7 ms on Eco, Balanced and Ultra. The longest interval was 133.3 ms on Eco, 183.3 ms on Balanced and 16.8 ms on Ultra. Each of the first two traces had one interval above 25 ms. End-to-end duration was about 5.30 seconds. The figures are desktop browser measurements. Phone and television layouts used emulated viewports and remote key or gamepad input. Physical television hardware is unmeasured.

The compressed production entry is approximately 64.3 kB JavaScript and 35.85 kB CSS, up from 59.09 and 34.73 kB. The diagnostic module remains a separate 1.03 kB compressed chunk.

### Search and details

Six cold and six warm matched search journeys used the same delayed fixture in both builds. Input to first suggestion was 244.5 / 258.7 ms cold and 2.5 / 2.7 ms warm on Epsilon. Zeta measured 244.2 / 244.7 ms cold and 2.8 / 10.4 ms warm. The first decoded suggestion poster was 325.5 / 337.8 ms cold and 5.5 / 5.5 ms warm on Epsilon, versus 324.7 / 329.4 ms cold and 5.5 / 15.0 ms warm on Zeta. The details shell measured 55.4 / 56.6 ms cold and 30.5 / 31.7 ms warm on Epsilon, versus 48.9 / 56.1 ms cold and 30.3 / 46.8 ms warm on Zeta. The warm search journey can include background category revalidation, which raised the measured median transfer from zero to 14.8 kB. The cold median went from 4.69 to 5.11 kB. The warm latency targets held in these fixture samples; cold results on the remote HTTPS account were variable.

## Live Eta performance and rendering

### Real authorized HTTPS measurements

These are desktop Chrome journeys using the existing 774-movie account, the same real Jellyfin HTTPS origin and the existing delegated artwork service. The Zeta baseline was captured from committed source before editing. The login harness reused the existing authorized account. Consequently the reported profile, library validation and session setup times exclude a fresh password exchange. The body, server and browser phases are measured independently where the available instrumentation permits.

| Live category milestone | Zeta first | Eta first | Zeta warm p50 / p95 | Eta warm p50 / p95 | Zeta reload | Eta reload |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First shelf, ms | 831 | 1,179 | 10 / 41 | 8 / 36 | 1,525 | 7 |
| First decoded poster, ms | 1,448 | 1,663 | 27 / 58 | 24 / 53 | 2,209 | 191 |
| All nine visible posters, ms | 3,114 | 4,012 | 43 / 74 | 41 / 70 | 3,775 | 357 |
| Requests through visible completion | 19 | 13 | 0 / 0 | 0 / 0 | 18 | 10 |
| Transfer through visible completion | 140.5 kB | 98.0 kB | 0 | 0 | 139.9 kB | 96.0 kB |

Each build contributed one first visit, three warm repeats and one reload. For three repeats the nearest-rank p95 equals the worst observation. The first and reload columns are single observations. The cold sample regressed despite lower transfer, and the first cold shelf exceeded the one-second target. All three warm category and first-poster samples met their 100 ms budgets. Zeta required eleven separate item reads in the recorded reload window. Eta used two batched permission lookups and one revalidation read during its corresponding reload. Browser memory reuse avoided transfers through visible completion on all three warm runs. The first page was a memory hit on those three revisits and a disk hit in the separate gateway restart trial. These sampled hit rates describe the exercised journeys. These results are descriptive of the small trace, rather than an attribution of every timing difference to the code.

A fresh gateway session restored a 24-record live page from disk in 551 ms, including an independent Jellyfin check. In the measured live cold path, one uncached TLS probe reached DNS at 3–8 ms, TCP at 124–135 ms, TLS at 262–281 ms and first response headers at 388–585 ms. These are cumulative times from two probes and include the HTTPS path. The authorized browser session setup took approximately 836–962 ms in the two main traces. Across those journeys, the first listing response's upstream headers took 172–187 ms, while Eta's browser saw the full catalog response at 1,171 ms. Remote response time, body transfer and overlapping initial Home and image requests can contribute to the gap. The trace does not isolate Jellyfin application time from its reverse proxy or network. Eta measured about 9.6 ms of layout and 3.9 ms of style recalculation across the cold category journey. The long cold image tail included upstream image reads taking up to 1,736 ms, so increasing the browser rendering budget alone cannot meet the cold target.

The Dune rear was decoded at 904 px wide in both builds. Zeta hid the image and reset the rear plane to a plain color. Eta paints the decoded image, preserves it across hydration and shows the synopsis and authorized artwork fallback when a texture fails. A replay measured all four Eta texture response headers near 303–305 ms, versus 770–1,523 ms in the recorded Zeta run. Remote variation was substantial. Complete warm artwork was 358, 459 and 894 ms from selection in three additional Eta visits. These missed the 150 ms target. The capture session's first selection took 3,810 ms. A live CE interruption returned 404 during a separate attempt, and the renderer retained the basic case until the artwork service became available again.

### Matched delay-fixture comparisons

The delayed loopback fixture uses the same 774-title catalog, 55 ms metadata delay, 85 ms image delay and valid raster posters in both builds. Each category group has five trials. Results are p50 / p95, with p95 equal to the worst observation.

| Category metric | Zeta cold | Eta cold | Zeta warm | Eta warm |
| --- | ---: | ---: | ---: | ---: |
| First shelf, ms | 78.5 / 92.4 | 82.3 / 87.4 | 42.3 / 44.3 | 40.5 / 45.0 |
| First poster, ms | 209.4 / 212.9 | 184.4 / 199.6 | 58.6 / 61.5 | 51.3 / 61.2 |
| Visible posters complete, ms | 466.7 / 493.7 | 434.4 / 565.7 | 74.3 / 77.9 | 68.6 / 77.6 |
| Upstream requests | 39 / 39 | 11 / 26 | 1 / 1 | 1 / 1 |
| Browser transfer | 85.4 / 85.4 kB | 85.7 / 85.7 kB | 19.0 / 19.0 kB | 0 / 0.30 kB |

The remote image tail still drove the worst cold fixture sample. Eta's warm condition typically received no payload through poster completion, or a 300-byte conditional response. For six cold and six warm matched search journeys, Eta first suggestions measured about 244 / 256 ms cold and 2.3 / 2.8 ms warm. The earlier Zeta samples were about 244 / 245 ms and 3.4 / 6.1 ms. Eta warm details shell took about 31 / 52 ms, and its warm measured transfer fell from 14.8 kB to at most 653 bytes in these samples. The live HTTPS account did not supply these search budget figures.

Category JS heap sample medians were 6.05 MB cold and 6.66 MB warm on Zeta and 6.09 MB cold and 6.66 MB warm on Eta. The real mounted image estimate stayed near 1 MB in the measured view. The estimates describe decoded RGBA dimensions and JavaScript heap separately. They exclude GPU and browser-wide image caches. The optional diagnostics measure long tasks and layout. No physical television or GPU memory instrumentation was available.

### Large catalog and animation

In a matched 100,000-title scroll isolation, the immediate first frame after three consecutive rebuilds was 149.9–399.9 ms on Zeta and 133.4–166.7 ms on Eta. The largest Zeta observation coincided with other browser activity, so treat that peak as a desktop scheduling outlier. Both builds returned to at most 16.8 ms after six settled frames. The earlier approximately 150 ms outlier remains reproducible. Memoized connected genre ordering helps ordinary revisits, while the synthetic rebuild is still limited by synchronous data reconstruction and browser composition.

In one synthetic desktop Chrome Disc Launch run per preset, Eta frame p95 was 16.7 ms on Eco, 16.8 ms on Balanced and 16.7 ms on Ultra. The longest interval was 16.8 ms in each run, with no interval above 25 ms. Zeta recorded 16.7 ms p95 and 16.8 ms maximum across all three presets. With the local artwork already available, Eta preparation took 4.5–4.7 ms and the visible sequence took approximately 5.30 seconds.

One isolated Chromium trace alternated 774 and 100,000 synthetic titles over eight rebuilds. End-of-run JavaScript heap went from 66.2 MB to 57.8 MB. Zeta recorded eleven minor collections, with a 6.78 ms maximum, and one 11.43 ms major collection. Eta recorded twelve minor collections, with an 8.55 ms maximum, and one 1.91 ms major collection. Collection scheduling and heap retention vary between runs. These samples do not establish a production memory reduction.

The gzip production entry is 65.81 kB JavaScript and 35.87 kB CSS. Diagnostics are a separate 1.11 kB gzip chunk.

Phone, 1080p and 4K television checks used emulated viewport dimensions and directional input. Those checks cover layout and control behavior. Low-powered device performance remains unmeasured.

## Live Theta performance and pagination

### What blocked the Movies click

The first real Eta trace reproduced a 5.56 s shelf wait and a 9.17 s wait for the visible covers. The exact reported 15 s was not observed. The initial 24-record Jellyfin listing returned headers after 779 ms, but its 48.6 kB decoded body did not finish until 5,526 ms. The gateway parsed and normalized that response before the browser could render the first shelf. Layout and style used approximately 15 ms across the measured journey. Artwork then waited for separately authorized requests. One batch authorization took 2.32 s and one late item lookup took 3.56 s. An uncached HTTPS probe reached DNS at 4 ms, TCP at 122 ms, TLS at 271 ms and public response headers at 393 ms. These figures separate observed network and body intervals. They do not isolate server application processing from the remote proxy or network.

Eta reported the upstream 774 total on the first page. That count was independent of the progressively retained case window. Its bottom sentinel requested one more 48-item window only when the observer scheduled it. Repeated jumps to the bottom exposed just a subset of items, and the alphabetical window could discard earlier rows. Theta gives the complete index its own readiness state and replaces that continuation path in Movies with explicit, numbered pages. The visible case count never stands in for the catalog count.

### Live cold and warm journeys

The browser journeys exercised the actual Movies button with the same 774-title account and authorized HTTPS origin. The harness used an existing read-only login token through the gateway and excluded a fresh password exchange. Gateway timings, browser timings and transfer are observed separately. Fresh and disk-restored runs are distinct. The recordings and per-request waterfalls are held locally. The CSV separates time to response headers from body transfer. Browser offsets begin at each click and upstream offsets use the first click as their reference.

Two additional empty-cache trials per build measured the following ranges. The longer Eta recording above is a separate cold observation. With two samples, nearest-rank p95 and the worst observation are the same.

| Movies milestone | Eta empty cache | Theta empty cache |
| --- | ---: | ---: |
| First shelf | 1,480–1,715 ms | 588–821 ms |
| First visible decoded cover | 2,248–2,430 ms | 1,620–2,505 ms |
| Visible cover completion | 3,132–3,697 ms | 1,854–2,505 ms |
| Browser catalog requests through completion | 10 | 3 |
| Browser catalog transfer through completion | 96.0 kB | 41.2 kB |

The two empty-cache Theta scans completed in approximately 15.4 and 20.5 seconds from the click, including overlapping Home preparation and first shelf loading. This transfers roughly 1.3 MB of decoded Jellyfin listing data in the background. The first shelf used the 18-record response, which returned about 30 kB uncompressed in those traces. The same index is retained for page switches and stored in normalized chunks for the next session. The amount to prefetch was limited after observing live body transfer, and there is no automatic preparation of 774 posters.

### Page coverage, rendering and artwork

The 774-movie account produced 774 unique records independently at each A-Z page size. The browser mounted the first and last case on every page. The observed live mounted peak across those checks was 34 cases. Genre traversal at 500 also returned 774 unique records and exposed a continued heading. New automated index regressions cover both orders at 48, 100, 101, 200, 500, 774, 1,000, 10,000 and 100,000 titles, including the final record. Search beyond the first page, filter staging and read-only permission revocation are also covered.

CE-17 supplies compact shelf manifests. The small artwork manifest exposes front and spine only. The case and Disc Launch continue to request authorized larger case textures as needed. A replacement shelf texture is decoded before it displaces the displayed image. A failed poster keeps the sleeve and can retry as a smaller derivative. The landscape sleeve retains its original aspect ratio. The live Dune recording covers the front, spine, rear, angled views, open case and Disc Launch. Native playback was blocked for the recordings.


### Repeat visits and presentation

Ten recorded Home-to-Movies repeats per build produced the following median and nearest-rank p95. With ten samples, p95 is also the worst observation. The browser counts include completed catalog and artwork requests through the last visible decode.

| Warm Movies milestone | Eta p50 / p95 | Theta p50 / p95 |
| --- | ---: | ---: |
| First shelf | 8.7 / 40.0 ms | 3.1 / 7.8 ms |
| First decoded poster | 25.3 / 3,225.2 ms | 19.7 / 24.5 ms |
| Visible cover completion | 42.1 / 3,691.8 ms | 36.4 / 1,521.1 ms |
| Requests through visible completion | 0 / 10 | 0 / 5 |
| Transfer through visible completion | 0 / 67.4 kB | 0 / 20.5 kB |
| JavaScript heap | 5.24 / 5.69 MB | 6.03 / 6.92 MB |

Eight Eta repeats and nine Theta repeats recorded no completed catalog transfers before the last visible decode. A separately recorded warm return reached the first shelf before the next sampled frame while recovering the index from disk. The first cover arrived at 604 ms and all visible covers at 2,503 ms. A subsequent reload in that trace reached the shelf before the next frame, with covers at 1,732 and 2,916 ms. Reload timing varied with the active catalog and artwork requests. Some of the additional transfer on the disk run was the full browser page arriving while the initial preview was visible. The completed disk-restored index was visible about 3.7 s after the first click. That result includes live reauthorization.

The cold first-shelf target held for the two measured Theta empty-cache samples, and the warm first-shelf and first-poster budgets held across ten repeats. The warm visible-completion p95 missed 250 ms because one of the ten journeys waited for new poster requests. The final normalized 774-title index occupied approximately 0.62 MB of SQLite payload. The observed poster store contained about 14 MB across 720 variants accumulated through multiple coverage runs. Mounted decoded pixel estimates increased from about 1.0 MB to 3.0 MB in the compared views. Those estimates assume RGBA allocations per mounted image and exclude GPU and browser-level reuse.

At the matched 1,600 px viewport, the A-Z DVD face measured 133 px wide in Eta and 160 px in Theta, a 20% increase. The spine grew from 189 to 212 px, about 12%. The comparison includes close size alternatives and retains the existing density scale. The shelf lift still uses the existing 200 ms setting at the default motion intensity.

Ten warm live page switches on the newly synchronized index had a 12.6 ms median and 23.9 ms p95. Ten Genre/A-Z switches had a 12.8 ms median and 19.4 ms p95. Both p95 observations were also the worst in their groups. A separate 500-item-page test after the authorization reuse window measured 3,206 ms. Earlier uncached page verification in the coverage run reached 22.1 s before combining larger permission batches and deduplicating verified windows. Exact latency still depends on the remote Jellyfin response. Refresh also retries a smaller upstream partition if a response body is interrupted.

The synthetic 100,000-title first-scroll comparison used three immediate and three settled trials per build. The immediate first interval was 150.1–183.2 ms in Eta and 149.9–166.7 ms in Theta. After six settled animation frames, intervals peaked at 16.8 ms in both builds. The rebuild-to-first-scroll spike remains. The production entry uses 69.12 kB gzip of JavaScript and 36.43 kB gzip of CSS. Diagnostics remain a separate 1.11 kB gzip chunk.

The simulated desktop Chrome Disc Launch ran in Eco, Balanced and Ultra in both builds. Theta frame p95 was 16.7, 16.7 and 16.8 ms respectively. All six trials had a maximum frame interval of 16.8 ms and no interval over 25 ms. Visible duration was about 5.30 seconds. The live approved-disc recording verified the artwork and handoff boundary. The frame test used the local demo and does not establish low-powered device performance.

The two TypeScript checks, production build, 103 automated tests and dependency audit passed. Each browser suite had 93 applicable scenarios. Chrome retried a browser-context startup timeout, and Firefox reran a legacy synthetic wheel test serially. Both retries passed. The opt-in timing scenarios are separate from the standard browser suite.

## Live Iota live performance

### Catalog failure and authority

The reported alert is reproducible when the indexed Theta UI connects to an older gateway. The old gateway returned HTTP 404 from `GET /catalog-api/library-index` and `GET /catalog-api/library-access` with the exact catalog action error, while its existing `GET /catalog-api/items` returned HTTP 200 and total 774. The same real account connected to the matched Theta and Iota gateways. The original failing browser session and referenced user recording were unavailable. The evidence supports a route mismatch and Theta's contradictory error rendering. It does not establish which process had been active during the original incident.

Iota keeps initial shelf reads separate from pipelined index partitions, detail enrichment and poster preparation. It restored the tested browser session in a fresh gateway instance without a new Jellyfin authentication request. The live verification reached 774 unique records at each page size in primary-genre and alphabetical order. No real preparation job or playback was run.

### Matched live journey

These observations use the same authorized Movies-only account and existing read-only credential. The test gateway forwards authenticated Jellyfin GET requests and blocks upstream writes. Times begin at the named browser event. Home, Movies and Alien: Resurrection were measured in separate parts of the journey.

| Live milestone | Theta observed | Iota observed |
| --- | ---: | ---: |
| Home reload to Movies shelf | 481 ms | 147 ms |
| Home first decoded poster | 1,231 ms | 1,056 ms |
| Home visible poster completion | 1,381 ms | 1,256 ms |
| Movies first decoded poster with the Home seed ready | 416 ms | 304 ms |
| Movies visible poster completion in that recording | 500 ms | 487 ms |
| Movies complete index after the click | 3,656 ms | 1,756 ms |
| Alien detail shell | 12 ms | 15 ms |
| Alien selected front | 292 ms | 15 ms |
| Alien backdrop | 292 ms | 442 ms |
| Alien metadata | 459 ms | 612 ms |
| Alien title logo | 1,008 ms | 1,311 ms |

Each column here is one paired observation per journey. The Movies shell was already prepared by Home and appeared in the first sampled frame in both recordings. A separate Iota attempt hit five 502 image responses after roughly eight seconds and completed the first visible shelf at 8,266 ms. Investigation shortened the upstream budget for a small thumbnail and made the visible retry earlier. The final Iota recording produced no HTTP errors. Remote image transfer and Jellyfin authorization remain variable. The cold figures do not establish that all cold visits will meet one second. Rich Alien details, backdrop and logo were slower in this particular comparison. Its tested manifest did not supply a complete approved case, so it cannot establish the complete cached case budget.

The separate Home capture completed 19 catalog/artwork requests and transferred 322 kB on Theta, compared with 12 requests and 212 kB on Iota. The recorded Movies windows completed 34 requests and 397 kB on Theta and 28 requests and 401 kB on Iota. Transfer includes a concurrently arriving index page. For Home, the visible placeholder counts at 250, 500, 1,000, 2,000 and 5,000 ms were 0, 6, 6, 0 and 0 on Theta and 0, 0, 6, 0 and 0 on Iota. Zero placeholders can also mean the shelf has not mounted. Movies showed 3, 0, 0, 3 and 1 placeholders at those times in the Iota recording. The last two observations followed the provisional-to-complete shelf change. The private waterfall records response headers and body completion independently.

### Warm distribution and cache

Ten Iota Home-to-Movies repeats measured 5.3 ms median and 33.0 ms p95 to a shelf, 22.1 ms median and 322.4 ms p95 to a first decoded visible poster, and 40.5 ms median and 916.2 ms p95 for all visible poster images. The nearest-rank p95 equals the worst sample for ten repeats. The shelf budget held. The first-poster and complete-visible p95 budgets were missed. Warm measured transfer was 83.9 kB median and 267.4 kB worst through visible completion, including independent index and permission work. A reload in this trace completed the first visible covers in approximately 2.66 seconds.

The existing gateway cache is the authority for Jellyfin poster bytes, with private owner-only files, revision and size keys, viewer scope, seven-day expiry and a 48 MiB poster budget. Identical newly written poster payloads share one blob within the viewer scope. Historical data from the authorized viewer held about 14 MB across 720 variants. A planning figure of 20 kB per 320 px poster gives about 15 MB for 774 titles. It is an estimate, not an outcome from preparing the full library. The owner-enabled fixture test verified Start, Pause and Resume, then served the second complete run from existing cache entries without upstream image requests. Live runs used naturally cached variants or an empty cache. Cover Engine owns and serves approved packaging art through the compact shelf route and per-item grants.

Ten live numbered-page changes had a 15.5 ms median and a 72 ms p95. Ten Genre/A-Z changes had a 15.6 ms median and a 166 ms p95. Both p95 values equal the respective worst result. The page budget held in this trace. The Genre/A-Z budget missed once.

One initial and three repeated live Dune visits were measured after the catalog action tests. On the repeats, the shell and front both measured 8.5 ms median and 8.8 ms p95. All four approved supplemental surfaces were decoded after 541 ms median and 555 ms p95. The 300 ms complete-case budget was missed. These three repeats did not request a new ordinary Jellyfin poster before visible completion. Approved packaging remains a separate delegated pipeline. The live captures show the 904 px approved rear and the approved disc through the open case and Disc Launch in Chrome, Firefox and WebKit.

The matched capacity capture held the DVD face at 198 px on desktop. The horizontal clearance went from 68.8 px to 44.9 px. At the tested 1,600 px viewport with 125% CSS zoom emulation that made room for five whole cases, up from four. The 1,600 px and 1,920 px unzoomed views held six and seven, and the 390 px phone view held two. No horizontal page overflow was observed. The supplied recording and its actual browser zoom could not be verified. The production entry uses approximately 71.2 kB gzip of JavaScript and 37.2 kB of CSS, with no new renderer dependency.

The final browser screenshot check reached the visible last case on each of the six live Genre/A-Z page-size combinations. The private evidence contains the page ranges and screenshots. CE-18's contract test sends two independently granted items in one shelf request and withholds assets for an unknown item. The CE-10 fixture also exercises the bounded legacy fallback. New filter and sort combinations that rely on Jellyfin semantics still make a scoped listing request. Returning to an existing query and changing the presentation can reuse its prepared index.

The synthetic desktop Chrome Disc Launch frame p95 was 16.7 ms in Eco, Balanced and Ultra, with a 16.8 ms worst frame and no interval over 25 ms in the three Iota runs. Visible duration was about 5.3 s. The separate authorized recordings cover Dune's real textures and the playback boundary. Device testing used browser emulation.

## Live Kappa performance

### Real catalog

The comparison used the same authorized Jellyfin 12.1 Movies-only viewer and a 1,600 × 1,000 desktop Chrome viewport. Each build had one recorded journey with a fresh browser and application cache, ten Home-to-Movies repeats, and a browser reload. The harness forwarded authenticated GETs, blocked upstream writes and withheld native playback. Timings begin at the named action. With ten samples the nearest-rank p95 is also the worst observation. The recordings include the Home preview before the first Movies click, so the first shelf may already be prepared.

| Warm measure | Iota median / p95 / worst | Kappa median / p95 / worst | Budget |
| --- | ---: | ---: | ---: |
| Category shelf | 4.7 / 492.6 / 492.6 ms | 3.1 / 36.3 / 36.3 ms | 50 ms, met |
| First decoded poster | 42.2 / 509.2 / 509.2 ms | 19.8 / 52.9 / 52.9 ms | 50 ms, missed |
| All visible posters | 389.2 / 1,104.3 / 1,104.3 ms | 36.5 / 722.7 / 722.7 ms | 200 ms, missed |
| Genre/A-Z switching | 15.4 / 167.8 / 167.8 ms | 12.2 / 16.0 / 16.0 ms | 50 ms, met |
| Page switching | 15.8 / 189.1 / 189.1 ms | 15.2 / 527.8 / 527.8 ms | 100 ms, missed |
| Cached suggestions, nine Kappa repeats |  | 5.7 / 10.4 / 10.4 ms | 50 ms, met |
| Dune details shell, three repeats | 8.2 / 9.4 / 9.4 ms | 8.9 / 15.2 / 15.2 ms | 50 ms, met |
| All approved Dune surfaces, three repeats | 657.9 / 742.4 / 742.4 ms | 15.2 / 387.7 / 387.7 ms | 150 ms, missed |

The organization, page and Dune timings were a separate matched live loop. The first two Kappa page switches created the page windows and took 359 and 528 ms. The remaining eight, with those windows present in session, had 13.8 ms median and 16.5 ms p95 and worst. The first uncached Dune completion took 578 ms on Iota and 528 ms on Kappa. The first Kappa Dune suggestion took 1,641 ms. The table covers the cached query after that first response.

After Home preparation, both builds painted the Movies shelf within the first sampled frame in the cold comparison. First posters moved from 283 to 229 ms and visible completion from 433 to 396 ms. The full index became ready about 1.13 seconds after the first Movies click in both traces. A Kappa reload with prepared storage and the running gateway took 468 ms to the shelf, 617 ms to the first decoded poster and 1,084 ms to complete the visible images. A separate fresh gateway and browser using the prepared disk index took 237 ms to the shelf, 704 ms to the first decoded poster and 1,337 ms to all visible artwork. Each reload measurement is one observation across the network. The provisional-to-index transition can still briefly show placeholder art. At the 1-second sample it mounted a further 24 placeholder cases in the recorded Kappa run. The live Alien details shell and front took 14 and 15 ms, with backdrop at 432 ms, richer metadata at 553 ms and the logo at 1,216 ms.

Median warm requests and transferred bytes through the measurement window fell from seven and 92.1 kB to 1.5 and 4.9 kB. Cold requests and bytes rose from 28 and 401 kB to 39 and 540 kB as the overview and adjacent shelf work arrived. Chrome CDP sampled about 18.7 → 11.6 ms of cold layout and 20.8 → 12.8 ms of JavaScript during the comparison. Warm median main-thread task time fell from 225 to 79 ms over the observation window. Browser heap estimates rose from 5.84 to 6.47 MB median, and mounted decoded RGBA estimates rose from 4.28 to 5.33 MB. Those estimates exclude GPU allocation. End-to-end frame intervals include browser paint and display scheduling. There was no independent browser GPU measurement.

The direct public HTTPS probe reached headers in 364 ms and 363 ms. Application lookup response headers for item permission had about 154 ms median in both runs, while the remote catalog listings took about 234 and 224 ms to headers and a further 346 and 332 ms to transfer their bodies. Across the journeys, item permission lookups fell from 66 to 48, and upstream image fetches rose from 53 to 63. The captures include the browser waterfalls and sanitized request timings. The test sampled image decode and presentation through frame checks on complete, measurable images.

### Storage and large-library stress

The existing persisted index is scoped by server and viewer. It uses revision-matched normalized chunks and validates restored titles before serving the requested window. The genre overview projects one capped window per primary genre from the same prepared index. Full genre pages and the alternative organization reuse that index. The live browser showed all 20 primary genres and the final visible movie at each organization and page size. Independent enumeration checked 774 unique titles in each of those six combinations.

Preparation now distinguishes titles examined, titles ready, existing cache hits, upstream downloads, missing posters and errors. A stored variant is one cache key. A unique file is one physical payload, which can serve several keys. Iota's processed, cached and stored counts represented different populations. This explains how the numbers could differ. The exact prior viewer job was not replayed.

An isolated quota sweep inserted 600 different 480 KiB payloads with 200 extra aliases. The 128, 256 and 512 MiB settings retained 273, 546 and 600 unique blobs respectively, with 364, 728 and 800 variant keys. Active payload was about 128, 256 and 281 MiB. SQLite files were about 131, 259 and 282 MiB including page overhead. No lookup hit another viewer's scope. A lower limit evicts payload and frees SQLite pages for reuse. File size can lag that logical limit. This synthetic test did not prepare any real library images.

The 100,000-title stress run held 160 cases and about 2,794 nodes at the beginning of the grouped view. Kappa removes offscreen DOM in batched reads and writes and mounts at most one newly visible demo genre each animation frame. In one 90-frame matched sample the p95 interval stayed at 16.8 ms. The worst scroll interval fell from 133.2 to 116.6 ms and one frame exceeded 25 ms in each build. The first-scroll stall remains visible under stress. Over 180 synthetic detail round trips, JS heap ended at about 33.9 and 34.0 MB.

The rounded WebGL experiment and CSS each rendered 120 sampled rotation intervals in each desktop preset. CSS p95 was 16.7 ms in Eco, Balanced and Ultra. WebGL p95 was 16.7, 16.8 and 16.8 ms. One Eco CSS sample had a 266.6 ms outlier. Balanced and Ultra worst frames were 16.8 ms for both renderers. The prototype lacks approved print, hinged parts and the interior, so the figures compare drawing cost for the available features. Chrome, Firefox and WebKit verified the selected CSS renderer. Phone and television checks were emulated.

Private evidence under `test-artifacts/live-kappa/private/` includes the two matched Movies recordings, Dune captures, shelf capacity, all DVD faces, Blu-ray and UHD comparisons, the actual search and settings surfaces, and benchmark data. These files stay local.

## Live Lambda performance

### Native Jellyfin Web and RetroFin CSS

The official Jellyfin Web 12.1 bundle ran in Chrome with the same loopback API fixture, its 774 synthetic Movies records, and the same 1,440 × 900 viewport. Baseline and Video Store began in separate fresh browser contexts. The fixture used Jellyfin's own Branding CSS path. External optional native assets were blocked equally. The warmed Home-to-Movies series had twelve samples per mode. The table gives p50, nearest-rank p95 and worst, in milliseconds.

| Operation | Unmodified Web | Video Store |
| --- | ---: | ---: |
| Movies click to shelf | 35.7 / 94.3 / 94.3 | 35.1 / 98.0 / 98.0 |
| All visible posters ready | 62.0 / 117.1 / 117.1 | 63.1 / 144.0 / 144.0 |
| Active scrolling, 90 intervals | 16.7 / 16.7 / 16.8 | 16.7 / 16.8 / 16.8 |

The matched median navigation stayed within the 5% goal. The visible-poster tail was slower with CSS. One earlier comparison ran alongside other verification and measured 36.1 → 38.8 ms median and 96 → 237 ms p95. Scheduling and layout variance matter even with a loopback fixture. The evidence includes both runs. Native poster readiness uses loaded image dimensions where the DOM has an image element and the completed resource timing for CSS background images.

One fresh page per mode took 195 → 131 ms to the browser load event and 516 → 487 ms from sign-in to Home. Each mode recorded 150 resource completions through this point. Transfer was 6.095 → 6.109 MB, including the packaged Web resources and two CSS-bearing Branding responses. The final minified theme stylesheets are 7.1–7.5 kB uncompressed and set no image or font URLs. The matched trace predates the small guide-only styling addition.

Chrome attributed 13.49 → 4.51 ms to Paint in separate 1,395 px active-scroll traces. The trace contained 0.97 → 0.48 ms of Layout. Main-thread task duration through the broader sample was 1.47 → 1.46 s and JS heap was 54.9 → 42.8 MB. The active renderer process used about 410 → 415 MiB of RSS, and the shared GPU process used about 128 → 134 MiB. The scene and native image count differ by layout. These are point-in-time process samples, and the tracing session did not expose enough compositor events to attribute GPU work to the stylesheet. Firefox and WebKit exercised all three themes and the stock layout at desktop, ultrawide, phone and television-sized viewports. Their concurrent sample frame intervals are retained with the screenshots. A separate Chrome 1920 × 1080 run confirmed the official legacy TV layout and a visible Movies grid in the stock interface and all three themes.

### Enhanced RetroFin and the authorized Movies catalog

The benchmark used the same authorized 774-movie Jellyfin account and matched 1,600 × 1,000 Chrome viewports. Each release began with an empty application cache, one first journey, ten warm repeats and one reload. The harness blocked upstream writes and real playback. The table gives p50, nearest-rank p95 and worst, in milliseconds.

| Warm operation | Kappa | Lambda | Lambda target |
| --- | ---: | ---: | ---: |
| Movies click to shelf | 4.5 / 15.7 / 15.7 | 3.7 / 17.2 / 17.2 | <50 |
| First decoded shelf poster | 22.1 / 421.4 / 421.4 | 20.3 / 33.8 / 33.8 | <50 |
| All visible posters | 38.8 / 1,138.1 / 1,138.1 | 37.0 / 50.5 / 50.5 | <200 |
| Numbered page switching, with first visits | 13.9 / 1,277.3 / 1,277.3 | 15.5 / 1,245.9 / 1,245.9 | <100, missed |
| Genre/A–Z switching, with first visits | 14.3 / 396.7 / 396.7 | 15.4 / 465.6 / 465.6 | <50, missed |
| Cached full search results | 6.5 / 19.8 / 19.8 | 9.8 / 19.5 / 19.5 | <100 |
| Dune case shell, three repeats | 8.3 / 13.3 / 13.3 | 8.7 / 19.5 / 19.5 | <50 |
| All approved Dune artwork, three repeats | 8.3 / 13.3 / 13.3 | 8.7 / 19.5 / 19.5 | <150 |

Once the first windows were prepared, Lambda page changes were 15.7 ms p95 and Genre/A–Z changes were 16.0 ms p95 across the remaining eight samples for each operation. The first full Dune search took 443 → 421 ms. The three warm Lambda Dune runs made eight reported memory-cache image reads, no upstream poster image reads, and three reads without cache attribution. The approved rear, spine, disc and insert were visibly verified, and the Disc Launch handoff was cancelled.

After Home seeded the first shelf, the first visible cases appeared within the initial sampled frame in both empty-cache journeys. Lambda reached its first decoded poster in 515 ms and all visible posters in 548 ms, compared with 327 and 477 ms on Kappa. Completed index time was 1.14 → 3.16 seconds. The Lambda browser reload took 1.69 seconds to the shelf and 2.39 seconds to all visible covers. This missed the 500 ms shelf goal in that run. A separate restarted gateway and fresh browser with the prepared disk index showed the shelf 5 ms after the Movies click, after Home prefetch had completed. Visible artwork took 1.54 seconds in that prepared run. The sample is separate from the empty-cache comparison.

Median warm requests and transfer increased from 1.5 and 4.88 kB to five and 59.4 kB through the observation window. Worst warm transfer fell from 383 to 309 kB. Median browser heap estimate increased from 6.76 to 7.42 MB. The mounted decoded RGBA estimate stayed at 5.33 MB. These are browser-side figures and exclude GPU allocations.

The remote listing body took about 334 → 390 ms median, with a 1.59-second Lambda outlier. Item permission headers took about 169 → 174 ms median, with a 1.46-second Lambda outlier. Cold image transfer, initial authoritative window validation and a first-time complete view remain the limiting stages. The next corrective step is prioritizing the first authorization window and aligning next-window prefetch with the currently visible image queue. A freshly authorized disk snapshot can serve its requested window without a full refresh during every session. Stale and invalid windows still revalidate against Jellyfin.

### Stress and compatibility

At 100,000 synthetic titles, Lambda mounted two initial genre shelves instead of four, cutting mounted cases from 160 to 80 and document nodes from 2,794 to 1,586. The matched grouped render fell from 31.6 to 24.9 ms. Across 90 active frames, p95 improved from 16.8 to 16.7 ms and the worst interval fell from 133.3 to 100 ms. One frame still exceeded 25 ms in each release. This is a reproducible residual stall, and removing it needs a trace of the first post-mount paint and image work before expanding the initial shelf window.

The 256 MiB default viewer thumbnail budget and configurable 128, 256 and 512 MiB limits were retained from Kappa. The older 48 MiB ceiling is no longer the default in this branch. No full-library live job was started to derive an eviction rate. The fixture verifies checkpoint recovery, cache hits on a repeated preparation, and scope isolation.

Independent coverage verified all 774 unique Movie records in all six combinations of organization and page size. This used the authorized viewer and existing CE-19 bridge. The native CSS fixture uses separate fictional records and no production settings. All phone and television coverage was emulated. The private evidence bundle includes before-and-after screenshots and recordings, response waterfalls, thumbnail timing, and the native results.

## Live Mu installation comparison

Chrome navigated the same real Jellyfin 12.1 server and 774 original fictional movies from four fresh browser contexts at 1,600 × 900. Stock and Lambda styling used the same Web bundle and Branding-response test path. The running Lambda enhanced reference used a loopback adapter only to negotiate Jellyfin's Pascal-case response profile. Mu requested that profile directly. Each path completed one first visit and ten Home-to-Movies revisits. Native Web built its own grid and showed up to eight sampled visible posters. The enhanced layouts showed five to eight in this run. Native CSS background readiness uses completed image resources followed by a paint interval. Enhanced readiness checks actual image dimensions. All values are milliseconds.

| View | First visit to all visible | Warm first poster p50 / p95 / max | Warm all visible p50 / p95 / max | Warm shelf p50 / p95 / max |
| --- | ---: | ---: | ---: | ---: |
| Stock Jellyfin | 337.7 | 112.5 / 131.9 / 131.9 | 112.5 / 131.9 / 131.9 | 109.1 / 124.1 / 124.1 |
| Lambda CSS | 207.5 | 129.4 / 146.0 / 146.0 | 129.4 / 146.0 / 146.0 | 121.6 / 140.7 / 140.7 |
| Lambda enhanced reference | 248.8 | 31.2 / 32.1 / 32.1 | 31.2 / 32.1 / 32.1 | 8.0 / 10.0 / 10.0 |
| Mu installed | 114.7 | 31.5 / 64.0 / 64.0 | 31.5 / 79.9 / 79.9 | 8.1 / 9.3 / 9.3 |

Installed Mu held the warm median close to the enhanced reference. Its first-poster tail missed Lambda's 50 ms engineering target. It remained within the 200 ms visible-shelf target in this local comparison. Median warm request/transfer counts were 1/7,130 bytes in stock and Lambda CSS and 1/319 bytes in both RetroFin modes. Mu's tail reached 13 requests and 54,479 bytes, compared with 1 and 319 for the Lambda enhanced reference. The first Mu window registered 11 upstream image responses. A separate warm disk review registered 11 local disk image responses. The JavaScript heap counters are point-in-time samples affected by garbage collection. Median values were 77.4 MB for stock, 77.8 MB with Lambda CSS, 8.0 MB for enhanced, and 4.8 MB for installed Mu. They exclude decoded art and GPU memory.

The reference took 50 ms to switch to A–Z, 107 ms to reach page two, and 197 ms to restore the Movies shelf in its local reload sample. The later Mu visual pass took 98 ms, 120 ms and 101 ms respectively, with posters visible at 173 ms after reload. That Mu pass was already prepared at the gateway. It does not establish a cold restart improvement or a faster first page switch. Prioritize first-window authorization and the visible request queue when an upstream catalog listing or permission read runs long. Keep the comparison HTML, CSS and rendering code unchanged when isolating those costs.

A separate installed-Mu trace used the existing authorized 774-film viewer with an initially empty gateway cache, 1,600 × 1,000 Chrome viewport and upstream writes blocked. Its ten warm Movies visits reached the shelf in 11.5 / 24.6 / 24.6 ms, first poster in 28.2 / 41.3 / 41.3 ms and all visible posters in 44.8 / 57.9 / 57.9 ms. Lambda previously measured 15.7, 33.8 and 50.5 ms p95 respectively under the same type of harness, with a separate run and different network conditions. Mu's one first visit took 278 ms to the shelf and 811 ms until all visible posters were ready. The single reload took 490 ms and 1,257 ms respectively. These samples do not guarantee a prepared restart budget. Warm traffic had a median of three requests and 9.4 kB transferred. The browser heap and estimated mounted RGBA medians were 6.1 MB and 5.3 MB.

The authorized Mu trace recorded 40 scoped permission responses. Time to headers was 191 / 490 / 697 ms, with body completion at 388 / 834 / 863 ms from request start. Seven catalog listing responses completed in 527 / 1,738 / 1,738 ms. These measurements place the initial bottleneck upstream. Sending the visible item permission batch before a background catalog window is the next comparison to run. The private capture recorded zero Jellyfin writes.

## Live Nu on native Jellyfin Web

Chrome used Jellyfin 12.1 at 1,600 × 900 with 774 fictional movies and the same native Web build for every row. The test changed only the server's Branding CSS between captures. Each variant had a fresh browser context, one first visit, and eight warm Home-to-Movies visits. Timings start at the click and end at the mounted shelf, the first visible image, or the last of up to eight visible images. Image readiness uses native image decoding or a completed native background-image resource followed by a browser frame. Results are local loopback measurements. With eight samples, the nearest-rank p95 equals the maximum.

| CSS | First visit shelf / first / all visible (ms) | Warm shelf p50 / p95 / max (ms) | Warm first poster p50 / p95 / max (ms) | Warm all visible p50 / p95 / max (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 261.9 / 275.6 / 308.7 | 119.2 / 151.9 / 151.9 | 128.9 / 158.6 / 158.6 | 128.9 / 158.6 / 158.6 |
| Lambda | 241.2 / 259.0 / 309.7 | 134.1 / 160.0 / 160.0 | 144.3 / 163.2 / 163.2 | 144.3 / 163.2 / 163.2 |
| Video Store | 294.6 / 309.4 / 327.5 | 126.2 / 157.0 / 157.0 | 141.7 / 157.5 / 157.5 | 141.7 / 157.5 / 157.5 |
| Home Cinema Light | 264.6 / 294.0 / 310.7 | 128.1 / 155.0 / 155.0 | 139.2 / 172.4 / 172.4 | 139.2 / 172.4 / 172.4 |
| Home Cinema Dark | 255.6 / 276.0 / 293.4 | 132.4 / 157.9 / 157.9 | 141.7 / 158.8 / 158.8 | 141.7 / 158.8 / 158.8 |

| CSS | Pasteable CSS (kB) | Initial Branding responses (kB) | Login through Home transfer (MB) | Warm median JS heap (MB) | Scroll p95 / max frame (ms) | Scroll layout / style / paint / raster (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 0.0 | 0.7 | 2.39 | 66.9 | 16.7 / 33.3 | 1.12 / 15.11 / 8.55 / 3.74 |
| Lambda | 7.2 | 5.8 | 2.56 | 62.3 | 16.8 / 33.3 | 2.81 / 18.95 / 7.49 / 5.03 |
| Video Store | 225.1 | 319.6 | 2.59 | 66.9 | 16.8 / 16.8 | 1.70 / 40.50 / 22.17 / 11.13 |
| Home Cinema Light | 165.9 | 226.5 | 2.55 | 66.8 | 16.7 / 16.8 | 2.22 / 53.76 / 24.41 / 9.29 |
| Home Cinema Dark | 168.3 | 230.2 | 2.62 | 66.9 | 16.7 / 16.8 | 2.10 / 51.30 / 22.77 / 10.34 |

Each scroll sample contains 74 animation-frame intervals. Trace durations are sums across recorded events, and raster work can overlap on different threads. GPU utilization and decoded artwork memory were unavailable. The reported heap is a JavaScript snapshot. CSS assets are embedded in the Branding payload, so the paste makes no separate environment-image requests. Every theme's warm median Movies transfer was zero bytes in the browser timing window. Video Store adds about 198 kB to the observed initial session and 13.6 ms of paint work to the scroll trace. The themes kept warm p95 below 200 ms and missed the earlier 50 ms first-poster target. These runs showed no sustained scroll slowdown at desktop refresh rate, but a single trace per theme cannot establish equal performance on low-power hardware.

The enhanced 5175 reference used the same fictional catalog for the side-by-side screenshots. Its separate first-visit sample reached all visible covers in 99 ms with a prepared artwork cache. Its standalone renderer and different caching make that a visual reference and a separate measurement. The matched native comparison above isolates the stylesheet choice.

## Live Xi native CSS and playback

Chrome ran against the same isolated Jellyfin 12.1 catalog of 774 fictional movies at 1,600 × 900. Each variant used native Branding CSS, one fresh browser context and eight warm Home-to-Movies visits. The shell is the mounted shelf. Image readiness uses the decoded image or completed background image resource and a browser frame. The first visit is a single sample. At this sample size the nearest-rank p95 is the maximum.

| CSS | First visit all visible (ms) | Warm shelf p50 / p95 (ms) | Warm first poster p50 / p95 (ms) | Warm visible posters p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 276.0 | 114.6 / 135.2 | 128.6 / 145.7 | 128.6 / 145.7 |
| Live Nu | 310.5 | 120.9 / 134.8 | 129.9 / 146.6 | 129.9 / 146.6 |
| Xi Video Store | 325.1 | 140.4 / 166.4 | 143.1 / 176.2 | 143.1 / 176.2 |
| Xi Home Cinema Light | 306.7 | 138.1 / 161.8 | 143.6 / 162.4 | 143.6 / 162.4 |
| Xi Home Cinema Dark | 327.3 | 138.8 / 161.3 | 144.2 / 161.8 | 144.2 / 161.8 |

| CSS | Pasteable CSS (kB) | Initial Branding (kB) | Login through Home transfer (MB) | Warm JS heap median (MB) | Scroll p95 / max (ms) | Scroll layout / style / paint / raster (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 0.0 | 0.7 | 2.61 | 67.8 | 16.8 / 33.4 | 0.94 / 13.44 / 7.15 / 3.56 |
| Live Nu | 225.1 | 319.6 | 2.60 | 67.1 | 16.8 / 16.8 | 1.49 / 37.45 / 28.25 / 7.56 |
| Xi Video Store | 245.1 | 321.2 | 2.59 | 67.0 | 16.8 / 33.4 | 2.08 / 111.27 / 21.84 / 11.54 |
| Xi Home Cinema Light | 185.9 | 228.0 | 2.50 | 66.8 | 16.8 / 16.8 | 2.25 / 107.81 / 23.37 / 13.09 |
| Xi Home Cinema Dark | 188.3 | 231.8 | 2.50 | 66.9 | 16.8 / 33.3 | 1.80 / 73.12 / 22.24 / 10.98 |

Video Store's 176.2 ms warm visible-poster p95 missed the previous 158 ms target. The matched Live Nu run was 146.6 ms. The new Video Store reduced paint by 6.4 ms relative to the matched Nu trace, while style recalculation rose from 37.4 to 111.3 ms. Each scrolling sample captured 74 animation-frame intervals. The stylesheet carries its own room images in the Branding payload. GPU utilization and decoded-image memory were unavailable, so the table reports Chromium raster work and the JavaScript heap. The tested case still uses a 200 ms transform. At 220 ms the projected top edge had moved about 18 CSS pixels, and reduced motion kept the native focus outline with no transform.

### Playback verification

Stock, Live Nu and Xi played the same original moving pattern. In Live Nu the video element decoded and advanced, but the native OSD was painted over it because Jellyfin marks `#videoOsdPage` as `libraryPage`. Actual browser screenshots matched six of six sampled video colors in stock, zero of six in Live Nu and six of six in Xi. The Xi browser also matched six of six colors after seeking and in fullscreen. The Chrome harness required real decoded video and screenshot agreement, exercised pause and resume, mute, subtitle selection and a rendered cue, playback settings, native Back, and both movie and episode playback. The isolated viewer exposed one indexed audio track, so the audio selector could not be exercised.

| Playback path | Movie click to first moving frame (ms) | Episode click to first moving frame (ms) | Dropped frames at first sample, movie / episode |
| --- | ---: | ---: | ---: |
| Stock Jellyfin | 1436 | 864 | 0 / 0 |
| Xi Video Store | 1149 | 888 | 0 / 0 |

Each playback number comes from one local sample through Jellyfin’s native player and a synthetic source. The checks establish visibility and interaction, with no performance claim for production playback or real TV hardware.

## Live Omicron native cases

Chrome ran the same isolated Jellyfin 12.1 library at 1,600 × 900. Each stylesheet was served by native Branding. Each run used a fresh browser context, one initial visit and twelve warm Home-to-Movies visits. The mounted shelf and decoded covers are measured from the native library click. The nearest-rank p95 is the maximum for this sample size.

| CSS | First visit all posters (ms) | Warm shelf p50 / p95 (ms) | Warm visible posters p50 / p95 (ms) | CSS size (kB) | Branding transfer (kB) | Warm JS heap median (MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock Jellyfin | 277.1 | 112.4 / 139.0 | 116.7 / 144.9 | 0.0 | 0.7 | 85.1 |
| Live Xi | 221.9 | 138.8 / 158.4 | 144.0 / 166.8 | 245.1 | 321.2 | 66.9 |
| Live Omicron | 333.0 | 151.4 / 173.0 | 157.9 / 179.2 | 258.2 | 325.1 | 67.1 |

| CSS | Scroll p95 / max frame (ms) | Scroll layout / style / paint / raster (ms) |
| --- | ---: | ---: |
| Stock Jellyfin | 16.8 / 33.3 | 1.07 / 13.03 / 7.29 / 3.32 |
| Live Xi | 16.8 / 33.3 | 2.15 / 79.99 / 23.06 / 11.90 |
| Live Omicron | 16.8 / 33.3 | 2.50 / 74.11 / 26.39 / 9.15 |

The prior Xi milestone reported 176.2 ms warm p95. Xi measured 166.8 ms in the matched Omicron session. Omicron measured 179.2 ms, a 12.4 ms increase over the matched Xi run. Omicron replaced the descendant focus check with `:focus-within` and transitions the transform alone. The scroll trace recorded 5.9 ms less style recalculation and 3.3 ms more paint. The trace does not isolate how much each selector or layer contributes. Scroll p95 stayed at 16.8 ms across 74 frames. The browser transferred about 33.9 kB less from login through Home in this run. The JavaScript heap does not include decoded images or GPU memory.

Native Chrome visibly decoded the original moving test pattern for both the movie and episode. All six screenshot samples matched the decoded frame at startup, after the movie seek and in movie fullscreen. The movie also passed pause and resume, a rendered subtitle cue, mute, settings and native Back. The episode returned to Details. Both first-frame samples recorded zero dropped frames. These checks use the isolated fictional server.

The film case top moved 24.1 CSS pixels by the 225 ms hover sample with the 200 ms Balanced transition. Pointer and keyboard focus moved the Details disc 40.2 CSS pixels. At peak reveal its measured right edge was 42.2 CSS pixels from the metadata boundary. Reduced motion kept the projected case and partial disc at rest.

### Omicron DVD animation update

On the same isolated 12.1 Chrome desktop fixture, v0.4.1 increased the pasteable Video Store CSS from 258,177 to 267,837 bytes. In six warm Home-to-Movies visits per version, visible movie posters loaded at 144.7 ms median and 161.1 ms p95 on v0.4.0, and 159.3 ms median and 160.5 ms p95 on v0.4.1. The initial visit moved from 302.6 to 291.6 ms. Both warm runs transferred zero additional resource bytes. The sample is small and describes catalog navigation. GPU cost on physical TV devices remains unmeasured.

The hinge, translation and disc rotation apply only to the active playable portrait Details case. Gradients and the center mask draw the materials without additional artwork requests. Chrome, Firefox and WebKit checks verified the rendered front, paper and disc. Native Chrome playback decoded and displayed both fixture videos, with matching pixels in all six samples at movie startup, after seeking, in fullscreen and at episode startup. Five targeted tests of the enhanced renderer passed.

## Live Pi native shelves and Details

Chrome measured the same 774-film fictional Jellyfin Web 12.1 fixture at 1600 × 900. Each variant ran twice with one initial visit and eight warm Home-to-Movies visits per browser session. The second batch reversed variant order. Poster latency measures the visible movie covers after the native library click. Scroll rows contain two 74-frame samples. Details rows contain two 132-frame samples after hovering the hero. Stock uses the same Details gesture and has no CSS case animation.

| Native CSS | Initial posters, runs 1 / 2 (ms) | Warm posters p50 / p95 (ms) | Scroll p95, runs 1 / 2 (ms) | Largest scroll frame (ms) | Details p95, runs 1 / 2 (ms) | Median JS heap (MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 309.8 / 275.6 | 128.5 / 147.2 | 16.8 / 16.8 | 33.4 | 16.7 / 16.7 | 71.8 |
| Xi v0.3.0 | 308.5 / 307.0 | 144.2 / 180.2 | 16.8 / 16.7 | 33.3 | 16.7 / 16.7 | 72.8 |
| Omicron v0.4.1 | 325.8 / 280.5 | 159.4 / 179.5 | 33.3 / 33.4 | 33.4 | 16.8 / 16.7 | 72.1 |
| Pi v0.5.0 | 283.6 / 278.5 | 172.4 / 177.1 | 33.4 / 33.3 | 50.0 | 16.8 / 16.8 | 72.2 |

| Native CSS | Scroll style recalculation time, runs 1 / 2 (ms) | Scroll paint time, runs 1 / 2 (ms) |
| --- | ---: | ---: |
| Stock | 13.4 / 12.6 | 8.2 / 7.9 |
| Xi | 97.6 / 100.4 | 24.7 / 22.5 |
| Omicron v0.4.1 | 105.2 / 95.9 | 26.2 / 25.6 |
| Pi | 95.6 / 104.0 | 30.3 / 22.2 |

Pi’s warm poster p95 was 2.4 ms lower than matched Omicron, with a 13.0 ms higher median. The earlier 160.5 ms Omicron p95 came from six warm samples on a different run. At 16 visits per variant the nearest-rank p95 here is the largest sample. Both Pi scrolling runs included a 50.0 ms frame. All 264 measured Details intervals were at or below 16.8 ms rounded to a tenth. The measurements use a desktop browser, with no physical TV, GPU memory or production-network measurement. The pasteable Video Store sheet grew from 267,837 to 281,824 bytes, including the embedded booklet. The browser reuses Jellyfin’s existing image URLs and cache.

Chrome decoded the isolated Orchard Signal movie and Harbor Studio episode through the native player. All six sampled pixels matched decoded frames at movie startup, after seeking, in fullscreen and at episode startup. Native captions, mute, settings and Back passed. The fixture has four photographed fictional actors and two crew roles. Its single audio track does not exercise switching between audio tracks.

## Live Rho native cases and navigation

Chrome measured the same 774-film Jellyfin Web 12.1 fixture at 1600 × 900. Each version used one fresh browser context and eight warm Home-to-Movies visits in each of two batches. The second batch reversed the variant order. Stock's first attempt was discarded and repeated at the end because stock Details lacks the styled case stage. The tester moved the pointer to the stock artwork region for its Details frame sample. The poster result is measured from the native library click to the visible covers being ready. With 16 visits per version, nearest-rank p95 is the longest visit.

| Native CSS | First visit, runs 1 / 2 (ms) | Warm visible posters p50 / p95 (ms) | Scroll p95, runs 1 / 2 (ms) | Largest scroll frame, runs 1 / 2 (ms) | Details p95, runs 1 / 2 (ms) | Median JS heap (MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 291.4 / 292.7 | 127.8 / 146.8 | 16.8 / 16.8 | 33.2 / 33.4 | 16.8 / 16.8 | 66.7 |
| Omicron v0.4.1 | 315.9 / 300.8 | 160.1 / 180.1 | 33.3 / 33.3 | 33.4 / 33.4 | 16.8 / 16.7 | 72.1 |
| Pi v0.5.0 | 279.1 / 293.1 | 159.5 / 176.2 | 33.4 / 33.4 | 50.0 / 50.1 | 16.7 / 16.7 | 72.2 |
| Rho v0.6.0 | 274.1 / 310.1 | 172.1 / 181.4 | 33.4 / 33.4 | 33.4 / 49.9 | 16.8 / 16.7 | 73.6 |

| Native CSS | Style recalculation (ms) | Layout (ms) | Paint (ms) | Raster (ms) | Compositor commits (ms) | Drawing layers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 13.2 / 12.8 | 1.1 / 1.2 | 31.8 / 32.4 | 4.0 / 3.8 | 14.9 / 12.4 | 7 / 7 |
| Omicron v0.4.1 | 107.2 / 103.6 | 2.4 / 2.4 | 82.7 / 76.5 | 10.7 / 10.8 | 20.5 / 20.2 | 21 / 21 |
| Pi v0.5.0 | 94.4 / 95.9 | 1.5 / 1.5 | 95.0 / 89.7 | 12.4 / 11.5 | 22.9 / 22.1 | 21 / 21 |
| Rho v0.6.0 | 94.5 / 83.9 | 1.5 / 1.4 | 97.9 / 83.8 | 11.0 / 9.8 | 25.8 / 22.3 | 21 / 21 |

Scroll totals are sums from two separate 75-interval samples. Trace events may overlap on different threads. Each Details sample includes 132 measured intervals and Rho’s largest measured interval rounded to 16.8 ms. Style recalculation was the largest named event in many missed-refresh frames. The three Pi intervals around 50 ms each overlapped 38–40 recorded events. The largest named paint in any of those intervals was under 1 ms. Rho had one 49.9 ms interval with 39 events and the same small-event pattern. The trace does not establish which browser subsystem caused the full delay. Layer counts and commit/raster durations describe Chromium’s observed compositor work. GPU utilization, GPU and decoded-image memory, and physical TV performance remain unmeasured.

Rho’s warm visible-poster p95 was 5.2 ms slower than matched Pi and 4.3 ms above Pi’s earlier 177.1 ms. Median JavaScript heap was 1.4 MB higher. The Video Store paste grew from 281,824 to 293,299 bytes including the new molded relief. Warm visible posters used Jellyfin’s existing image cache. No permanent `will-change` was added to the shelves. The measured desktop opening stayed at the display cadence, while shelf scrolling retains occasional missed refreshes.

The isolated native test opened and closed the DVD 20 consecutive times each in Chrome, Firefox and WebKit. Interrupted motion began reversing within 22–41 ms, and four interrupted closings per engine resumed from their current pose. Two additional Chrome cycles exercised each of the 1000 px and 2560 px widths. Firefox opened the case without horizontal overflow at browser zoom levels of 80%, 90%, 100%, 110% and 125%. Native Chrome displayed the fictional movie and episode, with matching sampled video pixels, and passed seeking, fullscreen and a rendered subtitle cue. The fixture exposes one audio track.


## Live Sigma native interface and media

Chrome measured Stock, Rho and Sigma on the same isolated Jellyfin Web 12.1 catalog of 774 films with a 1600 × 900 viewport. Each version had three fresh browser contexts, one initial Home-to-Movies visit and eight warm visits per context. The order varied. The first Sigma Branding install was repeated after rebuilding the stylesheet. The third batch was added after the replay showed a much slower first visit. All completed runs are included. Jellyfin supplies the images and image cache. Timings measure the visible poster set of up to eight covers. The nearest-rank p95 of 24 warm samples is the second-slowest visit.

| Version | Initial first poster (ms) | Initial all visible (ms) | Warm navigation p50 / p95 (ms) | Warm first poster p50 / p95 (ms) | Warm all visible p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 258.3 / 258.7 / 290.3 | 275.5 / 275.6 / 323.5 | 121.2 / 147.6 | 128.9 / 148.1 | 128.9 / 148.1 |
| Rho v0.6.0 | 281.8 / 291.1 / 306.1 | 293.7 / 302.6 / 338.1 | 163.1 / 206.2 | 174.5 / 220.0 | 174.5 / 220.0 |
| Sigma v0.7.0 | 471.8 / 305.8 / 422.1 | 659.5 / 318.1 / 452.0 | 164.4 / 199.4 | 175.1 / 207.2 | 175.1 / 207.2 |

| Version | Initial transfer, MB | Branding transfer, kB | Median JS heap, MB | Shelf scroll p95, ms | Slowest shelf frame, ms | Details p95, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 2.37 / 2.27 / 2.27 | 0.7 / 0.7 / 0.7 | 71.9 | 16.7 / 16.8 / 16.8 | 33.3 / 33.4 / 33.3 | 16.7 / 16.7 / 16.8 |
| Rho v0.6.0 | 2.61 / 2.61 / 2.61 | 338.0 / 338.0 / 338.0 | 60.3 | 33.4 / 33.4 / 33.4 | 50.0 / 33.4 / 50.1 | 16.7 / 16.8 / 16.8 |
| Sigma v0.7.0 | 2.82 / 2.60 / 2.60 | 333.5 / 333.5 / 333.5 | 80.3 | 33.4 / 33.3 / 33.4 | 50.0 / 50.0 / 283.4 | 16.8 / 16.7 / 16.7 |

| Version | Scroll style recalculation, ms | Layout, ms | Paint, ms | Raster, ms | Compositor commit, ms | Drawing layers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 15.7 / 14.4 / 13.5 | 1.2 / 0.9 / 1.2 | 35.9 / 28.8 / 28.4 | 4.3 / 3.8 / 3.4 | 19.2 / 17.5 / 12.9 | 7 / 7 / 7 |
| Rho v0.6.0 | 108.2 / 98.9 / 101.4 | 1.9 / 1.7 / 2.0 | 116.3 / 101.3 / 109.9 | 12.5 / 10.0 / 12.4 | 26.1 / 24.8 / 27.5 | 21 / 21 / 21 |
| Sigma v0.7.0 | 113.5 / 76.8 / 143.2 | 2.0 / 1.4 / 2.4 | 103.9 / 110.2 / 127.1 | 33.4 / 9.4 / 28.4 | 30.8 / 26.3 / 31.3 | 22 / 22 / 22 |

Sigma’s warm visible-poster p95 was **207.2 ms**, 12.8 ms below matched Rho and 25.8 ms above the prior 181.4 ms result. The 1280-pixel ceiling raster decreased from 12,724 to 8,078 bytes. The Video Store paste increased from 293,299 to 304,838 bytes, including the control masks and layout rules. Compressed Branding transfer was 4.5 kB lower in the comparison. The JS heap snapshots varied across browser processes and exclude decoded images and GPU allocation.

Each scroll trace contains 75 frame intervals. Each Details sample contains 132. Rho reproduced a roughly 50 ms scroll frame. The 50 ms sample from the first Rho run overlapped 38 recorded events and its longest named event was a 1.03 ms paint. In Sigma's second run, a 13.4 ms style recalculation overlapped its 50 ms frame. In the first Sigma run no named event in that frame reached 1 ms. Sigma’s third run also contained a 283.4 ms interval with nine overlapping trace events, the longest a 1.34 ms style update. That interval explains the large maximum without shifting the 33.4 ms scroll p95. These traces show more than one slow-frame pattern. They do not establish the complete cause of any missed refresh. Drawing-layer counts and commit/raster duration describe Chromium's observed compositor work. GPU utilization, GPU memory and physical TV performance were unavailable.

Sigma’s largest measured Details interval rounded to 16.8 ms. Chrome, Firefox and WebKit each completed 20 consecutive case cycles with four interrupted closings and a reversible early exit. The first reversal began after 30.6 ms, 62.7 ms and 38.0 ms respectively. Installed Firefox opened the case with no horizontal overflow at 80%, 90%, 100%, 110% and 125% zoom. The isolated Chrome movie and episode matched 6 of 6 sampled video pixels, with the checks repeated after seeking and in fullscreen for the movie. The movie also displayed a native subtitle cue. The fixture provides one audio track.

## Live Tau native shelves and physical cases

The matched run used native Jellyfin Web 12.1 with the isolated 774-film library and Chrome at 1600 × 900. Each variant used two fresh browser contexts. The comparison kept both complete runs with nine warm Home-to-Movies visits per context. The second batch reversed the variant order. The benchmark starts at the native library click and samples the first poster and the visible set directly in the browser on animation frames. An earlier driver-side sweep recorded delays before it began polling for visible posters. That sweep measured a 506.4 ms maximum for Tau, including a 491.1 ms shell wait. The visit made no new poster requests. The driver-side timer included locator polling, so its readings are kept separate from the browser-side comparison. The nearest-rank p95 is the slowest of 18 visits. The private metadata mirror was used for visual validation.

| Native CSS | First poster, fresh context (ms) | All eight, fresh context (ms) | Warm navigation p50 / p95 (ms) | Warm posters p50 / p95 (ms) | Median JS heap (MB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 700.8 / 274.4 | 770.1 / 290.6 | 54.5 / 74.7 | 98.6 / 126.6 | 70.3 |
| Sigma v0.7.0 | 349.0 / 286.9 | 396.8 / 286.9 | 64.9 / 75.8 | 131.1 / 143.3 | 71.6 |
| Tau v0.8.0 | 270.1 / 340.4 | 270.1 / 373.2 | 63.0 / 74.4 | 122.2 / 139.1 | 74.1 |

| Native CSS | Idle p95 (ms) | Untraced scroll p95 (ms) | Untraced worst (ms) | Traced scroll p95 (ms) | Traced worst (ms) | Details p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 16.7 / 16.7 | 33.3 / 16.8 | 66.8 / 50.0 | 16.8 / 16.7 | 33.3 / 16.8 | 16.7 / 16.8 |
| Sigma v0.7.0 | 16.7 / 16.8 | 33.4 / 50.0 | 50.0 / 133.3 | 33.3 / 16.8 | 33.4 / 33.4 | 16.8 / 16.7 |
| Tau v0.8.0 | 16.8 / 16.7 | 50.0 / 33.4 | 83.3 / 100.0 | 33.4 / 33.3 | 49.9 / 83.4 | 16.8 / 16.8 |

| Native CSS | Style (ms) | Layout (ms) | Paint (ms) | Raster (ms) | Compositor commits (ms) | Drawing layers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 9.15 / 5.86 | 0.55 / 0.18 | 24.65 / 28.17 | 2.10 / 2.39 | 13.63 / 15.00 | 7 / 7 |
| Sigma v0.7.0 | 22.13 / 21.78 | 0.92 / 0.99 | 96.15 / 95.85 | 10.36 / 5.61 | 23.51 / 26.34 | 22 / 22 |
| Tau v0.8.0 | 21.83 / 22.04 | 0.89 / 0.95 | 82.19 / 90.29 | 8.91 / 12.15 | 19.97 / 20.95 | 22 / 22 |

Tau’s warm visible-poster p95 was **139.1 ms**, 4.2 ms faster than matched Sigma and 12.5 ms slower than stock. It met the 180 ms target. Warm Tau library visits made 34 poster requests. The first scroll exercised native lazy loading. The second scroll repeated the same wheel sequence after rewinding it, with Chrome tracing enabled. Each phase sampled 75 frame intervals. Traced scroll was warm and the untraced sample included texture transfers. The differences include both trace instrumentation and cache state.

| Native CSS | Initial page transfer at Home (MB) | Branding transfer (kB) | First scroll image requests | First scroll image transfer (kB) | Traced decode events (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 2.23 / 0.11 | 0.7 / 0.3 | 32 / 32 | 533.0 / 533.0 | 0.00 / 0.00 |
| Sigma v0.7.0 | 2.60 / 2.60 | 333.5 / 333.5 | 21 / 21 | 352.8 / 352.8 | 0.00 / 0.00 |
| Tau v0.8.0 | 0.28 / 0.27 | 167.2 / 167.2 | 32 / 32 | 533.0 / 533.0 | 0.00 / 0.00 |

The Video Store sheet grew from 304,838 to 307,894 bytes. Stock, Sigma and Tau reuse Jellyfin’s existing image responses and cache. The initial Home snapshot ends when the native page and selected CSS are present, so its totals depend on when home assets arrive. The heap snapshot covers JavaScript. It excludes decoded textures and GPU memory. Trace event durations can overlap between threads.

Sigma’s original 283.4 ms frame overlapped nine recorded events, the largest a 1.34 ms style update. The replay compared idle, an untraced scroll with a cold image range and a traced pass with the same wheel input over that cached range. The largest interval across the matched scroll passes was 133.3 ms. Chrome’s observer found 0 renderer-reported long tasks for Stock, 0 for Sigma and 0 for Tau during the traced passes.

Tau still had scroll stalls. Its traced runs recorded 1 / 3 intervals near 50 ms or longer. The worst traced Tau interval was 83.4 ms. The largest overlapping renderer task was 6.52 ms and the largest named event was 1.11 ms. The browser recorded a long-animation frame in both traced Tau runs, with no attributed script. Similar delays during the cached pass show the stalls can occur even when no new images transfer.

Frames of about 50 ms or longer in the traced Sigma and Tau passes overlapped at most 17.32 ms in one renderer main-thread task and 12.34 ms in one recorded style, paint, raster, layout, input or compositor event. These measurements provide no matching single task or image decode for the historical 283.4 ms delay.

Most idle intervals and the selected-case animation stayed near the display cadence. Renderer scheduling, compositor and system-level contention remain possible for the prior outlier. This browser trace did not establish a root cause. Physical TV timing, GPU utilization and decoding under production network conditions remain unmeasured.

Chrome, Firefox and WebKit each passed 20 consecutive openings, an early reversal and four interrupted closings. Installed Firefox opened the case without horizontal overflow from 80% through 125% browser zoom. Chrome played the fictional movie and episode with decoded pixels, seeking, fullscreen and a displayed native subtitle cue. The fixture supplies one audio track.

## Live Upsilon native CSS and artwork

The same isolated 774-film Jellyfin Web 12.1 fixture ran Stock, Tau and Upsilon in Chrome at 1600 × 900. Two independent browser contexts per version each measured a fresh Home-to-Movies visit and nine warm visits. Variant order reversed on the second batch. Timing starts at the native click and samples visible covers from animation frames in the page. The comparison uses the first and all eight visible posters. With 18 warm visits per version, p95 is the slowest recorded visit. The optional artwork gateway and private catalog were assessed separately from the primary CSS benchmark.

| Native CSS | Initial first poster (ms) | Initial eight posters (ms) | Warm first poster p50 / p95 (ms) | Warm eight posters p50 / p95 (ms) | Median JS heap (MB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 256.6 / 951.1 | 290.0 / 1101.3 | 102.3 / 142.8 | 102.3 / 142.8 | 73.1 |
| Tau v0.8.0 | 286.5 / 1144.0 | 286.5 / 1205.4 | 125.5 / 140.4 | 125.5 / 140.4 | 68.1 |
| Upsilon v0.9.0 | 293.2 / 269.3 | 337.9 / 269.3 | 123.5 / 135.9 | 123.5 / 135.9 | 82.4 |

| Native CSS | Idle p95 (ms) | Untraced scroll p95 / worst (ms) | Traced scroll p95 / worst (ms) | Details p95 / worst (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 16.7 / 16.8 | 16.8 / 33.3 · 16.8 / 33.4 | 16.7 / 16.8 · 16.8 / 16.8 | 16.8 / 16.8 · 16.7 / 16.8 |
| Tau v0.8.0 | 16.8 / 16.7 | 49.9 / 50.0 · 66.6 / 199.9 | 33.4 / 50.0 · 33.4 / 66.7 | 16.7 / 16.8 · 16.8 / 16.8 |
| Upsilon v0.9.0 | 16.7 / 16.7 | 33.4 / 100.0 · 33.4 / 50.1 | 33.3 / 66.6 · 33.4 / 66.6 | 16.8 / 16.8 · 16.8 / 16.8 |

| Native CSS | Style recalculation (ms) | Layout (ms) | Paint (ms) | Raster (ms) | Compositor commit (ms) | Layers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 5.13 / 5.42 | 0.62 / 0.16 | 20.50 / 19.66 | 2.45 / 1.99 | 12.73 / 10.84 | 7 / 7 |
| Tau v0.8.0 | 22.54 / 26.26 | 0.99 / 1.07 | 91.09 / 111.31 | 11.02 / 15.56 | 21.14 / 25.00 | 22 / 22 |
| Upsilon v0.9.0 | 21.51 / 25.52 | 0.98 / 1.08 | 84.56 / 89.63 | 11.75 / 10.51 | 21.71 / 22.02 | 28 / 28 |

Upsilon’s warm visible-poster p95 was **135.9 ms**. It was 4.5 ms lower than matched Tau and 6.9 ms lower than matched stock. It met the 140 ms target. Tau’s earlier published p95 was 139.1 ms on a separate run. The base Video Store sheet grew from 307,894 to 312,399 bytes. The native image source and caching remain Jellyfin’s. Stock had the faster warm median at 102.3 ms. Initial visits varied considerably across contexts. Upsilon’s active-scroll trace reported 28 drawing layers versus Tau’s 22. The shelf does not assign a permanent compositing hint to each case.

| Native CSS | First scroll image requests | First scroll image transfer (kB) | Cached trace image requests | Cached decode (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 32 / 32 | 533.0 / 533.0 | 0 / 0 | 0.00 / 0.00 |
| Tau v0.8.0 | 32 / 32 | 533.0 / 533.0 | 0 / 0 | 0.00 / 0.00 |
| Upsilon v0.9.0 | 32 / 32 | 533.0 / 533.0 | 0 / 0 | 0.00 / 0.00 |

Tau’s historical 100 ms gap occurred on the untraced pass as Jellyfin loaded the next image range. Its separate cached pass still registered an 83.4 ms interval, with 6.52 ms in its largest overlapping renderer task and 1.11 ms in its largest named event. That evidence suggests image transfer alone did not account for the frame gap. The new benchmark repeats the same first-window and cached passes and adds a separate trace after advancing into a new image range.

The expanded pass transferred 20 images (335.6 kB) with a 66.7 ms worst interval. It recorded 20 decode events totaling 22.29 ms, 131.05 ms of named GPU events, 798.09 ms of named scheduling events, 115.35 ms of paint, 1.99 ms of layout, and 120.48 ms of style updates. Chrome reported 0 long tasks in that pass. The worst traced interval overlapped a largest renderer task of 19.55 ms and a largest named rendering event of 19.39 ms.

The worst matched Upsilon scroll interval was 100.0 ms overall and 66.6 ms on the cached trace. Trace timings can overlap across threads. The JavaScript heap snapshot excludes decoded or GPU textures. The browser event data does not measure GPU utilization or operating-system scheduling directly, and it does not establish a single cause for Tau’s historical gap. TV input was verified in Jellyfin’s native Web TV layout through a browser.

The DVD completed 20 successive cycles per engine in Chrome, Firefox and WebKit, with rapid changes and four interrupted closings. Firefox opened the case at actual 80%, 90%, 100%, 110% and 125% browser zoom without horizontal overflow. Native Chrome playback passed for the fictional movie and episode, including seeking, fullscreen and a displayed subtitle cue.

## Live Phi single-import native CSS

Stock, Upsilon and Phi ran in Chrome at 1600 × 900 with the same isolated 774-film native Jellyfin 12.1 fixture. Each version took two fresh contexts with reversed variant order, a first shelf visit and nine warm visits per context. The click-to-poster timing samples animation frames in the page. All measured desktop visits had eight visible posters. With 18 warm visits, the nearest-rank p95 is the longest recorded visit. The hand preset was absent from these measurements. A separate stock installation verified the single import.

| CSS | First poster, fresh (ms) | All eight, fresh (ms) | Warm first p50 / p95 (ms) | Warm all p50 / p95 (ms) | Median JS heap (MB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 357.8 / 258.2 | 407.9 / 291.1 | 96.8 / 110.3 | 96.8 / 110.3 | 74.0 |
| Upsilon v0.9.0 | 274.5 / 286.8 | 274.5 / 307.3 | 122.1 / 136.1 | 122.1 / 136.1 | 70.3 |
| Phi v0.10.0 | 295.2 / 293.7 | 327.0 / 293.7 | 124.1 / 135.4 | 124.8 / 135.4 | 68.8 |

| CSS | Idle p95 (ms) | Untraced scroll p95 / worst (ms) | Cached traced scroll p95 / worst (ms) | Details p95 / worst (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 16.7 / 16.7 | 33.3 / 50.0 · 16.8 / 50.0 | 16.7 / 33.2 · 16.7 / 16.8 | 16.7 / 16.8 · 16.8 / 16.8 |
| Upsilon v0.9.0 | 16.8 / 16.8 | 66.6 / 133.3 · 33.4 / 50.1 | 33.4 / 83.3 · 33.4 / 50.0 | 16.7 / 16.8 · 16.7 / 16.8 |
| Phi v0.10.0 | 16.7 / 16.7 | 33.4 / 49.9 · 33.4 / 33.5 | 33.3 / 49.9 · 33.3 / 33.4 | 16.8 / 16.8 · 16.7 / 16.8 |

| CSS | Style (ms) | Layout (ms) | Paint (ms) | Raster (ms) | Compositor commits (ms) | Drawing layers | First scroll image transfer (kB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 5.73 / 5.38 | 0.51 / 0.19 | 31.25 / 25.80 | 2.30 / 2.15 | 14.71 / 11.27 | 7 / 7 | 533.0 / 533.0 |
| Upsilon v0.9.0 | 36.47 / 22.88 | 1.41 / 1.10 | 119.91 / 88.63 | 22.16 / 9.80 | 30.49 / 22.61 | 28 / 28 | 533.0 / 533.0 |
| Phi v0.10.0 | 25.87 / 25.32 | 1.06 / 1.08 | 94.69 / 88.29 | 8.15 / 9.01 | 23.55 / 24.27 | 28 / 28 | 533.0 / 533.0 |

Phi’s warm visible-poster p95 was **135.4 ms** and met the 140 ms target. Matched Upsilon measured **136.1 ms**. Its previously published 135.9 ms value came from a separate run. Phi’s largest Details interval was 16.8 ms over samples that covered the full inspection. Phi’s largest matched shelf-scroll interval was 49.9 ms.

Upsilon’s previous 100 ms event occurred without a trace on the first scroll through new posters. The matched replay separates that image-loading pass from a traced pass over the same cached range. Style, layout, paint, raster and commit totals can overlap. The reported heap is JavaScript allocation. Layer counts describe the observed Chromium drawing layer tree. The base shelf does not assign permanent compositor hints to every case.

The separate cold image trace read 20 native images and transferred 335.6 kB. Its worst frame was 50.0 ms. The trace captured 20 decode events totaling 19.97 ms, 89.67 ms in named GPU events, 554.05 ms in named scheduling events, and 0 renderer-reported long tasks.
The longest sampled gap overlapped a largest single renderer task of 17.52 ms and a largest named event of 23.53 ms.
The trace cannot assign unobserved time to OS scheduling or GPU utilization. A historical untraced gap cannot be independently attributed from these samples.

Shelf scrolling remained near 33 ms at p95 in the matched Phi traces. The 16.7 ms target applies to the 60 Hz test display and remains open for shelf scrolling. The matched Phi scroll passes did not reproduce Upsilon’s 100 ms interval.

## Live Chi release candidate

Stock, Phi and Chi ran against the same loopback Jellyfin Web 12.1 fixture of 774 fictional movies, in the same installed Chrome build at 1600 × 900. The order was Stock, Phi, Chi in the first pass and Chi, Phi, Stock in the second. Each pass used a fresh browser context, first shelf visit and 15 repeated visits. Every measurement saw eight visible cases. Thirty repeated Details and Back measurements per version used the same browser driver and recorded the visible native result. Browser automation latency is included in Details and Back. Poster measurements sample in-page frames from the native click. They use the browser image completion signal or an applied native background and its resource entry.

The isolated backend was restarted to apply each CSS variant. A fresh browser cache has two observations per variant. Backend filesystem and OS caches were left intact. An authenticated startup follows the server health check. The raw sign-in timer includes native form retries on several passes and does not isolate a usable-render cost. The first visits therefore are not a controlled cold server experiment.

| Variant | Fresh first poster (ms) | Fresh eight posters (ms) | Warm first poster p50 / p95 / worst (ms) | Warm eight posters p50 / p95 / worst (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 300.6 / 274.4 | 317.2 / 308.3 | 94.7 / 108.1 / 109.3 | 94.7 / 108.1 / 109.3 |
| Phi | 289.0 / 278.0 | 317.0 / 307.9 | 125.7 / 144.5 / 149.5 | 125.7 / 144.5 / 149.5 |
| Chi | 268.7 / 323.2 | 268.7 / 323.2 | 118.9 / 131.4 / 131.8 | 118.9 / 131.8 / 139.2 |

| Variant | First sign-in to Home (ms) | Warm Home-to-Movies shell p50 / p95 / worst (ms) | Movies-to-Details p50 / p95 / worst (ms) | Back p50 / p95 / worst (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 14861.0 / 14722.0 | 52.4 / 60.3 / 61.0 | 78.2 / 221.3 / 240.2 | 89.6 / 98.9 / 99.1 |
| Phi | 2873.0 / 14855.0 | 63.2 / 71.8 / 78.2 | 160.3 / 285.5 / 428.1 | 127.4 / 156.9 / 157.8 |
| Chi | 14882.0 / 14727.0 | 61.7 / 68.6 / 69.3 | 155.6 / 297.0 / 303.5 | 129.5 / 159.6 / 165.6 |

Frame values below are p95 / worst from the first and second passes. Hover starts only on the single selected case. The Details sampling window covers the 3.9 s full turn, hinge and disc lift.

| Variant | First shelf scroll without tracing (ms) | Cached range with tracing (ms) | New image range with tracing (ms) | Details inspection (ms) |
| --- | ---: | ---: | ---: | ---: |
| Stock | 16.8 / 50.0 · 16.8 / 33.3 | 16.8 / 33.2 · 16.7 / 16.8 | 16.8 / 33.3 · 16.8 / 33.4 | 16.8 / 50.0 · 16.7 / 16.8 |
| Phi | 33.4 / 33.4 · 33.4 / 50.1 | 33.3 / 50.0 · 33.4 / 50.0 | 33.4 / 50.0 · 33.4 / 50.0 | 16.7 / 16.8 · 16.8 / 16.8 |
| Chi | 33.4 / 66.6 · 33.3 / 33.4 | 16.8 / 33.4 · 16.8 / 50.0 | 33.3 / 33.4 · 33.3 / 33.4 | 16.8 / 50.1 · 16.8 / 16.8 |

The next table gives trace totals for the cached range, one total from each pass. Events can overlap across threads. Renderer task duration is cumulative from the DevTools metrics window. Heap is JavaScript allocation sampled across the 30 warm visits. It includes uncollected objects. The benchmark does not measure whole-system RSS or prove how much memory survives garbage collection.

| Variant | Style (ms) | Layout (ms) | Paint (ms) | Raster (ms) | Commit (ms) | Drawing layers | Renderer tasks (ms) | Warm JS heap p50 / p95 / worst (MB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | 4.4 / 4.5 | 0.8 / 0.8 | 33.4 / 37.3 | 2.2 / 2.6 | 10.3 / 12.9 | 6.0 / 6.0 | 540.5 / 536.4 | 101.4 / 138.4 / 148.2 |
| Phi | 22.3 / 23.6 | 1.2 / 1.3 | 38.2 / 41.0 | 10.8 / 9.3 | 14.4 / 15.2 | 17.0 / 17.0 | 769.5 / 731.0 | 61.7 / 92.7 / 99.1 |
| Chi | 25.3 / 24.4 | 1.3 / 1.4 | 22.7 / 30.9 | 7.5 / 7.4 | 16.7 / 14.4 | 17.0 / 17.0 | 724.7 / 777.3 | 71.8 / 105.0 / 109.0 |

| Variant | New images transferred in traced range (kB) | Image decode work (ms) | Named GPU work (ms) | Renderer-reported scroll long tasks |
| --- | ---: | ---: | ---: | ---: |
| Stock | 335.6 / 335.6 | 23.3 / 28.0 | 28.9 / 27.6 | 0.0 / 0.0 |
| Phi | 335.6 / 335.6 | 19.5 / 20.7 | 95.4 / 101.0 | 0.0 / 0.0 |
| Chi | 210.9 / 210.9 | 12.6 / 12.3 | 73.6 / 96.4 | 0.0 / 0.0 |

Chi’s warm visible-poster p95 meets the 140 ms target. The combined p95 was 131.8 ms versus 144.5 ms for Phi and 108.1 ms for stock. Chi’s warm median was about 26% above stock, so the preferred 10% overhead budget remains open. The cached scroll range reached 16.8 ms p95. First-range and cold-image scrolling still exceed 20 ms p95. The CSS optimization removes the repeated perforation gradient from the tall wrapped grid and draws the sleeve reflection only during interaction.

Chi’s largest untraced shelf interval was 66.6 ms. Its expanded image traces peaked below 34 ms, while one cached trace reached 50 ms. The image traces saw native image decodes, style recalculation, raster, compositor commits and GPU work in the same range. Trace overlap is evidence of work, with limited attribution for wall-clock gaps. The untraced 66.6 ms interval cannot be assigned to a particular task. No Chi scroll sample reached 100 ms. A 50.1 ms Details interval occurred in the first RC pass, with a 16.8 ms p95 across both passes.

The live catalog audit measured separate HTTPS metadata responses using the scoped production viewer. It includes the real 983.1 ms outlier. That response timing excludes CSS and client painting. [Scoped live catalog review](LIVE_CHI_RELEASE_CANDIDATE.md#live-catalog-and-local-fixture-boundaries)

### Carousel, gesture and resource follow-up

The carousel regression used the actual native previous and next machinery at 1180 × 860. The rail moved to three measured slots in a 25-case row. The first, middle and last lifted cases retained 4 px of top clearance. The last case had 20 px on its right. The two carousel movements measured 33.4 and 33.3 ms p95. The three resting-to-hover samples measured 16.7–16.8 ms p95.

The optional cartoon gesture measured 16.8 ms p95 across 64 frame intervals, with a 66.7 ms worst interval. Disc rotation measured 16.7 ms p95 across 102 intervals and a 16.8 ms worst interval. The Chrome process sample covering hover through Details recorded 2.193 renderer CPU seconds, 1.190 GPU CPU seconds and .237 browser CPU seconds. These are process CPU-time counters over the test window. A separate ten-navigation sample measured 33.9 MB after forced collection at baseline and 35.4 MB after collection at the end. This short sample leaves long-session retention open.

The cached trace's 50 ms gap included 13.36 ms of style update and a largest observed renderer task of 16.42 ms. The new-image traces had a largest style event of 13.79 ms overlapping a 33.4 ms interval. The instrumentation leaves time outside those events unattributed. The carousel-clearance and overlay-exclusion checks ran separately after the matched wrapped-grid measurements.

A fresh Chromium context loaded 16.5 kB of compressed CSS and 142.0 kB of total theme transfer on Home with four category types present. The catalog journey transferred 146.2 kB of theme resources including the liner, tray and rear sleeve. Subsequent reads of those decorations transferred zero bytes over the wire. The gesture sprite is optional and comprised 13,484 bytes uncompressed as a WebP. These resource observations came from the hosted RC before the final carousel clearance and hand guard. The final asset bytes match the release distribution.

## Live Psi release candidate

Live Psi was measured on the same local fictional 774-film stock Jellyfin Web 12.1.0 deployment as stock and Chi. Chrome 159.0.8154.113 used a 1600 × 900 viewport at 100% zoom with the fixture on loopback. The benchmark device was an Apple M2 MacBook Air with 16 GiB RAM running macOS 15.8.3 on arm64. The comparison ran two fresh browser contexts per condition. Each context recorded one initial visit, 15 warm visible-poster visits, 15 Details/Back transitions and controlled scroll windows. Stock and Chi were measured before coding with order reversed on the second pass. RC2 was measured afterward. The fixture, device, release runner and navigation path were held fixed. Server graphics cache stayed warm. The browser cache was fresh at context start, reused within that context, and the cold-artwork range contained newly requested posters. This isolates a new browser image range from cache reuse. It does not measure cold server cache or remote HTTPS. The same wheel input traverses different poster counts when presentation changes tile pitch.

Warm samples use the median and nearest-rank tail quantiles. Thirty samples make the p99 equal the worst measurement. Details timings include the first transition to expose cold route setup. All values below are milliseconds.

| Variant | Measurement | n | Median | p90 | p95 | p99 | Worst |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock | Complete visible posters | 30 | 97.3 | 105.0 | 123.2 | 126.6 | 126.6 |
| Chi | Complete visible posters | 30 | 134.9 | 157.6 | 167.5 | 168.3 | 168.3 |
| Psi | Complete visible posters | 30 | 126.2 | 136.8 | 138.3 | 143.9 | 143.9 |
| Stock | Details | 30 | 77.4 | 95.3 | 324.9 | 862.5 | 862.5 |
| Chi | Details | 30 | 181.0 | 267.7 | 363.2 | 905.1 | 905.1 |
| Psi | Details | 30 | 164.3 | 207.0 | 223.8 | 405.9 | 405.9 |
| Stock | Back to the library | 30 | 95.1 | 102.9 | 104.3 | 106.0 | 106.0 |
| Chi | Back to the library | 30 | 138.0 | 178.5 | 203.6 | 216.9 | 216.9 |
| Psi | Back to the library | 30 | 131.3 | 154.2 | 164.5 | 177.4 | 177.4 |

| Frame p95 by batch | Stock | Chi | Psi |
| --- | --- | --- | --- |
| Cached repeated scroll | 16.7 / 16.7 | 33.3 / 16.7 | 33.3 / 33.3 |
| New-artwork range | 16.8 / 16.8 | 33.3 / 33.3 | 33.3 / 33.3 |
| Selected Details inspection | 16.8 / 16.8 | 16.7 / 16.8 | 16.8 / 16.7 |

RC2 improves warm-poster p95 by 17.4% from Chi and misses the 110 ms stretch target. Warm-poster p95 is 12.3% over stock and the median Back time is 38.1% over stock. Cached and uncached scroll both miss their targets. The worst frame in the traced cold range is 33.4 ms on RC2 and 50.0 ms in Chi’s first batch. Stock’s p95 remained one frame lower in both matched cold ranges, so native poster loading alone cannot explain the gap.

| Chrome cold-range trace totals averaged over two batches | Stock | Chi | Psi |
| --- | ---: | ---: | ---: |
| Style tree update | 4.1 ms | 48.9 ms | 60.8 ms |
| Layout | 1.2 ms | 1.4 ms | 2.0 ms |
| Paint | 23.9 ms | 32.3 ms | 29.0 ms |
| Raster tasks | 3.3 ms | 6.6 ms | 4.3 ms |
| Image decode | 23.2 ms | 15.7 ms | 13.9 ms |
| GPU task execution | 25.6 ms | 84.1 ms | 32.0 ms |
| Compositor drawing layers | 6 | 17 | 16 |

The lighter shelf removes idle transforms and extra decorative planes, allocates bevel planes only during interaction and keeps a 200 ms shelf lift. GPU tasks dropped by about 62%, paint by 10% and raster tasks by 35% from Chi. Style updates increased, and they are the largest measured recurring theme-specific cost in the cold scroll range. Layout time stayed low. Decode work was lower than stock in this workload and bytes differed with tile pitch. The first wheel range used 532,950 native artwork bytes across stock and the themed run. The texture cost is reported through GPU, raster and compositor trace activity. The browser’s trace does not give reliable per-asset GPU allocation or upload timing. A separate selector trace records invalidation and selector matching at substantially higher measurement overhead. Use it for attribution only.

Raw matched runs and waterfalls are under the ignored private `test-artifacts/live-psi/private/benchmark-{1,2}` and `final-benchmark-{1,2}` folders. The final candidate uses the latter RC2 runs. Chrome traces, the Firefox startup profile and available WebKit frame and resource observations are separate from the matched headline figures. [Firefox profiling reference](https://firefox-source-docs.mozilla.org/ai-agent-tools/skills/profile-capture/SKILL.html)


### Attribution and optional grip

In an independent Chrome profiling pass, stock’s new range recorded 16.8 ms frame p95 and Chi and Psi recorded 33.4 and 33.3 ms. Cached results varied between 16.7 and 33.3 ms across passes depending on the range and instrument settings. The new-range diagnostic sent 40 artwork requests and transferred 659,012 bytes in each themed variant. The native loopback wait varied with local activity. Decode work remained similar across the diagnostic variants. A wall-only ablation lowered some paint and GPU work. The profile established no reliable wall-only p95 improvement.

Chrome selector instrumentation attributed roughly 54% of recorded Psi matching time to selectors containing `:has()`. The wrapped portrait-grid qualification was the leading theme selector, followed by repeated comparisons against scoped room ancestors. Those totals include instrumentation overhead. An independent A/B simplified the wrapped-grid test in all three emitted selectors while preserving the solid movie grid. Style work changed from 151.3 to 147.7 ms on that new-range capture. The frame p95 stayed at 33.3 ms. The shipped selector preserves the defensive mixed-card check.

Four matched eight-gesture Chrome batches alternated the optional hand off and on. P95 was 16.8/16.8 ms off and 16.7/16.7 ms on. P99 was 16.8 ms throughout. Style recalculation increased from 45–54 ms off to 344–361 ms on across a batch. Main-thread task time rose from 235–288 ms to 681–790 ms. The effect remains opt-in and limited to one hover. The frame window pooled all intervals during the gesture and recovery. The first opt-in capture also took a still, so all pooled results include that workload.

The standard trace reports and selector timings remain in the private evidence directory. Chrome's diagnostic GPU task time is process-level and can include shared device contention. No report treats it as exclusive RetroFin GPU time.


### Preset and large-library checks

In two counterbalanced diagnostic passes, all three presets held cached p95 at 16.7–16.8 ms and new-range p95 at 33.3–33.4 ms. In the two profiling passes, Performance reduced average new-range paint from 13.4 to 8.7 ms, raster task time from 15.3 to 11.3 ms and GPU task time from 89.0 to 58.6 ms. Cinematic left the ordinary shelf p95 in the same range and improved material fidelity on the selected Details case. Use the controlled headline table for the release gate. These narrower profile windows use a repeatable short wheel burst on a profiling clone.

The 774-title fixture provided the matched interaction benchmark. A separate stock Jellyfin instance also indexed 0, 1, 100, 2,500 and 10,000 fictional titles. Chrome advanced sequentially through the 25 pages of the 2,500-title library and the 100 pages of the 10,000-title library using native Next. It validated the first, middle and final native counts. Direct read-only API probes measured server response separately from rendering.

| Library size | Native pages covered | API median | API worst |
| ---: | ---: | ---: | ---: |
| 100 | 1 | 22.2 ms | 29.6 ms |
| 2,500 | 25 | 36.4 ms | 45.7 ms |
| 10,000 | 100 | 85.3 ms | 111.7 ms |

API probes used three queries per sampled offset and a native page size of 100. Browser traversal took 6.2 s for 25 pages and 27.4 s for 100 pages, including automation and evidence capture. The 50,000-title tier was outside this fixture run. Private evidence includes the individual API samples and Chrome screenshots of the sampled page boundaries.

### Reproduction

With an isolated stock Jellyfin Web 12.1.0 installation, configure the fictional fixture and set the installed theme through native Branding. For stock, clear the fixture Custom CSS. Repeat each condition in two fresh browser contexts. Use Chrome at 100% zoom and a 1600 × 900 viewport. Leave the server cache warm throughout. The matching test fixture and browser catalog script are development tools.

```sh
RETROFIN_NU_VARIANT=psi RETROFIN_NU_REPEATS=15 RETROFIN_NU_NAVIGATION_SAMPLES=15 \
  RETROFIN_NU_LAYOUTS=desktop RETROFIN_NU_DETAILED_TRACE=1 \
  node scripts/review-native-css.mjs
```

Change `RETROFIN_NU_VARIANT` to `stock` or `chi` after setting that fixture stylesheet. Preserve the raw navigation, frame and resource observations from each context. Use `scripts/profile-native-scroll.mjs` on the dedicated profiling clone for lower-overhead Chrome traces. Set `RETROFIN_PSI_SELECTOR_TRACE=1` only for diagnostics that need selector attribution. The Chrome raw traces, Firefox 162.0.1 profile and WebKit 27.2 measurements are device-specific.


### Long-frame attribution

The matched stock-versus-RC2 diagnostic used four fresh Chrome contexts on the same fixture in stock, RC2, RC2, stock order. Each condition logged 120 native Home, Movies, Details, Back and reload actions. The inspection case stayed at rest during this diagnostic. Stock and RC2 each produced one observed frame longer than 100 ms, at 133.3 and 116.7 ms respectively. Each condition recorded one main-thread task longer than 100 ms. This diagnostic did not reproduce a recurring theme-only 100 ms stall.

The theme still increased style cost on navigation. In this diagnostic the median style-recalculation time on Movies increased from 8.2 ms to 57.6 ms, and Back increased from 6.0 ms to 65.0 ms. The browser resets cumulative CDP metrics on some document reloads, so the style deltas here use same-document navigation. The full soak includes additional animation, selection, page switching and shared workload. Its worst frames cannot be assigned to one rule or to RetroFin alone from these samples.

[Two-hour soak results](LIVE_PSI_RELEASE_CANDIDATE.md#two-hour-native-soak)
