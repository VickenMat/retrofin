# Architecture decision record

## ADR 001: standalone prototype first

Status: accepted for Phase 1. The repository starts as one Vite/TypeScript application. A monorepo would add coordination cost before a second deployable unit exists. Separate modules now by responsibility; extract packages when Lite, the Jellyfin adapter or Cover Engine has a real build boundary.

`src/data` holds typed mock media, the five home section models and deterministic selectors. `src/components` renders shelves, details and case geometry. `src/navigation/directional.ts` chooses the closest item for directional focus movement; `src/main.ts` owns route state, focus restoration, gamepad polling and preferences. `src/styles` owns the theme and case surfaces. The prototype has no network requests or persistent media data.

The home shelf items use roving tabindex: one item joins the tab order, while directional keys move focus and scroll the target into view. The route remembers the focused item, shelf and scroll position so returning from details restores browsing context. Search and settings inputs retain their native arrow keys. A gamepad can suggest 10-Foot Mode; the manual setting remains authoritative. See [renderer decision](RENDERER.md) for the selected case implementation.

Future interfaces: `MediaCatalog` (paginated permission-scoped items), `ArtworkRepository` (provenance and derivatives), `PlaybackController` (Jellyfin handoff), and `PreferencesStore` (per-user view settings). These stay conceptual until API behavior is tested.

## ADR 002: Jellyfin integration route remains open

See [compatibility research](COMPATIBILITY.md). A standalone API client offers the most freedom but must reproduce a substantial feature and permission surface. A maintained Jellyfin Web modification inherits more native behavior but creates GPL and upstream merge obligations. CSS Customization is the supported path for Lite, with CSS-only limits. We will choose after a small authenticated compatibility spike against explicit Jellyfin versions, not by assuming Web injection hooks exist.

## ADR 003: optional Cover Engine

The Cover Engine is a later, optional server-side process. Node.js/TypeScript shares types and tooling with this frontend; Python has mature image processing libraries. Choose after benchmarking image segmentation and queue persistence needs. SQLite is the default candidate for artwork metadata, jobs and deduplication. The service will expose only authenticated, permission-scoped artwork responses and will not alter Jellyfin media files or database.

Artwork pipeline: discover event or incremental scan → enqueue with deduplication → identify → query permitted providers under rate limits → rank → validate/download → segment/derive → persist provenance → expose through a local cache. Retries use capped exponential backoff and negative caching. Manual selections are immutable to automatic replacement. Provider terms are a gate before implementation.

## Security boundaries

Never send provider credentials to the browser. Validate image MIME by content, dimensions, size and decode success. Restrict fetch targets to prevent SSRF, bound timeouts and writes, normalize all paths, and authorize every artwork request against the user's Jellyfin access. The standalone demo has none of these server capabilities.

## ADR 004: local artwork integration

Integration Alpha retains independent frontend and Cover Engine modules. A localhost-only development launcher gives the browser a same-origin, read-only artwork proxy; the engine's cookie and mutation checks remain intact. The browser validates and caches version 1 manifests, asks for small shelf art, and loads larger case textures on selection. See [Integration Alpha](INTEGRATION.md) for the contract, authentication boundary and measured behavior. This local token bridge is not a production Jellyfin authentication design.

## Product refinement browsing module

`src/data/catalog.ts` owns grouping, stable sorting, composable filtering, metadata and saved preference validation. `src/components/browse.ts` renders the toolbar, grouped native-scrolling shelves and incrementally loaded vertical wall. `src/main.ts` delegates controls, persists browser preferences and retains the existing event delegation and Cover Engine manifest flow. `src/components/refinementSettings.ts` defines settings categories and Home controls. The browser benchmark hook is gated by `import.meta.env.DEV` and removed from production builds. No Jellyfin media or playback API is connected; `docs/FEATURE_PARITY.md` tracks the boundary.
