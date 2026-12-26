# CE-24 handoff for RetroFin Live Chi

RetroFin’s public product is pasteable Jellyfin Custom CSS. Cover Engine provides development-time authoring and optional private review. Installers need only the stylesheet and Jellyfin Web. CE-24 adds static files and a deterministic asset builder. Its assets, CLI and sample CSS are independent of the engine's runtime and contain no viewer or catalog identifiers.

The ready-to-use public distribution is [assets/physical-media/v2](../../assets/physical-media/v2/README.md). It contains 27 material and texture designs, five cartoon hand poses with transparent composite and split-layer SVGs, compact and optional CSS bundles, and an itemized license manifest. The former CE-23 distribution remains available for existing consumers.

## What to use in Chi

The slot names below were checked against Live Chi at `2393c4e020da2920378a4b8b5941386d11e336fc`. They describe static source substitution and leave the native case motion in Chi.

| Existing Chi area | Suggested CE-24 input |
| --- | --- |
| Case body and spine material | Start with the charcoal, cobalt or UHD tile. Reserve brushed steel, translucent overlays, cloth board and VHS finishes for format variants. Existing font and artwork styling can stay on the attached poster node. |
| Open case and molded parts | Use `molded-tray.webp` in the existing tray slot. Apply the spindle hub, hinge channel, latches, rail, rounded seam and booklet clip as individually sized parts. Use the rail at the top and bottom with the existing case transforms. |
| Optical surface | Use `disc-silver.webp` once on the existing disc node, keeping the same texture seated, lifted and rotating. The five textures share a square coordinate system, clear bore and partially transparent hub ring. Use a baked alpha texture or a CSS mask calibrated for the same holes. A second strong mask can darken the hub unnecessarily. |
| Inner paper | Use `booklet-classic.svg` in the existing paper slot. The other inserts contain original decorative graphics. Align to the paper region, use contain sizing and keep the clip on top of the paper. |
| Protection and lighting | Place the optional protective film above a real sleeve face. It contains translucent specular strokes so it can sit above native posters without covering them. The molded panels are lit from the upper left. Mirror hand assets separately from the material layer. |
| Hand-grab option | Chi's existing optional effect uses `.cardBox::after` with the `rf-asset:hand-grab` build slot. Supply a complete pose (or a sequence of five complete pose URLs) there for a low-risk single-layer replacement. Use a separate rear pseudo-element only on a template with a demonstrated, available back layer. |

The compact stylesheet embeds 14 default textures. Select only the necessary properties if Chi has equivalent fills. Optional printed discs, extra hardware, variant inserts and the hand are separately distributable so unused art adds zero bytes to the base theme. The asset folder can also be used directly with ordinary CSS URLs.

## Hand registration and choreography

The hand was drawn from the approved written brief. The palette is golden-orange skin, thick ink outlines, deep red varsity fabric, a cream stripe and a ribbed cuff, with flat colors and a single shadow tier. Every file is an original drawing. No existing photographic hand or movie case file is part of the new pose library.

- All fifteen SVGs share a **510 × 324** viewBox. The reference point for the grip is **153, 123** (30% of width, approximately 38% of height). Set the width once for the overlay and position the reference point near the case's right edge. Fine-tune the registration against the host's actual case size. The assets contain only the hand and sleeve.
- For the split version put the `-rear.svg` layer beneath the case, the actual poster surface in the middle and the `-front.svg` layer containing cuff, palm and thumb above it. The sample [animation CSS](../../assets/physical-media/v2/examples.css) drives both hand layers with identical travel and lockstep pose changes. Front and rear need equal bounds, origin and timebase. Use the complete pose if only one eligible layer is free. Its rear fingers cannot pass behind the cover independently.
- With the right-side entry, the example opens the grip at 21%, closes around 36%, starts lifting at 53% and retracts from 76% of an approximately 1.15-second motion. Keep the layers pointer-transparent, run the flourish only on a fine hover pointer and preserve the existing idle/static state for touch, keyboard and reduced-motion use. Once lifted, keep the underlying art and case in their current native click target. Avoid a second animation on the optical texture.
- SVG preserves clear outlines at small display sizes with modest transfers. A raster fallback built for a specific target should keep the same canvas and registration. Retraction uses a separate curled silhouette and CSS motion. The artwork does not simulate individually articulated joints or remove native case occlusion on a different DOM structure.

The example pages use one explicit wrapper and native-style layers, with no JavaScript. Share them with Live Chi as authoring fixtures. Substitute existing article or case selectors in that project's CSS where its native DOM leaves the right layers free. Do not include the fixture selectors or imagery in the main pasteable theme.

## Rebuild and rights

Run `npm run cover:release-assets` to generate the public distribution and `npm run cover:release-assets -- --check` to compare it against the checked-in files. The builder generates WebP derivatives and vectors from source without internet access. The original generic assets are available under [CC0 1.0](../../assets/physical-media/v2/LICENSE.md), with per-item details in the [manifest](../../assets/physical-media/v2/manifest.json). Keep all privately prepared movie references and finished covers in private, ignored storage.
