# Architecture decision record

## ADR 001: standalone prototype first

Status: accepted for Phase 1. The repository starts as one Vite/TypeScript application. A monorepo would add coordination cost before a second deployable unit exists. Separate modules now by responsibility; extract packages when Lite, the Jellyfin adapter or Cover Engine has a real build boundary.

`src/data` holds typed mock media and deterministic selectors. `src/components` renders shelves and details. `src/main.ts` owns navigation and preferences. `src/styles` owns theme and case geometry. The prototype has no network requests or persistent media data.

Future interfaces: `MediaCatalog` (paginated permission-scoped items), `ArtworkRepository` (provenance and derivatives), `PlaybackController` (Jellyfin handoff), and `PreferencesStore` (per-user view settings). These stay conceptual until API behavior is tested.

## ADR 002: Jellyfin integration route remains open

See [compatibility research](COMPATIBILITY.md). A standalone API client offers the most freedom but must reproduce a substantial feature and permission surface. A maintained Jellyfin Web modification inherits more native behavior but creates GPL and upstream merge obligations. CSS Customization is the supported path for Lite, with CSS-only limits. We will choose after a small authenticated compatibility spike against explicit Jellyfin versions, not by assuming Web injection hooks exist.

## ADR 003: optional Cover Engine

The Cover Engine is a later, optional server-side process. Node.js/TypeScript shares types and tooling with this frontend; Python has mature image processing libraries. Choose after benchmarking image segmentation and queue persistence needs. SQLite is the default candidate for artwork metadata, jobs and deduplication. The service will expose only authenticated, permission-scoped artwork responses and will not alter Jellyfin media files or database.

Artwork pipeline: discover event or incremental scan → enqueue with deduplication → identify → query permitted providers under rate limits → rank → validate/download → segment/derive → persist provenance → expose through a local cache. Retries use capped exponential backoff and negative caching. Manual selections are immutable to automatic replacement. Provider terms are a gate before implementation.

## Security boundaries

Never send provider credentials to the browser. Validate image MIME by content, dimensions, size and decode success. Restrict fetch targets to prevent SSRF, bound timeouts and writes, normalize all paths, and authorize every artwork request against the user's Jellyfin access. The standalone demo has none of these server capabilities.
