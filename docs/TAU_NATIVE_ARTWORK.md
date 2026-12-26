# Live Tau private catalog review and optional artwork contract

## Review environments

The standard RetroFin install is one pasteable CSS sheet. It needs only a compatible Jellyfin Web client. The catalog mirror and the artwork proof below are separate development tools. They are unnecessary for the CSS installation.

Use `http://127.0.0.1:5186/web/index.html#/home` for the fictional 774-title fixture and actual simulated-pattern playback. The private native review at `http://127.0.0.1:5187/web/index.html#/home` contains a representative metadata-only sample. It uses a separate Jellyfin 12.1 configuration, cache and media tree, bound to loopback. Its movie files are links to one original synthetic preview clip. No production movie or episode file was copied. Its TV library contains the fictional Harbor Studio fixture with two seasons. The production test account has Movies-only access. Its credentials do not log in to either local instance.

The importer reused the existing authorized `retrofin-test` session server-side over the configured HTTPS origin. It checked the enabled non-admin account and Movies scope. It requested bounded metadata, posters, logos, backdrops and person photographs with `GET`. It did not import user activity, file paths, source URLs, playback credentials or permission records. No production playback, account policy, metadata, artwork, collections or configuration was changed. The local mirror disabled external metadata fetchers and used a separately generated local review login. Keep all sample material, captures and local review credentials in the owner-private review directories. [Jellyfin local NFO metadata](https://jellyfin.org/docs/general/server/metadata/nfo/)

Logging into production as a test user does not isolate Dashboard Branding. Branding belongs to the server and can affect other clients. Test branding in the mirror. To review through a real native production client, sign in yourself through its normal HTTPS login and use the Web client’s personal Custom CSS override only where supported and authorized. Keep any reauthentication in the trusted sign-in form. Do not send credentials or tokens in chat, screenshots, CSS or query strings. [Jellyfin Custom CSS](https://jellyfin.org/docs/general/clients/css-customization/)

The ten-title Movies sample includes ten native posters, ten logos, ten backdrops and 36 actor portraits. The browser review exercised populated native credits, movie and collection browsing, related titles, Favorites and Search. The local Dune display title was normalized from the source filename. A long trilogy title was also checked for wrapping. The private archive includes matched Sigma and Tau recordings and can be reviewed offline. Keep that archive local to the project owner.

## Optional CSS properties

Scope each declaration to one verified item on one known client and server. Read the actual native DOM first. Item IDs in a local scan can differ from the production server's IDs. The public base stylesheet contains no private item mappings or artwork URLs.

| Property | Surface and fallback |
| --- | --- |
| `--rf-art-front` | Front sleeve overlay. Jellyfin’s Primary image shows through when the optional front is missing. |
| `--rf-art-spine` | Outward hinge or spine of the Details stage. Unmapped cases show molded plastic. |
| `--rf-art-rear` | Back of the case in the closed inspection preset. Unmapped cases show the generic rear sleeve. |
| `--rf-art-disc` | Printed layer over the reflective optical base. The center mask, hub and motion remain native CSS geometry. |
| `--rf-art-insert` | Native lid’s decorative paper surface. An unmapped case uses RetroFin's generic insert. |
| `--rf-case-height`, `--rf-case-thickness`, `--rf-case-header`, `--rf-lid-fraction`, `--rf-return-depth`, `--rf-plastic` | Optional presentation overrides. Apply a named material preset for the standard catalog. Explicit edition presentation is independent of video resolution. Use a whole shelf preset for row pitch. A per-title dimensional override can disturb the fixed deck pitch and should be limited to Details. |

For shelves, a card ID or an exact native Details link can scope a declaration when the rendered card carries it. For Details, check the selected hero and its actual poster path. Never infer item identity from the visible title or a substring of an unrelated URL. CSS cannot query the current SPA route or ask Cover Engine for metadata. Keep any rule specific to the client version and fail back to the base stylesheet when the expected identity attribute disappears.

### Observed Jellyfin Web 12.1 identity

Chrome, Firefox and WebKit returned the same card identity counts in the private mirror. Counts below describe the tested sample.

| View | Sample | Cards with `data-id` and an exact Details link |
| --- | ---: | ---: |
| Movies | 10 | 10 |
| Search | 1 | 1 |
| Favorites | 1 | 1 |
| Related titles | 5 | 5 |
| Collections | 1 | 1 |
| Collection members | 3 | 3 |
| Series | 1 | 1 |
| Seasons | 2 | 2 |

The selected movie Details hero lacked both `data-id` and `data-itemid` in all three browsers. Native controls under `.mainDetailButtons` exposed the selected ID in all three. Chrome and WebKit also exposed the ID in the hero’s image path at the measured point. Firefox had yet to place it on the image and should use the verified control selector. For a version-specific Details mapping, scope to an active `#itemDetailPage` with a control whose attribute exactly matches that item, then select only that page’s portrait case. A different native build can change these hooks. The unmodified base sheet is the fallback.

The Chrome review measured Dune’s native backdrop at 1440 × 810 and the CSS backdrop width at about 1190 pixels. It confirmed the native title logo, 16 cast and crew cards, and ten loaded portraits at the capture point. Tau preserves the source aspect ratio, lets the right edge fade into the room, and wraps the cast labels. CSS uses the native URL Jellyfin supplied. The fictional TV section in the same mirror kept two native Season cards, a landscape Next Up card at 1.77:1 and a native Season episode row with a 1.50:1 preview in all three browsers.

## Delivery and access boundaries

- CSS image fetches are browser resource requests. They cannot attach Cover Engine’s delegated Authorization header or Jellyfin’s token from Web storage. A direct browser CSS request to the protected grant endpoint has no authorization. The desktop enhanced renderer has its own existing server-side bridge and session. [CSS image loading and CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/img-src)
- A deployable personalized mapper would need an authorized same-origin delivery route that checks the current session, item, approved surface and revision before each response, and returns `Cache-Control: private, no-store`. Validate a cookie’s domain, path, SameSite and Secure attributes on the actual deployment. Approved artwork managed by an administrator stays private. Never paste a signed grant, a user token, or a durable credential into Branding or a hosted CSS file. [HTTP header guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html)
- Cross-origin image use still depends on the browser’s credential policy, `img-src` and HTTPS. Browser image embedding does not make the grant endpoint public or authorize a viewer. Use HTTPS end-to-end for secure Web deployments and keep CSP narrow. An HTTPS client may block an HTTP image as mixed content. A public static URL remains public even if its filename is hard to guess. [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) · [MDN same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Same-origin_policy)
- Keep the existing item-scoped signed grant and revision checks. Expiry and revocation must stop new authorized reads. They cannot retract pixels already decoded or a screenshot already made. Use a fresh revision for a changed asset and rerun authorization before returning even a conditional response. The private proof uses approved render-sized bytes in one isolated browser session after the normal delegated read. It creates no public CSS or texture endpoint. Its bytes remain a local capture, with no automatic refresh or revocation within that page. Use the base sheet on any client without a verifiable private delivery path.
