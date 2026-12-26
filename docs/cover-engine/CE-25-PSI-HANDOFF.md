# CE-25 production asset handoff for Live Psi

The [production asset distribution](../../assets/physical-media/v3/README.md) is ready for RetroFin v1.0.0-rc.2. It can be installed as ordinary CSS images or inlined in a pasteable stylesheet. Cover Engine is needed only to author or rebuild the files. Psi owns the native selectors, motion and renderer. The prior v1 and v2 asset distributions and approved Cover Engine catalog state are retained.

Start with the [consolidated gallery](../../assets/physical-media/v3/gallery.html). It places case parts, paper and the optical disc at measured shelf and Details sizes. It also shows all 27 material designs, five optic variants, four printed liners and the new grip. The two art surfaces in the shelf example are original decorative samples. They make no claims about any movie or edition.

## Bundle selection

| Fragment | Contents and intended use |
| --- | --- |
| [default.css](../../assets/physical-media/v3/default.css) | Six compact default textures. Use the charcoal case, tray, hinge, hub, reflective silver disc and warm printed booklet for a natural DVD case. The default graphic material budget stays fixed as the viewer catalog grows. |
| [variants.css](../../assets/physical-media/v3/variants.css) | All optional materials, fittings and alternate prints. Inline only the tokens used by the theme. Blue and clear shells use translucent vector fills over the actual cover artwork. Steel, collector board, graphite, VHS and shelf grain keep restrained surface shading. |
| [details.css](../../assets/physical-media/v3/details.css) | Higher-resolution tray, hinge, optic and paper tokens. Apply the `--rf-detail-*` images in a selected Details context. Existing fallback tokens and shelf sizes can stay compact. Individual high-resolution prints are also available under `media/`. |
| [hand.css](../../assets/physical-media/v3/hand.css) | Five standalone optional composite hand poses. A single image position can use one of these whenever the renderer has only one eligible layer. |
| [urls.css](../../assets/physical-media/v3/urls.css) | Relative image properties for the whole library, including independent front and rear layers and the high-resolution images. Serve these files together or resolve selected paths into image data when building a single pasteable theme. |

All five discs share a 1:8 clear-bore/reconstructed outer diameter ratio and a translucent inner ring. Keep the same physical alpha and image while opening and rotating the case. The new textures reduce hard diagonal flashes and heavy printed rings. The four liners keep a clear paper edge and large primary graphics. The emitter publishes detailed WebP for the selected paper artwork and the optical labels, and scalable SVG for simple hardware and transparent shells.

## The approved cartoon hand

The owner confirmed the Live Chi release candidate's `cartoon-hand.webp` as the comparison reference. Compared with CE-24, the CE-25 drawing has the reference's flatter forearm, warmer orange face, outlined protracted thumb with visible nail, compact tucked rear fingers, cuff ribbing across the wrist and a cream stripe that follows the red fabric. The new SVG paths are independent drawings. The reference's raster and any case artwork were kept outside the production distribution.

Use the [alignment guide](../../assets/physical-media/v3/hand/alignment.svg) over the [closed pose](../../assets/physical-media/v3/hand/closed.svg). The frame is **448 × 224** in every file. The vertical DVD edge is at **x = 126**. The shared pivot is **(126, 112)**, or **28.125% / 50%** of the frame. The closed pinch guide marks the index and thumb at **y = 83** and **y = 143**. These are authoring landmarks for placing the image, with no dependency on the case artwork. Rendered closed-pose bounds are x 8–440 and y 15–211 in the common frame. All fifteen files have transparent edges and keep that same registration.

- Psi's working CSS already provides an in-front slot in `.cardOverlayContainer::after` and a rear slot in `.cardContent::before`. Bind the matching `*-front.svg` and `*-rear.svg` to `--rf-hand-front` and `--rf-hand-rear` respectively. Both layers must use the same parent transform, registration and width. Retain native pointer and selection suppression.
- With image width `W`, place the left at the case edge minus `0.28125 × W` and top at the chosen contact height minus `0.25 × W`. Use `aspect-ratio: 2 / 1` and `transform-origin: 28.125% 50%`. At a 76 px layer width, the anchor is 21.375 px from the sprite's left and 19 px down. Psi's CE-24 consumer still used a taller frame during review. Apply the new dimensions when substituting this set.
- Start with the closed grip to validate overlay depth against ordinary poster artwork. Then switch approaches in this order: approach, open, closed, lift, retract. The gallery's [CSS example](../../assets/physical-media/v3/gallery.css) holds the same coordinated step sequence on both layers. The underlying case stays clickable and keeps its native artwork.
- Keep the hand opt-in and gate its motion on a fine hover pointer and reduced-motion preference. A single composite sprite can cover a front edge. It cannot independently route its rear fingers behind a case. The split frames demonstrate true depth at the right edge, and rolling the case far out of plane still needs a geometry check in the consumer.

## Reproduce and verify

Run `npm run cover:production-assets -- --check` to verify the tracked distribution. Build a separate copy with `npm run cover:production-assets -- --out /path/to/new-directory`. The parent must exist. The builder creates a new directory and refuses existing targets, including empty folders and symbolic links. Verify a delivered copy with `shasum -a 256 -c SHA256SUMS` inside that copy. The [manifest](../../assets/physical-media/v3/manifest.json) includes a checksum and rights entry for every declared release file. The checksum list also covers the manifest and excludes its own bytes.

The build verifies on macOS and Linux. Compression sizes are measured separately because zlib versions can produce a different gzip stream for identical source bytes. Preserve the [public artwork license](../../assets/physical-media/v3/LICENSE.md) with the distribution. Private movie artwork and references are excluded. Consider this toolkit feature-frozen after CE-25. Reopen it for a verified release blocker.
