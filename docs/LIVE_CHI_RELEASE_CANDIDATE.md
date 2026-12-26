# RetroFin Live Chi release candidate

## Phi baseline audit

The reference comparison used the enhanced renderer at port 5175, Phi on the fictional native catalog at 5186, and Upsilon on the private metadata mirror at 5187. The enhanced renderer showed drag rotation, tap-to-open packaging and a movie-specific insert. The native fixtures retained the actual Jellyfin routing, playback controls and credits. The mirror used its previously installed review stylesheet. Native Phi showed eight complete cases per desktop row at 1600 px. The shelf inset measured 45 px and the case had 44 px clearance from the Details metadata at full opening. The warm Phi shelf benchmark reached 135.4 ms p95 with scroll near 33 ms p95.

| Area | Phi classification | Observed gap or boundary |
| --- | --- | --- |
| Three themes and room | Functional but needs refinement | The wall and floor read as a room. Ceiling fixtures stretch with the viewport, and the two-layer perforated grid paints across the entire native page. |
| Shelf layout and hover | Functional but needs refinement | Eight cases fit at 1600 px. Narrow page gutters crowd the A–Z directory and carousel clearance is asymmetrical. |
| DVD exterior | Functional but needs refinement | The moving shell has a real rear, spine, top and bottom. The closed back reads as a molded blank and hinge detail is subtle. |
| Blu-ray, UHD, steel, clear, collector and VHS | Functional but needs refinement | All seven materials work. Blue plastic can read as opaque. VHS is a static slipcover. |
| Full inspection, disc and hinge | Functional but needs refinement | Phi passed 30 cycles per engine. The stable stage works and the liner, tray and foil could read more clearly at shelf scale. |
| Hand | Partially implemented | The optional hover and dwell worked. The sprite was photorealistic and its movement used a separate track. |
| User-driven drag, persistent touch opening | Impossible under CSS-only constraints | The enhanced reference has both. Native Details supplies neither an angle value nor an open-state action. |
| Movie-specific printed disc, rear, spine and booklet | Impossible under CSS-only constraints | The enhanced reference can render separately authorized artwork. Native CSS can style existing assets in place and cannot copy a computed authenticated background or query metadata. |
| Details, logo and synopsis | Functional but needs refinement | Existing data and expanded synopsis worked. Busy metadata and portrait-oriented backgrounds could crowd the copy. Trailer presentation followed native icon treatment. |
| Cast and related movies | Functional but needs refinement | The mirror showed 16 credits; cast portraits and their native links were separate from packaging. Captions and missing portraits needed clearer alignment. |
| Top navigation and native names | Functional but needs refinement | Exact names and keyboard order worked. Repeated borders competed with the physical counter and the last gap differed from the preceding gaps. |
| Search | Complete for the native route | Native Search keeps its real input and results. An inline input on the previous route is impossible with CSS alone. |
| Genre view, A–Z, filtering and paging | Functional but needs refinement | Native controls and paging work. A theme cannot choose the user’s default view, change result order or take over pagination. |
| Shuffle | Complete for the native queue | A single-title Surprise command is not exposed by native Web. |
| Selection and discovery | Complete for native actions | Native one/multi-select and Jellyfin home sections work. The ten-genre randomized Staff Picks algorithm is impossible with CSS alone. |
| Native playback, settings and playback state | Complete for movie and episode baseline | Phi verified synthetic playback, seek, fullscreen, track and subtitle controls. Chi needs to confirm volume and next episode. |
| Responsive, keyboard, motion preference | Functional but needs refinement | Browser layouts work. Browser TV emulation gives no physical app validation. |
| Startup and shelf performance | Partially implemented | Warm p95 met the poster target. Shelf scroll missed the 16.7 ms target. Stock was faster for repeated navigation. |
| Install, remove and distribution | Complete for Jellyfin Web 12.1 | Each pinned stylesheet installed from a plain static host and removal restored stock. |
| Security and supportability | Functional but needs refinement | The public theme avoids API and private assets. Native selectors are tied to Web 12.1 and need a regression check on each upstream upgrade. |
| Release candidate acceptance | Not implemented in Phi | Chi requires its own clean-install gate, matched measurements and consolidated evidence. |

## Live catalog and local fixture boundaries

The production study reused a previously authorized, enabled non-administrator viewer over HTTPS. The client issued read-only metadata and resized image GET requests. The viewer exposed one Movies library with **774** titles. Pagination returned all 774 records. Five records lacked Primary art and 34 lacked a Logo tag. The viewer saw no collection objects. This describes the viewer's scope, not the server's full configuration.

All 12 requested titles were present. Each returned a decodable Primary, Logo and Backdrop image at a bounded review size. The Details responses included actor records for every title, including nine for Alien and fifteen each for the other sampled titles. The private mirror separately exercises collections, franchises, native credits and metadata with synthetic playback. The live timing figures measure real API responses. The controlled CSS and decoding benchmarks use the isolated large fixture.

| Sample | Native images and cast observed |
| --- | --- |
| Dune: Part Two, Arrival, The Matrix, Interstellar | Primary, Logo, Backdrop and 15 actors each |
| Alien | Primary, Logo, Backdrop and 9 actors |
| The Dark Knight, The Godfather, 12 Angry Men, 2001: A Space Odyssey | Primary, Logo, Backdrop and 15 actors each |
| The Lord of the Rings: The Fellowship of the Ring, Spectre, Oppenheimer | Primary, Logo, Backdrop and 15 actors each |

The first 18-title response took 152.9 ms. Twenty-nine repeated requests measured 257.8 ms median, 370.5 ms p95 and 983.1 ms worst. The first request came after identity verification and a one-record library check. Server cache state was uncontrolled. This measures HTTPS catalog responses and excludes browser paint and CSS. The server retained its existing Branding. The account could not validate production series, collections or restricted libraries.

## Release readiness

| Area | Status | Native CSS feasibility and implementation | Verification and performance | Remaining work and v1.0 gate |
| --- | --- | --- | --- | --- |
| Visual identity | Functional but needs refinement | Three room finishes, continuous toolbars, equal controls and exact library names. | Stock Web in Chrome, Firefox and WebKit. Room artwork uses small, static textures. | Owner approval of the result and the recreated cartoon hand is a final gate. |
| Physical packaging | Functional but needs refinement | A six-surface case, material-specific shoulders, molded latch, printed rear and seven material presets. | Native closed, open and 45°-interval turn captures. Full case motion is confined to the selected stage. | Review the generic package and how the alternate materials read. |
| Animation | Complete for the supported CSS path | Fine-pointer or keyboard focus triggers the reversible turn, hinge and disc timeline. The cartoon sprite rides with one moving case. | Three engines passed repeat and interruption tests. The base stylesheets never request the sprite. | Free drag and persistent touch opening remain beyond the available CSS interaction state. |
| Artwork | Complete for native access and generic fallback | Native poster, logo and backdrop. Original rear sleeve, foil disc and liner. | Twelve scoped live titles returned decodable artwork. The CSS adds no programmatic movie-art requests. | Dynamic movie-specific printed surfaces need a native data surface that Web 12.1 does not expose. |
| Browsing and discovery | Complete for existing native features | Genres, A–Z, paging, filtering, Recently Added, Continue Watching, Next Up, Favorites and collections use native actions. | Large fictional catalog, isolated collections, selection, filters and native Shuffle. | Dynamic Staff Picks and custom franchise grouping need curated collections or an upstream feature. |
| Details | Functional but needs refinement | Native logo, synopsis, metadata and localized Trailer label. Ratings appear when Jellyfin provides them. | Matched local stills and scoped live metadata checks. Static gradient layers keep the right-hand text readable. | Further owner review of bright and atypical backdrops. Native artwork and metadata quality remain server-dependent. |
| Cast and crew | Complete | Native portrait proportions, visible captions and person links. Missing images keep the native placeholder. | Populated native credits in the private fixture. People have their own flat carousel. | Portrait resolution depends on native image selection and source size. |
| Search and navigation | Complete for native behavior | Search opens Jellyfin’s own route. The header’s visual and sequential orders agree. | Chrome uses the requested order. Firefox and WebKit preserve native source order. | Inline search that retains the previous route needs a native control. |
| Playback | Complete for verified fictional flows | Jellyfin owns video, audio, subtitles, settings, the queue and play state. | Verified decoded frames and native controls on the isolated fixture. | Live playback stays outside the read-only production audit. |
| Accessibility | Functional but needs refinement | Visible keyboard focus, native semantics, no pointer interception and reduced-motion support. | Three-engine keyboard traversal and directional focus in the Web TV layout. | Verify assistive technology and physical devices before broader support claims. |
| Mobile and tablet | Complete for tested browser layouts | Native browsing and a compact, closed Details case on touch. | 390 px phone and 820 px tablet layouts. | Physical devices and their particular WebViews remain unverified. |
| TV | Complete for the Web TV layout | Native directional navigation and simplified presentation. | Browser TV mode with directional input. | Physical application support remains outside the verified scope. |
| Performance | Functional but needs refinement | Lighter wrapped shelf paint, interaction-only sheen and an eco preset. | Warm posters and cached scroll meet targets. First-range cold scrolling and stock-relative overhead exceed targets. | Trace additional cold workloads and narrow the stock gap before final sign-off. |
| Installation | Complete for stock Web 12.1 | One pasteable CSS sheet or one immutable HTTPS import per complete theme. | Native installation, reload and removal were tested. Product runtime is CSS and static assets. | The selected client’s CSP must allow CSS and image resources. |
| Documentation | Complete for the RC | Install, removal, behavior limits, architecture and test boundaries. | Public distribution and private evidence have separate scopes. | Keep the version matrix current at final publication. |
| Security | Complete for the theme boundary | CSS and static decoration only. Jellyfin owns identity and authorization. | Build allowlists static assets. The production audit used the existing non-admin scope. | Retest stock behavior on upstream upgrades. |
| Maintainability | Functional but needs refinement | Source modules, generated distributions and reusable native browser checks. | Native selectors are verified against Web 12.1. | Add a compatibility canary before claiming other Web versions. |

Final release gates are owner visual approval and disposition of the cold-scroll and stock-relative performance gaps. The exact selected hand image was absent from the attachment. The optional preset uses an original recreation from the brief’s written art direction. Physical devices remain outside the verified RC matrix.

[Installation, browser coverage and limitations](NATIVE_CSS.md) · [Matched performance results](PERFORMANCE.md#live-chi-release-candidate)

## Local release gate evidence

The isolated stock Jellyfin server used the public import in native Branding. Chrome, Firefox and WebKit opened the complete Video Store theme. The Light and Dark themes each loaded from their own single import. WebKit covered desktop, ultrawide, phone, tablet, browser TV and reduced motion. Firefox used the installed browser’s actual 80%, 90%, 100%, 110% and 125% zoom. Removal restored stock styling and the selected stylesheet was restored afterward.

Each engine passed 30 complete inspection cycles plus interruption, navigation and rapid pointer checks. Native keyboard navigation, paging, Favorites, watched status, filter, Shuffle and selection controls were verified on isolated fiction. The fictional movie tests verified decoded frames, pause, resume, seek, fullscreen, subtitles, audio, volume, mute, playback settings and return. Native Season Play advanced to a second numbered fictional episode and decoded its media. The private native gallery contains all twelve representative movies, three isolated collections and a TV series. The public ZIP contains only CSS, public static decoration and documentation.

[Hosted installation and compatibility](NATIVE_CSS.md) · [Measured runtime and rendition results](PERFORMANCE.md#live-chi-release-candidate)
