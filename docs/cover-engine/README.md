# Cover Engine

RetroFin’s public theme is standalone Jellyfin Custom CSS. Cover Engine provides offline artwork preparation and optional local artwork administration. It supports a fictional local catalog, a normalized catalog snapshot, and a scoped read-only Jellyfin adapter. External artwork providers are optional.

Run `npm install`, `npm test`, `npm run cover:check`, and `npm run build`. Node 24 provides the SQLite runtime. Run `npm run cover:dev` for automatic loopback access at [http://127.0.0.1:3210/admin](http://127.0.0.1:3210/admin). Run `npm run cover:demo` for fictional sample output in ignored `.cover-engine-data/`.

- [CE-25 Live Psi handoff](CE-25-PSI-HANDOFF.md) and [production asset audit](CE-25-VALIDATION.md)
- [CE-24 static handoff](CE-24-STATIC-HANDOFF.md), [CSS feasibility](CE-24-CSS-FEASIBILITY.md), and [performance audit](CE-24-VALIDATION.md)
- [CE-23 static asset toolkit](CE-23-STATIC-ASSETS.md), [CSS-only feasibility](CE-23-CSS-FEASIBILITY.md), and [validation](CE-23-VALIDATION.md)
- [CE-22 native delivery](CE-22-NATIVE-DELIVERY.md), [providers](CE-22-PROVIDERS.md), and [validation](CE-22-VALIDATION.md)
- [CE-11 onboarding and deployment validation](CE-11.md)
- [CE-10 live catalog readiness](CE-10.md), [frontend contract](FRONTEND-CONTRACT.md), and [CE-9 administration](CE-9.md)
- [Docker deployment and Jellyfin setup](DEPLOYMENT.md)
- [API](API.md), [security](SECURITY.md), and [performance](PERFORMANCE.md)
- [Local matching](ARTWORK_MATCHING.md), [image processing](IMAGE_PROCESSING.md), [providers](PROVIDERS.md), and [watched imports](WATCHED_IMPORT.md)
- [Artwork generation](GENERATION.md), [CE-8 Jellyfin contract](CE-8.md), and [CE-7 local sessions](CE-7.md)

To evaluate privately held artwork without committing it, run `npm run cover:reference -- /absolute/path/to/wrap.webp`. The command stores derivatives under ignored `.cover-engine-data/`. Keep authorized artwork and credentials outside the repository.
