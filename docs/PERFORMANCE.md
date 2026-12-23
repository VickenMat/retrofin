# Performance plan

Targets from the product brief are budgets, not measured results: 60 FPS on capable devices, hover response under 100 ms, details transition 250–350 ms, case open 400–600 ms, Disc Launch under 900 ms, and additional initial compressed JavaScript under 100 KB where practical.

The demo uses CSS transforms for shelf movement and one selected 3D case. It does not create a 3D object for each library item, run a perpetual animation loop or request artwork from providers. It renders a bounded set of fictional titles.

For real libraries, implement paginated or virtualized lists, responsive lazy images, abortable requests and cache limits before claiming 10,000-title support. Measure Chrome, Firefox and Safari/WebKit on desktop and mobile, including long titles, missing artwork, scroll memory and reduced motion. Use Performance panel traces and automated smoke metrics for frame timing, layout shifts, heap usage and bundle size. Record device, browser and data size with every result.

The Phase 1 baseline was approximately 7.55 KB gzip JavaScript and 7.13 KB gzip CSS. Phase 1.1 adds artwork mapping, settings, navigation and material styling. The Phase 1.1 build measures approximately 9.73 KB gzip JavaScript and 11.86 KB gzip CSS, plus a 452 KB JPEG artwork sheet. This is a build-size measurement only; no runtime FPS or large-library benchmark has been completed.
