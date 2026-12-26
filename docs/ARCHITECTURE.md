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

## ADR 005 • Integration Beta renderer and library layout

Keep CSS 3D for the single selected case. Replace the former decorative open-state panel with a hinge that carries both faces of the lid. Authentic print is painted on the physical back face so it stays readable during rotation. The same renderer works for mouse drag, touch, directional inspection and static views. Browser inspection and active frame sampling gate renderer changes. A second renderer would add a loading path and requires evidence of a geometry or performance failure on target devices.

`CaseMotion` uses a Web Animations API transform on the mounted case. Intersection and document visibility callbacks stop it when it cannot be seen. Manual input, opening and reduced motion suspend it as well. Navigation disposes the observer and animation before replacing the case. Details art can upgrade from a shelf derivative to a larger derivative, and returning restores the shelf derivative, focus and scroll position.

`shelfLayout` uses measured card width, gap and container width to fit complete cases. Horizontal racks use native scroll snapping. Vertical shelves use the same capacity calculation with the saved upper limit. Resize observation and view changes update layout while preserving focus. The default name sort reuses one collator and skips full metadata construction. The artwork and query caches, grouped per-shelf card limit and incremental wall remain in effect.

When moving between a case and its library, retain one detached browse view and restore it with its previous scroll and focus. Invalidate it when user-data filters may change, artwork is updated, the search changes or the user changes sections. This avoids rebuilding a grouped page on each inspection while bounding the retained browse DOM to one page.

## Visual Polish interaction boundaries

The physical renderer and native scrolling from Beta remain in use. Track padding reserves room for transformed cases and is included in the measured capacity and focus scroll position. Case height derives from format dimensions at every view width. Detail focus now lives on a stable wrapper around the rotating CSS scene. Season switches update selection state and replace only the episode rows, preserving the viewer DOM and animation state.

The disc sequence is an optional modal driven by one normalized animation timeline. The simulated playback request is dispatched separately when the viewer clicks Play or Resume. A future player can initialize at that boundary while the sequence runs. The native dialog supplies modal focus behavior, and skipping, leaving the page and enabling reduced motion clean up the sequence.

## Interaction Refinement foundations

The case display ratio is shared by physical shelf views and the details viewer. Measured tracks fit whole cards and keep header controls outside the capacity calculation. Search and profile disclosure state remain in the header. Search input retains native editing keys, and the directional controller can submit or dismiss search. The profile actions use the existing local settings routes or an explicit unavailable status.

`src/data/playback.ts` maps an in-progress movie or episode to a playback request containing the catalog item ID, optional concrete episode ID and position in milliseconds. Demo fixtures carry exact positions. The playback presentation consumes the same request for Continue Watching and the details actions. The position and episode ID are available at the adapter boundary when Jellyfin playback is implemented.

`SpinePreview` mounts one viewport-positioned tooltip after the intent delay. It cancels pending artwork reads and releases any object URL when the anchor changes. The browser can reuse the existing authenticated shelf derivative. Details fetch a single local backdrop derivative and lazy-load cast WebPs. The disc scene uses a foreground player face and a clip boundary at the slot to occlude the opaque disc.

## Official theme system

`src/styles/themes.css` owns the three theme palettes, architectural wall treatments, rack materials, and theme-specific type and spacing. The root palette supplies page and control colors. Material and ambient settings override only the rack finishes or lighting. All themes use the existing shelf deck and face elements, case geometry, detail layouts and event handling. The theme CSS adds no per-case DOM, animation loop or permanent compositor hint.

`src/data/appearance.ts` resolves the old `light` and `dark` preferences to the new canonical `collector` and `theater` values. Settings write the canonical identifier on the next preference save. The selected theme does not reset the material, accent or other user choices. Each wall texture is requested when its theme uses it, and the Private Theater shelf uses the existing cached walnut derivative.

## Physical case input and artwork

`CaseMotion` captures the primary pointer on the stable viewer mount, makes horizontal drags update the current angle, and continues the single rotation animation from that angle on release, cancellation or capture loss. Native image dragging is disabled on case textures. Vertical scrolling remains available through `touch-action: pan-y`. The viewer suppresses the activation click after a drag, but a tap opens or closes the lid. Focus inspection, an open lid, offscreen and hidden views, and the reduced-motion or static preference pause rotation. Asynchronous detail artwork waits for an active pointer gesture before replacing the viewer.

The artwork resolver accepts same-origin media art and validated Cover Engine routes. It resolves each packaging surface independently and can combine season art with other known media art. The shelf preview requests the front derivative and exposes authentic spines only in Spine View. Details prefer a cinematic or alternate backdrop, then a poster or cover derivative, with the theme as the last fallback. Failed image requests advance through the candidates. Disc Launch uses the same resolver and can update artwork in place while its animation keeps running.

## Collection Wall

The browsing controller consumes catalog library descriptors with a stable ID, type, display name and optional access-scoped membership. Navigation, Home category cards, media selection and related titles use the same accessible descriptors. The current adapter supplies local demo libraries. Any server adapter must enforce user and library access on the server and supply already authorized items and artwork.

Home uses an ordered, versioned preference record scoped to the local demo server and profile. Legacy default settings migrate to the new order, and saved custom settings retain their chosen sections. Each library stores its sort, grouping, filters and view by stable ID. Release shelves use premiere date or available premiere year, and recent additions have their own order.

Collection Wall fits complete columns from the measured track width and keeps a moving window of up to 144 cards with controls for previous and later batches. The entire authorized result set is sorted before slicing. Resizing regroups the existing card nodes and retains focus without sorting again. Related titles prefer the same genre in catalog order and stop once they can fill the five-card row. The depth and focus styling share the existing media renderer. Artwork remains lazy-loaded.

One persistent case pose belongs to each detail visit. A finite Web Animations transform consumes only visible rotation time, and the controller preserves progress if Cover Engine upgrades the texture. Pointer capture, keyboard inspection, visibility changes and the playback dialog interrupt motion. The final alignment completes before the hinge opens. Manual toggling disarms the pending reveal. The selected season changes the printed lid insert in place.


## Integration Gamma catalog boundary

The integrated launcher mounts a separate local catalog API alongside the Cover Engine artwork proxy. The gateway owns Jellyfin authentication, the selected upstream, URL and request validation, DTO projection, and user-scoped paging. An opaque, one-hour HttpOnly cookie identifies an in-memory session. The browser receives sanitized display data and short-lived local item and image handles. Passwords are kept only for the authentication exchange. The upstream token stays server-side. The launcher binds to IPv4 loopback, rejects foreign hosts, forwarded requests and cross-origin mutations, uses verified TLS for remote upstreams, and rejects redirects during API calls.

Demo and connected catalog renderers share the case, spine, feature shelf, details and motion components. Catalog mode changes invalidate connection-scoped pages, details and lazy artwork. Movie/series pages mount at most 48 connected titles per page. Genre signs remain in normal flow, and nearby shelves mount on demand. Episodes are requested only when a season is selected. The artwork gateway checks the owner item under the viewer session and supplies bounded image derivatives. Connected mode uses Jellyfin metadata and basic artwork until independently authorized Cover Engine mappings are available. The integrated CE-9 preview uses a separate ignored local artwork store.

`/catalog-api/open/` resolves an opaque case handle and redirects an explicit browser action to native Jellyfin Web. The handoff opens title or episode details. Native playback and its session writes stay in Jellyfin. The native Web client may ask the viewer to log in separately.

## Live Beta catalog and diagnostics

Home requests are narrowed to enabled sections and discovered library types. Facets and supplemental title data are requested when needed. Connected library images register only the derivatives used on the current surface. Each protected image read obtains live viewer authorization, and concurrent reads of the same item or image can share work. A cancelling caller releases its interest while the upstream request is retained for other live readers. The authenticated Jellyfin image byte cache is local to one gateway session and limited to 36 entries, 6 MiB and a 20-second reuse interval. Browser image responses remain private and non-cacheable.

Demo grouped catalogs compute membership once per browse render and defer ordering each offscreen shelf until it is mounted. The connected path keeps filtering, search, paging and sorting on Jellyfin. Genre IDs are validated as server identifiers and used only for queries under the active viewer. There is no fixed genre count in the frontend. Native browsing remains a paged window with nearby shelf virtualization.

Developer diagnostics are off by default under **Settings → Advanced**. Enabling the panel loads a separate module and samples frame, resource and cache counters. Export contains numeric telemetry, build revision, profile, theme, browser and viewport. Resource names, search terms, media identifiers, authorization headers, session material and local paths are excluded. Turning diagnostics off detaches observers and cancels the sampler.

## Live Zeta library navigation

Connected library entry uses the current session's exact query cache for an immediate first paint when a valid page is present. The gateway revalidates a warm route in the background and the UI keeps the already-mounted page when its item data matches. New pages are fetched near the visible boundary. The first genre page requests 24 summary records. The renderer indexes each acquired title once by its first meaningful genre, sorts the headings and mounts nearby 12-case cover or 24-case spine and Showcase blocks. The index window holds at most 1,536 records, while offscreen groups retain only shelf space. The alphabetical wall keeps the 144-record window. These bounds concern the current route, not the upstream library size.

The first shelves can paint before the catalog is fully indexed. When new genres or pages arrive, the browser preserves a visible anchor where possible. Focused shelves stay mounted for remote input. Images on connected shelves enter the request queue within a narrow observer window. Same-item Primary derivatives up to 320 px can overlap the viewer's authorization lookup. The gateway waits for the authorization result before sending or caching any bytes. Artwork manifests, textures and supplemental metadata have independent lifetimes.

Diagnostics can record route, catalog response and parsing, gateway retrieval and DTO normalization, shelf paint, first image request, first decode, visible completion, manifest, texture and details hydration. The bounded export contains timing fields, never item IDs, paths, URLs, search terms or credentials. Gateway and browser clocks measure different intervals.

Category names and uploaded paper covers live in browser preferences. A validated local JPEG, PNG or WebP is decoded and re-encoded as a bounded JPEG derivative, with size and dimension limits. No edited artwork or category label is uploaded to Jellyfin. Authentication, artwork bytes, and local category preference persistence are independent.

## Live Eta permission-scoped persistence

An owner-private SQLite database keeps normalized viewer pages and bounded poster bytes on the gateway. The scope key derives from the exact authorized upstream address, server ID and viewer ID. A fresh gateway session validates its account and libraries with Jellyfin. Restoring a stored page then checks its current membership through a bounded ID query scoped to the library, compares visible image tags and rebinds the saved DTO references to new browser handles. A conditional response requires a current Jellyfin read. Recent same-session pages have a 15-second reuse window and revalidate in the background. Each small poster is authorized against the current viewer before cached bytes or a 304 can leave the gateway. Posters requested close together share one bounded ID lookup. Cover Engine keeps its separate item and edition grant checks.

Page and poster payload quotas are 12 MiB and 48 MiB respectively, with expiration and least-recently-used eviction. The server can fall back to live reads on a cache miss or unavailable cache. Authentication state stays in the gateway session. IndexedDB was evaluated for reload persistence but would put protected data and durable identifiers on the viewer device and still require live authorization. Gateway storage reuses the existing SQLite runtime and preserves that authority without a browser persistence layer.

Pages are acquired incrementally and normalized ordering is reused on return. The browser reuses compiled genre blocks for the same page object and retains one recent permitted browsing window for scroll and focus. A full incremental Jellyfin change feed was deferred. A date cursor would not account for removed items and permission changes, which is why the viewer-scoped listing remains authoritative.

## Live Theta Movies index

Movies starts an authorized 18-record shelf read while Home is visible. The gateway builds the lightweight complete index in bounded Jellyfin offset partitions. It follows shorter upstream pages, checks totals and rejects duplicate identities or interrupted pagination. The first shelf can use the small result while indexing continues. Completed results share canonical Jellyfin A-Z ordering and a reusable primary-genre index. Missing genres fall under Uncategorized. Unfiltered and filtered indexes have separate keys. Supported filters and sorting still run under the viewer in Jellyfin.

The existing gateway SQLite cache stores the default index in normalized chunks under the upstream server and viewer scope. Changed chunks get new revisions. A snapshot is usable only when all its recorded chunk revisions match. A gateway restart restores only the requested records after a viewer-scoped Jellyfin membership and image-tag check. Home can then refresh the complete index in the background. Fresh in-session listings and rechecked page windows have the same short 15-second authorization window used by Eta. Returning to Movies with a cached page checks live library access in the background. Protected image bytes and item details retain their independent authorization. Browser memory holds recent page responses. Local storage holds only the page-size preference for this library.

The virtual shelves receive one 100-, 200- or 500-item page. Their number of slots represents the page, while nearby rows and the row holding directional focus mount real cases. Page controls work at both ends. Details reuse the selected card and load richer metadata on demand. Search queries Jellyfin across the current viewer's accessible catalog. The list and detail paths share the gateway's opaque item and artwork handles. No full-library image preparation is performed. Neighbor prefetch is capped at one page of summaries and up to four small posters.

## Live Phi product boundary

RetroFin ships as a Jellyfin Custom CSS theme. Three complete static stylesheets are published through the existing repository, with same-host decorative assets and optional CSS presets. A stock Jellyfin Web installation accepts one HTTPS import. Its native DOM, artwork, identity, browsing behavior, playback and configuration stay authoritative.

The older standalone application, Cover Engine bridge and private mirror remain development references. The distributable theme has no service endpoints, private artwork or identity-dependent CSS. It uses the already-painted native poster and logo in their native roles. Its disc and booklet are generic decorative surfaces.

Only the selected Details stage uses the reversible physical timeline. Editing or navigation still belongs to Jellyfin. Native states without a CSS selector or native action remain outside the theme’s supported behavior. [Installation and compatibility](NATIVE_CSS.md)
