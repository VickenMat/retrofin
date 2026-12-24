# Modern Analog design system

RetroFin presents the library as a premium physical collection. A sticky horizontal bar leaves the full width for browsing. The homepage flows through Continue Watching, Movies, TV Shows, Collections and Live TV, with distinct landscape, case, box-set, collector's-edition and channel cards. Shelves use visible depth, dark walnut grain, contact shadows and warm ambient light. Typography is modern system sans-serif; nostalgia comes from packaging and interaction.

## Visual tokens

Defaults are near-black charcoal, warm white text, understated amber accent and dark walnut shelves. `src/styles/modern.css` defines the material system; Settings controls shelf material (walnut, oak, black, metal), ambient light, accent, case size, density and animation intensity through CSS properties. Preferences are local to this standalone demo.

## Cases and artwork

The fifteen fictional covers use one original, generated cinematic artwork sheet at `public/art/fictional-cinema-sheet.jpg`. Prompt: an exact 5-by-3 grid of text-free, distinct film scenes matching the fifteen fictional titles, with cinematic lighting and dark lower thirds for title overlays. Generated with the built-in image tool, then converted to JPEG for the demo. No retail artwork is committed.

Shelf cases use beveled plastic edges, sleeve highlights, subtle thickness and a visible spine. Blu-ray cases use translucent blue plastic; DVD cases use black plastic. Movie cases follow the demo's resolution convention: 4K and higher suggest Blu-ray, lower or unknown resolutions suggest DVD. This is a display convention, not evidence of a physical release. Settings can override individual cases.

The supplied Spectre full-wrap image is a local development reference only. Settings accepts a user-selected full-wrap file and maps its back, spine and front onto the selected case without uploading the file or adding generated title text. Back and spine crop boundaries are adjustable. Exact back and spine views use flat CSS surfaces so text stays upright in Chrome; free rotation still uses 3D surfaces. The mapping assumes back–spine–front order and equal-height panels.

## Interaction

- Cover, Spine and Showcase views remain available without reload.
- A shelf case moves forward on hover or keyboard focus without changing layout.
- The selected case has front, back, spine, rotate, open, close and reset controls, plus mouse and touch drag.
- The selected case alone uses full 3D geometry. The interior has a tray ring, hinge side and disc.
- Details keep the viewer near 40% of desktop width, with playback controls and synopsis high on the page. Seasons and episodes follow the synopsis for series.
- Disc Launch is optional, off by default and configured in Settings. The animation is explicitly a simulation.
- 10-Foot Mode enlarges type, focus rings and targets independently of screen size. Focus follows the nearest horizontal item between rows and scrolls into view.

## Accessibility and performance

Actions use buttons, controls have accessible names, focus is visible and the viewer has keyboard controls. Reduced motion disables decorative transitions automatically. Shelf cards stay lightweight; only one case has 3D geometry. No continuous rendering loop or external runtime artwork request is used.

## Product refinement (2026-12-23)

The default canvas is matte charcoal (`#101113`) with neutral surfaces (`#191b1e`), warm white type (`#f2f2f2`) and subtle amber (`#c9a36c`). Shelf surfaces are dark walnut with a clean edge and low contact shadow. Permanent case shadows are reduced, the decorative viewer halo is removed and the header no longer blurs the page. Material, accent and light controls remain configurable. Genre shelves continue to show physical cases without a marketing hero. The library toolbar uses compact functional controls; see [BROWSING.md](BROWSING.md).

## Integration Beta

Video Store is the default. The deep blue canvas, black racks and muted yellow genre signage frame straight, closely spaced cases. Home Cinema Light and Dark use the same structure and controls. The light variant pairs an off-white canvas with black shelves, and the dark variant pairs charcoal with walnut. Theme tokens set surfaces, text, accents and rack materials. Explicit accent and material overrides are available after choosing a preset. The Theme and Header brand settings persist in the prototype's local browser profile.

Case labels sit below the rack and appear on hover or focus. Each case always has an accessible name. Shelf arrows advance a complete case at a time and touch uses native snap scrolling. The wall wraps into complete rows from the measured layout, up to the user's configured limit. Genre shelves use the catalog's primary genre, the first secondary genre if primary is blank, then Unknown. The browsing settings can choose a different available primary genre or show every matching genre. Filtering still uses all available genres.

Details preserve the right-hand information column at desktop widths. The tabletop uses a single CSS 3D case with proportional DVD and Blu-ray geometry. A continuous left hinge joins the outer art and inner liner of the moving lid. The tray, disc and contact shadow remain grounded while the lid moves. Drag horizontally to rotate, tap or click the case to open it, or use Inspect Case with arrows, Enter and Escape. Manual interaction pauses rotation until Resume Rotation is chosen. Offscreen and hidden views suspend the animation. Reduced motion pauses auto rotation and removes lid transitions.

Disc Launch defaults to Quick for new profiles. Existing Disabled, Quick and Full choices still apply. The local demo dispatches the playback notice independently of the animation, which is optional and skippable.

## Visual Polish

Cases on browsing shelves rest at four degrees. Hover and remote focus raise and enlarge the case by 7% within reserved clearance. The adjacent case positions and the physical width of each slot stay fixed. Showcase sizes its slot independently and each case keeps its format's aspect ratio. The matte black store rack has a formed lip and perforated fascia. Home Cinema Light uses off-white backing and matte black shelves. Home Cinema Dark uses charcoal and a shallow walnut face. These are flat display surfaces with restrained physical detail.

Details use an open canvas, with one large floating case and one visible Open or Close action. The case itself is focusable. Left and Right rotate it, Enter opens or closes it, and Escape returns focus to the visible action. A drag or focus stops rotation, which resumes after leaving the case when closed. Offscreen and hidden cases suspend rotation. The series box adds depth, and its season selectors keep disc case proportions. Episode rows show preview thumbnails derived from the fictional series backdrop, plus sample runtime, synopsis, progress and state. A supplied season image can replace the series artwork fallback.

The detail hierarchy places title or supplied logo, media facts and playback controls before synopsis. Cast and crew, technical details, extras and backdrops follow. Artwork source and edition data is expandable. The Spectre reference uses available local art and initials for real cast members. No celebrity photos were added.

Quick Disc Launch lasts 2.4 seconds and Cinematic lasts 4.6 seconds. The sequence carries the disc from the opening lid into a deck and then lights the television. Disabled and reduced motion bypass the sequence. Skip is available immediately. In the wide desktop composition, the open lid can graze the left edge of the animation frame. Settings use a single content heading, a desktop sidebar and a native category selector at mobile widths and in TV Mode.

### New fixture assets

The built-in image generation tool produced two original images. The walnut prompt requested a flat sample of dark matte American black walnut with fine, horizontal grain, no joins and no strong lighting changes. The cast prompt requested a regularly spaced five by two sheet of distinct, invented actor headshots against neutral backgrounds, with no celebrity likenesses, labels or watermark. Sharp cropped and compressed the outputs for delivery. The shelf image is `public/art/walnut-edge.webp` (1.9 KB). The ten 108 × 136 WebP portraits are `public/art/fictional-cast-1.webp` through `public/art/fictional-cast-10.webp` (21.1 KB total). Portraits load on the relevant detail pages.

## Interaction Refinement

DVD and Blu-ray use a shared 135 × 190 presentation face. Cover and Showcase size the whole case and Spine shows a thin side of the same height. Case materials and labels still identify the format. Printed images keep their proportions. Selected Cover Engine fronts fit within the well, and the original fictional artwork is cropped for its print area.

Continue Watching uses physical cases with progress, time remaining and the episode label where available. Activating a case requests resume directly. A spine opens its full cover preview after a short hover or focus pause. On touch, tap once to preview and again to activate. The profile menu groups the local profile and settings with named Jellyfin actions. Those actions report that they require a connection. Home provides Favorites, Continue Watching and Surprise Me shortcuts.

The selected fictional title's original illustration now supplies the details background. The 319 × 319 WebP derivatives in `public/art/backdrops/` come from the existing 15 illustrations. Details request the selected WebP only. The private Spectre reference has no supplied backdrop, so it uses the theme surface. Cast cards lazy-load their portraits, move one card at a time with directional navigation, and show character names when available. Spectre keeps initials for real cast members.

The Disc Launch sequence shows the disc lift from the hub, tilt toward the player and pass behind the slot face. The same normalized path drives 2.4-second Quick and 4.6-second Cinematic. Skip, Disabled and reduced motion keep the immediate playback-demo path.

## Official Theme Collection

Video Store is the default. Roller-painted blue walls, deep navy navigation, golden genre plates and densely spaced cases set the room. Each black metal rack has a visible deck, a perforated face, formed edges and slim uprights. The geometry is shared across home shelves, genre shelves, filtered walls and related media.

Modern Collector pairs warm white walls with a white header and neutral gray interface controls. The racks become open matte-black floating shelves with a slim leading edge and contact shadow. Clear space above and around the shelves keeps the cases prominent. Details use a light media overlay with stronger coverage behind the text.

Private Theater uses charcoal acoustic cloth, dark walnut shelf faces, a visible top edge and bronze details. The acoustic seams and shallow warm edge lighting frame the shelves. Section names use a quieter serif treatment. Movie and television details keep the selected artwork and its readable overlays.

Changes to theme preserve custom shelf material, ambient lighting, accent and the other stored settings. Home Cinema Light resolves to Modern Collector and Home Cinema Dark resolves to Private Theater when preferences load.

### Material provenance

The owner's two private visual concept stills informed shelf depth, spacing and the use of a narrow highlight on a focused case. The references remain local. All environmental geometry is drawn by CSS.

The built-in image generation tool produced two original square swatches. The files below are center crops, downsampled and mirrored at their edges, then compressed as 560 × 560 WebPs. They contain surface detail at a small scale with no room imagery.

| Asset | Prompt and source | Payload |
| --- | --- | ---: |
| `public/art/materials/blue-painted-wall.webp` | Orthographic macro of durable deep blue roller-painted plaster near #153B69. Matte, finely stippled, even neutral light, low contrast, seamless surface without objects, signage or obvious defects. Built-in image generation. | 1.50 KB |
| `public/art/materials/charcoal-acoustic-weave.webp` | Orthographic close photograph of neutral charcoal acoustic upholstery near #1C1D1E. Tight irregular woven threads and felt, extremely low contrast, even frontal light, uninterrupted texture with no seams or objects. Built-in image generation. | 16.93 KB |
| `public/art/walnut-edge.webp` | Existing original dark matte walnut sample from Visual Polish, cropped with horizontal grain for a shelf face. Built-in image generation. | 1.92 KB |

The sample catalog leaves open rack space in short genres and filtered views. Acoustic grain is intentionally faint at television distance. See the local review files for the desktop, mobile and television renders.

## Physical Realism and Environmental Design

The local architectural references were supplied as `references/movie_rentals.png`, `references/home_theater.png` and `references/media_center.png`. Video Store borrows slatwall spacing, rack standards, wire retainers, yellow fascia, acoustic ceiling panels, fluorescent fixtures and commercial carpet. Private Theater uses recessed lights, charcoal acoustic fabric, paneled walnut niches and carpet. Modern Collector uses warm white walls and substantial black floating shelves with a narrow warm light below. The ceiling and floor follow the collection in normal page flow. Niche geometry follows each interactive shelf and repeats as the library grows.

The Modern Analog milestone (`66915fb`) used a 136 × 200 px face, 650 px perspective and a −6° resting yaw. Hover lifted the case 11 px and moved it forward 10 px with a −12° yaw. It also projected a separate dark shadow onto a 12 px shelf deck and 18 px front edge. Immersive Navigation (`d7be668`) kept that profile and gave series boxes greater depth. The updated shelves again turn cases by −6° with 650 px perspective. Balanced Cover View now tops out at 154 px wide at default scale, up from 140 px in Theme Collection. Showcase tops out at 203 px. DVD and Blu-ray share face dimensions and retain their individual edge colors. The hover and keyboard lift is applied to the case, while the card keeps its layout position. Keyboard focus adds one theme-aware outline.

The selected case has beveled edges, overlapping subpixel joins, rounded front and back profiles, a tighter hinge, and a recessed tray with a disc hub. It uses CSS 3D transforms. The launch scene reuses available case artwork and brings the disc toward the slot before masking it and lighting the screen. The preview keeps the existing Quick, Cinematic, Skip and Disabled controls. Playback is simulated.

### Material provenance and use

The three supplied photographs were used to study layout, construction and lighting. The repository distributes no reference photographs, crops, traced signage or other image derivatives from them. Keep the photographs and local Spectre artwork in the ignored directories. RetroFin's own wordmark and CSS geometry supply the architectural signage.

| Original project asset | Source and processing | Payload |
| --- | --- | ---: |
| `public/art/materials/contract-carpet.webp` | Original generated square swatch of low-pile charcoal and warm gray commercial carpet, flat diffuse light, without borders or objects. Mirrored edge sample resized to 256 × 256 and compressed with Sharp. Used by Video Store and Private Theater. | 6,498 B |
| `public/art/materials/walnut-veneer.webp` | Original generated flat swatch of fine dark walnut veneer with subtle straight vertical grain, even lighting and no joints or objects. Mirrored edge sample resized to 512 × 512 and compressed with Sharp. Used by Private Theater. | 3,782 B |

These generated surfaces are supplied as original RetroFin materials. They use no photographic input from the references. Existing project wall and shelf swatches retain the provenance documented above.

The scene models a browsing shelf and its finishes in two dimensions. Depth comes from the shelf front edges, contact shadows and case projection. Any absent authentic packaging surface keeps its existing local fallback. See the ignored `test-artifacts/physical-realism/review/` captures for desktop, touch-size and television layouts.

## Collection Wall

The supplied Studio package contributes the RetroFin wordmarks, compact brand mark, three room WebPs and four category sleeves. The README identifies the room images as original generated compositions and the sleeves as original illustrations. The preview code, font, sample film posters and owner reference photographs remain in the ignored local reference directory. The frontend uses its existing system fonts.

The ceiling and floor are aligned crops of the active room image. A separate wall crop places the provided room finishes and furnishings behind the upper part of the collection and blends into the extended wall finish on longer pages. Cases, raised lettering, rack supports, wire lips, and wall shelves are live elements. Video Store uses warm yellow plaster and deep blue text, Modern Collector retains the daylight window and console, and Private Theater retains the wood sides and seating. Mobile cropping prioritizes the room center and complete cases.

Your Collection shows physical library sleeves first. Continue Watching follows, then newest movie and series releases and the sample Live section when allowed. Category cases open a full library. Home settings offer reordering, removal, restoration, optional shelves and a reset. The header keeps the server-name option and exposes Favorites, Continue Watching and Surprise Me in the profile menu.

The closed details case starts facing front, makes one visible turn and opens. The left lid carries a paper chapter guide, season episode guide or liner notes behind the molded clips. It can be opened or closed manually and remains closed after a manual close. The existing right tray and Disc Launch use their existing local packaging sources. Playback and Live TV are simulated.

## Continuous rooms

The supplied Showcase materials continue the studio photographs along one document scroll. The collector and theater extensions match source scanlines 75 and 364 of their 1,254 × 627 studio images. The collector terminal section includes the plants, lamp and console. The theater terminal section keeps the acoustic-to-carpet transition and seat backs together. Video Store uses the supplied 880 × 880 blue brick tile between the ceiling and carpet crops. The shelves and signs remain separate interactive elements. Only the active room materials are requested. The Performance preset uses solid finishes.

The new product assets are the three WebPs supplied in RetroFin-Showcase. Room concepts, sample inserts, owner photographs and browser captures remain local.

## Showcase

Concept A presents one face-out case, inward-facing neighbors and a shared ledge. The paper card uses title metadata and progress from the current selection. The active result set keeps its sort and filters, and each shelf renders at most five cases. Narrow shelves show three or one complete case. There is no automatic advance. Concept B, the Flip Bin, is an alternative for a later review. Concept C, the Screening Room, informed the details composition. The concept images remain local.


## Experience refinement review

Video Store uses the supplied blue painted masonry with a photographic ceiling and carpet. Modern Collector uses a repeatable neutral wall section that carries the window edge down the collection. Private Theater repeats the acoustic wall and side uprights between the upper sconces and lower seating. The wall can grow with the catalog while the upper and lower room sections remain at their actual boundaries. The Performance preset suppresses room photography.

Concept A drives the Showcase feature shelf. Selection follows the current order or filter, with locally restored selection and neutral title facts. Concept B is available in the local design package for later review. Concept C informs the two-column detail view, its title backdrop and the emphasis on playback and metadata next to the physical case.

The printed insert uses available chapters, a selected season's episodes, or a collectible art page. An approved Cover Engine insert surface can overlay the generated layout. Full-size inspection uses the same source as the case. Details prefer same-origin backdrops and posters with basic fallbacks. The selected CSS 3D case performs a single front-to-front turn, then opens if enabled. Disc Launch uses available selected artwork and a timed disc-to-slot path with housing occlusion, with 2.76-second Quick and 5.29-second Cinematic modes. Playback and resume remain labelled demo interactions.


## Integration Gamma presentation

The dark feature shelf places the selection at the center, with two progressively smaller neighbors in either direction where space permits. Selection facts sit against the room beneath the shelf. Pointer selection, horizontal wheel, drag, touch swipe and directional navigation change selection. The shelf advances only in response to input.

Spine View trades display-face width for a dense run of spines. Approved surface textures remain visible. For available Jellyfin posters, the fallback uses a small artwork fragment behind readable type. The preview leaves the shelf's geometry undisturbed. Theme department signage is centered, with dimensional lettering in Video Store, quiet typography in Modern Collector and muted theater lettering in Private Theater.

The thinner header recedes during downward browsing, returns on upward scrolling, and reappears for focus navigation. The connected catalog uses physical category cases with server-provided names and distinct access-scoped routes.

## Live Beta refinements

Eco, Balanced and Ultra use the existing persisted profile values. Eco reduces the cost of room finishes, artwork derivatives and animation. Balanced retains the original case lift and default movement. Ultra prioritizes larger artwork and the full case presentation. System reduced-motion and user appearance controls retain precedence.

The three room photographs stay in the shared ceiling, wall and floor structure. Video Store has a shorter ceiling. Connected details keep the title's backdrop across the details surface, with a directional contrast layer and the title's poster as fallback. The selected case remains CSS 3D, with a more defined hinge and disc hub. Spine preview loads the basic front immediately and optionally enhances it with approved front and spine surfaces. The existing Showcase shelf and directional focus model are retained.
