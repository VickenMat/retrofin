# Offline physical-media asset toolkit

RetroFin's public product is a standalone stylesheet for Jellyfin Custom CSS. Project A can copy the textures here into its own CSS build or paste a self-contained CSS fragment. The Cover Engine process is optional for local asset preparation and retains its existing administration and artwork history. This toolkit makes no network requests.

## Shareable assets

Open the [material preview](../../assets/physical-media/preview.html) or use the [material manifest](../../assets/physical-media/materials.json) for filenames, dimensions, byte counts and tokens. The [pasteable fragment](../../assets/physical-media/materials.css) embeds compact WebP images and simple SVG for the blank paper and lighting. Copy only the tokens the theme uses when every byte counts. No external fonts or runtime scripts are required.

| Assets | Use in CSS |
| --- | --- |
| DVD, Blu-ray and UHD plastic | Repeat the 96 px tiles over case faces. Preserve each material's base gradient and change the tint on the opaque layer. |
| Brushed steel, VHS and collector board | Apply one finish to a case or shell. Draw edges and clean specular effects with ordinary borders and gradients. |
| Oak shelf | Tile at native size and add a shallow tonal gradient or a cast contact shadow. |
| Molded tray and hinge channel | Use the tray at the native case ratio and scale the narrow hinge to the gap. The transparent outer corners blend with the shell below. |
| Optical disc | Use as the generic pressed-disc surface. The bore is transparent. Use a single square texture with `background-size: contain` across seated, lifted and rotating positions. |
| Blank paper and lighting | Layer the blank insert inside the lid and set it to contain. Layer the translucent sheen separately over the seam or front without replacing the underlying texture. |

For a consumer, the fragment only supplies custom properties. If the current stylesheet already owns the case geometry, use the texture on the existing surface. Preserve the base or only replace the image layer that is being upgraded.

```css
/* Replace these example selectors with the theme's existing surface selectors. */
.retrofin-case {
  background: linear-gradient(155deg, #ffffff12, #0003), var(--rf-media-dvd-shell, none), #272b30;
}
.retrofin-disc {
  background: var(--rf-media-optical-disc, none) center / contain no-repeat;
}
```

For high-resolution Details use the individual `-detail.webp` files at build time. Select a single compact or detail encoding for the applicable tier to avoid repeating large bytes inside the pasted CSS. A CSS-only release can embed whichever sizes it uses. Reserve full-detail paper and tray crops for a selected open case. Use compact assets on mobile, keep generic gradients or colors underneath optional raster layers, and preserve the existing static reduced-motion path. Avoid compositing full-size textures on every shelf tile. Hardware TV clients need release testing separately from the desktop browser engines. [Image formats and compatibility](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types)

The material set includes no hand artwork. A transparent hand is a separate animation asset with its own shaping, placement and rights requirements. Project A can pair a separately authorized hand with the disc without changing the static texture contract.

Run `npm run cover:materials` to regenerate the files and `npm run cover:materials -- --check` to verify the current generated output. The original textures and their embedded copies are under [CC0 1.0](../../assets/physical-media/LICENSE.md). Private title artwork and supplied scans keep their separate provenance and permissions.

## Movie-specific offline preparation

Prepare one movie at a time from an authorized local input manifest. No credentials, server URLs or catalog synchronization are involved in the render.

```sh
npm run cover:prepare -- /path/to/private/input.json /path/to/new/private/review
```

The destination directory must be new. The version 1 manifest accepts `metadata` in the [normalized generation shape](../../cover-engine/generation-metadata.ts), a physical presentation template, one to three distinct styles and up to four raster inputs. Relative paths are resolved next to the manifest.

```json
{
  "version": 1,
  "usageConfirmed": true,
  "metadata": {
    "identity": {"itemId": "fictional-orchard", "kind": "movie", "title": "Orchard Signal", "year": 2024},
    "synopsis": "A radio operator follows a signal into a disused observatory.",
    "runtimeMinutes": 106,
    "genres": ["Science fiction"],
    "posterHasTitle": true
  },
  "template": "classic_dvd",
  "styles": ["classic", "cinematic", "collector"],
  "images": {
    "poster": {"file": "poster.webp", "provenance": "Owner-authorized image"},
    "logo": {"file": "logo.png", "provenance": "Owner-authorized title logo"}
  }
}
```

- Choose `classic_dvd`, `modern_bluray`, `modern_uhd` or `collectors_edition` for the proposed package shape. `classic`, `cinematic` and `collector` select the disc and booklet compositions. The first style guides the complete package comparison. Format selection describes the proposal and supplies no retail edition evidence.
- Use a local `disc` input for an existing printed label. Supply a centered, near-square image. The workflow preserves the original unchanged, applies its EXIF orientation in the derivative and masks the center. Set `verifiedRetail: true` only when the physical release and image origin were verified. Supplied labels take precedence over proposed generated discs.
- Use `printFacts.community` with a `score` out of 10 and a `source`, `printFacts.critics` with an integer `percent` and a `source`, or `printFacts.franchise` with a verified `name` and `source`. Missing evidence leaves the corresponding field empty. Film scores do not imply physical specifications or critic quotations.
- Review the package's front, rear, shelf spine and both disc/booklet resolutions. `review.json` lists artwork provenance, hashes, actual dimensions and warnings. The rendered paper uses verified synopsis and credits, and the disc has no fabricated format, region, production or studio marks. Keep outputs in a private directory. Import and approve surfaces individually through the existing Cover Engine workflow if you want to retain some candidates there. The CLI stages files without changing approvals or generating across a library.

See the [CSS-only feasibility report](CE-23-CSS-FEASIBILITY.md) for what can be assigned without another service and the [validation report](CE-23-VALIDATION.md) for measured artwork and CSS costs.
