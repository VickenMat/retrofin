# Cover Engine NAS deployment

Start with Eco on the UGREEN DXP4800 Plus. Create a separate Compose project and keep its published port on loopback. The configuration uses a multi-stage Node 24 image, UID 1000 during runtime, an isolated persistent data volume, read-only import mounts, a health check, a 60-second shutdown grace period, a read-only root filesystem, a dedicated temporary filesystem and rotated container logs. [Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage/), [Compose service configuration](https://docs.docker.com/reference/compose-file/services/), [Docker local logging](https://docs.docker.com/engine/logging/drivers/local/).

## First deployment

1. Check out the verified CE-9 branch on the NAS. Prepare a dedicated artwork import folder, separate from any media library. Confirm UID 1000 can read it. Prepare an administrator secret file outside the checkout, owned by UID 1000 with mode `0400` or `0600`. Use a random secret of at least 32 bytes. Store a reference to it in the operator's password manager.
2. Configure the base Compose service and validate the rendered configuration.

   ```sh
   export COVER_ENGINE_IMPORTS=/srv/retrofin/imports
   export COVER_ENGINE_ADMIN_SECRET=/srv/retrofin/secrets/admin
   docker compose -f cover-engine/compose.yaml config --quiet
   docker compose -f cover-engine/compose.yaml build
   docker compose -f cover-engine/compose.yaml up -d
   docker compose -f cover-engine/compose.yaml ps
   curl --fail http://127.0.0.1:3210/health
   ```

3. Log in at `http://127.0.0.1:3210/admin` on the NAS, or through an SSH local forward using the same local port. Free port 3210 on the review machine first if a development engine is occupying it. For LAN administration, put a trusted HTTPS reverse proxy in front of the service, set `COVER_ENGINE_PUBLIC_ORIGIN` to that exact HTTPS origin, and preserve its Host header. Keep the backend bound to the local host port and restrict proxy access to the intended network. The token cookie is Secure on the configured HTTPS origin. The development session is disabled in the production container.
4. In **Import**, add `/imports` or a subdirectory if watched imports are desired. Process a small test batch, monitor per-container RSS and CPU, and compare with ordinary Jellyfin playback or a representative transcode before increasing processing concurrency.

## Connect Jellyfin

1. Create an enabled non-admin Jellyfin account and give it only the intended test library. Approve the exact HTTPS origin in Compose. For the first connection, use the base Compose service so that the UI can manage the credential.

   ```sh
   export COVER_ENGINE_JELLYFIN_ALLOWED_ORIGINS=https://jellyfin.example.invalid
   docker compose -f cover-engine/compose.yaml config --quiet
   docker compose -f cover-engine/compose.yaml up -d
   ```

2. Open **Jellyfin** and enter the full URL including any reverse-proxy base path. Click **Approve origin and test** and confirm the exact origin. Inspect the server name and version, then enter the dedicated username and password under **Verify account and discover libraries**. The service writes only the scoped token to `credentials/jellyfin-user.json` inside the private data volume. Use a separate volume for a different server or account.
3. Select one test library and click **Preview library scope**. Save the selection and run **Synchronize**. Review the completed results, grouping and permissions in **Overview**, **Library** and **Wanted**. A Collections view classified as Other can be selected when the account can access it. Click **Mark manual sync reviewed** to unlock the optional schedule for that scope.
4. The older Jellyfin override remains available for operators who prefer a startup-mounted password or scoped user token. Use either startup configuration or UI credential storage. For a preauthorized frontend service, add `-f cover-engine/compose.integration.yaml` and set `COVER_ENGINE_ARTWORK_GRANT_SECRET` to the protected host signing secret. Project A needs the same key through its own server configuration and must authorize every item access. See the [frontend contract](FRONTEND-CONTRACT.md).
5. Use the Eco profile and start with a 30-minute or longer schedule. Compare several syncs and an artwork batch with normal Jellyfin playback on the actual Linux NAS before committing to unattended service. Check restart, backup and rollback independently.

## Environment and storage

| Setting | Effect |
| --- | --- |
| `COVER_ENGINE_PORT` | Loopback host and container service port. Default 3210. Use a different port and a distinct Compose project and volume for an isolated test. |
| `COVER_ENGINE_IMPORTS` | Existing host path mounted read-only at `/imports`. The container accepts watched roots only under this path. |
| `COVER_ENGINE_ADMIN_SECRET` | Host administrator secret file used by Compose. |
| `COVER_ENGINE_ADMIN_TOKEN_FILE` | Runtime path for the administrator token file. Required in production. |
| `COVER_ENGINE_PUBLIC_ORIGIN` | Exact optional HTTPS reverse-proxy origin. An empty value limits accepted Hosts to the loopback names and service port. |
| `COVER_ENGINE_PROFILE` | `eco` (default), `balanced` or `ultra`. The existing `performance` value remains a four-worker alias. |
| `COVER_ENGINE_GENERATION_WORKERS` | Optional override within the selected profile. Eco allows 1, Balanced up to 2, and Performance up to 4. The processing budget is shared across image operations. |
| `COVER_ENGINE_DERIVATIVE_LIMIT_MIB` | Tracked derivative limit, default 4096 MiB. New growth is rejected when the budget is exhausted. Existing references can keep the store over a newly lowered limit. |
| `COVER_ENGINE_CPUS`, `COVER_ENGINE_MEMORY` | Compose CPU and memory limits. Defaults are 1.5 CPUs and 768 MiB. |
| `COVER_ENGINE_JELLYFIN_ALLOWED_ORIGINS` | Comma-separated exact HTTPS origins the UI is allowed to contact. Leave empty to keep browser setup disabled. |
| `COVER_ENGINE_IMPORT_ALLOWED_ORIGINS` | Optional comma-separated exact public HTTPS origins for administrator-authorized direct raster URL imports. Leave empty to use file imports only. |
| `COVER_ENGINE_ARTWORK_GRANT_SECRET`, `COVER_ENGINE_ARTWORK_GRANT_SECRET_FILE` | Protected signing-key host path for the Compose integration override or runtime path for a direct launch. Must differ from the administrator token. |
| `COVER_ENGINE_JELLYFIN_URL` | Trusted Jellyfin HTTPS URL and optional base path. Only IPv4 loopback fixtures allow HTTP. |
| `COVER_ENGINE_JELLYFIN_USERNAME` | Dedicated scoped Jellyfin user for password authentication. |
| `COVER_ENGINE_JELLYFIN_SECRET` | Host password file for the Compose override. |
| `COVER_ENGINE_JELLYFIN_PASSWORD_FILE`, `COVER_ENGINE_JELLYFIN_TOKEN_FILE` | Runtime paths for mutually exclusive password or token methods. |
| `COVER_ENGINE_JELLYFIN_DEVICE_ID` | Optional stable adapter device identifier. |
| `COVER_ENGINE_DATA` | Required persistent runtime storage. Compose sets `/var/lib/retrofin`. |
| `COVER_ENGINE_CATALOG` | Optional local version 1 catalog snapshot for direct launches. Use this only without a configured Jellyfin adapter. |

One service process may own a data volume at a time. The entrypoint uses a separate SQLite lock file released by the OS when that process exits. Stop the older Cover Engine process before migrating its volume. The volume contains `cover.sqlite`, SQLite journals and `objects/`, which holds immutable originals and content-addressed derivatives. Derivative writes reserve their byte count against `COVER_ENGINE_DERIVATIVE_LIMIT_MIB` before processing. **Settings → Check reclaimable space** previews expired orphan derivatives and interrupted temporary writes. Compose defaults `COVER_ENGINE_CACHE_RETENTION_HOURS` to 24. Temporary writes have a minimum grace period of 24 hours. Deletion requires an admin request and a fresh check. Originals, pinned files, previous approvals and referenced candidates, including rejected records, are retained. The derivative limit is separate from the filesystem quota and from Docker's rotated container logs. Cover Engine requires no Jellyfin media mount.

## Backup, upgrade and rollback

- Stop only the Cover Engine service. In the commands below include the Jellyfin override when the project uses it. Keep a protected backup of the complete volume, restoring it to the same container path because artwork records use absolute paths. Record the branch commit and save secret files and Compose environment separately.

  ```sh
  umask 077
  docker compose -f cover-engine/compose.yaml stop cover-engine
  docker compose -f cover-engine/compose.yaml run --rm --no-deps -T --entrypoint tar cover-engine \
    -C /var/lib/retrofin --exclude='./.cover-engine-owner.sqlite*' -czf - . > cover-engine-backup.tar.gz
  tar -tzf cover-engine-backup.tar.gz >/dev/null
  ```

- Build the candidate commit and start it against a restored copy of the volume in a separate Compose project, with a separate loopback port mapping and compatible Host configuration. Verify health, sign-in, manifest v1, watched directory configuration and artwork retrieval before switching. Keep the pre-upgrade data and image. The data backup includes the UI-managed Jellyfin token, so store it as protected credential material.
- For rollback, stop the upgraded service, restore the pre-upgrade backup into a fresh volume using the prior image and the same container data path, and verify health and selections. To populate a fresh volume, use `docker compose -p cover-engine-restore … run --rm --no-deps -T --entrypoint tar cover-engine -C /var/lib/retrofin -xzf - < cover-engine-backup.tar.gz`. The separate project has its own named volume. Retain the upgraded volume until rollback is verified. Never use `down -v` during an upgrade or rollback.


## Verified local container exercise

CE-11 built and ran under local Linux/amd64 emulation and passed its health probe on port 43211. A synthetic pinned artwork record survived a graceful restart. The runtime refused a second owner of the same volume. A stopped-volume backup restored into a fresh volume at the same container data path, and the restored service on port 43212 returned the same pinned artwork. An actual Intel NAS deployment and playback-coexistence test remain separate.

## CE-20 on UGREEN NASync DXP4800 Plus

UGOS Pro provides Docker and a Compose project view on this model. Use `cover-engine/compose.yaml` and optionally `cover-engine/compose.integration.yaml` for the Project A bridge. Choose a fresh project name, a loopback port and a local persistent volume. The integration override needs the separate grant file as well as a protected administrator token file. Mount both files read-only and make them readable to the runtime UID 1000 with the narrowest host permissions your NAS supports. Keep import directories separate and read-only to the container. Preserve `/var/lib/retrofin` as the restore target. [UGREEN Docker and Compose guide](https://ai.ugreen.com/blogs/knowledge/docker-docker-compose-ugreen-nas)

The default Compose limits are 1.5 CPUs, 768 MiB, 128 PIDs and 64 MiB temporary space. Keep Eco at one worker while the NAS is shared with Jellyfin. Balanced defaults to two and Performance or Ultra to four. The optional worker setting can reduce the profile's maximum. These settings affect the background engine and leave Jellyfin hardware acceleration and libraries under the owner's existing configuration. The runtime filesystem is read-only, the service is non-root, logging rotates, and the stop grace period is 60 seconds. Bulk generation and scheduled sync start disabled. Confirm NAS playback responsiveness before changing the resource limits.

Start on the private host with token sign-in. If remote administration is needed, place the existing authenticated TLS reverse proxy in front of the listener and set the exact `COVER_ENGINE_PUBLIC_ORIGIN`. Configure `COVER_ENGINE_JELLYFIN_ALLOWED_ORIGINS` only for the exact HTTPS Jellyfin origin. A publicly accessible artwork port is unnecessary when Project A can reach the service on a trusted local route. Back up the stopped volume and keep the previous image before changing versions. Current schema updates are additive. Rolling back to the previous image uses the previous backup because older versions do not understand the newer queue setting and secondary disc slots.

CE-20 was exercised in an isolated Linux/amd64 container on an Apple Silicon Mac. A fictional pinned asset, its signed shelf receipt and validator survived graceful restart and restoration to a separate fresh volume. The restored SQLite database passed `PRAGMA integrity_check`. This establishes the container/volume workflow under emulation. Physical NAS throughput, sustained resource pressure and media playback coexistence remain to be tested on the actual hardware.
