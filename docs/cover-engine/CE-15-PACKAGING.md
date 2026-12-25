# CE-15 packaging pilot

## Acquisition and edition review

| Source | Access and fit |
| --- | --- |
| Administrator-supplied files | Best current route for full-wrap and exact-release artwork. Scan or import a file the operator has permission to use. Record an exact edition, format, region and UPC/EAN if available. A watched directory can stage repeat imports. Digital file resolution does not establish a physical release. |
| My Movies | Best paid or authorized lead for front and rear images and release matching. Its provider documentation describes barcode, disc ID, IMDb and title lookup, with paid access or an end-user API account arrangement. Public documents do not establish full-wrap or disc availability, quotas, coverage for these five releases, or permission for a multi-user proxy. Obtain these details and caching rights in writing before integrating. [Developer documentation](https://www.mymovies.dk/how-to/written-documentation.aspx?Page=Using+My+Movies+Data+%28Developers%29) · [Third-party access](https://kb.mymovies.dk/Print50063.aspx) · [Release identities](https://www.mymovies.dk/how-to/written-documentation/moviesanddisctitles.aspx) |
| Disq | The documented alpha GraphQL product lookup accepts UPC/EAN/GTIN or ASIN and defines a cover and nullable `backCover`. The reported 395,625 GTINs and 88.12% basic completeness refer to provider-wide basic product fields, not back-cover availability. The provider describes a free alpha subscription with limits subject to change. Published documentation leaves exact authentication, quotas, image rights, stable availability, full-wrap and disc coverage unresolved. Use it as a permission-based edition lookup lead. [Disq product API](https://docs.disqapis.com/) |
| Jellyfin | The dedicated account can read scoped Primary, Logo and Backdrop art where tagged. Each pilot title had all three. These are title-level images. Image tags and a Movie ID do not verify the retail release. CE-15 uses reduced, bounded image requests on explicit generation; Jellyfin exposes dimensions and versioning through the image API. [Jellyfin image API](https://typescript-sdk.jellyfin.org/interfaces/generated-client.ImageApiGetItemImageRequest.html) |
| Fanart.tv | The official API provides keyed movie and TV imagery, including community disc labels. A project key is required, personal keys are optional, and the documented limits vary by key and usage. Preview endpoints and HTTP 429 retry guidance are available. Verify disc release identity and rights separately. [API documentation](https://api.fanart.tv/) |
| TMDB | Useful for noncommercial attributed posters, logos and backdrops using a developer key. Its official documentation describes requested image sizes and a changeable limit, and asks callers to honor HTTP 429. Commercial use requires separate licensing. Movie IDs and image language identify title-level art. [Image API](https://developer.themoviedb.org/reference/movie-images) · [Image sizing](https://developer.themoviedb.org/docs/image-basics) · [Usage](https://developer.themoviedb.org/docs/faq) · [Rate guidance](https://developer.themoviedb.org/docs/rate-limiting) |
| CoverCity and Blu-ray.com | Useful for manual visual or edition research. CoverCity includes contributor designs and restricts re-upload. Blu-ray.com lists specific editions and can show back covers. Automated full-wrap licensing, stable API access and limits were unverified. [CoverCity terms](https://www.covercity.net/page/join) · [Example Blu-ray.com edition](https://www.blu-ray.com/dvd/LA-Confidential-DVD/58988/) |

No external provider was enabled. The live pilot used artwork from the operator's existing Jellyfin collection. The Spectre wrap in the private design library has inspectable front, spine and back boundaries. The precise retail edition remains unverified. The 127 Hours, L.A. Confidential and Avatar image files were unavailable in the local references reviewed for this milestone.

1. In **Import**, choose a title, select **Full wrap** or a single surface, set the physical case format if known, and upload your file or provide an authorized direct HTTPS image URL.
2. In **Inspect**, check rotation, mirroring and the full-resolution reference. Set the back-to-spine and spine-to-front seams using the manual crop controls. The original stays intact.
3. Record edition, region and any UPC or EAN. Verify the retail source only when you can confirm the packaging, exact release and right to use it. Choose the corresponding Jellyfin media source before approving the candidate for an edition.
4. In **Review**, switch between proposed artwork and the current viewer selection. Each surface shows independent provenance. Regenerate selected surfaces, or use selection history to restore a previous approval. Pinned approvals retain precedence. Verified authentic wraps and individual verified surfaces outrank custom and generated covers by edition and per-surface precedence.

## Design and review

Cinematic backs use a full-bleed picture and a graded reading area. Collector layouts use an editorial paper field, framed imagery and title lettering. Brief metadata, cast, writing and director credits are sourced from the existing catalog, and the technical line identifies digital file information. The insert continues to use an ivory paper treatment, with real chapter or episode information when the source provides it and liner notes where it does not. Disc printing uses the current imagery, circular clearance for the hub and a title placed below it.

The spine prioritizes title size, one cropped image, and contrasting print. Wide transparent wordmarks retain their proportions after trimming. Compact marks use large typeset title lettering on the spine, and remain available on backs, inserts and discs. The private gallery includes the 30 × 200 CSS pixel RetroFin shelf slot. This is a design test at scale 1.

The assembled wrap grid previously depended on the intrinsic width of percentage-based tracks in an auto-sized preview. Missing surfaces also rendered a placeholder class the styles did not recognize. CE-15 gives the preview explicit width and case proportions, and displays placeholders for missing or failed images. The closed and open cases remain legible on narrow screens. The proposed view overlays the selected draft textures on existing surfaces. The current view shows the renderer-facing textures and the Jellyfin front where applicable.

## Performance and storage

Measured in Eco on the local development machine with one worker and the restored 774-movie snapshot. The final five review-only jobs took 18.4 seconds and peaked at 245.8 MiB sampled engine RSS and 98.3% sampled CPU. The CE-14 five-title run took 17.6 seconds and peaked at 275.1 MiB RSS on the same machine. The final CE-15 run reused byte-identical objects from the first CE-15 pass and retained both existing and distinct intermediate candidates. These are preview host measurements, with NAS performance still to be measured.

The final run transferred 15 scoped source images totaling 1,016,386 bytes. SHA-addressed storage reused output where the rendered PNG and derivative inputs were identical. The Godfather insert stayed byte-identical and retained the existing candidate. The other titles had six distinct current drafts apiece, and The Godfather had five plus the reused insert. The pilot left all four Dune approvals and the edition selection table unchanged. Scheduled sync remained disabled and generation was confined to the five pilot movies.

| Local measurement | Result |
| --- | --- |
| Admin review, 30 warm requests, p95 | 1.0 ms |
| Signed manifest, 20 local requests, p95 | 1.2 ms |
| Signed full-size texture, 20 local requests, p95 | 2.0 ms |
| Project A bridge, 8 local artwork requests at 640 px, p95 | 7.7 ms |
| Latest measured candidate set per movie | 4.89–8.75 MiB, mean 6.56 MiB |
| Projected same candidate mix for 774 movies | 4.96 GiB |

The projection includes generated PNGs and their delivery derivatives. It excludes previous variants, authentic scans, filesystem overhead and the database. It illustrates the pilot's per-movie mix and does not estimate artwork availability across the library.

Validation covered all 63 automated tests, strict TypeScript, production build, dependency audit, and desktop and mobile Review in Chrome, Firefox, and WebKit. Browser checks exercised approved and proposed previews, explicit missing surfaces, simulated image load failure, title navigation, zoom, and cancellation of approval.
