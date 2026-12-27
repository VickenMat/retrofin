# RC3 static artwork provenance

The release uses original decorative artwork and native Jellyfin media artwork. Jellyfin continues to handle its own poster, backdrop and title-logo requests. The public RetroFin files contain no titles, posters or identifiers from a private catalog.

The files below are byte-for-byte static copies from the frozen Cover Engine commit `aeb73d191ce485b6148127cb897041d024214f59`, under `assets/physical-media/v3/`. The accompanying Cover Engine license dedicates the original artwork to the public domain under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Source tracks and development services are unnecessary for distribution and use.

| Retail-style surface | Frozen source | Installed asset |
| --- | --- | --- |
| Generic silver optical disc | `media/disc-silver.webp` | `assets/optical-silver.webp` |
| Generic cinematic liner | `media/booklet-cinematic.webp` | `assets/cinema-booklet.webp` |
| Optional closed hand and cuff | `hand/closed-front.svg` | `assets/grip-front.svg` |
| Optional rear fingers | `hand/closed-rear.svg` | `assets/grip-rear.svg` |

The optional hand uses the matched front and rear view boxes from the same pose. Jellyfin still provides the hit targets, focus and click actions. The default theme does not request either hand asset. The exact comparison image was unavailable in the Omega attachment. The written palette, cuff and grip direction guided the comparison.

The other room, interface, liner and optical assets retain the provenance recorded for RC2. Original room sources are under `public/art/`. Baseline and Cinematic artwork use generic decoration without fake film credits. [Earlier public artwork inventory](https://github.com/VickenMat/retrofin/blob/42c2d194a28520111af6142eca6e03b17eb2fe37/docs/RC2_STATIC_ASSETS.md)
