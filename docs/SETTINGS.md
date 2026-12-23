# Settings and profiles

Settings are arranged into Profile, Display, Home, Playback, Subtitles, Accessibility, Remote control, RetroFin appearance, RetroFin browsing, RetroFin animations, Performance, TV Mode and Artwork. Existing appearance and case controls remain available in their relevant sections. Home order/visibility, library preferences, performance preset and static view are persisted in `retrofin:settings` in localStorage. This is a local browser profile, not a server user profile.

Performance uses 192px initial Cover Engine art and 640px selected art, shortens default animation and removes permanent case shadows. Balanced (default) uses 400px initial and 1280px selected art. Showcase uses 640px initial and 1280px selected art with stronger shelf material. Individual animation, material, case size and accent controls remain independent. Reduced motion from the operating system takes priority over case animation.

Profile, Playback, Subtitles and Remote control categories explain the Jellyfin connection needed. Admin Dashboard and Metadata Manager are not exposed as actions without authorization. Quick Connect and Sign Out also await a real session. These are not simulated administrative functions. RetroFin Lite may use native Jellyfin Web for those functions; Full needs authenticated implementations or explicit handoff.
