# Selected case renderer decision

Phase 1.2 keeps the selected case in CSS 3D. Shelf cards remain CSS. The viewer models representative 135 × 190 × 14 mm DVD and 135 × 170 × 12.5 mm Blu-ray cases at a common 252 px width. Front, rear, spine, top, bottom, outer edge, hinge, tray, retention hub and disc are separate surfaces. Only the selected title receives the full viewer. Exact back and spine inspection uses flat surfaces because Chrome's 3D compositing mirrored or culled the scanned wrap on those faces during visual testing.

| Criterion | Improved CSS 3D (selected) | Lazy Three.js (evaluated) |
| --- | --- | --- |
| Physical geometry and plastic | Thickness, shell edges, translucent blue/black look and hinge achieved with CSS gradients and transforms. Lighting is stylized. | Meshes, PBR materials and real lighting could improve close views. Would need texture, disposal and fallback work. |
| Artwork mapping | Front and adjustable back/spine crops tested with the local Spectre full wrap. Exact faces stay readable. | UV mapping could put one image on all surfaces more naturally, but crop and orientation still need authoring. |
| Interaction | Pointer drag, directional rotation and open/close work without a render loop. | Smooth rotation is feasible but requires a canvas loop during motion and lifecycle controls. |
| Initial bundle | Measured production JS 13.68 KB gzip, CSS 14.94 KB gzip; no renderer dependency. | A lazy chunk would protect the initial bundle, but its download, parse time and memory have not been measured in this repo. |
| GPU and memory | No continuous canvas or animation loop; browser may still promote transformed layers. GPU memory was not measured. | Explicit GPU buffers and textures would need disposal. GPU memory was not measured. |
| Compatibility | Browser suite passed in installed desktop Chrome at 1920 × 1080 and 3840 × 2160 plus 390 × 844 emulation. | No Three.js prototype, Safari or Firefox result exists; compatibility cannot be claimed. |
| Mobile | CSS scales the one viewer and preserves a static option. Browser emulation passed layout checks; physical mobile hardware was not tested. | Potentially higher memory and power use, requiring device benchmarks. |

The incremental realism benefit of Three.js is not yet justified by measured browser or hardware evidence. Revisit with a focused selected-title prototype and comparable traces before changing the renderer. The standalone demo does not claim native Jellyfin TV-client compatibility.


## Live Alpha reference evaluation

The local comparison used the original frontend on port 5173, its checked-in hover CSS, the owner-supplied 17.68-second recording and browser recordings at rest and peak lift. The clip shows the original dark shelf motion in its opening segment and then compares the themed collection wall and context menu. The original case rests at a 6° turn. Its lift combines −11 px vertical displacement, 10 px forward displacement, 650 px perspective, a 12° yaw and a 1° roll over 200 ms ease. The Live Alpha shelf uses the same measured transform, retains the shared DVD and Blu-ray face proportions and reserves scroll padding for the lifted shape and outline. Shadow and room layout remain CSS-based.

| FBX inspection | Finding |
| --- | --- |
| Container and payload | FBX 7400, 83,644 bytes. Six JPEG textures total 16,309,719 bytes. |
| Meshes | Five polygon meshes, 722 source positions and 1,335 triangulated faces. One closed bevelled shell, two overlay planes, a disc and its separate label. A camera and light are also present. |
| Normalized proportions | The closed shell is approximately 189.6 × 134.8 × 14.0 mm. The disc is approximately 122.2 mm across and 1.2 mm thick. It sits outside the closed case in the authored scene, with its center about 139 mm above the shell midpoint. |
| Hinge and motion | The shell has no independent lid, hinge pivot, skeleton or animation stack. Opening it would require geometry separation, a new pivot and authored inner surfaces. |
| UVs and materials | Polygon-vertex UVs with indexed coordinates, mostly within 0–1, and seven materials. The shell has wrap UVs, with separate UVs for the overlays and disc. Interchangeable film artwork would require checking wrap direction and seams and replacing the included game-specific textures. |

Live Alpha retains the existing CSS 3D selected-case renderer. The FBX's case silhouette and UVs make it a useful local dimensional reference. The closed mesh and staged disc would need reauthoring before any comparable interactive prototype. The existing renderer already has a hinged lid, tray, disc, interchangeable surfaces and accessible static inspection. No GLB was created. Comparative GLB load time, GPU cost, memory, motion and compatibility therefore remain unmeasured. Redistribution rights for the supplied archive and source textures remain unverified.

## Live Gamma selected cases

The selected case uses six opaque CSS 3D faces with slightly overlapping seams, rounded edges and a recessed hinge. The lid opens about its left edge and the closed shell hides the tray. The black DVD, blue Blu-ray and black UHD packages keep the same display envelope. Physical thickness varies by format. Jellyfin packaging tags, explicit Cover Engine packaging and manual overrides determine the appearance. An unclassified connected title uses the DVD shell.

The authorized Jellyfin Primary image supplies the basic front. A printed title spine, synopsis back, labeled disc and paper insert supply the missing surfaces. Verified chapters or episodes take priority in the insert guide. Approved Cover Engine surfaces can appear individually as images load. Jellyfin logos retain their alpha channel and receive an alpha check before display. Invalid or opaque logos fall back to canonical text. The scenery tries authorized backdrop candidates before keeping the poster or theme background.

The local review gallery shows all eight rotation angles for DVD, Blu-ray and UHD, plus the open Dune fixture and viewport examples. The fictional themes remain independent of a Jellyfin connection.

## Live Delta shelf artwork

Spines keep the same case geometry with smaller gaps and differentiated plastic edges, typography and title placement. Long titles can wrap into two vertical runs. The hover and remote-focus preview always displays the complete title. An approved spine uses its native proportions. Otherwise the sleeve combines a colored print treatment, a cropped image fragment, the canonical title and a small format mark.

The authorized Primary image has priority. If it is missing, the adapter can use an authorized Thumb or backdrop. Landscape-only artwork is contained inside the upper part of a portrait sleeve. The lower part holds the full title and verified year on a background sampled from the decoded image. Crop, tone and text are presentation choices local to RetroFin. The Jellyfin files are untouched.

The room's existing scroll padding, case lift and top-of-shelf clearance remain. The shelf lip sits closer to the case baseline. The viewport still calculates the number of whole cases, with three default complete rows when height permits.

## Live Epsilon approved surfaces

Connected shelves and the selected case resolve approved front, back, spine, disc and paper insert independently from the current item and edition. Shelf images load within the nearby scroll window. The authorized Jellyfin poster remains visible until an approved front decodes. Approved spine images retain their lettering, while the fallback spine and focus preview carry the canonical title. The selected case retains its existing one-turn opening sequence and is retextured in place when approved art changes.

The CSS viewer uses tighter joints at the outer edges, with the paper under the lid clips and the printed disc fitted to the tray. The Jellyfin backdrop remains visible on the left of the desktop view, with a darker gradient behind the details. The renderer keeps the CSS 3D geometry, shelf stance, cast shadows and 200 ms hover lift. The isolated gallery includes the fixture case at eight angles and a silent inspection recording. It uses synthetic art.

## Live Zeta physical shelves

Comfortable is the default case density. Its base scale is 1.24 times Compact, with Large at 1.40 times Compact. Shelf widths still fit whole cases and the tall desktop wall fits rows dynamically. Cover and Spine retain DVD and Blu-ray proportions and reserve space for the 200 ms lift. Spine focus slightly turns the selected case and reveals a narrow front cover next to it. Approved spines keep their original lettering. The fallback spine keeps the full title in the accessible name and in the revealed case caption.

Disc Launch places the printed disc at the tray hub, lifts it into a continuous flight and aligns its thin edge with the player slot. The player face occludes the disc as it enters. The same artwork is painted from the selected viewer edition when the dialog opens. Skip, reduced motion and native handoff keep using the existing playback path.

## Live Iota molded case geometry

The selected case now uses one shared width, height and depth across the exterior and the two opening halves. The DVD profile measures 135 × 190 × 14 mm in the model. Blu-ray and UHD use 135 × 170 mm faces with 12.5 mm and 13 mm depths respectively. The front artwork, rear artwork and printed spine are distinct from the plastic top, bottom and latch edge. Blu-ray uses blue plastic. DVD and UHD use dark plastic. The explicit package profile remains separate from digital resolution.

When closed, the tray and lid meet along one continuous edge profile with a shallow seam. The opening edge has a molded finger recess and separate tray and lid latch details. When opened, the stationary tray edge and the moving lid edges meet at a common hinge pivot. The top and bottom are opaque plastic throughout the tilt. The renderer uses explicit rear-facing lid culling to prevent WebKit from painting the mirrored front over an approved rear, while the fixed exterior edges stay visible.

The comparison retains one CSS 3D viewer, with light CSS shelf cases. The local FBX previously supplied useful dimensions for the closed DVD package. Its single closed mesh lacks a separate lid and hinge pivot. Rebuilding it into a separately authored GLB viewer would add an asset pipeline, texture ownership and a runtime rendering lifecycle. Iota used CSS gradients and shared transforms instead of adding a scene or downloaded mesh to the selected view. GPU memory and frame costs on physical Fire TV hardware were outside this verification.

The owner-supplied brief did not include the referenced new closed-case photograph, screenshots or approximately 45-second recording at the time of this review. The earlier FBX dimensions, the existing local project reference and new matched recordings were used for the comparison. The original 200 ms lift and larger A-Z cases remain. Horizontal shelf capacity is derived from the inner usable width, whole case width, gap and the two lift insets.

## Live Kappa renderer evaluation

The shipping renderer continues to mount one CSS 3D case per selected title. Shelf Spine is 12% taller, with the same narrow printed width. Longer fallback titles can use the added vertical space. Approved lettering stays in the original spine texture. A-Z and Genre estimate row occupancy for the initial render, then use the mounted case width, side clearance, gap and measured container. In the separate Home fixture, the Iota and Kappa cases both fit six at 1,600 px, five with 125% zoom emulation, seven at 1,920 px, and two at 390 px. The established Cover width and hover lift were preserved. No horizontal page overflow occurred in those captures.

The shell keeps six independently oriented exterior faces, rounded molded joints and the separate printed spine and latch. The selected plastic finish can follow the package or be set in Appearance. The front and rear artwork retain inset sleeves. The viewer retains the hinge, booklet clips and printed disc. Pitch uses the same drag and directional controls as yaw, with Home to level the case. Disc Launch extends the release and approach with a gradual rotation, aligns the printed disc behind the slot, and retains the existing Skip, Cancel and reduced-motion paths.

`scripts/kappa-case-prototype.mjs` compares CSS rotation with a rounded procedural WebGL shell. The mesh uses rounded vertices, opaque plastic and a procedural sleeve, and adds no production dependency. It does not implement the approved-texture pipeline, independent moving lid or printed interior. The CSS production path already provides those features. The prototype’s buffer ranges from 176,400 to 705,600 pixels and its mesh from 432 to 2,352 triangles. Reported frame intervals measure presentation callbacks, while CPU update time covers the submitted transform or draw. GPU utilization and physical mobile and TV memory were outside the measurement.

The supplied Kappa attachment contained the brief only. The comparisons use the existing local project references, new screenshots around the complete rotation, matched opening views and Dune's authorized artwork.

## Live Lambda packaging

Native Jellyfin Web uses a light CSS case treatment built around its existing poster, title and actions. Enhanced shelves keep simple case geometry for browsing. The selected viewer keeps the six-face CSS shell, including a sculpted latch, hinge, paper and printed disc. Spine focus reveals a smaller front cover, and Disc Launch reuses the selected disc texture under refined hub and slot lighting.

Choose a profile in Settings, override it for a library, or set it for one title in Media information. Explicit choices take priority over automatic classification. Automatic classification uses packaging metadata and approved edition information where available. A packaging preference changes the material and dimensions while keeping the established artwork identity. Clear uses a pale opaque side wall, and collector profiles approximate their silhouettes with the same hinge and tray. See [the two delivery modes](NATIVE_CSS.md#compatibility-matrix).

## Live Omicron native Details and shelf cases

Omicron carries over the enhanced DVD’s measured 135 × 190 × 14 mm proportions, rounded corners, a recessed lid seam, the latch recess, inset print and a restrained sleeve reflection. The native `.cardScalable` supplies the front. Its two pseudo-elements meet the face at the right edge and upper shoulder with a small overlap. At rest they are painted bevels. During lift they rotate 90 degrees around their front joints and reveal opaque molded side and top planes. The 200 ms motion preserves the native face, overlay buttons, contact line and scroll clearance. The effective rest width is the native card width. The underlying face never needs a separate image or download.

In v0.4.1 the native Details portrait wraps an assembly under the native media column’s perspective. The existing `.cardScalable` rotates at its left edge. Its `.cardImageContainer` holds Jellyfin’s front artwork with a hidden backface. The retained `.cardPadder` faces the other way and draws the clipped paper insert. The `.cardBox` pseudo-elements form the opaque stationary tray and the separate moving disc. The disc stays 120/135 of case width, with radial tracking grooves, conic foil and a transparent center mask. The molded hub stays in the tray when the disc lifts. The case reserves real clearance for the lid sweep beside the title and action row.

Hovering the case stage or keyboard-focusing a native Details action opens the hinge. The delayed lift and five-second disc rotation run while that state is active. On exit, the disc returns to the well as the lid closes. Reduced motion retains the triggered pose without the transition or spin. The optional CSS inspection preset keeps the lid closed and rotates its front, right, molded spine and plain rear through one full turn. Both modes reuse Jellyfin’s existing markup and media. [Native triggers and package options](NATIVE_CSS.md#dvd-opening-and-inspection)

The native image-only card does not supply a case button, persistent expanded state, independent artwork surfaces or drag controls. The enhanced renderer retains its full mesh of CSS planes, interchangeable approved surfaces including printed discs, separate input handling, free rotation and Disc Launch.


## Live Pi case and Details restoration

The enhanced reference uses a centered case, a narrow format band, an inset sleeve and an angled contact shadow. Pi keeps a cheap two-dimensional resting shelf stance. Focus or hover unfolds the modeled top and latch return and keeps the 200 ms lift. The position of the shelf, letter jump, scroller and cover captions is still controlled by Jellyfin’s original library markup.

The selected case shares the enhanced model’s 135 × 190 × 14 mm reference dimensions. Its registered hinge angle drives the lid transform, the narrow edge-on face transition and the case’s centering shift. Separate transforms handle the optical disc’s lift and its rotation. The disc moves 2% of its diameter sideways, 8% upward, and lifts forward. The recessed well and hub stay on the back tray. The outer surfaces and molded plastic use the active material preset. The bottom uses the native decorative placeholder where Jellyfin supplies it. The stationary tray’s small return facets are represented by the layered rim rather than individually authored surfaces.

Pi uses the native Primary image, logo, backdrop, cast and related-title images. The rear-sleeve and booklet materials are generic. Its backing asset embeds decorative page geometry without movie-specific text. Existing keyboard controls and permissions stay in Jellyfin. The optional keyboard inspection preset reserves native More-button focus for the closed turn and leaves its activation to Jellyfin. Arbitrary inspection, approved title-specific surfaces and persistent case states remain available in the enhanced renderer.


## Live Rho animation and materials

The Pi reproduction on native Jellyfin Web showed a partially opened lid holding around 70° with the disc still seated after pointer exit. Separate lid and disc transitions had a fixed closing delay, even when there was no disc position to recover. Pi also allowed the projected lid to extend the hover target. In the 1600 × 900 fixture a hit at (554, 592) belonged to moving lid geometry just below the stage’s y=590 boundary. The fixed pointer kept the opening active outside that boundary. These are reproduced failure modes. The referenced screenshots were absent from the attachment, so the review used the reported native environment and the enhanced reference.

Rho makes the image-only hero pointer-transparent under its stationary native media column. One registered numeric progress transition divides opening between the hinge and disc release. CSS reverses that same transition at its current value. The Details lid explicitly suppresses the inherited shelf transform transition, which otherwise continued easing each new angle after the progress had nearly returned to zero. The disc spins on its own rotate property while travel follows progress. The optional inspection uses a separately registered turn angle and exposes the rear based on the current orientation. Mid-turn exit can reverse continuously. CSS does not retain a completed inspection after the trigger leaves.

Raised rims, dark rounded returns, a segmented hinge and two layers of molded rib detail give both shells a common material. The optical surface has a partially transparent inner ring above the hub. The decorative paper artwork uses stepped edges and light grain. There is one authorized Primary image on the native cover. Jellyfin exposes no reusable rear sleeve or transparent disc label in this DOM, and the foil and stationery are procedural. The shallow tray sides include painted relief. The original renderer still supplies the six independently modeled faces and authentic surfaces where available.

## Live Sigma native shelving and materials

Native Jellyfin still owns the card, image, menu and scroller. The carousel deck is painted across the room, while custom properties reserve separate inline clearance for case geometry and the native letter directory. Portrait grid decks repeat at the computed card row pitch and paint through the insets. Proximity snap uses the native scroller and still allows it to reveal focused cases. Landscape episode and resume cards keep their aspect ratio. Related titles use the same rail treatment inside Details.

The DVD keeps its 135 × 190 × 14 mm proportions, a quieter sleeve highlight, molded return, recessed latch and 200 ms lift. Blu-ray uses a shorter translucent molded header. UHD uses a shorter graphite shell, SteelBook uses fold and brushed accents, and the translucent and collector presets model different wall depths. The playable Details case keeps Rho’s stable interaction stage and reversible hinge progress. Lid and tray use their own fractions of the material’s total shell depth. The tray art, disc hub and booklet use the existing pseudo-elements and embedded static surfaces.

## Live Tau native case materials

Tau uses the enhanced renderer's molded DVD as its visual reference. Shelf fronts remain continuous. Cases use 40–50 pixels of inset at the standard 1600-pixel desktop width. A fixed aspect ratio and responsive case count derive the deck and caption pitch from the available page width. The left index shares the inset. On compatible carousels the native scroller ends inside the deck, leaving room for the last lifted return. The darker edge sits behind the inset sleeve and ends in a rounded cap. Only the active case unfolds its side and top into separate 3D surfaces during the existing 200 ms lift.

Shelf and Details share the face, top return, recessed latch, shell seam and reflection material. Details adds a rounder connected hinge, shallow molded tray walls, two removal notches, a layered hub and a visible optical edge. The 44% media column keeps the moving case to the left of the native title and controls. The native logo aligns with the metadata column and the backdrop keeps its aspect ratio. The case uses the same registered reversible progress as Rho and Sigma. Coarse-only input has no native case toggle and the case remains closed. A keyboard can still use the existing focus trigger. The VHS preset presents a closed folded-paper slipcover and suppresses the optical disc. Series cases and collections use deeper shells while Season cases, episodes and people retain their native roles and image shapes.

## Live Upsilon connected case surfaces

The 135 × 190 × 14 mm DVD reference drives the shared shelf and Details shell. Narrower recesses leave more visible poster area. The moving shelf case borrows the native padder for a bottom plane and its top and opening edge share the same bevel and cap material. Cases at rest use a shallow painted return. The fixed Details stage holds pointer interaction while the lid and tray change their angle. A round hinge, darker molded ribs and small removal recesses keep the optical disc distinct from the case. The 120 mm disc and 15 mm bore retain the reversible seated, lift, rotation and reseating sequence. [Amaray packaging reference](https://www.iwonatec.com/en/product/%21/amaray-dvd-1-doosjes-25-stuks-zwart-antraciet)

The optional asset layers sit above separate generic materials. Failed approved art leaves the front poster, molded spine and rear, optical disc and generic insert available. The actual gateway and artwork selection apply only to the private mirror. [Upsilon private review and viewer authorization](UPSILON_NATIVE_REVIEW.md)

## Live Phi connected exterior and reversible inspection

Phi shares one shell depth between the resting front, rear, left spine, opening edge, top and bottom. The front lid return becomes shallower as it opens and exposes the fixed molded tray. At rest, the shelf case uses shallow painted depth. Only the hovered or focused shelf case gets moving planes. The native selection state suppresses that motion.

One registered CSS progress value drives the complete turn, hinge and lift. Timing is partitioned into approximately 2.4 seconds of turn, 0.9 seconds of hinge motion and 0.6 seconds of lift. The closed rear has its own molded surface, and the printed front is the original Jellyfin image. Exit runs the same clock backwards with a slower first segment for disc reseating and a shorter final turn. Pointer and focus changes can reverse the transition from its current pose. The motion clock controls geometry. Disc angle is decorative and its movement attenuates as the disc reseats.

The experimental hand is an isolated still animated by CSS. It uses pointer dwell to keep incidental traversal quiet, leaves native pointer targets exposed, and exists only in its optional stylesheet. [Native CSS presets](NATIVE_CSS.md#choose-a-case-or-animation)

## Live Chi release-candidate surfaces

The resting wrapped wall paints one repeating shelf profile. The shallow resting case keeps its molded return, shallow angle and contact shadow. Interaction adds sleeve sheen and deeper folded planes. The same scope leaves cast and mixed media on their native geometry. Standard desktop case margins are about 4.35% of the viewport, and the carousel extends across the full deck.

The closed back uses an original printed sleeve. Case planes share shell depth and overlap at molded corners. Blu-ray uses a shorter translucent blue crown. A refined seam and finger-access recess frame the optical disc. The existing motion clock still turns before opening and seats the disc before closing.

The optional cartoon sprite attaches to the native moving case overlay. The same parent carries the case, thumb and sleeve through the brief grip. The overlay retains its real click targets. [Animation presets and setup](NATIVE_CSS.md#choose-a-case-or-animation)
