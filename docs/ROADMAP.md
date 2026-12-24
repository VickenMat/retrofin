# Roadmap

| Phase | Deliverable | Exit criterion |
| --- | --- | --- |
| 0 Architecture | Repository conventions and design, architecture, performance and compatibility decisions | Decisions and unknowns are documented. |
| 1 Standalone prototype | Fictional shelves, three views, case viewer, details and mock launch | Build and model tests pass; desktop/mobile and keyboard/reduced-motion reviewed. |
| 2 Jellyfin integration | Version-pinned catalog, authentication, permissions and playback handoff | Compatibility matrix passes on explicitly supported versions. |
| 3 Cover Engine | Optional job queue, provider adapters, provenance, image derivatives | Provider terms checked; security and failure tests pass. |
| 4 Lite | CSS-only theme and install instructions | Behaviors are limited to reliable CSS capabilities. |
| 5 Optimization | Large-library rendering and personalization | 10,000-item scenarios meet measured budgets. |
| 6 Release | Documentation, license review, screenshots and tagged release | Reproducible build and public distribution checks pass. |

The current repository is a prototype. Phase 2 and beyond are future work.


## After Integration Gamma

The next acceptance run is an authorized read-only browse session using a dedicated non-admin account on the owner's Jellyfin 12.1 setup or an isolated mirror. Check one accessible and one excluded library, real artwork fallbacks, episode resume position, Live TV visibility and native handoff without creating playback progress from RetroFin. Compare the resulting catalog shape and request cadence with the loopback fixture. Verify the UI and controller on the physical Fire TV Stick and verify touch behavior on the iPhone before changing the renderer or adding a standalone player.
