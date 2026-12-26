# Accessibility and television navigation

Skip to content moves to the current main region. All toolbar actions are buttons or labeled selects; filter facets are fieldsets with checkbox labels. The active filter count, view and sort direction are visible. Media cases use a roving tab stop; arrow keys and gamepad directional buttons move within and between shelves. Enter opens details; Escape and the back button return to the previous focused case and scroll position. The case inspector supports arrow rotation, Enter to open and Escape to exit. Focus styling remains visible on dark material.

Television mode is a user preference independent of viewport size. A connected gamepad suggests television mode only until the user chooses one. Responsive wall capacity is based on viewport width, but performance preset is not inferred from resolution. Reduced motion follows the system setting and overrides decorative transitions. Touch uses native horizontal shelves and vertical page scrolling; no hover-only action is required for opening a case.

Chrome automated tests cover desktop, mobile-sized, 1080p and 4K viewports. Physical remote, screen reader, Firefox and WebKit testing remain required before claiming broad accessibility or device parity.

## Native Jellyfin CSS in RC2

On stock Jellyfin Web 12.1.0, Chrome, Firefox and WebKit retained native accessible names, visible focus and logical toolbar order. Chrome applied the alternate visual order where CSS `reading-flow` was available. Firefox and WebKit used native order where the property was unavailable. Browser TV arrow navigation moved to the next native card. Reduced motion kept the case on its resting path and suppressed disc spin and the opt-in grip. Touch retained native tap actions and the compact case. Actual Firefox browser zoom at 80%, 90%, 100%, 110%, 125% and 150% showed the full physical Details stage without horizontal overflow in the tested route.

The table uses WCAG relative luminance on the static palette. For gradient header surfaces it reports the weaker ratio against the two endpoints. Title artwork and arbitrary Jellyfin backdrops need separate visual checks. [WCAG minimum contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [WCAG non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

| Theme | Header icon | Selected header text | Primary button text | Selected directory text |
| --- | ---: | ---: | ---: | ---: |
| Video Store | 7.61:1 | 6.22:1 | 12.16:1 | 8.77:1 |
| Home Cinema Light | 8.62:1 | 6.08:1 | 6.65:1 | 7.97:1 |
| Home Cinema Dark | 9.00:1 | 7.42:1 | 9.47:1 | 4.77:1 |

The dark selected-directory color moved from 4.488:1 to 4.773:1. The fixture checks cover browser keyboard use, visual states and emulated layout. Physical remotes, native WebViews, screen readers and complete WCAG conformance remain separate validation work.
