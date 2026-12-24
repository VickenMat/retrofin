# Browsing and filtering

Full media libraries open on an alphabetical Cover wall. Movies, Shows and additional allowed libraries keep separate browsing preferences. Collections and Live TV use separate alphabetical walls. The Live TV demo has a collapsible channel guide. Desktop and TV layouts fit three full rows where height permits. Phones and zoomed layouts fit complete cases and scroll vertically.

The wall mounts the first 48 results and retains at most 144 at a time as new batches load. Previous batches remain reachable. Resizing redistributes mounted cards and retains focus. A return from details restores the selected case, row and scroll position.

## Library controls

Sort includes letter jumping and order controls. Filters combine values within one category with OR and categories with AND. They expose values present in the catalog or supplied by local watched, progress, favorite and artwork state. Active selections remain removable, including saved selections whose metadata has since disappeared. View contains the presentation mode, grouping and case capacity. The overflow menu contains Play all and Shuffle demo actions. Search remains available from the header.

Grouped shelves place every genre sign in document flow and mount nearby cases as the viewer scrolls. Genre grouping uses a primary genre by default, with optional multi-genre membership or per-title overrides. Grouping by decade, year, studio, director or collection is also available. Choosing a group or applying a filter displays matching cases in the vertical wall. Trackpad, touch, mouse drag and directional focus move horizontal shelves.

## Presentation modes

Cover uses equal-size DVD and Blu-ray cases with their respective materials. Spine uses approved artwork when available and provides a viewport-contained cover preview on hover or focus. Showcase implements Concept A from the supplied design package. It centers the selected case, places up to four shorter neighbors on the same shelf and places catalog facts against the room directly below the shelf. Directional focus, pointer selection, horizontal wheel and swipe change the selection. Concept B remains a future alternative for review. Concept C informed the detail hierarchy.

Horizontal scrollports include physical space for the raised case, its focus ring and its shadow. Directional focus reveals a shelf below the measured sticky header. Mouse lift near that boundary adjusts without moving the page. Home defaults to category cases, Continue Watching, movie and show releases, and Live TV when available. Recently Added shelves can be added separately.


## Live Alpha wall and categories

Home shelves reserve space inside the native horizontal scrollports for case motion and shadows. Complete cases fit at settled positions, and the partially exposed neighbor stays visually hidden until it is in the next viewing window. Cover cases retain a shared size and ratio across DVD and Blu-ray. Spine uses the same shelf controls and a narrower gap. The desktop and TV wall fits three rows when the viewport allows.

On an ungrouped wall, scrolling toward the end with a wheel or touch loads the next batch. The preceding end remains accessible by scrolling back. The browse window retains at most 144 mounted titles and keeps the viewport anchored on a retained case when an older batch leaves the DOM. The previous and next controls remain available to keyboard and directional users. In grouped views, the page reaches all genre headings vertically and mounts their shelf cases near the viewport.

Collections and Live TV share the same physical case shell as movie and series shelves. Collection members retain the library's filter, sort and view controls. Live TV exposes a program guide and uses a channel-specific native handoff. The room's ceiling, wall and floor follow the page height, including short department pages.

## Live Delta presentation

The header's Cover, Spine and Showcase choice follows the viewer from Home to categories and search results. Phones use one native select. The view controls are hidden in Details, Settings and Disc Launch. A view change reuses the mounted catalog page and restores the visible case anchor. The existing browse snapshot restores the sort, filters, shelf offsets and focus when returning from details.

Category and View all pages default to ascending Jellyfin SortName. The Home shelves retain their date-based ordering, and the released-movies and released-shows views exclude future premieres. The standalone demo keeps saved library preferences. Connected categories start with the configured default sort. Live TV requests ascending SortName by default. Continue Watching retains the ordering supplied by Jellyfin's resume endpoint.

Sort and Filters open their own menus. More holds grouping where available and the case count per shelf. Community or critic sort adds the corresponding real value near each applicable case's shelf position. An em dash marks a missing rating. The label follows the case in Cover, Spine and Showcase.

Title details load related media through the viewer-scoped Jellyfin Similar endpoint. The related shelf appears when there are matching items. Its View all action uses the normal catalog renderer and sorts the bounded recommendation set by SortName. [Jellyfin Similar items API](https://typescript-sdk.jellyfin.org/interfaces/generated-client.LibraryApiGetSimilarItemsRequest.html)
