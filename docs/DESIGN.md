# Modern Analog design system

RetroFin presents the library as a premium physical collection. The homepage starts with cases, not introductory copy. A compact sidebar and slim search bar frame shelves with visible depth, dark walnut grain, contact shadows and warm ambient light. Typography is modern system sans-serif; nostalgia comes from packaging and interaction.

## Visual tokens

Defaults are near-black charcoal, warm white text, understated amber accent and dark walnut shelves. `src/styles/modern.css` defines the material system; Settings controls shelf material (walnut, oak, black, metal), ambient light, accent, case size, density and animation intensity through CSS properties. Preferences are local to this standalone demo.

## Cases and artwork

The fifteen fictional covers use one original, generated cinematic artwork sheet at `public/art/fictional-cinema-sheet.jpg`. Prompt: an exact 5-by-3 grid of text-free, distinct film scenes matching the fifteen fictional titles, with cinematic lighting and dark lower thirds for title overlays. Generated with the built-in image tool, then converted to JPEG for the demo. No retail artwork is committed.

Shelf cases use beveled plastic edges, sleeve highlights, subtle thickness and a visible spine. Blu-ray cases use translucent blue plastic; DVD cases use black plastic. Movie cases follow the demo's resolution convention: 4K and higher suggest Blu-ray, lower or unknown resolutions suggest DVD. This is a display convention, not evidence of a physical release. Settings can override individual cases.

The supplied Spectre full-wrap image is a local development reference only. Settings accepts a user-selected full-wrap file and maps its back, spine and front onto the selected case without uploading the file or adding generated title text. The mapping assumes back–spine–front order and equal-height panels; a later Cover Engine milestone will handle variable spine widths and crop correction.

## Interaction

- Cover, Spine and Showcase views remain available without reload.
- A shelf case moves forward on hover or keyboard focus without changing layout.
- The selected case has front, back, spine, rotate, open, close and reset controls, plus mouse and touch drag.
- The selected case alone uses full 3D geometry. The interior has a tray ring, hinge side and disc.
- Details keep the viewer near 40% of desktop width, with playback controls and synopsis high on the page. Seasons and episodes follow the synopsis for series.
- Disc Launch is optional, off by default and configured in Settings. The animation is explicitly a simulation.

## Accessibility and performance

Actions use buttons, controls have accessible names, focus is visible and the viewer has keyboard controls. Reduced motion disables decorative transitions automatically. Shelf cards stay lightweight; only one case has 3D geometry. No continuous rendering loop or external runtime artwork request is used.
