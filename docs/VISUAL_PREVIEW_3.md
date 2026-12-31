# Video Store Preview 3

This correction restores the RC4 and Preview 1 room and Details presentation around the lightweight Preview 2 cases. Production review used Jellyfin Web 12.1 in an isolated non-admin browser profile. All settings writes were blocked at the server boundary. The personal Display editor saved to the trial browser, and production Branding hashes matched before and after.

## Install

In your usual Jellyfin Web browser, open **Settings → Display → Custom CSS code**. Back up the existing text and remember the state of **Disable server-provided custom CSS code**. Replace the entire field with one configuration. Enable **Disable server-provided custom CSS code** for the trial, save, and reload. Keep **Backdrops** enabled in Display to let Jellyfin supply its native cinematic background.

| Configuration | Installation |
| --- | --- |
| Public universal theme | Paste the pinned import below, or paste the entire `video-store.offline.css` from the same distribution. Jellyfin supplies the front and cinematic artwork. The renderer uses generic printed packaging on the other surfaces. |
| Private three-title configuration | Paste the entire individually delivered `install-restored-personal.offline.css` or `install-restored-personal.hosted.css`. Both include the complete environment, Details renderer and private mappings. The offline file embeds all theme assets. |
| Generic fallback | The public assets also supply the non-front surfaces for other titles after a private pack is installed. A private mapping matches the native item identifier in that title's actual Details poster. Personal CSS is local to the browser profile. |

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d85efbedbed8f2378ca68bca801b4fda3b159e33/distribution/visual-preview-3/video-store.css");
```

To roll back, restore your saved personal CSS and the original checkbox setting. To apply RC4 in the personal field, replace Preview 3 and the artwork overlay with this single import, save, and reload.

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/video-store.css");
```

## Regression causes

| Regression | Verified cause and correction |
| --- | --- |
| Blue brick, ceiling, fluorescent lights, floor, and room spacing | Preview 2's lean build omitted `room.css`. The brick and ceiling assets were distributed and their variables were declared. The rules painting the shared background and the ceiling and floor pseudo-elements had been omitted. Preview 3 binds those rules to the active native browsing route. |
| RetroFin logo and toolbar | Preview 2 omitted `interface.css`. Its light toolbar replacement did not apply the existing logo asset, menu styling, or controls. Preview 3 restores those rules on the native toolbar and menu nodes. |
| Shelf decks, section typography, and layout | Preview 2 omitted `shelves.css`, apart from a simplified heading color and weight. Preview 3 restores decks, captions, column spacing, headings, and the directory clearance. The lean case face, depth, shadow, and lift remain independent of the shelf deck. |
| Cinematic background and overlay | Jellyfin supplied the image on `.backdropContainer .displayingBackdropImage`. Preview 2 drew a solid Details page above it and only looked for an image on the separate `.itemBackdrop` node. Preview 3 restores the transparent Details surface and the shared backdrop's position and scrim when Jellyfin exposes a backdrop. The inline native backdrop still has its own fallback styling. |
| Genre, title logo, action buttons, metadata, synopsis, cast, and recommendations | Preview 2 replaced `details.css` with a partial layout. Preview 3 restores the complete module, keeps the native genre links and action buttons, and uses the existing ready-image state to swap the real logo into the title slot. Audio and subtitle selectors remain native. |
| Generic rear, disc, and booklet | The universal hosted import contains generic static fallback art. Each complete personal file adds the private mapping after the public CSS. The native browser trial checks the actual rendered background image on each pseudo-element after saving and reloading the exact stylesheet. |

The same missing selectors appeared in both Preview 2 distributions. Their build composition was the cause of the room and Details regressions. In the corrected build, hosted URLs resolve to the same approved assets embedded in the offline file. All 24 served files were checked against the distribution manifest.

## Matched production Movies scroll

All arms used the same 1600 × 900 viewport, 500 px motion and native art from the same non-admin account. The cached comparison used eight alternating blocks per arm. Each completed uncached block delivered 16 new images and about 351 kB. RC4, Preview 1, and Preview 3 include the full environment. Stock and Preview 2 are diagnostic controls with different visual scope.

| Arm | Cached p95 | Cached style work, median | Uncached p95 | Uncached style work | Uncached intervals over 25 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Stock | 16.7 ms | 3.8 ms | 16.7 ms | 5.0 ms | 0 |
| RC4 | 16.8 ms | 23.0 ms | 33.3 ms | 119.6 ms | 7 |
| Preview 1 | 16.8 ms | 22.7 ms | 33.3 ms | 139.1 ms | 7 |
| Preview 2 | 33.3 ms | 5.2 ms | 16.8 ms | 60.1 ms | 3 |
| **Preview 3** | **16.8 ms** | **19.8 ms** | **16.8 ms** | **113.7 ms** | **4** |

Preview 2 previously measured 16.8 ms cached. Its 33.3 ms cached sample here shows why the report includes the measured distribution and late frames. Preview 3 had five late cached intervals across eight blocks, compared with eight for each complete visual reference and zero for stock. Poster latency varied by arm. These measurements characterize frame timing in bounded samples and do not establish equal rendering cost or sustained behavior. Preview 3 still does more style work than Preview 2.

| Cumulative restoration | Cached p95 | Cached style work, median | Network-free placeholder style work | Peak elements restyled in replay |
| --- | ---: | ---: | ---: | ---: |
| Preview 2 reference | 33.3 ms | 5.2 ms | 0.57 ms | 16 |
| Add room and lighting | 16.8 ms | 5.6 ms | 0.64 ms | 16 |
| Add counter, logo, and interface | 33.4 ms | 7.8 ms | 0.68 ms | 16 |
| Add shelves, signage, and spacing | 16.7 ms | 14.4 ms | 0.73 ms | 16 |
| Add cinematic Details | 16.8 ms | 19.8 ms | 0.69 ms | 16 |

The network-free replay inserted or removed the same 16 BlurHash canvas nodes in a 100-card fixture. RC4 and Preview 1 peaked at 1,932 and 1,929 elements. A candidate that restored the old alphabet-directory `:has()` guard retested up to 1,320 elements. Reserving the same clearance on the native library container removed that broad invalidation without removing any room or shelf styling.

## Required visual gate

Staging Preview 3 runs `npm run css:verify-visual` through the staging script. The gate loads the actual distributions through a deterministic local browser fixture. It compares the hosted RC4 reference with the hosted and offline corrected themes. It requires the brick backdrop, ceiling, logo, signage, shelf deck and columns, movie and television Details, native backdrop and logo, genre heading, Play and Trailer, track selectors, synopsis, cast captions and related rail. It exercises the 11-second motion, private pseudo-element mappings, disc lift and spin, reseating, restored rotation, reduced motion and the optional two-layer grip. The offline arm must make zero requests for theme files. The gate also compares alphabetical directory clearance at an 800 px viewport against RC4. Fixture images are public theme assets. Production comparisons and the exact three-title private mappings stay in the ignored local evidence directory.

The native production trial saved and reloaded both exact personal files in the Display editor and confirmed all four private surfaces on each of the three items. The hosted arm also loaded the room, logo and tray assets from the pinned CDN. The season used generic packaging and completed the same 11-second inspection. All 112 unit tests and the TypeScript and production builds passed. Chrome, Firefox, and WebKit played the fictional native fixture.
