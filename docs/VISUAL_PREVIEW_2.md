# Video Store Preview 2 and private packaging

The current visual correction restores the complete room and cinematic Details around the lean cases. [Video Store Preview 3](VISUAL_PREVIEW_3.md)

## Install in Jellyfin Web

Open your usual Jellyfin Web address and go to **Settings → Display → Custom CSS code**. Save a copy of your current personal CSS and the state of **Disable server-provided custom CSS code**. Use one of these options, save, and reload the same browser profile.

- **Public preview.** Paste the pinned import below. Leave it at the top of the field. If another server theme is active, enable **Disable server-provided custom CSS code** in this browser profile.
- **Three-title private trial.** Replace the entire field with the locally delivered `install-preview-2-personal.offline.css` or `install-preview-2-personal.hosted.css`. The offline file includes both the theme and the private images. The hosted file starts with the pinned import and includes the same private mappings beneath it. Both use Jellyfin directly for the native front cover.
- **Inspect.** In desktop Jellyfin Web, open Details for one of the mapped items. The closed case turns around the upright Y axis every 11 seconds. Hover the case stage or keyboard-focus the existing Details actions to align and open it. Leaving the stage closes the case and resumes the turn. Browser reduced-motion preferences take precedence. The optional Performance preset suspends idle rotation and disc spin.

[Jellyfin CSS customization](https://jellyfin.org/docs/general/clients/css-customization/)

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@d3ec76af6b4a063dd807f410be742538f6326478/distribution/visual-preview-2/video-store.css");
```

### Roll back to RC4

Paste your saved personal CSS and restore the original setting for server-provided CSS. To apply RC4 as the sole personal theme, replace the entire Preview 2 CSS, including the private overlay, with the line below. Save and reload. To fall back to the server-managed theme instead, clear personal CSS and allow server-provided CSS.

```css
@import url("https://cdn.jsdelivr.net/gh/VickenMat/retrofin@dd6cc14fa99347a0062b98e262ed94c7bea12f3d/distribution/v1.0.0-rc.4/video-store.css");
```

## Why the hosted preview showed generic surfaces

The public import has only public fallback art. The earlier private ZIP held an additional CSS file containing three item mappings and nine embedded images. The matching rules never loaded from the hosted preview. The private proof now embeds 12 images, adding printed spines. Jellyfin's personal CSS field uses browser-local storage, so it needs to be installed separately in each browser profile that should display it. [Web client settings implementation](https://github.com/jellyfin/jellyfin-web/blob/master/src/scripts/settings/userSettings.js)

The proof uses authorized native Backdrop and Thumb artwork, artwork logos and available metadata. The layouts are generated for viewing. The series record provides two cast credits and lacks a creator credit and library-level stream specifications, so those fields are omitted. Each item exposed one Backdrop and one Thumb. The flat files and close-ups show both available art roles, with no added promotional stills or invented retail identifiers.

## Scaling beyond three titles

| Area | Universal native CSS | Optional offline generation |
| --- | --- | --- |
| Artwork and metadata | Style the native poster, logo, backdrop and text on their existing elements. Use a static generic fallback for new physical surfaces. | An authorized offline read can use supplied local artwork or the Jellyfin item's image roles and permitted metadata to compose a complete sleeve, spine, disc and booklet. Omit missing fields and report their coverage. |
| Item matching | Native layout and type markers support shared CSS rules. CSS does not query a library or move an arbitrary native image URL onto a pseudo-element. | Match the actual hero's native item ID in the local Primary image marker, which was verified on the review client. Test the selector after Web upgrades or artwork changes. ID stability is scoped to the same library and server. |
| Storage and time | The theme has one lightweight shelf and a Details-only renderer, with the same theme asset cost as the library grows. | The three authored titles use 516 kB of compressed images and a 689 kB embedded overlay. At the observed mean, 1,000 titles would need about 172 MB of static images or 230 MB of embedded CSS. The three authorized reads and builds took 0.9–1.3 seconds per title. That projects to roughly 15–22 minutes serially for 1,000 at the same rate. Larger runs need their own measurements and limits. |
| Browser cost | The shelf leaves native artwork requests, placeholder replacement, recycling and image decoding in place. Only the selected desktop hero uses automatic inspection. | The browser parses every embedded declaration. The four proof textures total up to 5.88 MB per title as uncompressed RGBA pixels. Actual resident decoded artwork depends on which surfaces the browser paints and retains. A typical 5 MiB localStorage limit makes one embedded paste suitable for curated packs. |
| Updates | Newly added titles immediately get native front art and the fallback physical surfaces. | Refresh only changed items by native ID, artwork tags and a digest of used metadata. Generate new rows offline and let the theme fall back until they are installed. |
| Privacy | The public CSS uses public assets. Existing Jellyfin access controls govern library artwork. | Keep private assets, maps and recordings local. Embedding them removes the URL dependency and stores a usable artwork copy in the browser profile. Review redistribution rights before sharing. |

The production test used an isolated browser, a non-admin viewer and the native personal Display editor. Unrelated server writes were blocked. Stock Jellyfin still supplies the player and library controls. No bulk artwork generation was run. [MDN storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

## Shelf performance and verification

Preview 2 keeps the border, side depth, static contact shadow and active-card lift from the minimal shelf. The full physical renderer is confined to the Details hero. The Details grid clears Jellyfin's native raised-poster offset, which otherwise clipped the case above the header. The category art and hand effect are optional.

| Production Movies sample | Stock Jellyfin | Preview 2 |
| --- | ---: | ---: |
| Cached scroll p95, nine 500 px blocks per arm | 16.7 ms | 16.8 ms |
| Cached median style work per block | 2.6 ms | 3.6 ms |
| Cached frame intervals over 25 ms, across nine blocks | 0 | 11 |
| Uncached scroll p95, one completed 500 px block per arm | 16.7 ms | 16.8 ms |
| Uncached style work | 5.6 ms | 11.2 ms |
| Uncached frame intervals over 25 ms | 0 | 4 |
| Completed uncached native images | 16 | 16 |

The cached blocks made no new artwork requests. The uncached runs each transferred about 351 kB. Median poster time to first byte was 209 ms stock and 123 ms for Preview 2, which limits claims about end-to-end network performance. The first uncached Preview 2 and RC4 arms finished only eight artwork requests within the sample window and were excluded from the uncached comparison. RC4 and Preview 1 measured 16.8 ms cached p95, with about 18.6 and 18.1 ms median style work per block.

The 100-card network-free replay inserted and removed the same 16 native placeholder canvases. Preview 2 and stock both peaked at 16 elements in a style update, with about 0.6 ms cumulative style work in their sample. RC4 peaked at 1,931 elements and 74.2 ms. The production browse p95 stayed within 0.1 ms of stock in both measured conditions. The excess late frames leave a reason to keep it a visual preview. These short runs do not establish sustained memory behavior.

Chrome parsed the 689 kB three-title overlay in 2.3–2.6 ms in a network-free test of ten warm parses. That measures CSS parsing alone. The gallery checks separately decoded all 30 still images, including 18 native close-ups, and confirmed that the 74-second production recording was seekable. The four mapped textures painted correctly on all three native Details pages throughout the upright turn, opening, lifting, spinning, reseating and closing. Production Branding matched before and after the trial.

All 112 unit tests passed, along with the TypeScript and production builds. Chrome, Firefox and WebKit played the fictional native fixture with the preview stylesheet. All three exercised the final rotation, opening, keyboard focus, closing, reduced motion and inactive route checks on the representative native DOM. All 24 CDN files matched the pinned checksum manifest. The original RC4 distribution stayed reproducible. The artwork pack and native evidence are excluded from Git.
