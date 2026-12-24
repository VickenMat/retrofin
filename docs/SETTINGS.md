# Settings and profiles

Settings are arranged into Profile, Display, Home, Playback, Subtitles, Accessibility, Remote control, Appearance, Browsing, Animations, Performance, TV Mode, Artwork and Advanced. Settings provide a local browser profile. Display and Appearance control case dimensions, density, theme, branding, shelf materials and lighting. Home lets the user add, hide, restore and reorder sections. Browsing defines defaults for new libraries and supports per-library overrides. Advanced provides confirmation before restoring local defaults.

Performance uses 192px initial Cover Engine art and 640px selected art and suppresses room photography. Balanced uses 400px initial and 1280px selected art. Showcase uses 640px initial and 1280px selected art. Animation intensity, hover, automatic rotation, automatic opening and Disc Launch are independent preferences. System reduced motion takes priority. Remote control can reveal focused cases immediately. Artwork offers a poster fallback for title backgrounds.

Profile, Playback, Subtitles and Remote control explain the connection requirements for delegated features. Dashboard, Metadata Manager, Quick Connect and Sign Out are labelled connection-required actions in the current Profile menu. The browser maintains favorites and watched state within the demo session.

## Jellyfin Web audit

Theme, branding, local Home order, layout, hover, case animation and focus motion belong to RetroFin. Jellyfin supplies access to libraries, server administration, credentials and Quick Connect. Dashboard and Metadata Manager need a connected, permitted account. Sign Out needs an authenticated session. [Managing users](https://jellyfin.org/docs/general/server/users/adding-managing-users/) · [Quick Connect](https://jellyfin.org/docs/general/server/quick-connect/)

The local player remains simulated. Playback quality, audio and subtitle defaults, device profiles and transcoding belong to the future playback adapter and the server. RetroFin currently exposes motion and Disc Launch controls that affect the demo. [Codec support](https://jellyfin.org/docs/general/clients/codec-support/) · [Transcoding](https://jellyfin.org/docs/general/post-install/transcoding/)

Jellyfin Web CSS customization can restyle the Web interface. RetroFin's catalog, CSS 3D behavior, interaction state and player handoff need application code. A Fire TV browser review establishes neither native app installation nor the device's media capabilities. [CSS customization](https://jellyfin.org/docs/general/clients/css-customization/) · [Supported clients](https://jellyfin.org/docs/general/clients/index.html)

A saved Server branding selection shows the configured display name with the compact mark. A new profile uses the RetroFin wordmark. A display-name environment value alone does not opt a profile into Server branding.

## Live Beta

**Performance** presents Eco, Balanced and Ultra. Older saved presets keep their behavior under the new labels. **Artwork** can switch the connected Home category sleeves to authorized Jellyfin library artwork. **Advanced** can enable and export developer diagnostics for the current page session. Jellyfin account connection and sign-out remain in **Profile**. Actual playback settings and playback activity belong in native Jellyfin.
