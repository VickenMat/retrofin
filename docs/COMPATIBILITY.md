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


## Integration Gamma verification boundary

Gamma matches the published Jellyfin 12.1 API for discovery, viewer authentication, user library views, item paging, resume, seasons, episodes, Live TV discovery and bounded images. Browser tests use an isolated loopback fixture with a non-admin account and synthetic media. The fixture verifies error handling and the native Web redirect shape. Jellyfin Web v12.1's tagged router provides the native details path. Server behavior across real reverse proxies, authentication providers, policies and catalogs still requires explicit live authorization. [Jellyfin 12.1 OpenAPI](https://sgp1.mirror.jellyfin.org/main/openapi/stable/jellyfin-openapi-12.1.json) · [Jellyfin Web v12.1 router](https://github.com/jellyfin/jellyfin-web/blob/v12.1/src/components/router/appRouter.js)

The adapter accepts the 12.x and 10.11 version families. Audio and subtitle language facets are conditional in 12.x. The 10.11 handoff opens Jellyfin Web home. Physical Fire TV, iPhone and Windows hardware remain a separate acceptance step. In-app streaming, SyncPlay, casting and native Fire TV deployment are outside this catalog integration.
