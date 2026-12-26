# RetroFin production artwork

Open the [consolidated gallery](gallery.html) directly. It shows the default case at shelf and Details sizes, a precisely registered hand grip and all optional material, disc and booklet designs.

- [default.css](default.css) is the six-token self-contained starter bundle.
- [variants.css](variants.css) adds the alternate finishes, printed discs, booklets and hardware.
- [details.css](details.css) supplies separate high-resolution texture tokens for the open case.
- [hand.css](hand.css) supplies optional inline complete poses. [urls.css](urls.css) supplies relative browser paths for the full image library and the split hand layers.
- [Grip alignment guide](hand/alignment.svg) marks the DVD edge and grip point at native coordinates.
- [Manifest](manifest.json) and [SHA-256 checksums](SHA256SUMS) describe the distribution and verify file integrity. [License](LICENSE.md)

For a single pasted stylesheet, use the inline fragments or embed the selected image bytes at build time. Keep the directory structure for relative references. The gallery stylesheet includes an authoring example with ordinary CSS and visible base imagery for reduced motion. Existing Jellyfin poster and logo nodes supply title-specific art. The generic assets require no browser script or artwork service.
