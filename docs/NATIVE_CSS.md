# RetroFin for Jellyfin Custom CSS

RetroFin’s primary distribution is a stylesheet for existing Jellyfin Web screens. Video Store uses the existing blue brick, fluorescent ceiling, carpet, signage, metal rails and RetroFin cover artwork. Home Cinema Light uses the daylight room and modern black shelving. Home Cinema Dark uses the sconce-lit theater and walnut shelves. Jellyfin continues to build the catalog and own the viewer session, library permissions, menus and playback.

## Install, configure and remove

1. Choose `video-store.min.css`, `home-cinema-light.min.css` or `home-cinema-dark.min.css` in the v0.9.0 distribution. `retrofin.min.css` is an alias for Video Store.
2. Paste the complete stylesheet into **Dashboard → Branding → Custom CSS** for the server’s Web users. Save and reload. For a personal Web client override, use **Settings → Display → Custom CSS**. The pasteable theme embeds its visual assets. [Jellyfin Custom CSS documentation](https://jellyfin.org/docs/general/clients/css-customization/)
3. To use one import line, host a `*.hosted.min.css` file and its neighboring `assets/` folder on a Web origin the client can reach. Put an `@import url("…");` line at the top of the Custom CSS box using your actual stylesheet address. Use HTTPS for a Jellyfin client served over HTTPS. The package does not set a public release host.
4. To switch themes, replace the earlier theme with one complete theme. To remove RetroFin, delete its paste or import and any RetroFin preset lines, then save and reload. Restore an earlier stylesheet if you kept one.

The readable `.css` versions carry the same assets as the minified sheets. The `.hosted.css` versions separate the visual assets for inspection or hosting. `npm run css:build` writes versioned outputs to `dist/retrofin-css/v0.9.0/`. `native-css/` contains the source selectors and palette tokens. The build uses the repository’s room photography, category artwork, textures and logo to produce the optimized shared assets. Case previews use the images Jellyfin already provides.

### Personal adjustments

Append overrides after the selected theme. Append a preset’s CSS contents in a pasteable install. If you host styles, keep all `@import` lines before any CSS declarations, with the theme first and the chosen preset imports after it.

| Variable | Purpose |
| --- | --- |
| `--rf-shelf-inset`, `--rf-case-gap`, `--rf-columns`, `--rf-carousel-width` | Case clearance, gap and column count. An explicit carousel width overrides the automatic whole-case fit. |
| `--rf-ceiling-height`, `--rf-wall-size`, `--rf-floor-height` | Ceiling height, repeating wall scale and floor height |
| `--rf-caption-size`, `--rf-caption-font`, `--rf-caption-secondary` | Fixed shelf caption reserve, text size and secondary line visibility. The first line keeps the native title. |
| `--rf-case-height`, `--rf-case-thickness`, `--rf-case-edge`, `--rf-lid-fraction`, `--rf-return-depth` | Face proportions, total depth, shelf edge and the apparent lid and tray wall depth. DVD is based on 135 × 190 × 14 mm. |
| `--rf-case-frame`, `--rf-case-shoulder`, `--rf-case-radius`, `--rf-case-bevel`, `--rf-case-header` | Artwork inset, upper shoulder, rounded molding, bevel lighting and optional translucent top strip |
| `--rf-disc-scale`, `--rf-disc-duration` | Disc diameter relative to face width and timing adjustment for the opening sequence. The default diameter is 120 mm on a 135 mm DVD face. |
| `--rf-plastic`, `--rf-plastic-light`, `--rf-plastic-edge`, `--rf-plastic-side` | Shell color, highlights, bevel and side wall |
| `--rf-shelf-top`, `--rf-shelf-rim`, `--rf-shelf-front`, `--rf-shelf-depth` | Shelf deck, front rail and thickness |
| `--rf-rise`, `--rf-tilt`, `--rf-roll`, `--rf-depth`, `--rf-motion` | Active lift, yaw, roll, perspective depth and duration |
| `--rf-glare`, `--rf-accent`, `--rf-sign`, `--rf-header`, `--rf-nav-icon`, `--rf-nav-active` | Sleeve reflection, focus, signs and header colors |
| `--rf-category-movies`, `--rf-category-shows`, `--rf-category-collections`, `--rf-category-live` | Set a value to `none` to keep the native image for that library type. The visible and accessible library names remain Jellyfin’s. |

To compact captions, append `:root { --rf-caption-size: 2.25rem; --rf-caption-secondary: none; }`. This removes the secondary movie line such as the year while keeping the visible title and the native playback controls. Category artwork keeps its visible native library name so a custom name remains recognizable.

The default material is a molded DVD. `case-blu-ray.min.css` uses a shorter translucent-blue body and a molded shoulder. `case-uhd.min.css` uses a similarly short graphite body and subdued sleeve. `case-steelbook.min.css` uses a thinner die-folded body with brushed edges, `case-clear.min.css` uses clear-shell highlights, and `case-collector.min.css` uses a deep, squared carton. `case-vhs.min.css` uses a tall folded cardboard slipcover. It keeps the case closed and omits the optical disc. `case-dvd.min.css` restores the DVD profile. These are presentation choices independent of file resolution or retail edition metadata.

Balanced uses the 200 ms lift. Eco reduces the motion, reflections, shelf detail and shadow while retaining the room and physical shelves. Ultra increases the active lift and depth. Pointer hover is limited to fine input. Keyboard focus has a visible ring, and the browser’s reduced-motion preference suppresses lift and tilt. Resting shelf cases use a painted side and lid lip. On hover or focus, the right and top planes rotate with the face. Only the selected Details case stays in perspective.

## Native Web behavior

| Area | What Live Upsilon provides | Scope |
| --- | --- | --- |
| Home and library categories | Physical cases, RetroFin category art, native names, original carousel controls and shelves that run to the edges of the room | Custom or unrecognized library types retain the available Jellyfin artwork. Categories come from the viewer’s native permissions. |
| Movies, genre sections and related titles | Mounted portrait rows rest on a metal or timber rail. Native section headings get theme signage. | Homogeneous portrait grids use explicit CSS columns and a repeat aligned to the same row pitch. Jellyfin still chooses the items, pagination and group boundaries. Mixed or nonportrait layouts keep native grid behavior when the row shape is uncertain. |
| Inspection | Shelf hover or focus lifts the case. In supported Details, the selected lid opens around its spine, exposing the molded tray, hub and paper insert. The reflective disc lifts and spins. | Native Details uses the current poster and CSS materials. Title-specific disc art, authentic rear artwork and free rotation are available in the enhanced renderer. |
| TV, collections and music | Series and collections use a deeper box, season packaging uses a shallower case, and square album covers use jewel cases. Next Up and episode previews retain landscape art. | The theme uses native card shape and type attributes. People, Live TV cards and unclassified shapes use their native layout and images. |
| Playback | Jellyfin renders the video, controls and menus using its native player styles. | Playback uses a different route and shares Jellyfin’s `libraryPage` class. The room and case selectors are limited to recognized browse or Details components. |
| Details | Native art, title logos, credits, technical metadata, ratings, synopsis, runtime, related titles and existing controls with a cinematic layout | Image fidelity follows the source Jellyfin exposes. Supported desktop Details reserves a media column for the whole swing. Reduced motion shows an instant open pose on activation. Touch without a visible keyboard focus state and other native layouts keep their resting presentation. |
| Navigation and controls | Video Store uses a continuous navy counter with gold accents and native library tabs. Light and Dark use ivory and walnut materials. | Jellyfin supplies the library links, profile, search, cast controls, sorting, filters, pagination, and dialogs. The mobile wordmark fits beside the native drawer button. |
| Discovery and advanced media | Original Jellyfin Home sections can be styled when present | Native collections, people links, Release Date sort and Year filters support some discovery workflows. The enhanced renderer retains its richer discovery views, persistent opening, free rotation and Disc Launch. |

### Browse, search and playback controls

| Requested behavior | Verified native path and Upsilon treatment | CSS boundary |
| --- | --- | --- |
| Search before SyncPlay | Video Store, Light and Dark use the same native links and buttons. Where `reading-flow` is supported, sequential focus follows Search → SyncPlay → Cast → Profile. | Browsers with no `reading-flow` support preserve Jellyfin’s visual and sequential focus order. [Reading order and browser support](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/reading-flow) |
| Search inside the navbar | Click the native Search link. At wide desktop widths the real search field fits to its left. On narrower screens it attaches immediately below the header. The native results and browser Back remain available. | Jellyfin navigates to its own search route, keeping the selected library scope when provided. CSS cannot keep the previous page on screen, intercept the link or control search state. |
| Genres | Open the native library view selector and choose **Genres**. Tau extends the native genre shelves and emphasizes their linked signs. The view selector also keeps Suggestions, Favorites, Collections, Studios and Playlists where Jellyfin offers them. | The fixture’s ten genre labels arrived alphabetically, with previews in a different title order. Jellyfin sends both orders. CSS cannot change the landing view or sort its records. Each native genre section supplies one carousel with a link to its full listing. |
| A–Z | Choose **Movies → Sort → Name** and use the ascending arrow. The scrollable directory at the left jumps to the corresponding native letter selection. | Jellyfin supplies each sort title and the alphabet index. Genres can have its own index. At 1600 × 515 Jellyfin omits the directory from the DOM. The normal Name sort and pagination remain available. |
| Simplified toolbar | Play All and Shuffle use compact native icon buttons. The selected view, count, filters, sort, display settings and pagination remain operable. | The view selector is the one native control for switching between library views. Its arrow shows that more views are available. |
| Surprise | Use native **Shuffle** to start the shuffled playback queue. | Without filters the fixture queued up to 300 random items from the current library. With Year 2024 selected, it started at the top of the 18 matching titles and Next played a second matching title. A single-item randomizer has no native control for CSS to style, so the button keeps its Shuffle name. [Jellyfin filtered Shuffle behavior](https://github.com/jellyfin/jellyfin-web/issues/8617) |
| Full-width shelf fronts | Compatible native portrait grids and carousels keep clearance for the cases and the alphabetical directory inside the deck. Carousel scrolling can settle on a whole case using proximity snapping. | Jellyfin owns the track contents, navigation and lazy loading. A moving carousel can display a partial case. Mixed shapes retain their native arrangement. |

### Browse like a rental store

- **New Releases** can use the native Release Date sort. **Recently Added**, **Continue Watching**, **Next Up** and **Favorites** are Jellyfin’s own Home sections or library views.
- **By Decade** can use the library’s Year filters. Open a native cast or crew card to find that person’s available work. Native Collections can organize franchises and a curated Director’s Corner.
- A curated **Staff Picks** collection can hold a manually selected ten films above 6.0 with one per chosen genre. A collection operator has to maintain membership. CSS cannot evaluate ratings, randomize a staff selection, or insert data-driven shelves. The local review collection demonstrates packaging and navigation with three movies. Production collections were left alone.
- Upsilon focuses the camera on the native image and reserves about 44% of the desktop composition for the physical case. It avoids format badges based on file resolution. The native style keeps its focus indicators and retains sequential focus alongside visual control order.

### Troubleshooting

- If the theme is missing, confirm the client actually loads Jellyfin Web, the stylesheet is complete, and **Disable server-provided custom CSS** is off when using Branding. A second stylesheet in the personal Custom CSS field can override Branding.
- If a hosted theme loads without room or cover art, check that the `assets/` directory is next to the hosted CSS, that each device can reach it, and that the browser allows the HTTPS requests. A complete paste avoids that dependency.
- To review cinematic art, choose an item with an exposed native backdrop and logo. In Jellyfin Display settings enable the Details banner or library backdrops if desired. Jellyfin decides whether to expose that art in the active layout. The title and metadata remain usable when an image is absent.
- Jellyfin’s layout mode can change focus behavior and card markup. Start with the version and placements tested below when investigating a client-specific issue.

## Compatibility and local review

Native Jellyfin Web **12.1** is the target. The isolated review instance at **http://127.0.0.1:5186/web/index.html#/home** serves the Video Store CSS directly from its Branding configuration. Use the existing synthetic `fixture-viewer` / `fixture-password` login. Compare port **5175** for the enhanced visual reference or port **5176** for the previous Lambda fixture. The isolated server is for review. The stylesheet can be pasted into a compatible existing Jellyfin installation independently of that server.

Android TV and Fire TV use native app screens. A separate TV browser loading Jellyfin Web is a Web client. Jellyfin Desktop and mobile wrappers only receive Custom CSS where they load the compatible Web interface. The actual native player UI, Swiftfin, Roku and other native clients have their own styling. The 12.1 browser results do not certify older Web releases, wrapper builds or physical hardware. [Jellyfin client directory](https://jellyfin.org/clients/) · [Jellyfin Web 12.1](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.1)

The Upsilon browser matrix uses Chrome, Firefox and WebKit on desktop. WebKit also checks ultrawide, phone and Jellyfin’s directional TV layout. The installed Firefox also checks the room at 80%, 90%, 100%, 110% and 125% tab zoom. The device layouts use browser viewports. The fictional review library has 774 films and one series. The episode preview keeps Jellyfin's native landscape placeholder when its artwork is absent.

Playback still uses Jellyfin’s native player. The room, cases and disc stay outside the video route. The isolated movie and episode use the same moving pattern so the browser review can check decoded pixels and confirm the frame is visible. [Upsilon performance and playback results](PERFORMANCE.md#live-upsilon-native-css-and-artwork)

### DVD case, title and cast

Open movie Details and hover the case stage or use Tab to focus a native action. The stage holds the pointer while the decorative case moves. The standard hinge opens to 147° in about 990 ms while the 120 mm disc stays seated. Over the next 510 ms the disc lifts within the 135 × 190 × 14 mm shell. Its optical surface turns once every five seconds. A full closing sequence uses about 470 ms to reseat the disc over its hub and about 920 ms to close the lid. An early exit reverses the motion from its current pose, so a seated disc needs no return delay.

The shell uses an opaque matte polypropylene palette, a segmented hinge, a raised tray rim and molded ribs. The disc has a 15 mm hole and a partly transparent inner ring. The paper insert uses two offset paper edges, rough fiber detail and understated abstract print without movie-specific content. The art on the front is Jellyfin’s Primary image.

- Append `inspection-turn.min.css` to turn the closed case through one revolution in five seconds using hover or native action focus. Releasing the trigger sends it back to its resting heading from its current angle.
- Append `inspection-menu-focus.min.css` to keep pointer opening and use keyboard focus on the native More button for a closed-case turn. The preset waits for the disc and lid to reseat. Activating More opens Jellyfin’s native menu.
- Reduced motion shows the open pose immediately and keeps rotation still. A touch-only client displays the closed case. The Jellyfin cover has no native toggle or durable selected state.

On supported desktop Details the media presentation occupies about 44% of the available content width. The genre links move above the title using the known Jellyfin 12.1 genre slot. Their original keyboard order stays intact. The title, available transparent logo, playback buttons, ratings, runtime, synopsis, credits and technical fields retain their native content and actions. Jellyfin serves the backdrop at the source dimensions it chooses. A localized scrim preserves readability. `--rf-backdrop-width` defaults to 80rem, or 1280 CSS pixels at the default font size. The browser preserves the source aspect ratio. The isolated Orchard Signal backdrop measured 1280 × 720. CSS cannot recover detail absent from that image.

The cast rail uses Jellyfin’s portraits and links at consistent sizes. The fixture’s four fictional actors have portraits, names and character names. Its director and writer have names and roles. The native Archive Reel 0009 response has an empty People array, so Jellyfin leaves that record’s cast section empty. The fixture seeder now assigns original fictional portraits to those crew as well when creating a fresh test catalog. Related titles remain native and use the same clipped physical rail as Movies.

Native Jellyfin’s image-only card supplies the front poster and placeholder, with no exposed edition wrap, interchangeable rear artwork, disc label or booklet asset. CSS cannot read the sibling poster’s computed URL into a new surface or populate a booklet with the movie’s credits. The base CSS sleeve rear and optical disc are generic. An optional private item mapping can supply previously approved art where the native markup exposes a verified identifier. The optional turn follows one predefined path. The enhanced renderer retains approved printed artwork, persistent opening and arbitrary rotation. [Physical renderer decisions](RENDERER.md#live-tau-native-case-materials) · [Private mirror and protected artwork](UPSILON_NATIVE_REVIEW.md)

For maintainers, `scripts/review-native-opening.mjs` captures the disc, hinge, spin, reduced motion, inspection presets, cast and related scrolling. `scripts/review-native-stability.mjs` exercises 20 consecutive openings by default and checks interrupted motion, the stationary hover stage, keyboard focus, and navigation. Both tools use the isolated fictional fixture at port 5186. Set `RETROFIN_XI_FIXTURE_SERVER` to the fixture identity. Set `RETROFIN_PHYSICAL_RECORD=1` to record the browser. `scripts/review-native-interface.mjs` checks focus order, genre shelves, Name sorting, the directory and scoped Search. `scripts/review-native-css.mjs` and `scripts/review-native-playback.mjs` cover native browsing and playback. `scripts/review-native-physical.mjs` records historical v0.3.0 and v0.4.0 behavior. The stylesheet runs independently of these development tools.

In the Omicron baseline, the native carousel check moved through the first, middle and last movie cases using Jellyfin’s scroller. At peak lift the last case front had about 25 CSS pixels of right clearance. Empty and populated Favorites kept their native content, including the mixed movie and series view. Playback and native navigation passed in the isolated fixture. The production build, TypeScript checks, dependency audit and all 111 unit tests passed. The separate standalone Chrome suite had 66 passes, 28 skips and 13 failures, all present on Live Xi. The previously intermittent navbar search assertion passed on this run.
