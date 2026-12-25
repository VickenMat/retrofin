# RetroFin for native Jellyfin Web

RetroFin provides two delivery modes in the same repository. **Native CSS** uses Jellyfin Web and Jellyfin's Custom CSS setting. **Enhanced RetroFin** adds the physical viewer, discovery and optional approved artwork through the existing integration.

## Install or remove

1. Choose **Video Store** in `video-store.min.css`, **Home Cinema Light** in `home-cinema-light.min.css`, or **Home Cinema Dark** in `home-cinema-dark.min.css`. `retrofin.min.css` is the Video Store default.
2. For a personal install, paste the entire stylesheet in **Settings → Display → Custom CSS**. To apply across Web users, an administrator can use **Dashboard → Branding → Custom CSS**. Save and reload.
3. To self-host, put the versioned file on an HTTPS origin reachable by the browser and place an import at the top of the Custom CSS field.

```css
@import url("https://your-media-host.example/retrofin/v0.1.0/video-store.min.css");
```

Pasting the entire CSS avoids additional requests. The bundles contain no external fonts, images, application scripts, or CDN dependencies. Custom CSS resources load in the client. The host must be reachable from each affected device. To remove the theme, clear the imported line or the pasted RetroFin block, restore any prior styles, and reload. [Jellyfin Custom CSS guidance](https://jellyfin.org/docs/general/clients/css-customization/)

### Appearance and performance tokens

Add overrides after the theme. When using the preset files, paste their contents after the full pasted theme or place their import immediately after the theme import.

| Variables | Purpose |
| --- | --- |
| `--rf-room`, `--rf-ceiling`, `--rf-room-light` | Continuous room palette and backdrop tint |
| `--rf-surface`, `--rf-panel`, `--rf-ink`, `--rf-muted`, `--rf-accent`, `--rf-accent-ink` | Surfaces, typography and controls |
| `--rf-sign`, `--rf-sign-edge`, `--rf-shelf`, `--rf-shelf-edge` | Shelf signs and contact surface |
| `--rf-card-width`, `--rf-case-ratio`, `--rf-card-gap`, `--rf-gutter` | Native full-library case layout and spacing |
| `--rf-case-radius`, `--rf-frame`, `--rf-plastic`, `--rf-plastic-light` | Front shell proportions and color |
| `--rf-rise`, `--rf-tilt`, `--rf-duration`, `--rf-glare`, `--rf-contact` | Hover transform, timing, shallow reflection and contact shadow |

**Balanced** is the default. **Eco** turns off the cover movement, simulated glare and contact shadow. **Ultra** uses a slightly higher lift and deeper contact shadow. Motion runs on hover only for fine pointer devices with normal motion preferences. Reduced motion and focus outlines remain available in every preset.

## Compatibility matrix

| Feature | Native Jellyfin CSS | Enhanced JavaScript | Optional Cover Engine |
| --- | --- | --- | --- |
| Themes, continuous room, compact header, shelf signs, responsive covers, highlights and focus | Styles existing native components | Existing standalone theme and viewer controls | — |
| Movies, Shows, Collections, Favorites, Live TV, settings, and related shelves | Styles DOM provided by Jellyfin as the user navigates. Jellyfin builds the shelves, controls permission and owns the actions. | Adds the local browsing model, preferences and explicit page sizes | — |
| Search, context menus, cast, detail logos, trailer and playback controls | Styles Jellyfin surfaces when present. The native search route keeps its own behavior. | Navbar overlay, retained position, searchable authorized catalog and safe handoff | — |
| Primary-genre previews, Jump to genre, View all, true catalog paging | Jellyfin's native genres, tabs, paging and control actions remain | Provides five-row previews, jump and independent paged browsing | — |
| Staff Picks, Director’s Corner, By Decade, Franchise Shelves | Native playlists, collections and nearby categories can be styled when already present | Queries or derives configured discovery data from the authorized viewer | — |
| Recently Added, New Releases, Continue Watching and Favorites | Native rows where provided. CSS cannot choose dates or recalculate resume progress. | Separate date-created/premiere choices and configurable rows | — |
| Shelf DVD effect | Renders the front, visible plastic rim and faux thickness from one existing poster | User-selectable packaging profiles, Spine and Showcase and six-face inspection | Approved front and spine textures by item and edition |
| Rear, hinge, latch, insert, full rotation and Disc Launch | CSS cannot obtain missing artwork or create the viewer, input state and playback handoff | One selected case with connected faces, hinge, controls and animation | Signed approved back, disc and paper surfaces where available |
| Authentication, library permissions, native playback and writes | All stay with the installed Jellyfin client | Read-only gateway with scoped caching and native handoff | Separately signed artwork delivery |
| Persisted index, poster preparation and cache budgets | Jellyfin’s native requests, decoding and caching stay in charge | Private persistent index and thumbnail cache with explicit resumable jobs | Owns approved packaging derivatives |

### Client coverage

| Platform | Result |
| --- | --- |
| Jellyfin Web 12.1 in desktop Chrome, Firefox and WebKit | Official 12.1 package rendered in a loopback fixture. Browser engine and viewport coverage are reported separately in the performance document. |
| Mobile browsers | Responsive Jellyfin Web with touch-friendly native actions. Phone viewport tests are browser emulation. |
| Jellyfin Desktop / Media Player | Inspect the exact desktop client version before rollout. Custom CSS can only apply to a Web interface bundled or loaded by the client, and the desktop player itself was outside the test. [Jellyfin Desktop](https://github.com/jellyfin/jellyfin-desktop) |
| Jellyfin for Android mobile | The documented Web wrapper is eligible for the Web theme. Native player overlays and physical devices remain unverified. [Jellyfin for Android](https://github.com/jellyfin/jellyfin-android) |
| Jellyfin for iOS/iPadOS | The Expo Web wrapper is eligible on its Web surfaces. Native screens and physical devices remain unverified. [Jellyfin for iOS](https://github.com/jellyfin/jellyfin-ios) |
| Android TV and Fire TV official app | Native Android TV client UI requires a platform-specific implementation. A TV browser showing Jellyfin Web is a separate case. [Jellyfin for Android TV](https://github.com/jellyfin/jellyfin-androidtv) |
| Swiftfin on iOS and Apple TV | Native Swift client UI requires a platform-specific implementation. [Swiftfin](https://github.com/jellyfin/Swiftfin) |
| Other TV packages, Roku, Kodi and third-party clients | Applicability requires that the specific client actually load compatible Jellyfin Web and the Custom CSS setting. Physical devices were not tested. [Official client directory](https://jellyfin.org/clients/) |

## Review and reproducibility

The selectors were traced to the official `v12.1` component sources. Jellyfin's shell uses `.skinHeader` and Material UI app bars. Home and library views retain `.homeSectionsContainer`, `.itemsContainer`, the native scroller and card classes. Details retain native image containers, `.detailLogo`, and controls. Branding CSS is loaded using Jellyfin's own `CustomCss` component. Layout hooks can change in a later Web release. [Official Web 12.1 release](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.1) · [CustomCss component](https://github.com/jellyfin/jellyfin-web/blob/v12.1/src/components/CustomCss.tsx)

Open **http://127.0.0.1:5176/** for the test instance. Use the synthetic login `fixture-viewer` / `fixture-password`. Alternative theme paths are `/native/home-cinema-light/web/index.html` and `/native/home-cinema-dark/web/index.html`. Use `/native/baseline/web/index.html` for unmodified Jellyfin Web. The CSS is selected by the fixture Branding response. The fixture uses generated catalog rows and RetroFin's fictional artwork.

`npm run css:build` builds versioned readable and minified files under `dist/retrofin-css/v0.1.0`. For a local reproduction, extract the official 12.1 package out of tree and set `RETROFIN_JELLYFIN_WEB` to its bundled Web directory before running `npm run css:preview`. The fixture binds to loopback. It serves the upstream Web app and synthetic API responses. Its synthetic credentials have no meaning outside this fixture. The distributable stylesheets work independently of this test launcher. [Official Jellyfin downloads](https://jellyfin.org/downloads/)

## Enhanced architecture

The CSS installation adds no JavaScript. Dynamic work stays in the enhanced frontend and the existing same-origin gateway, where a session can validate access and cancel stale work. The signed CE-19 contract sends one bounded batch of currently needed front/spine manifests and requests detailed textures on selection. Movie browsing and ordinary Jellyfin images continue independently of the bridge. The CE-20 frontend contract preserves those v1 routes and adds optional case packaging, numbered discs and print geometry. Lambda still uses the legacy first approved disc and connector-owned package choices. The local CE-20 contract at `ef64a3c` was reviewed without merging. The live review of approved artwork used the existing CE-19 bridge. [CE-20 frontend integration](https://github.com/VickenMat/retrofin/blob/ef64a3c/docs/cover-engine/CE-20-INTEGRATION.md)

The next native milestone is device validation in the actual Web wrappers and tuning the measured browser tail. A future native enhancement would require an explicitly installed, versioned adapter with its own consent and lifecycle, documented DOM hooks, protected same-origin calls and one selected viewer. The Custom CSS file cannot bootstrap or maintain that state.
