# RetroFin

RetroFin is a Jellyfin Custom CSS theme that presents your native library as a physical movie collection. Choose Video Store, Home Cinema Light or Home Cinema Dark. Jellyfin supplies the library, artwork, controls and playback.

Paste one theme import into **Dashboard → Branding → Custom CSS**, save, and reload. For a personal Jellyfin Web theme, use **Settings → Display → Custom CSS**. [Install, customize and remove RetroFin](docs/NATIVE_CSS.md)

On a supported desktop Details page, hover the case stage or Tab to a native playback action to turn the case, open the lid and release the disc. The public theme uses the existing native poster and an original optical disc and liner. Reduced-motion and alternate material presets can be installed independently.

## TV Web preview

[Install TV Web, choose a complete preset or roll back](docs/TV_WEB.md). Fire TV’s native Jellyfin app cannot load Custom CSS. The browser route uses Jellyfin Web in TV display mode. Physical Silk validation remains open.

## Development and reference material

`native-css/` is the theme source. `distribution/` contains the public static CSS and decorative assets. Run `npm run css:build` to build the theme and `npm run css:stage-tv` to regenerate and verify the TV Web preview. The older standalone demo, enhanced renderer and integration experiments remain in this repository as development references.

[Compatibility and known limitations](docs/NATIVE_CSS.md#compatibility) · [Renderer decisions](docs/RENDERER.md) · [Performance measurements](docs/PERFORMANCE.md)

[Live Psi release readiness and review](docs/LIVE_PSI_RELEASE_CANDIDATE.md) · [Controlled trial and rollback](docs/REAL_LIBRARY_TRIAL.md)
