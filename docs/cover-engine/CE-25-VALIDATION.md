# CE-25 production asset validation

Baseline `ff67304833ebb2e22d587aad4b7996eaeb0ef861`. The runtime code, Jellyfin production data and Live Psi worktree were left in place. Development-time checks used standalone assets, the existing loopback admin and isolated Linux containers.

## Size and rendering

| Distribution | Raw bytes | Gzip bytes on macOS | Scope |
| --- | ---: | ---: | --- |
| CE-24 compact | 44,325 | 29,643 | 14 defaults |
| CE-25 defaults | 24,609 | 17,676 | Six required defaults |
| CE-25 optional materials | 94,956 | 61,869 | Alternate finishes, hardware, optical prints and inserts |
| CE-25 optional detail CSS | 54,964 | 41,084 | Selected high-resolution case textures |
| CE-25 optional hand CSS | 22,036 | 3,837 | Five complete SVG poses |
| CE-25 URL definitions | 3,194 | 580 | Small external-file map, including all hand layers |

The default bundle is **44.5% smaller raw and 40.4% smaller gzipped**. The usual case still has a matte shell, tray, hinge, hub, silver disc and classic booklet. Format alternatives and detail images are separate. The arithmetic RGBA sum for all six default images at their intrinsic bounds is **2,078,128 bytes**. The complete release has 54 image files and 65 files overall. The tests decode each image independently. A viewer opening one case does not need all variants or their combined memory.

The [per-file performance audit](CE-25-ASSET-MEASUREMENTS.csv) includes raw and gzip bytes for every release file. Images also have the intrinsic dimensions, RGBA estimate, recommended display dimensions, alpha requirement and all three browser decode and raster results. Browser raster timing includes drawing at the recommended CSS size and reading one canvas pixel to exercise painting. It is a CPU-oriented diagnostic, with no claim about a particular television GPU or compositor allocation. A separate sample uses Chrome 4× CPU throttling. For each image the probe uses a fresh blob URL, records the first decode and draw, then computes the empirical p95 over 11 repeat loads with identical inputs. Reads, canvas allocation and timer resolution contribute to observed tails. Unmeasured fields are blank.

### Representative encoding comparison

The images in each group have matched intrinsic bounds and use the same authored art. For this table decode and paint are separate Chrome p95 values at ordinary speed.

| Art | Format | Bytes | Intrinsic RGBA bytes | Decode / raster ms |
| --- | --- | ---: | ---: | ---: |
| Translucent shell | SVG | 1,577 | 352,000 | 2.60 / 1.90 |
| Translucent shell | PNG | 35,685 | 352,000 | 2.50 / 1.20 |
| Translucent shell | WebP | 14,854 | 352,000 | 4.20 / 2.20 |
| Silver disc | SVG | 3,913 | 495,616 | 2.50 / 2.00 |
| Silver disc | PNG | 98,173 | 495,616 | 2.10 / 0.80 |
| Silver disc | WebP | 10,824 | 495,616 | 5.20 / 1.50 |
| Closed hand | SVG | 3,295 | 401,408 | 2.30 / 0.20 |
| Closed hand | PNG | 23,955 | 401,408 | 3.60 / 0.40 |
| Closed hand | WebP | 11,280 | 401,408 | 2.10 / 0.90 |

Simple hand paths, clear shells and molded hardware favor SVG. PNG was quicker for the tested silver disc decodes and substantially larger. The WebP disc pays a small decode cost while preserving the baked alpha and fine grooves. In the 4× comparison the SVG disc decode p95 was 16.20 ms, versus 9.00 ms for WebP. Raster figures vary by browser. Avoid rendering the optional full-size textures on entire shelves. The detail disc is 704 px square and requires 1,982,464 bytes of RGBA at its intrinsic bounds before compositing. Gzip is included for transfer budgeting. Real servers can skip a second compression step on an already encoded WebP.

## Browser results

Chrome 159, Firefox 162 and WebKit 27.2 passed the static gallery on Apple Silicon.

| Layout | Viewport | Observed shelf front | Observed Details face | Observed optic | Motion |
| --- | --- | ---: | ---: | ---: | --- |
| Desktop | 1,440 × 1,000 | 104 × 148 | 261 × 367 | 224 × 224 | Fine hover grip with independent foreground and rear fingers. The disc rotated. |
| Mobile touch | 393 × 852 | 104 × 148 | 129 × 181 | 111 × 111 | Static, with reduced motion and touch enabled. |
| TV-sized desktop layout | 1,280 × 720 | 104 × 148 | 232 × 326 | 199 × 199 | Static, with reduced motion enabled. |

All sizes are CSS pixels. All three browsers decoded every shipped image. WebKit and Firefox exposed coarser timing steps than Chrome in this probe. Small reported zeros can reflect timer granularity. Tests exercised clipping, alpha masks, native image scaling, and an in-place rotating disc. A separate test omitted the custom-property URL stylesheet and confirmed the tray and disc still used literal CSS fallbacks. Production disc transparency is baked into the source image. A browser can skip the optional CSS masks, clipping, motion or advanced stacking and retain a usable native cover and static fallback. The gallery made zero HTTP requests. No physical television or handset was measured. Native clients outside Jellyfin Web may ignore Custom CSS. [Jellyfin Custom CSS support](https://jellyfin.org/docs/general/clients/css-customization/)

## Offline toolkit reliability

A complete Mac build produced all 65 files in 0.88 seconds wall, 0.79 seconds process CPU and 217.0 MiB peak RSS. The existing CE-24 build reference was 2.75 s wall with more raster duplicates and 182.2 MiB RSS. The production release saves build time and does not establish a memory reduction on the Mac. Under Linux ARM64 Docker Desktop with 512 MiB memory, the same development build behaved as follows. These runs exercise only the offline builder, with no engine listener or catalog work.

| CPU quota | Build wall time | Process CPU | Peak RSS | Throttle periods | Throttled time |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.75 CPU | 2.97 s | 2.05 s | 125.4 MiB | 36 | 2.20 s |
| 1.5 CPUs | 1.62 s | 1.60 s | 118.8 MiB | 2 | 0.04 s |

At the lower quota the cgroup throttled native compilation repeatedly. The build completed and verified at both quotas. The comparison is a controlled CPU quota exercise on the development container, without a physical NAS or a sustained production workload. Keep the single image-worker default. The Mac-built raw files and checksums also verified in Linux. Gzip sizes vary by zlib build, so platform-specific gzip measurements stay in this audit instead of affecting the canonical license manifest.

The new builder refuses existing output folders, verifies every declared file and writes its checksum list last. Historical archive builders keep their documented update commands. Replacement of their known generated paths is staged and atomic, and both builders reject symlinked outputs. The local movie renderer now validates malformed input, IDs, years and known print facts more explicitly. It rejects private draft destinations inside the public asset tree, the engine data store or Git storage. It retains exclusive creation of a new folder and writes the review manifest last. Existing runtime playback and enhanced-renderer paths retain their prior behavior.

All 774 catalog rows, 211 stored artwork records, four approvals, pins, provenance, selection history, generation requests and processing settings matched the protected pre-work snapshot. No catalog generation ran. Scheduled sync and bulk generation remained off. The existing admin remained healthy on port 3210. All 79 automated tests, strict TypeScript checks, production build, all three asset verifiers and the dependency audit passed. A non-root Docker smoke test confirmed pinned artwork and both existing delivery paths after restart. The final service image excludes the offline toolkit and the production asset distribution.

The hand is a derivative style interpretation of the approved Live Chi appearance with precise 2D layers and shared registration. It is not a volumetric grip solver and can need small placement adjustments for a consumer's shell thickness or viewing angle. Project A's native folded or animated case retains its own lighting and motion. See the [Live Psi handoff](CE-25-PSI-HANDOFF.md) for the layer and coordinate guidance.
