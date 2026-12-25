# RetroFin for Jellyfin Custom CSS

RetroFin’s primary distribution is a stylesheet for existing Jellyfin Web screens. Video Store uses the existing blue brick, fluorescent ceiling, carpet, signage, metal rails and RetroFin cover artwork. Home Cinema Light uses the daylight room and modern black shelving. Home Cinema Dark uses the sconce-lit theater and walnut shelves. Jellyfin continues to build the catalog and own the viewer session, library permissions, menus and playback.

## Install, configure and remove

1. Choose `video-store.min.css`, `home-cinema-light.min.css` or `home-cinema-dark.min.css` in the v0.2.0 distribution. `retrofin.min.css` is an alias for Video Store.
2. Paste the complete stylesheet into **Settings → Display → Custom CSS** for your Web client. An administrator can also paste it into **Dashboard → Branding → Custom CSS** for the server’s Web users. Save and reload. The pasteable theme embeds its visual assets. [Jellyfin Custom CSS documentation](https://jellyfin.org/docs/general/clients/css-customization/)
3. To use one import line, host a `*.hosted.min.css` file and its neighboring `assets/` folder on a Web origin the client can reach. Put an `@import url("…");` line at the top of the Custom CSS box using your actual stylesheet address. Use HTTPS for a Jellyfin client served over HTTPS. The package does not set a public release host.
4. To switch themes, replace the earlier theme with one complete theme. To remove RetroFin, delete its paste or import and any RetroFin preset lines, then save and reload. Restore an earlier stylesheet if you kept one.

The readable `.css` versions carry the same assets as the minified sheets. The `.hosted.css` versions separate the visual assets for inspection or hosting. `npm run css:build` writes versioned outputs to `dist/retrofin-css/v0.2.0/`. `native-css/` contains the source selectors and palette tokens. The build uses the repository’s room photography, category artwork, textures and logo to produce the optimized shared assets. Case previews use the images Jellyfin already provides.

### Personal adjustments

Append overrides after the selected theme. Append a preset’s CSS contents in a pasteable install. If you host styles, keep all `@import` lines before any CSS declarations, with the theme first and the chosen preset imports after it.

| Variable | Purpose |
| --- | --- |
| `--rf-gutter`, `--rf-case-gap`, `--rf-carousel-width` | Room clearance, case spacing and carousel case width |
| `--rf-case-height`, `--rf-case-edge`, `--rf-case-shoulder`, `--rf-case-radius` | The ratio is height divided by width. The remaining values shape the case and print inset. |
| `--rf-plastic`, `--rf-plastic-light`, `--rf-plastic-edge`, `--rf-plastic-side` | Shell color, highlights, bevel and side wall |
| `--rf-shelf-top`, `--rf-shelf-rim`, `--rf-shelf-front`, `--rf-shelf-depth` | Shelf deck, front rail and thickness |
| `--rf-rise`, `--rf-tilt`, `--rf-roll`, `--rf-depth`, `--rf-motion` | Active lift, yaw, roll, perspective depth and duration |
| `--rf-glare`, `--rf-accent`, `--rf-sign`, `--rf-header` | Sleeve reflection, focused controls, signage and navigation |
| `--rf-category-movies`, `--rf-category-shows`, `--rf-category-collections`, `--rf-category-live` | Set a value to `none` to keep the native image for that library type. The visible and accessible library names remain Jellyfin’s. |

The default material is DVD. `case-blu-ray.min.css`, `case-uhd.min.css`, `case-steelbook.min.css`, `case-clear.min.css` and `case-vhs.min.css` set a visual profile. `case-dvd.min.css` restores the DVD profile. These are presentation choices independent of file resolution or retail edition metadata.

Balanced uses the 200 ms lift. Eco reduces the motion, reflections, shelf detail and shadow while retaining the room and physical shelves. Ultra increases the active lift and depth. Pointer hover is limited to fine input. Keyboard focus has a visible ring, and the browser’s reduced-motion preference suppresses lift and tilt. Resting cases use a painted side wall, so the theme avoids permanent per-card animation or GPU hints.

## Native Web behavior

| Area | What Nu provides | Scope |
| --- | --- | --- |
| Home and library categories | Physical cases, RetroFin category art, native names, original carousel controls and continuous shelves | Custom or unrecognized library types retain the available Jellyfin artwork. Categories come from the viewer’s native permissions. |
| Movies, genre sections and related titles | Mounted portrait rows rest on a metal or timber rail. Native section headings get theme signage. | Homogeneous portrait grids use explicit CSS columns and a repeat aligned to the same row pitch. Jellyfin still chooses the items, pagination and group boundaries. Mixed or nonportrait layouts keep native grid behavior when the row shape is uncertain. |
| Inspection | On hover or focus, the case lifts and yaws so the sleeve, bevel and side wall become visible. | CSS uses the current poster and its own painted edges. It cannot supply rear artwork, manage arbitrary rotation or case opening input, or trigger Disc Launch. |
| Details | Native art, title logos, credits, technical metadata, ratings, synopsis, runtime, related titles and existing controls with a cinematic layout | Image fidelity follows Jellyfin’s exposed source and native Display settings. On small screens the style uses native stacked controls. |
| Search and actions | Native search, sorting, filters, paging, watch/favorite actions and menu hit targets stay available | The theme styles Jellyfin’s controls in their existing places. |
| Discovery and advanced media | Original Jellyfin Home sections can be styled when present | Staff Picks, Director’s Corner, By Decade, dynamic franchise grouping, full Cover/Spine/Showcase, arbitrary rotation, opening, Disc Launch and approved rear or interior art stay in the existing optional RetroFin renderer. |

### Troubleshooting

- If the theme is missing, confirm the client actually loads Jellyfin Web, the stylesheet is complete, and **Disable server-provided custom CSS** is off when using Branding. A second stylesheet in the personal Custom CSS field can override Branding.
- If a hosted theme loads without room or cover art, check that the `assets/` directory is next to the hosted CSS, that each device can reach it, and that the browser allows the HTTPS requests. A complete paste avoids that dependency.
- To review cinematic art, choose an item with an exposed native backdrop and logo. In Jellyfin Display settings enable the Details banner or library backdrops if desired. Jellyfin decides whether to expose that art in the active layout. The title and metadata remain usable when an image is absent.
- Jellyfin’s layout mode can change focus behavior and card markup. Start with the version and placements tested below when investigating a client-specific issue.

## Compatibility and local review

Native Jellyfin Web **12.1** is the target. The isolated review instance at **http://127.0.0.1:5186/web/index.html#/home** serves the Video Store CSS directly from its Branding configuration. Use the existing synthetic `fixture-viewer` / `fixture-password` login. Compare port **5175** for the enhanced visual reference or port **5176** for the previous Lambda fixture. The isolated server is for review. The stylesheet can be pasted into a compatible existing Jellyfin installation independently of that server.

Android TV and Fire TV use native app screens. A separate TV browser loading Jellyfin Web is a Web client. Jellyfin Desktop and mobile wrappers only receive Custom CSS where they load the compatible Web interface. The actual native player UI, Swiftfin, Roku and other native clients have their own styling. The 12.1 browser results do not certify older Web releases, wrapper builds or physical hardware. [Jellyfin client directory](https://jellyfin.org/clients/) · [Jellyfin Web 12.1](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.1)

The review covered native Home, Movies, a fully populated Details page, search and context menus. A temporary progress entry and favorite for the fictional viewer verified both native shelves, including Jellyfin’s progress indicator and touch navigation. The test restored the fixture viewer’s progress and favorite status. The browser matrix used Chrome at 1,600 × 900 and 2,560 × 1,080, Chrome in Jellyfin's TV layout at 1,920 × 1,080, Firefox at 820 × 1,180 and WebKit at 390 × 844. The tablet and phone viewports use browser emulation. A native TV focus target responded to directional input, with the focus outline preserved under reduced motion. The [performance results](PERFORMANCE.md#live-nu-on-native-jellyfin-web) include the matched stock, Lambda and Nu measurements.

For maintainers, `scripts/review-native-css.mjs` captures the isolated fixture and checks the stylesheet received from Jellyfin Branding before testing. It expects the fictional fixture on loopback port 5186. `RETROFIN_NU_VARIANT` selects the matching report label, `RETROFIN_NU_LAYOUTS` selects the viewports, and `RETROFIN_BROWSER` selects `chrome`, `firefox` or `webkit`. Use `RETROFIN_NU_REDUCED_MOTION=1` for the reduced-motion case. The harness never installs a stylesheet itself.

The production build, Cover Engine type check and 111 unit tests passed. The standalone Chrome suite had 65 passes, 28 skips and 14 failures. Live Mu reproduced 13 of those failures in the same standalone suite. Its navbar search scroll assertion failed intermittently on both versions when rerun. The standalone bundles matched apart from the embedded Git revision marker. The isolated native Web review passed independently.
