# Selected case renderer decision

Phase 1.2 keeps the selected case in CSS 3D. Shelf cards remain CSS. The viewer models representative 135 × 190 × 14 mm DVD and 135 × 170 × 12.5 mm Blu-ray cases at a common 252 px width. Front, rear, spine, top, bottom, outer edge, hinge, tray, retention hub and disc are separate surfaces. Only the selected title receives the full viewer. Exact back and spine inspection uses flat surfaces because Chrome's 3D compositing mirrored or culled the scanned wrap on those faces during visual testing.

| Criterion | Improved CSS 3D (selected) | Lazy Three.js (evaluated) |
| --- | --- | --- |
| Physical geometry and plastic | Thickness, shell edges, translucent blue/black look and hinge achieved with CSS gradients and transforms. Lighting is stylized. | Meshes, PBR materials and real lighting could improve close views. Would need texture, disposal and fallback work. |
| Artwork mapping | Front and adjustable back/spine crops tested with the local Spectre full wrap. Exact faces stay readable. | UV mapping could put one image on all surfaces more naturally, but crop and orientation still need authoring. |
| Interaction | Pointer drag, directional rotation and open/close work without a render loop. | Smooth rotation is feasible but requires a canvas loop during motion and lifecycle controls. |
| Initial bundle | Measured production JS 13.68 KB gzip, CSS 14.94 KB gzip; no renderer dependency. | A lazy chunk would protect the initial bundle, but its download, parse time and memory have not been measured in this repo. |
| GPU and memory | No continuous canvas or animation loop; browser may still promote transformed layers. GPU memory was not measured. | Explicit GPU buffers and textures would need disposal. GPU memory was not measured. |
| Compatibility | Browser suite passed in installed desktop Chrome at 1920 × 1080 and 3840 × 2160 plus 390 × 844 emulation. | No Three.js prototype, Safari or Firefox result exists; compatibility cannot be claimed. |
| Mobile | CSS scales the one viewer and preserves a static option. Browser emulation passed layout checks; physical mobile hardware was not tested. | Potentially higher memory and power use, requiring device benchmarks. |

The incremental realism benefit of Three.js is not yet justified by measured browser or hardware evidence. Revisit with a focused selected-title prototype and comparable traces before changing the renderer. The standalone demo does not claim native Jellyfin TV-client compatibility.
