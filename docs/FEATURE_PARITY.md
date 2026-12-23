# Jellyfin Web feature parity audit — Web v12.4

Audited 2026-12-23 against the [Jellyfin Web v12.4 release](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.4), [Jellyfin 12.0 release notes](https://jellyfin.org/posts/jellyfin-release-12.0/), [Jellyfin Web source](https://github.com/jellyfin/jellyfin-web/tree/v12.4), [server library documentation](https://jellyfin.org/docs/general/server/libraries/), [user permissions](https://jellyfin.org/docs/general/server/users/adding-managing-users/), and [Quick Connect](https://jellyfin.org/docs/general/server/quick-connect/). This is a product inventory, not a line-by-line comparison of every Web component. The owner's Jellyfin screenshots were not available in this worktree. Server features depend on the deployed server version, library configuration and user privileges. RetroFin Full currently has an authenticated Cover Engine artwork bridge, but no Jellyfin library or playback connection.

Status terms: **Tested** = implemented and automated tests pass with local data; **Mock** = working demo using fictional data; **Planned** = requires Full integration; **Native handoff** = use Jellyfin Web in Lite or a future explicit link in Full; **Server** = requires server feature/permission; **Unsupported** = deliberately absent from standalone Full.

| Area | Jellyfin Web capability | RetroFin Full status | Next integration step |
| --- | --- | --- | --- |
| Navigation | Home, libraries, search, details, favorites, continue watching | Tested with fictional data | Fetch authorized libraries and route by server IDs. |
| Navigation | Collections, playlists, genres, people | Collections/genres Mock; playlists/people Planned | Add server queries and details routes. |
| Library toolbar | Item count, play all, shuffle, alpha picker, reset filters | Tested UI; playback Mock | Map actions to Jellyfin play queue. |
| Library sort | Name, random, community/critic rating, dates, parental rating, release date, runtime | Tested local stable sorts with fictional metadata | Map per-library sort keys to server API; hide unsupported keys. |
| Library filters | Played/unplayed, in progress, favorites, series status, features, video type, genre, rating, tags, year, resolution, dynamic range, audio/subtitle language | Tested composable local filters; values Mock | Query server facets and apply server-side filters. Some options depend on metadata and media type. |
| RetroFin filters | Case type, artwork availability, authenticity | Tested local filters | Join Cover Engine manifest state to server results. |
| Display | Cover, Spine, Showcase, density, case size, material/accent | Tested local preferences | Add authenticated user preference sync if supported. |
| Home | Section visibility/order, Continue Watching, Movies, TV Shows, Collections, Live TV | Tested local preferences; cards Mock | Populate sections from server and user configuration. |
| Playback | Play/resume, queue, quality, audio track, versions, chapters, trailers, SyncPlay | Play/resume/toolbar Mock; others Planned | Integrate Jellyfin session/player and capability checks. |
| Subtitles | Language, track, styling and per-library subtitle preferences | Planned | Preserve Web/server defaults; expose only supported controls. Jellyfin 12 moved server subtitle defaults to each library. |
| Account | Profile, password, sign out, device sessions | Profile page Mock; other operations Planned | Authenticated session and account API. |
| Quick Connect | Sign-in/authorization where enabled | Server | Show only after server capability and session checks. |
| Remote playback | Cast/control other sessions, SyncPlay | Server | Gate by user permissions and device/session discovery. |
| Live TV | Guide, channel playback, recording, DVR | Channel cards Mock; guide/DVR Planned | Require configured tuner and user Live TV permissions. |
| Administration | Dashboard, metadata manager, user/library/recording management | Unsupported in standalone Full; Native handoff in Lite | Add authorized handoff only after admin claim verification. Never fake admin actions. |
| Accessibility | Keyboard, focus visibility, reduced motion, television directional navigation | Tested in Chrome | Audit with screen reader and physical remote. |
| Additional libraries | Music, books, photos, music videos | Unsupported in this movie/TV milestone | Product decision and dedicated layouts. |

Jellyfin Web v12.4 release notes confirm its alpha picker, infinite scrolling, library toolbar and reset-filter changes in the 12.x line. Exact sorting and filtering support differs by library type and server metadata. The current RetroFin controls are local prototype behavior and do not imply a connected server can perform every combination. RetroFin Lite can retain native Jellyfin Web functionality through CSS customization; RetroFin Full must implement or explicitly delegate each exposed operation.
