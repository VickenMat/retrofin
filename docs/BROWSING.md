# Browsing and filtering

Movies and TV Shows save separate local browser preferences. Each opens with genre groups, alphabetical order, Cover View and horizontal native-scrolling shelves. Multi-genre items share the same artwork URL and may appear in several groups. Decade, year, studio, director, collection and ungrouped modes are available. Selecting a group or any filter opens the vertical wall; each physical shelf has the configured capacity, capped to three cases below 700px and two below 440px. The first 48 results render initially; Show more appends 48. This is incremental rendering, not viewport virtualization. Search still uses the existing global browse path.

Filter values within one category combine with OR; categories combine with AND. The alphabetical picker opens a letter-filtered wall, including cases beyond the first rendered group batch. Filter chips remove one value; Clear all restores the full library. Local fictional metadata is representative rather than server-derived. Watched and favorites are in-memory demo state; this milestone does not save playback state to Jellyfin. Sorting is stable; random uses a repeatable hash of ID so the demo does not reshuffle on each render. Dates and ratings are synthetic where no explicit field exists. The query interfaces in `src/data/catalog.ts` are isolated from rendering for a later server-backed implementation.

The toolbar's Play all and Shuffle actions display a demo notice. Album artwork availability and authenticity are taken from loaded Cover Engine manifests; missing manifests use the generated fallback classification. Grouping and filtering never alter or import private artwork files.

## Collection Wall defaults

Full media libraries now open on an ungrouped A to Z wall. Grouping and filtering remain available from the library controls, and explicit library preferences are retained. Collections and channels use the same physical wall with separate name order. The Live TV listing keeps a collapsible demo guide. The default Cover View fits three full rows where viewport height allows it. Phone and high-zoom layouts preserve complete cases with vertical scrolling.

The wall initially mounts 48 sorted cases and mounts up to 144 as the viewer moves forward. Previous batches remain available through the previous-cases control. Home is independently configurable and defaults to category cases, Continue Watching, movie and show releases, and available Live TV.

Horizontal shelves reserve space inside the native scrollport for a lifted case, focus ring and cast shadow. The shelf capacity uses those same insets and leaves neighboring cases beyond the visible edges at a settled snap point. Directional navigation also accounts for the measured sticky-header height when scrolling a shelf into view. The vertical wall retains its three-row desktop and television fitting.
