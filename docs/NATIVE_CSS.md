# Install RetroFin for Jellyfin Web

RetroFin v1.0.0-rc.1 is a native Jellyfin Custom CSS theme. Each complete theme is served as one static stylesheet with decorative assets. Jellyfin continues to provide authorization, library names, titles, covers, dialogs, search, casting and playback.

## Install and remove

1. Copy exactly one of the theme imports below into **Dashboard → Branding → Custom CSS**. For a personal Jellyfin Web override, use **Settings → Display → Custom CSS**.
2. Save and reload Jellyfin Web. Keep the import before other CSS declarations. If using server Branding, leave **Disable server-provided custom CSS** off.
3. To switch themes, replace the import. To uninstall, remove the RetroFin import and any RetroFin presets, save, and reload. Restore the prior custom stylesheet if you saved one. [Jellyfin Custom CSS documentation](https://jellyfin.org/docs/general/clients/css-customization/)

**Video Store**

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@cbccb6b2d840926c0c87aa40621e99fe30ee20c5/distribution/v1.0.0-rc.1/video-store.css");
```

**Home Cinema Light**

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@cbccb6b2d840926c0c87aa40621e99fe30ee20c5/distribution/v1.0.0-rc.1/home-cinema-light.css");
```

**Home Cinema Dark**

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@cbccb6b2d840926c0c87aa40621e99fe30ee20c5/distribution/v1.0.0-rc.1/home-cinema-dark.css");
```

Each import is pinned to an immutable Git commit and uses HTTPS. Clients fetch the stylesheet and its same-host decorative assets. The release ZIP includes `video-store.min.css`, `home-cinema-light.min.css` and `home-cinema-dark.min.css` for offline paste. Paste the entire contents of one file into the Custom CSS field. The ZIP also includes a `static/` folder for other static hosting. Keep the `assets/` folder beside the three static sheets and presets. Fonts fall back to local fonts. External imports and images require the client’s CSP to allow the static HTTPS origin. The three header icon masks are embedded SVGs. For offline use, paste the complete CSS where the client permits embedded data images.

## Choose a case or animation

The default is the 135 × 190 × 14 mm DVD. Under the same versioned static URL, optionally append an import for one material, motion or performance preset. Put all imports before any custom declarations. Removing a preset restores the selected theme default.

| Category | Presets |
| --- | --- |
| Physical materials | `case-dvd.css`, `case-blu-ray.css`, `case-uhd.css`, `case-steelbook.css`, `case-clear.css`, `case-collector.css`, `case-vhs.css` |
| Main inspection choices | `inspection-full.css`, `inspection-classic.css`, `inspection-reduced.css`, `inspection-static.css` |
| Additional inspection choices | `inspection-turn.css`, `inspection-menu-focus.css` |
| Performance | `eco.css`, `balanced.css`, `ultra.css` |
| Cartoon hand effect | `hand-grab.css` |

Blu-ray has a shorter translucent blue crown and shell. UHD uses shorter graphite packaging. SteelBook has harder rolled edges and a brushed seam. Clear uses translucent plastic, collector adds a deeper carton, and VHS uses a tall folded slipcover with a static exterior. Source video resolution does not assign a retail edition.

The default inspection turns for approximately **2.4 seconds**, opens in **0.9 seconds**, and lifts the disc in **0.6 seconds**. Releasing the pointer or focus drops the disc before the lid closes. Continuing the same timeline backwards returns the closed case to its resting angle. Switching between actions in the same Details group preserves the inspection state. Classic skips the turn. Reduced shows the open pose with a still disc, and static keeps the case closed. The OS reduced-motion preference also removes animation. Details hover requires a fine pointer.

The optional cartoon hand uses a 210 ms pointer dwell and a 520 ms gesture. The sprite rides with the native moving case and native clicks continue immediately. The animation is limited to one hovered movie outside selection, playback and administrative views. Touch-only input and reduced motion suppress it. Remove `hand-grab.css` to disable it. To override a loaded preset, set all three variables to `none` after the imports.

~~~css
:root {
  --rf-hand-sprite: none;
  --rf-hand-motion: none;
  --rf-hand-lift: none;
}
~~~

Built-in ImageGen rendered a golden-orange cartoon right hand pinching the invisible right edge of a DVD case from a red varsity sleeve, with dark outlines, flattened cel shading, a cream stripe and ribbed cuff. Only the hand and sleeve appear in the transparent 320 × 158 WebP. [Transparent asset](../native-css/assets/cartoon-hand.webp)

## Personal adjustments

| Property | Use |
| --- | --- |
| `--rf-shelf-inset`, `--rf-case-gap`, `--rf-columns`, `--rf-carousel-width` | Shelf clearance, case spacing and visible count |
| `--rf-case-height`, `--rf-case-thickness`, `--rf-case-edge`, `--rf-lid-fraction` | Case proportions, material return and relative lid depth |
| `--rf-plastic`, `--rf-plastic-edge`, `--rf-plastic-side`, `--rf-case-bevel` | Shell colors and molded highlight |
| `--rf-motion`, `--rf-rise` | Shelf lift duration and height |
| `--rf-caption-size`, `--rf-caption-secondary` | Shelf caption reserve and visibility of the secondary native line |
| `--rf-accent`, `--rf-sign`, `--rf-counter-trim` | Selection accent, room signage and counter trim |

The native category titles and library names keep their capitalization and permissions. To use a native category image in place of RetroFin’s decorative category art, append `:root { --rf-category-movies: none; }`. The same form works for `--rf-category-shows`, `--rf-category-collections` and `--rf-category-live`.

## Native behavior and known limitations

| Request | Native Web 12.1 behavior |
| --- | --- |
| Inline search on the current page | The header control is an anchor to `#/search`. The input mounts in Jellyfin’s Search screen after navigation. CSS cannot cancel that link, retain the old library or its scroll position, or create a new working field. Chi styles the mounted native field near Search on wide screens and below the header on smaller screens. |
| Search, SyncPlay, Cast, Profile order | Chi uses `reading-flow` where supported so the visual and sequential keyboard orders agree. Browsers without it keep Jellyfin’s source order. Native names, native actions and avatars stay available. |
| Selection | Native More → Select activates Jellyfin’s real toolbar and checkboxes. The theme styles the count, controls and checked state and suppresses decorative shelf motion while selecting. |
| Genre and alphabetical browsing | Jellyfin decides the section order, sort records, active filters and paging. Use the native Genres view, sort and A–Z controls. CSS cannot reorder server results or add a usable sorting control. |
| Random movie | Native Shuffle plays a queue. Jellyfin Web has no single-title random action for CSS to restyle. |
| Cover, Spine and Showcase switching | Jellyfin exposes its own library views and display settings. A stylesheet preset can change the presentation. CSS cannot add a persistent native setting or switch views with a generated label. |
| Free rotation and touch persistence | A fixed desktop hover/focus stage drives the predefined path. Jellyfin supplies no drag angle, native touch toggle or persistent open state for the decoration. Coarse pointer layouts retain the closed case. |
| Movie-specific printed disc or booklet | The native poster and logo have their own painted elements. A sibling or pseudo-element cannot read a computed URL from those elements, duplicate their pixels, or extract arbitrary media metadata. An attribute selector can match an exposed string and still cannot turn that string into an authenticated image request. The theme reuses the actual native poster on the front and shows an independent optical disc and an original paper liner inside. |
| Custom discovery | Existing native Recently Added, Continue Watching, Favorites and Collections remain available. Use native Year filters for By Decade, Release Date sort for New Releases, person pages for director browsing and manually curated native collections for Staff Picks and franchises. |
| Actual playback fields | Native runtime, rating, audio, subtitle and video fields describe the active Jellyfin service and source. The local review fixture uses sample video. |

The older 5187 review used an optional artwork layer in development. It could show generic art when the matching viewer session or private CSS load was absent. The 127.0.0.1 and localhost URLs are distinct origins. Chi’s public themes and clean installation use stock Jellyfin plus the static import, so the generic disc and liner are the expected result for Dune and every other movie.

## Compatibility

| Client | Scope |
| --- | --- |
| Jellyfin Web 12.1 in Chrome, Firefox and WebKit | Desktop is the main target. Native catalog, details and playback remain Jellyfin features. |
| Browser mobile, tablet and TV layouts | The room and shelves follow native layouts. Compact and touch-only Details use a simpler resting presentation. Browser TV testing is separate from physical hardware. |
| Jellyfin Desktop, Jellyfin Mobile, webOS and Tizen builds | Jellyfin Web views consume server Custom CSS when their engine and CSP allow it. Packaged Web views and native player surfaces need separate device verification. |
| Android TV and Fire TV, Roku, Swiftfin, Jellyfin Vue and other independent UIs | This stylesheet targets Jellyfin Web selectors. These clients own their interface. |

[Jellyfin client catalog](https://jellyfin.org/clients/) · [Jellyfin’s distinction between Mobile Web and Swiftfin](https://jellyfin.org/posts/2022/12/29/swiftfin/) · [Jellyfin Desktop](https://github.com/jellyfin/jellyfin-desktop) · [WebOS wrapper](https://github.com/jellyfin/jellyfin-webos) · [Tizen client](https://github.com/jellyfin/jellyfin-tizen)

## Local review

The clean installation is at `http://127.0.0.1:5188/web/index.html#/home`. Open **Movies → Orchard Signal** for the fictional case, or **Private metadata · Sample clip → Dune: Part Two** for a native poster, logo and cast with the generic disc and liner. The fixture uses its own local Jellyfin viewer. The larger fictional fixture at port 5186 is for regressions and performance; ports 5175, 5187 and 3210 are earlier development references. [Performance results](PERFORMANCE.md#live-chi-release-candidate)
