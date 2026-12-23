# Settings and profiles

Settings are arranged into Profile, Display, Home, Playback, Subtitles, Accessibility, Remote control, RetroFin appearance, RetroFin browsing, RetroFin animations, Performance, TV Mode and Artwork. Existing appearance and case controls remain available in their relevant sections. Home order/visibility, library preferences, performance preset and static view are persisted in `retrofin:settings` in localStorage. This is a local browser profile, not a server user profile.

Performance uses 192px initial Cover Engine art and 640px selected art, shortens default animation and removes permanent case shadows. Balanced (default) uses 400px initial and 1280px selected art. Showcase uses 640px initial and 1280px selected art with stronger shelf material. Individual animation, material, case size and accent controls remain independent. Reduced motion from the operating system takes priority over case animation.

Profile, Playback, Subtitles and Remote control categories explain the Jellyfin connection needed. Admin Dashboard and Metadata Manager are not exposed as actions without authorization. Quick Connect and Sign Out also await a real session. These are not simulated administrative functions. RetroFin Lite may use native Jellyfin Web for those functions; Full needs authenticated implementations or explicit handoff.

## Jellyfin Web audit

Theme, branding, local Home order, layout, hover, case animation and focus motion belong to RetroFin. Jellyfin supplies access to libraries, server administration, credentials and Quick Connect. Dashboard and Metadata Manager need a connected, permitted account. Sign Out needs an authenticated session. [Managing users](https://jellyfin.org/docs/general/server/users/adding-managing-users/) · [Quick Connect](https://jellyfin.org/docs/general/server/quick-connect/)

The local player remains simulated. Playback quality, audio and subtitle defaults, device profiles and transcoding belong to the future playback adapter and the server. RetroFin currently exposes motion and Disc Launch controls that affect the demo. [Codec support](https://jellyfin.org/docs/general/clients/codec-support/) · [Transcoding](https://jellyfin.org/docs/general/post-install/transcoding/)

Jellyfin Web CSS customization can restyle the Web interface. RetroFin's catalog, CSS 3D behavior, interaction state and player handoff need application code. A Fire TV browser review establishes neither native app installation nor the device's media capabilities. [CSS customization](https://jellyfin.org/docs/general/clients/css-customization/) · [Supported clients](https://jellyfin.org/docs/general/clients/index.html)

A saved Server branding selection shows the configured display name with the compact mark. A new profile uses the RetroFin wordmark. A display-name environment value alone does not opt a profile into Server branding.
