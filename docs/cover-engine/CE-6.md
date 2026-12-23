# CE-6 artwork administration

Open the admin URL printed by `npm run cover:serve` and sign in with the terminal token. In **Wanted artwork**, switch between missing usable artwork and missing authentic artwork, then narrow the list by search, surface, media type, case format, or review status. Counts show open warnings per surface across the catalog. Sorting and pagination apply to the filtered list. A season packaging warning tracks completion of all three cover panels on a season item.

Select an item's **Import** action to open the upload form for that item. Choose an artwork type, upload, inspect the candidate and adjust wrap crop boundaries when needed. Confirm the candidate and optionally pin it. Review candidates from Wanted or the artwork library. Retry generation from the item's row or the generation queue and retry failed watched imports from the processing queue. Use **Refresh** in Overview to retrieve current job status.

Use **Generate missing** on a row, select rows across pages, or request generation for all current matches. Select a template in **Generate artwork** or leave it on the automatic suggestion. These are explicit admin requests. The worker fills eligible missing surfaces and runs independently of manifest requests. CE-5 per-surface regeneration creates review candidates when a selected surface or basic poster already exists. Bulk actions can include items with no eligible missing generated surfaces, for example if their only gap is an interior or an authentic scan.

To ignore or restore warnings, choose one missing type and select items. The ignore applies to that item, type and scope. **Show ignored warnings** provides the restore view. Suppression persists across restarts and affects Wanted only.

## Resolution policy

For each surface, the engine checks pinned artwork, approved verified retail artwork, other approved local artwork, then the basic catalog poster for the front. Approved generated surfaces fill remaining gaps. An approved wrap supplies front, back and spine and participates in the same precedence rules as individually approved panels. Existing authentic and pinned selections are protected from replacement. Explicitly correcting a crop updates the existing artwork record. Authentic counts require selected `verified_retail` artwork. A poster counts as a usable front. Basic case presentation does not supply authentic or standalone back, spine, disc or interior artwork.

## Catalog snapshot contract v1

The independent Jellyfin adapter can hand off an authorized, user-independent administrative snapshot. Point `COVER_ENGINE_CATALOG` at a local JSON file and restart to load it. With no snapshot, the engine uses its fictional catalog. The snapshot contains `version: 1` and an `items` array. Each item takes CE-5 `NormalizedMediaMetadata` under `metadata`, plus optional `seriesId`, `primaryGenre`, and `artwork` availability flags. A season has its own stable ID and season number. Multiple editions use distinct stable IDs with the edition carried in `metadata.identity.edition`. IDs use lowercase ASCII letters, digits, underscores or hyphens, with up to 200 characters, consistent with the v1 route. Use the same IDs in import sidecars and the manifest consumer.

```json
{
  "version": 1,
  "items": [
    {
      "metadata": {
        "identity": {
          "itemId": "signal-stories-s1-restored",
          "kind": "season",
          "title": "Signal Stories",
          "seasonNumber": 1,
          "edition": "Restored"
        },
        "episodeCount": 8
      },
      "seriesId": "signal-stories",
      "primaryGenre": "Drama",
      "artwork": { "poster": false, "seasonPoster": true }
    }
  ]
}
```

Availability flags indicate that the frontend can present its existing poster when permitted. A snapshot is administrative metadata, so it should exclude credentials, playback history, per-user fields and image URLs. Authentication, permissions, session state and catalog discovery belong to the upstream adapter. A frontend must still check item and image permissions independently. The fixture server has a local admin session and a filesystem snapshot handoff. Deployment with live Jellyfin authorization remains a separate integration step.

## NAS prototype

The [Compose example](../../cover-engine/compose.yaml) publishes the admin service on the Docker host loopback interface and mounts the import directory read-only. Run it on an isolated development host or use an SSH local port forward to the NAS host. The container runs as the image's `node` user, limits CPU to two cores and memory to 768 MiB, and uses a writable named volume for the SQLite database and artwork objects. Set the import directory permissions so that user can read them. Add `/imports` through Import directories. For a catalog snapshot, mount it separately read-only and set `COVER_ENGINE_CATALOG` to its container path.

```sh
COVER_ENGINE_IMPORTS=/absolute/path/to/imports docker compose -f cover-engine/compose.yaml up --build
```

Provision one application instance per SQLite volume, keep the volume on local NAS storage and retain the same container data mount across restarts. SQLite WAL depends on local shared filesystem semantics. Remote shares are suitable as import sources with periodic reconciliation and a staging extension such as `.partial` followed by atomic rename. Keep the writable cache distinct and back it up with the application stopped. [SQLite WAL documentation](https://www.sqlite.org/wal.html)

The 768 MiB limit is a starting configuration for fixture testing. Use one generation worker by default and measure container RSS, cache growth and host load with representative artwork before changing limits. Set `COVER_ENGINE_GENERATION_WORKERS=2` only for an opt-in trial. Watched and manual imports can add work alongside generation. The image cache is disabled and the container limits glibc allocation arenas. [Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints/), [Sharp performance guidance](https://sharp.pixelplumbing.com/performance/)

Compose configuration validated locally. Image build, container runtime, actual NAS memory behavior and remote share event delivery still need a running Docker host. A local Docker daemon and browser access host were unavailable during CE-6. See [performance](PERFORMANCE.md) for the native measurements.

My Movies remains optional pending written authorization. The basic presentation, local import and admin generation workflows have no external provider dependency.

The existing Integration Beta viewer falls back to its poster when the manifest front is null. That viewer only activates engine textures when a manifest front is available. Displaying individual engine back and spine textures alongside the viewer's own poster will require a later frontend integration change.
