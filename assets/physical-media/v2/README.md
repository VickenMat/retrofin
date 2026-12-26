# RetroFin static artwork v2

Open [the material and hand preview](preview.html) or the [CSS image examples](native-artwork-example.html) directly in a browser. Both examples work with local files.

- [compact.css](compact.css) embeds the default material set. Copy the properties used by the theme or append the full fragment to a pasteable stylesheet.
- [variants.css](variants.css) embeds the optional disc, booklet and hardware variants. Select the individual rules used by the theme.
- [hand-inline.css](hand-inline.css) embeds all five complete cartoon poses. The matching front and rear SVG layers can be found under `hand/`.
- [urls.css](urls.css) points to files relative to this directory. Keep that directory structure if you serve it as static files. When pasting CSS into Jellyfin, use the inline fragments or resolve the URLs at build time.
- [examples.css](examples.css) demonstrates the fixed-size case layers and a split-layer hand grip. It targets the sample classes in the preview.
- [manifest.json](manifest.json) lists dimensions, filenames, byte sizes and provenance. Original images are available under [CC0 1.0](LICENSE.md).

The optional hand needs two existing browser layers bracketing the artwork, or a single layer using a complete pose. The native movie image stays in its own element. The generic art works without the animation.
