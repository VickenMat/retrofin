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
