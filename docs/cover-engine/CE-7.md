# CE-7 administration

Run `npm run cover:dev` and open the printed admin URL. It defaults to `http://127.0.0.1:3210/admin`. If that port is occupied, choose a free one, for example `COVER_ENGINE_PORT=3217 npm run cover:dev`. This launch mode uses `.cover-engine-data/dev` by default. Set `COVER_ENGINE_DATA` to choose another directory.

The page opens a 30-minute local development session without asking for a token. Use **Retry local session** after expiry, or reload to establish a new session. Direct access requires a browser that sends same-origin Fetch Metadata. Normal `npm run cover:serve` and the Docker prototype use token sign-in. Startup rejects the development flag with container binding or `NODE_ENV=production`.

The server issues a random session cookie per login and clears sessions on restart. The local cookie name includes the listening port, which keeps sessions separate when another Cover Engine is running on the same hostname. Cookies are host scoped, `HttpOnly`, `SameSite=Strict`, and scoped to `/v1`. The development bootstrap requires `POST`, the exact request origin, the admin header, same-origin Fetch Metadata, an allowed loopback Host at the actual port, direct loopback peer and listener addresses, and no forwarding headers. The session still goes through server-side authorization. Use this mode on a trusted development workstation with direct browser access. [MDN Fetch Metadata](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site), [MDN cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)

## Artwork workflow

- **Overview** reports actual catalog, artwork, import, and job counts.
- **Library** searches and pages stored artwork. The case preview displays each available surface and its provenance. If the front uses a basic catalog poster, the preview labels that surface and still shows stored back, spine, and disc art.
- **Wanted** filters missing authentic or usable art. Select titles for explicit generation, ignore or restore warnings, jump to Import, or open a case preview.
- **Queue** shows watched import and generation jobs. Retry failed jobs or request work for a title using one of the existing templates.
- **Review** supports candidate inspection, crop correction, approval, and pinning.
- **Import**, **Providers**, and **Settings** expose the watched directories, provider state, and active catalog policy.

## Catalog handoff

CE-7 retains the [version 1 snapshot](CE-6.md). The upstream adapter supplies an authorized snapshot of movies, series, seasons, and collections with stable IDs. A season can reference its series through `seriesId`. Represent separate editions with stable edition IDs and an edition label. Keep IDs consistent across subsequent exports and sidecars. The import path loads a snapshot on startup with a 50,000-item or 32 MiB limit. Publish a complete snapshot with an atomic rename before restarting the service.

The admin title picker queries by title, year, stable ID, edition or genre and only downloads a page of options. The catalog API can query seasons by `seriesId`. Wanted derives inventory from bulk database reads and reuses the projection until SQLite records a change. Bulk requests can retrieve the matching ID list in one call. The existing unpaged API response shapes remain available to earlier callers.

The Cover Engine supplies metadata and artwork presentation to administrators through its own local service. A future Jellyfin bridge still owns server discovery, authentication, user permissions, and poster display. Application code should render each manifest texture independently. In particular, use the user's existing poster for a null front while reading any back, spine, and disc URLs supplied by v1. The Cover Engine admin consumes these surfaces independently. Other viewers can adopt the same behavior through the v1 API.

## Deployment status

One generation worker remains the default. The existing Compose setup keeps token sign-in and the same loopback host port publication. Configuration validation and native service tests were run. The local browser tooling was unavailable, and there are no CE-7 browser screenshots. Container runtime and live NAS measurements remain deployment checks.
