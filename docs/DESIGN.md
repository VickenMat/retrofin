# Design system

RetroFin uses a quiet cinema and rental store visual language: charcoal walls, dark walnut shelving, ivory type and warm amber accents. The case is the primary object; controls remain modern and direct.

## Tokens

Defaults: background `#101216`, surface `#232831`, walnut shelf, accent `#E7B16B`, primary text `#F5F1E8`. All configurable values live in CSS properties in `src/styles/main.css`. Artwork uses fictional titles and CSS shapes so the prototype is distributable.

## Interaction

- Cover View is the default. Cards lift on hover or focus without changing layout.
- Spine View condenses a shelf. Focus and hover reveal the front.
- Showcase View gives fewer titles more space.
- Details allocate about 40% to the case and 60% to information on desktop; the case stacks first on mobile.
- The selected case supports drag, touch, arrow keys, opening, reset and a static fallback.
- Disc Launch is opt-in. Reduced motion selects the static path automatically.

## Accessibility

Use buttons for actions, visible focus rings, labels for the viewer and a live region for changes. No interaction should depend on hover. Avoid forced animation under `prefers-reduced-motion`. Contrast should be checked again with real artwork and any theme customization.
