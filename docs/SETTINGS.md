# Settings and profiles

RetroFin saves display and browsing preferences in the local browser. Use the Settings button in the top bar.

| Category | What it controls |
| --- | --- |
| Account & server | Read-only Jellyfin sign-in, connection testing, sign-out, and Cover Engine status. After expiration, the server address is available for reconnecting. |
| Appearance | Theme, branding, shelf material and light, case plastic color, backdrop quality, and poster fallback. Case material leaves the package dimensions and approved print in place. |
| Browsing | Default Cover, Spine, or Showcase, Genre or A–Z, 100, 200, or 500 titles per page, one to five shelves per genre, case size, and shelf spacing. It also contains Home section order and local category names and photos. |
| Physical media | Default, library and title packaging preferences. Title overrides live under Media information. This preserves the selected digital version and authorized textures. |
| Playback | Off, Quick, or Cinematic Disc Launch. Native Jellyfin handles playback and controls audio tracks, subtitles, and streaming quality. |
| Performance & storage | Eco, Balanced, and Ultra presets, shelf image quality, nearby prefetch, and the owner-enabled poster cache. |
| Accessibility & controls | Static cases, automatic rotation and opening, hover lift, focus behavior, desktop or 10-Foot presentation, and motion settings. The operating system’s reduced-motion preference takes priority. |
| Advanced | Diagnostics, fictional case overrides, session-local wrap inspection, and settings export, import, and reset. |

The top bar changes the current view. The default view in Browsing applies on a new load. Existing library page-size selections take precedence over the newly saved default. Local category editing can also be opened from the library controls.

The versioned settings export contains display and browsing defaults and Home order. Credentials, the server address, automatic preparation consent, viewer-scoped IDs, private category photos, caches and diagnostic traces stay outside the export. Imported values are validated. Resetting preferences leaves the authenticated Jellyfin session in place.

The poster job is available when the preview owner enables it. Start it explicitly. Pause and Resume retain progress across navigation. After a gateway restart, Resume verifies the current catalog and restores the saved position for the same plan. Cancel stops the current job and keeps existing cached images. The disk limit applies to cached payload and the engine removes expired and least-recently-used images. Decoded images remain in the browser’s bounded mounted shelf window. See the [integration guide](INTEGRATION.md#live-lambda-review).

## Jellyfin responsibilities

Native Jellyfin owns account permissions, Quick Connect, administration, playback, audio and subtitle selection, streaming quality and playback progress. The current integrated RetroFin preview supports a dedicated non-administrator viewer. The fictional demo keeps its favorites, watched state and playback simulation local. [Jellyfin users](https://jellyfin.org/docs/general/server/users/adding-managing-users/) · [Quick Connect](https://jellyfin.org/docs/general/server/quick-connect/)
