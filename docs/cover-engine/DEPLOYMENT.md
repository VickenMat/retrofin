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

1. Establish the Jellyfin HTTPS URL and trusted CA. In Jellyfin, create a dedicated non-administrator account and limit it to the Movies, Shows and Collections libraries intended for RetroFin. Give the account access to the real Collections view even if it is classified as Other. A narrow collection isolated to test content is a useful first verification.
2. Put its password in a protected file readable by UID 1000, using mode `0400` or `0600`. Keep both the password file and Cover Engine administrator secret outside the source tree.
3. Supply the trusted URL, scoped username and secret file to the Jellyfin Compose override.

   ```sh
   export COVER_ENGINE_JELLYFIN_URL=https://jellyfin.example.invalid
   export COVER_ENGINE_JELLYFIN_USERNAME=cover-reader
   export COVER_ENGINE_JELLYFIN_SECRET=/srv/retrofin/secrets/jellyfin-password
   docker compose -f cover-engine/compose.yaml -f cover-engine/compose.jellyfin.yaml config --quiet
   docker compose -f cover-engine/compose.yaml -f cover-engine/compose.jellyfin.yaml up -d
   ```

   Replace the example URL and paths with the real settings. The browser shows the configured URL, server identity and diagnostics. It never accepts or displays the Jellyfin password. Direct launches can also use `COVER_ENGINE_JELLYFIN_TOKEN_FILE` with a scoped user token in place of both username and password file. The adapter uses the configured origin, disallows redirects and validates the active account on each synchronization.

4. In **Jellyfin**, run **Test connection**. Check the server name, reported version and accessible libraries. Select a small library, save, and run **Synchronize**. Verify counts and artwork availability in **Overview**, **Library** and **Wanted**. Expand the selection and schedule after the first pass. Use Project A's own access controls to verify a browsing user cannot access excluded libraries.
5. Start with a 30-minute or longer schedule. Watch container memory during multiple synchronizations and check playback responsiveness. Treat fresh large-catalog startup, backup and rollback as separate acceptance checks before enabling unattended NAS operation.

## Environment and storage

| Setting | Effect |
| --- | --- |
| `COVER_ENGINE_IMPORTS` | Existing host path mounted read-only at `/imports`. The container accepts watched roots only under this path. |
| `COVER_ENGINE_ADMIN_SECRET` | Host administrator secret file used by Compose. |
| `COVER_ENGINE_ADMIN_TOKEN_FILE` | Runtime path for the administrator token file. Required in production. |
| `COVER_ENGINE_PUBLIC_ORIGIN` | Exact optional HTTPS reverse-proxy origin. An empty value limits accepted Hosts to the loopback names and service port. |
| `COVER_ENGINE_PROFILE` | `eco` (default), `balanced` or `performance`. |
| `COVER_ENGINE_GENERATION_WORKERS` | Optional override within the selected profile. Eco allows 1, Balanced up to 2, and Performance up to 4. The processing budget is shared across image operations. |
| `COVER_ENGINE_DERIVATIVE_LIMIT_MIB` | Tracked derivative limit, default 4096 MiB. New growth is rejected when the budget is exhausted. Existing references can keep the store over a newly lowered limit. |
| `COVER_ENGINE_CPUS`, `COVER_ENGINE_MEMORY` | Compose CPU and memory limits. Defaults are 1.5 CPUs and 768 MiB. |
| `COVER_ENGINE_JELLYFIN_URL` | Trusted Jellyfin HTTPS URL and optional base path. Only IPv4 loopback fixtures allow HTTP. |
| `COVER_ENGINE_JELLYFIN_USERNAME` | Dedicated scoped Jellyfin user for password authentication. |
| `COVER_ENGINE_JELLYFIN_SECRET` | Host password file for the Compose override. |
| `COVER_ENGINE_JELLYFIN_PASSWORD_FILE`, `COVER_ENGINE_JELLYFIN_TOKEN_FILE` | Runtime paths for mutually exclusive password or token methods. |
| `COVER_ENGINE_JELLYFIN_DEVICE_ID` | Optional stable adapter device identifier. |
| `COVER_ENGINE_DATA` | Required persistent runtime storage. Compose sets `/var/lib/retrofin`. |
| `COVER_ENGINE_CATALOG` | Optional local version 1 catalog snapshot for direct launches. Use this only without a configured Jellyfin adapter. |

The volume contains `cover.sqlite` and SQLite journals, and an `objects/` tree logically divided into immutable originals and content-addressed derivatives. Cache accounting covers existing referenced derivatives and files written by CE-9. Old untracked derivative files can be detected by the cleanup scan. New byte reservations are enforced before derivative writes. Cleanup removes orphan derivatives and preserves all records, originals and sources. Keep an independent storage quota or alert for originals and database growth. Container logs live in Docker's rotated logging store. The service never needs a Jellyfin media mount.

## Backup, upgrade and rollback

- Stop only the Cover Engine service. In the commands below include the Jellyfin override when the project uses it. Keep a protected backup of the complete volume, restoring it to the same container path because artwork records use absolute paths. Record the branch commit and save secret files and Compose environment separately.

  ```sh
  umask 077
  docker compose -f cover-engine/compose.yaml stop cover-engine
  docker compose -f cover-engine/compose.yaml run --rm --no-deps --entrypoint tar cover-engine \
    -C /var/lib/retrofin -czf - . > cover-engine-backup.tar.gz
  tar -tzf cover-engine-backup.tar.gz >/dev/null
  ```

- Build the candidate commit and start it against a restored copy of the volume in a separate Compose project, with a separate loopback port mapping and compatible Host configuration. Verify health, sign-in, manifest v1, watched directory configuration and artwork retrieval before switching. Keep the pre-upgrade data and image.
- For rollback, stop the upgraded service, restore the pre-upgrade backup into a fresh volume using the prior image and the same container data path, and verify health and selections. To populate a fresh volume, use `docker compose -p cover-engine-restore … run --rm --no-deps -T --entrypoint tar cover-engine -C /var/lib/retrofin -xzf - < cover-engine-backup.tar.gz`. The separate project has its own named volume. Retain the upgraded volume until rollback is verified. Never use `down -v` during an upgrade or rollback.
