# RetroFin for Jellyfin Custom CSS

RetroFin’s primary distribution is a stylesheet for existing Jellyfin Web screens. Video Store uses the existing blue brick, fluorescent ceiling, carpet, signage, metal rails and RetroFin cover artwork. Home Cinema Light uses the daylight room and modern black shelving. Home Cinema Dark uses the sconce-lit theater and walnut shelves. Jellyfin continues to build the catalog and own the viewer session, library permissions, menus and playback.

## Install, configure and remove

1. Choose `video-store.min.css`, `home-cinema-light.min.css` or `home-cinema-dark.min.css` in the v0.4.1 distribution. `retrofin.min.css` is an alias for Video Store.
2. Paste the complete stylesheet into **Settings → Display → Custom CSS** for your Web client. An administrator can also paste it into **Dashboard → Branding → Custom CSS** for the server’s Web users. Save and reload. The pasteable theme embeds its visual assets. [Jellyfin Custom CSS documentation](https://jellyfin.org/docs/general/clients/css-customization/)
3. To use one import line, host a `*.hosted.min.css` file and its neighboring `assets/` folder on a Web origin the client can reach. Put an `@import url("…");` line at the top of the Custom CSS box using your actual stylesheet address. Use HTTPS for a Jellyfin client served over HTTPS. The package does not set a public release host.
4. To switch themes, replace the earlier theme with one complete theme. To remove RetroFin, delete its paste or import and any RetroFin preset lines, then save and reload. Restore an earlier stylesheet if you kept one.

The readable `.css` versions carry the same assets as the minified sheets. The `.hosted.css` versions separate the visual assets for inspection or hosting. `npm run css:build` writes versioned outputs to `dist/retrofin-css/v0.4.1/`. `native-css/` contains the source selectors and palette tokens. The build uses the repository’s room photography, category artwork, textures and logo to produce the optimized shared assets. Case previews use the images Jellyfin already provides.

### Personal adjustments

Append overrides after the selected theme. Append a preset’s CSS contents in a pasteable install. If you host styles, keep all `@import` lines before any CSS declarations, with the theme first and the chosen preset imports after it.

| Variable | Purpose |
| --- | --- |
| `--rf-gutter`, `--rf-case-gap`, `--rf-carousel-width` | Room clearance, case spacing and carousel case width |
| `--rf-ceiling-height`, `--rf-wall-size`, `--rf-floor-height` | Independent ceiling, repeating wall and floor dimensions |
| `--rf-caption-size`, `--rf-caption-font`, `--rf-caption-secondary` | Fixed shelf caption reserve, text size and secondary line visibility. The first line keeps the native title. |
| `--rf-case-height`, `--rf-case-thickness`, `--rf-case-edge` | Face height and molded depth as fractions of face width, plus the painted edge at rest. DVD is based on 135 × 190 × 14 mm. |
| `--rf-case-frame`, `--rf-case-shoulder`, `--rf-case-radius`, `--rf-case-bevel` | Artwork inset, upper shoulder, rounded molding and bevel lighting |
| `--rf-disc-scale`, `--rf-disc-duration` | Disc diameter relative to face width and reveal time. The default diameter is 120 mm on a 135 mm DVD face. |
| `--rf-plastic`, `--rf-plastic-light`, `--rf-plastic-edge`, `--rf-plastic-side` | Shell color, highlights, bevel and side wall |
| `--rf-shelf-top`, `--rf-shelf-rim`, `--rf-shelf-front`, `--rf-shelf-depth` | Shelf deck, front rail and thickness |
| `--rf-rise`, `--rf-tilt`, `--rf-roll`, `--rf-depth`, `--rf-motion` | Active lift, yaw, roll, perspective depth and duration |
| `--rf-glare`, `--rf-accent`, `--rf-sign`, `--rf-header` | Sleeve reflection, focused controls, signage and navigation |
| `--rf-category-movies`, `--rf-category-shows`, `--rf-category-collections`, `--rf-category-live` | Set a value to `none` to keep the native image for that library type. The visible and accessible library names remain Jellyfin’s. |

To compact captions, append `:root { --rf-caption-size: 2.25rem; --rf-caption-secondary: none; }`. This removes the secondary movie line such as the year while keeping the visible title and the native playback controls. Category artwork keeps its visible native library name so a custom name remains recognizable.

The default material is a molded DVD. `case-blu-ray.min.css` uses a shorter translucent-blue body and a molded shoulder. `case-uhd.min.css` uses a similarly short graphite body and subdued sleeve. `case-steelbook.min.css` uses a thinner die-folded body with brushed edges, `case-clear.min.css` uses clear-shell highlights, and `case-collector.min.css` uses a deep, squared carton. `case-vhs.min.css` supplies a taller alternate profile. `case-dvd.min.css` restores the DVD profile. These are presentation choices independent of file resolution or retail edition metadata.

Balanced uses the 200 ms lift. Eco reduces the motion, reflections, shelf detail and shadow while retaining the room and physical shelves. Ultra increases the active lift and depth. Pointer hover is limited to fine input. Keyboard focus has a visible ring, and the browser’s reduced-motion preference suppresses lift and tilt. Resting shelf cases use a painted side and lid lip. On hover or focus, the right and top planes rotate with the face. Only the selected Details case stays in perspective.

## Native Web behavior

| Area | What Omicron provides | Scope |
| --- | --- | --- |
| Home and library categories | Physical cases, RetroFin category art, native names, original carousel controls and continuous shelves | Custom or unrecognized library types retain the available Jellyfin artwork. Categories come from the viewer’s native permissions. |
| Movies, genre sections and related titles | Mounted portrait rows rest on a metal or timber rail. Native section headings get theme signage. | Homogeneous portrait grids use explicit CSS columns and a repeat aligned to the same row pitch. Jellyfin still chooses the items, pagination and group boundaries. Mixed or nonportrait layouts keep native grid behavior when the row shape is uncertain. |
| Inspection | Shelf hover or focus lifts the case. In supported Details, the selected lid opens around its spine, exposing the molded tray, hub and paper insert. The reflective disc lifts and spins. | Native Details uses the current poster and CSS materials. Title-specific disc art, authentic rear artwork and free rotation are available in the enhanced renderer. |
| TV, collections and music | Series and collections use a deeper box, season packaging uses a shallower case, and square album covers use jewel cases. Next Up and episode previews retain landscape art. | The theme uses native card shape and type attributes. People, Live TV cards and unclassified shapes use their native layout and images. |
| Playback | Jellyfin renders the video, controls and menus using its native player styles. | Playback uses a different route despite sharing Jellyfin’s `libraryPage` class. The room and case selectors are limited to recognized browse or Details components. |
| Details | Native art, title logos, credits, technical metadata, ratings, synopsis, runtime, related titles and existing controls with a cinematic layout | Image fidelity follows the source Jellyfin exposes. Supported desktop Details reserves a media column for the whole swing. Reduced motion shows an instant open pose on activation. Touch without a visible keyboard focus state and other native layouts keep their resting presentation. |
| Search and actions | Native search, sorting, filters, paging, watch/favorite actions and menu hit targets stay available | The theme styles Jellyfin’s controls in their existing places. |
| Discovery and advanced media | Original Jellyfin Home sections can be styled when present | Staff Picks, Director’s Corner, By Decade, dynamic franchise grouping, full Cover/Spine/Showcase, arbitrary rotation, Disc Launch and approved rear or interior art stay in the existing optional RetroFin renderer. |

### Troubleshooting

- If the theme is missing, confirm the client actually loads Jellyfin Web, the stylesheet is complete, and **Disable server-provided custom CSS** is off when using Branding. A second stylesheet in the personal Custom CSS field can override Branding.
- If a hosted theme loads without room or cover art, check that the `assets/` directory is next to the hosted CSS, that each device can reach it, and that the browser allows the HTTPS requests. A complete paste avoids that dependency.
- To review cinematic art, choose an item with an exposed native backdrop and logo. In Jellyfin Display settings enable the Details banner or library backdrops if desired. Jellyfin decides whether to expose that art in the active layout. The title and metadata remain usable when an image is absent.
- Jellyfin’s layout mode can change focus behavior and card markup. Start with the version and placements tested below when investigating a client-specific issue.

## Compatibility and local review

Native Jellyfin Web **12.1** is the target. The isolated review instance at **http://127.0.0.1:5186/web/index.html#/home** serves the Video Store CSS directly from its Branding configuration. Use the existing synthetic `fixture-viewer` / `fixture-password` login. Compare port **5175** for the enhanced visual reference or port **5176** for the previous Lambda fixture. The isolated server is for review. The stylesheet can be pasted into a compatible existing Jellyfin installation independently of that server.

Android TV and Fire TV use native app screens. A separate TV browser loading Jellyfin Web is a Web client. Jellyfin Desktop and mobile wrappers only receive Custom CSS where they load the compatible Web interface. The actual native player UI, Swiftfin, Roku and other native clients have their own styling. The 12.1 browser results do not certify older Web releases, wrapper builds or physical hardware. [Jellyfin client directory](https://jellyfin.org/clients/) · [Jellyfin Web 12.1](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.1)

The browser matrix uses Chrome desktop and ultrawide, Jellyfin's TV layout, Firefox tablet and WebKit phone. The installed Firefox also checks the room at 80%, 90%, 100%, 110% and 125% tab zoom. The device layouts use browser viewports. The fictional review library has 774 films and one series. The episode preview keeps Jellyfin's native landscape placeholder when its artwork is absent.

Playback still uses Jellyfin’s native player. The room, cases and disc stay outside the video route. The isolated movie and episode use the same moving pattern so the browser review can check decoded pixels and confirm the frame is visible. [Omicron performance and playback results](PERFORMANCE.md#live-omicron-native-cases)

### DVD opening and inspection

Open a movie’s Details page. Hover over the case or use Tab to focus a native Details action. The closed case opens around its left hinge to 147° over 990 ms. After 540 ms the disc starts lifting out of its recess in the tray. The lift takes 650 ms by default and the foil completes a revolution every five seconds. Move the pointer out of the case area or Tab beyond the action row to reseat the disc and close the lid. Closing starts after 170 ms and takes 760 ms. Play, Resume, and the other Jellyfin actions retain their normal behavior while the case moves.

The disc’s center is a transparent mask, with the stationary tray hub visible while it is seated. The inside of the lid shows a decorative paper insert held under clips. For a single predefined five-second turn of the **closed** case, append `inspection-turn.min.css` after the theme. This optional preset uses the same inputs and shows the molded spine and plain rear sleeve. Remove the preset to restore opening and disc motion. Reduced motion removes the spin and transitions, and the optional turn remains at rest.

Jellyfin 12.1 builds the Details cover from an image-only card. The hero carries neither an item type attribute nor a focusable case control. RetroFin uses a portrait shape, an available Play action and the absence of the native folder Shuffle action as its gate. Landscape episodes and folders retain their native Details presentation. Touch cannot latch an open state, because the hero has no button, expanded state or other durable selection hook. CSS reuses the native image, padder and pseudo-elements. The page does not expose an edition wrap, printed disc texture or booklet artwork to those elements. The enhanced viewer supplies those surfaces, independent rotation controls and persistent inspection state. [Physical renderer decisions](RENDERER.md#live-omicron-native-details-and-shelf-cases)

For maintainers, `scripts/review-native-opening.mjs` exercises the hinge, spinner, reduced motion, native keyboard focus and optional turn on the isolated fictional fixture at port 5186. Set `RETROFIN_XI_FIXTURE_SERVER` to the fixture identity. Set `RETROFIN_PHYSICAL_RECORD=1` to record the browser. `scripts/review-native-css.mjs` and `scripts/review-native-playback.mjs` cover native browsing and playback. `scripts/review-native-physical.mjs` records historical v0.3.0 and v0.4.0 behavior. The stylesheet runs independently of these development tools.

The native carousel check moved through the first, middle and last movie cases using Jellyfin’s scroller. At peak lift the last case front had about 25 CSS pixels of right clearance. Empty and populated Favorites kept their native content, including the mixed movie and series view. Playback and native navigation passed in the isolated fixture. The production build, TypeScript checks, dependency audit and all 111 unit tests passed. The separate standalone Chrome suite had 66 passes, 28 skips and 13 failures, all present on Live Xi. The previously intermittent navbar search assertion passed on this run.
