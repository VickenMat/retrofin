# Performance plan

Targets from the product brief are budgets, not measured results: 60 FPS on capable devices, hover response under 100 ms, details transition 250–350 ms, case open 400–600 ms, Disc Launch under 900 ms, and additional initial compressed JavaScript under 100 KB where practical.

The demo uses CSS transforms for shelf movement and one selected 3D case. It does not create a 3D object for each library item, run a perpetual animation loop or request artwork from providers. It renders a bounded set of fictional titles.

For real libraries, implement paginated or virtualized lists, responsive lazy images, abortable requests and cache limits before claiming 10,000-title support. Measure Chrome, Firefox and Safari/WebKit on desktop and mobile, including long titles, missing artwork, scroll memory and reduced motion. Use Performance panel traces and automated smoke metrics for frame timing, layout shifts, heap usage and bundle size. Record device, browser and data size with every result.

The Phase 1 baseline was approximately 7.55 KB gzip JavaScript and 7.13 KB gzip CSS. Phase 1.1 measured 9.73 KB gzip JavaScript and 11.86 KB gzip CSS, plus a 452 KB JPEG artwork sheet. The Phase 1.2 production build measures 13.68 KB gzip JavaScript and 14.94 KB gzip CSS: increases of 3.95 KB (41%) and 3.08 KB (26%). The image sheet is unchanged. The larger CSS file contains the full case geometry, responsive home sections and 10-Foot Mode; the JavaScript includes directional navigation and details data. Playwright is a development dependency and does not enter the production bundle.

The pure directional algorithm handled 10,000 mock items in its unit test. This measures focus selection logic, not rendering or scrolling a 10,000-item DOM. Chrome browser tests covered 1920 × 1080, 3840 × 2160 and a 390 × 844 emulated viewport. They do not prove 60 FPS, GPU memory, real-TV remote behavior or physical mobile performance; those need device traces. The case viewer has no continuous render loop while idle.
