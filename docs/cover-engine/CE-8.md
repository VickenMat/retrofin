# CE-8 Jellyfin catalog

CE-8 maintains a read-only administrative catalog scoped to one enabled, non-admin Jellyfin account and the libraries explicitly selected in Cover Engine. Catalog synchronization never requests image bytes. Ordinary artwork and manifest requests use the local catalog only. The adapter reads from the installed service when explicitly configured. With no adapter configuration the existing fixture or snapshot workflow still works.

The supported schema families are 10.11 and 12. CE-8 checks the server version and probes account, libraries and a scoped item query before listing selected titles. The browser and integration tests use an isolated HTTP fixture modeled on the published schemas. Jellyfin Server and Jellyfin Web are separate deployments and their actual versions remain unverified. [10.11.11 OpenAPI](https://sgp1.mirror.jellyfin.org/main/openapi/stable/jellyfin-openapi-10.11.11.json), [12.1 OpenAPI](https://sgp1.mirror.jellyfin.org/main/openapi/stable/jellyfin-openapi-12.1.json), [Jellyfin 12 API changes](https://jellyfin.org/posts/jellyfin-release-12.0/)

## Before connecting your Jellyfin server

1. Authorize a separate live connectivity check. In Jellyfin, record **Server version** from its Dashboard and **Web client version** from the web client's About information. Verify each independently. Cover Engine's connection check reports the version returned by `/System/Info/Public`.
2. Use an HTTPS Jellyfin URL with a trusted certificate and any required reverse-proxy base path. Create a dedicated enabled non-admin account with access to only the intended movie and TV libraries. A server-wide API key cannot substitute for this account.
3. Store a user-scoped access token or the dedicated account password in an owner-readable file, such as mode `0400` or `0600`. Keep it outside the repository. Set the following process environment variables directly or mount the credential file read-only. Keep the install device ID stable. The password path logs in through Jellyfin's documented user authentication endpoint. The alternative token path uses an existing user session and checks its identity.

   | Variable | Use |
   | --- | --- |
   | `COVER_ENGINE_JELLYFIN_URL` | Trusted HTTPS origin and optional path. Only IPv4 loopback tests allow plain HTTP. |
   | `COVER_ENGINE_JELLYFIN_DEVICE_ID` | Stable device identifier unique to this Cover Engine install. |
   | `COVER_ENGINE_JELLYFIN_TOKEN_FILE` | Path to the protected user access token file. |
   | `COVER_ENGINE_JELLYFIN_USERNAME` and `COVER_ENGINE_JELLYFIN_PASSWORD_FILE` | Alternative dedicated-account login and protected password file. |
   | `COVER_ENGINE_DATA` | Dedicated writable data directory on local storage, separate from existing development state. |

4. For Docker, pass these settings in a locally managed Compose override and keep the import mount read-only. Keep the catalog database and artwork cache on the same local NAS storage as the server process. Use ordinary token sign-in for the container. Compile and run the image and validate the real account and permissions before enabling a recurring schedule. The supplied 768 MiB memory limit needs checking for large catalogs, particularly while artwork workers run.
5. Open **Jellyfin** in Cover Engine, **Test connection**, select only the libraries you want, save, and **Synchronize**. Check the count, a few titles and season IDs, and confirm excluded items stay inaccessible. Decide whether to enable scheduled sync after the first manual review. Use a fresh data directory for a different server or account.

## Sync and artwork

On first use, and at least daily when syncing regularly, Cover Engine does a full scan. An incremental sync reads the current scoped inventory, including IDs and revisions. It fetches item details for new or changed entries in batches of at most 64 and reuses unchanged catalog records. If the server provides no revision, Cover Engine fetches the item again. Scoped enumeration is required even for unchanged catalogs so that removals and access changes can be detected. A cancelled run or incomplete page sequence cannot publish a partial catalog. Removed or unavailable titles leave the active catalog. Their stored artwork and pins are retained for later reappearance or administrator recovery.

Each title uses its Jellyfin item ID. Alternate media sources stay under that ID, with source IDs, names and available dimensions for inspection. Watched matches for grouped versions require review. Resolution selects the initial visual case for movies, and series, seasons and collections have dedicated suggestions. You can override the case under **Library → Case surfaces** for an item. Case overrides and pins survive catalog refreshes. Episode metadata is collected for season guides and does not produce ordinary Wanted rows. Libraries and episodes are scoped by the same query account.

Published records feed Wanted, artwork eligibility, watched import and generation. A source poster tag enables basic cover presentation in the manifest. Authorized front, back, spine and disc records remain independent. Automatic library sync never generates covers. Use Wanted or Queue to request generation explicitly. The completeness metric counts titles with usable front, back, spine and disc surfaces; a known Jellyfin poster satisfies the front. Catalog sync stores image tags and backdrop indices, while Project A can retrieve images using its own authorized Jellyfin client.

The catalog is an administrative snapshot for one service account, and a revocation is detected on the next connection or synchronization attempt. Browser clients serving individual Jellyfin users must check those users' item permission before using the Cover Engine manifest or serving any texture. CE-8 does not add a multi-user Jellyfin identity broker. No production endpoint or account was accessed during development.
