# Jellyfin integration research

Research checked 2026-12-22. These are options, not claims of tested compatibility.

| Route | Strength | Cost and risk | Licensing |
| --- | --- | --- | --- |
| Maintained Jellyfin Web modification | Retains existing player, authentication and many media flows | Ongoing upstream merges; changes can break with releases; distribution and client packaging need tests | Jellyfin Web is GPL-2.0; a derivative distribution must satisfy that license. |
| Standalone API client | Full visual and architecture control | Must implement auth, permissions, search, metadata and playback parity; higher security and maintenance burden | RetroFin code can use its own license, subject to SDK and dependency licenses. |
| Existing Web extension mechanisms | Potentially smallest change | Custom CSS changes appearance only; configuration can add links. No general supported UI plugin contract was established in this research. | Theme assets and code require individual license review. |

Current recommendation: prototype independently, then run a compatibility spike comparing a version-pinned Web modification with a standalone client. Use supported Custom CSS for RetroFin Lite. Avoid runtime script injection or patching a deployed Web bundle.

Sources: [Jellyfin CSS customization](https://jellyfin.org/docs/general/clients/css-customization.html), [Web configuration](https://jellyfin.org/docs/general/clients/web-config.html), [Jellyfin Web repository and GPL-2.0](https://github.com/jellyfin/jellyfin-web), [Jellyfin Web contribution architecture](https://github.com/jellyfin/jellyfin-web/blob/master/CONTRIBUTING.md), [server plugin overview](https://jellyfin.org/docs/general/server/plugins/).

## Compatibility spike exit criteria

Document tested Jellyfin versions and browser versions. Verify login, libraries and user permissions; sorting/filtering/search; details, seasons and episodes; media versions and streams; resume, chapters and subtitles; playback and progress; logout; and upgrade behavior. Record any feature that cannot be preserved before selecting the Full route.
