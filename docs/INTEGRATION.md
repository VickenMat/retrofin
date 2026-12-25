# Integration Alpha

## Branch and worktrees

`feature/integration-alpha` lives in `/Users/vicken/Developer/retrofin-integration`, based on frontend milestone `d7be668` and merged with Cover Engine milestone `b37a4c28fbbc2054067a32bd7530996a32c4bbb9`. The source worktrees remain separate and untouched. Integration Alpha is for a local single-user prototype; no Jellyfin server or native TV client is connected.

## Start and stop

From the integration worktree run `npm run dev:integration`. One process starts the Cover Engine on `http://127.0.0.1:3210` and Vite on `http://127.0.0.1:5174`; Ctrl+C closes both. `COVER_ENGINE_PORT` and `RETROFIN_INTEGRATION_PORT` can override ports. The original frontend may continue using port 5173. The launcher discovers the private reference at `../retrofin/references/spectre-full-wrap.webp` or `RETROFIN_SPECTRE_PATH`; if absent and no prior local import exists, only fictional media appears. Engine data is stored under ignored `.cover-engine-data/`. The launcher verifies 2048×1374 source dimensions and SHA-256, imports through the authenticated API, applies measured crop x=970/1078 and confirms the local reference. It never logs the ephemeral token or copies the artwork into tracked assets.

## Communication and authentication

The frontend calls same-origin `/cover-api/v1/media/{id}/manifest?size=400|1280`. The Vite middleware permits GET manifest and artwork file routes only, validates loopback Host and browser origin/site headers, and forwards requests to the Cover Engine with its ephemeral `rf_cover` cookie. It does not proxy admin, session, import, crop or confirmation routes. The token remains in the Node process. Cover Engine still enforces its cookie on every artwork request and same-origin plus admin-header checks on mutations. The proxy is a development convenience for one local user, not per-user authorization. Future production integration must replace this with Jellyfin identity and per-item permissions, then use a trusted origin and transport.

The engine's version 1 manifest supplies media ID, suggested case, availability, acquisition status, selected artwork ID, authenticity, provenance, crop, alternates and nullable front, back, spine, disc, interior and original textures. Each texture includes an authenticated relative URL, dimensions, byte size, format, artwork ID, authenticity and provider. `size` selects an actual 192, 400, 640 or 1280 longest-edge derivative for front/back/spine/disc/interior; the original reference remains full resolution and loads only after the user activates its link. The frontend validates the version, ID, fields and URL shape before using a manifest. Browser components never construct filesystem paths or provider URLs.

## Loading and fallback

The initial browser request asks for a 400-pixel manifest and decodes only the front texture. This adds the local Spectre test entry to the running page; the repository's public demo remains fictional. Selecting the case requests and decodes 1280-pixel front, back and spine textures. Authenticated image responses use `private, max-age=300`; manifests use `no-store`. The client has a 24-entry LRU manifest cache, in-flight request deduplication, abortable timeouts, and aborts an obsolete details request. Image decode failures remove the affected image. Offline engine, missing art, authentication error, malformed/unsupported manifest, timeout or failed front texture leave the fictional collection usable. A missing authentic disc is labeled “Generated fallback disc.” No provider search runs during browsing.

## Measured local run

Headless installed Chrome at 1920×1080, Node 24.8.0, warm engine with the private 2048×1374 reference: two runs measured initial Spectre artwork ready in **75–256 ms** and selected-case texture upgrade in **43–73 ms**. The browser recorded **six artwork requests** and **637,244 response bytes** from launch through inspection: two manifests, 400-pixel front (26,972 bytes), and 1280-pixel front/back/spine (238,778/336,076/32,250 bytes). A 500 ms idle observation recorded zero artwork requests. Headless `requestAnimationFrame` samples had median **16.7 ms**, 95th percentile **16.7–16.8 ms**; this is an idle browser sample, not proof of smooth 60 FPS interaction on a TV. `performance.memory.usedJSHeapSize` was about **4.78–5.55 MB** in that run; this excludes native/GPU memory. The production build measures **16.11 KB gzip JS** and **15.30 KB gzip CSS**, compared with Phase 1.2's 13.68/14.94 KB. The large-library focus algorithm test remains about 2.3–3.7 ms for 10,000 mock items, but does not render them. Raw measurements and screenshots are in ignored `test-artifacts/integration/`.

## Known limits

The engine's local catalog still has fixed IDs. The Spectre entry is a local visual test, not a Jellyfin media item; no actual playback, Live TV, media permission or provider acquisition is integrated. The physical case retains CSS 3D with flat exact back/spine inspection faces for Chrome compositing reliability. Chrome automation and mobile emulation do not establish Safari, Firefox, real TV remote, physical mobile, GPU memory or production performance. The reference scan contains no separate disc or interior art, so those surfaces use generated CSS fallbacks. The private full wrap, derivatives, screenshots and engine database stay ignored by Git.

## Integration Beta

Beta combines Product Refinement and Cover Engine CE-5. The merge retains the version 1 manifest and size variants from Alpha along with CE-5 per-surface provenance, generation state and pinned selections. The optional fields are validated when consumed. Inspection uses larger textures and returns to the original shelf derivative after navigating back.

The integration launcher gives the engine the fictional frontend catalog plus its existing test entries. Missing art is visible to the authenticated Cover Engine administrator in Wanted. Browsing reads selected front textures through `GET /cover-api/v1/artwork/shelves?size=…` and requests detail textures only when there is a known selection. Missing selections fall back to the existing poster and basic case styling. Opening or browsing an item never queues generation. Generation requires an explicit admin action. The proxy forwards only same-origin GET reads for the shelf list, manifests and permitted image paths. Jellyfin is outside this local bridge.

Launch the Beta beside other development servers with:

```sh
RETROFIN_COVER_DATA=.cover-engine-data/beta COVER_ENGINE_PORT=3212 RETROFIN_INTEGRATION_PORT=5175 npm run dev:integration
```

Open the review URL at http://127.0.0.1:5175. Beta's private artwork cache lives inside the ignored `.cover-engine-data` directory. Set `VITE_JELLYFIN_SERVER_NAME` on the frontend environment to provide a display name for the optional server-brand preference. This label does not look up or contact the configured server.

## Visual Polish compatibility

The version 1 frontend artwork response stays compatible with Integration Beta. A selected back, spine, disc or interior is sufficient to include a title in the shelf index. When there is no selected front, that entry carries a null front texture. Its tile and case front retain the existing poster while the detail fetch loads the available separate surfaces. The authenticated detail manifest supplies the original per-surface provenance and pinned editions. Browsing still performs no generation requests. CE-6 is outside this milestone.

The same Beta launcher command serves the current integration worktree on port 5175. The test and review screenshots are under ignored `test-artifacts/visual-polish/`. Private Spectre art remains in the local ignored cache.

## Interaction Refinement

Continue Watching passes an explicit playback request, including the episode ID and saved position where known, into the existing simulated launch flow. Real resume requests will use Jellyfin's item ID and saved position, converted at the integration boundary. The profile menu's Dashboard and Metadata Manager entries are labeled placeholders. An authenticated implementation must gate both entries on the current user's administrative permissions.

The authenticated Cover Engine v1 contract is unchanged. Spine preview uses the front derivative already advertised by the shelf or local reference manifest. It does not request generation. The local review URL remains http://127.0.0.1:5175/.

The shelf manifest now includes the spine reference when one exists. Cover and Showcase consume the front only. Spine View loads the requested spine derivative lazily and leaves the generated title spine visible until the image succeeds. Details and launch can request the other selected surfaces using the established read-only manifest and file routes. The private Spectre fixture resolves to a shelf-size cover on the details background and a larger derivative on the selected case. This uses the local Cover Engine bridge and simulated playback.


## Integration Gamma review

Start the loopback integration preview with `npm run dev:integration`. An operator can set `RETROFIN_INTEGRATION_PORT` to `5175` and `COVER_ENGINE_PORT` to `3212`. Gamma review uses an ignored local directory for its CE-9 data. A plain static deployment of the browser build contains demo mode. Connected browsing requires the same-origin integration service.

After the project owner explicitly authorizes a target and provisions a dedicated non-administrator viewer, open Settings, Profile, Jellyfin connection. Enter the HTTPS server base address, including its reverse-proxy prefix if applicable, and use Test connection. Enter the viewer credentials directly in the form and choose Connect. HTTP is available only for an IPv4 loopback test instance. Credentials and tokens belong in the local interaction and transient gateway session, outside project files.

The viewer sees authorized library cards, releases, recently added items, exact resume metadata, title details, season cases, episode pages and available Live TV channels. Server-side search, supported filters and sorting run across the full scoped catalog before paging. Connected library filters reflect the metadata Jellyfin exposes. Use Open in Jellyfin to continue into the native Web client. Connected Continue Watching can show a cancellable Disc Launch transition, then hands off to the specific item or episode. Playback starts only inside Jellyfin. Signing out expires the local and upstream login session and explicitly returns to the independent demo.

Gamma incorporates Cover Engine CE-9 at `1912f1f`. The compatibility bridge negotiates a CE-9 cookie internally and forwards only versioned artwork reads. It retains the sized shelf/manifests used by RetroFin. The v1 reader accepts optional approved insert textures and provenance. CE-9's current import kinds do not include a distinct insert, so Gamma can display its printed booklet fallback. Live Jellyfin physical-art matching requires a separately authorized mapping and is outside the local fixture gateway.


## Live Alpha setup

The Live Alpha worktree combines Integration Gamma at `865cc3e` with CE-10 at `a6e1dc0`. Use Node with SQLite and TypeScript stripping support, as in Node 24.8. The dedicated local preview can be started with the following command.

```sh
RETROFIN_COVER_DATA=.cover-engine-data/live-alpha COVER_ENGINE_PORT=3212 RETROFIN_INTEGRATION_PORT=5175 npm run dev:integration
```

1. Open http://127.0.0.1:5175/.
2. Open **Settings**, select **Profile**, then find **Jellyfin connection**.
3. After the target has been explicitly authorized, enter its trusted HTTPS base address, including any reverse-proxy prefix, and select **Test connection**. The status reports the detected Jellyfin version. Local fixture servers can use IPv4 loopback HTTP.
4. Enter the dedicated non-administrator viewer's username and password directly in the form and select **Connect**. Review the returned libraries and one known restricted library before opening details.
5. For an initial production catalog review, browse shelves, search, details, collection members, artwork and the Live TV guide. Stop at the native Jellyfin details page if you test the handoff. Native playback can update progress and watched state under the native account.
6. In Settings, choose **Sign out and open demo** to end the local catalog session and return to the fictional collection.

The browser holds a loopback HttpOnly, SameSite=Strict session cookie. The gateway keeps the Jellyfin access token in memory for the active local session and uses that user's token for catalog, library and image requests. The integration launcher denies direct development-server requests for reference files, its local engine store, test artifacts and common credential files.

### Optional scoped physical artwork

A separate configured CE-10 service can supply approved artwork for authorized movies and series. Its own scoped catalog needs to be synchronized with the same Jellyfin server. An operator can enable that service with the existing [CE-10 frontend contract](cover-engine/FRONTEND-CONTRACT.md). Configure the following on the RetroFin integration process before starting it:

| Environment setting | Value |
| --- | --- |
| `RETROFIN_COVER_ENGINE_URL` | Fixed trusted HTTPS service base URL, or IPv4 loopback HTTP for development |
| `RETROFIN_COVER_ENGINE_JELLYFIN_SERVER_ID` | Stable Jellyfin server ID for the synchronized catalog |
| `RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE` | Path outside the repository and public web roots to the protected shared key file, at least 32 bytes |

Use the same key on the Cover Engine side with `COVER_ENGINE_ARTWORK_GRANT_SECRET_FILE`. The gateway matches the active Jellyfin server identity, rechecks the item as the signed-in viewer for each manifest and texture request, and uses a fresh short-lived CE-10 grant for the server-to-server read. The browser sees same-origin opaque URLs for approved front, back, spine, disc and interior variants. The interior can be shown as the printed insert. Private image responses are non-cacheable, and native Jellyfin artwork remains available when there is no approved selection or the optional engine is unavailable.

Connected case inspection uses the selected default artwork. Media-source-specific edition controls remain outside Live Alpha. The bundled Cover Engine preview still serves the demo artwork on its separate route and store.

### Connected Collections and Live TV

Collection browsing uses Jellyfin's ordered, filtered item and facet endpoints. The collection and linked artwork are checked in the signed-in scope. Collection cards prefer the Jellyfin Primary image. Demo collections use existing permitted fictional member cover artwork and a distinct title treatment. Connected collections without a Primary image use the deterministic title sleeve.

Live TV displays a channel logo over channel or available program art, plus the channel number, current title and timestamp-derived progress. The program guide fetches up to 32 listings over six hours for a selected authorized channel with `GET /LiveTv/Programs`. Channel selection hands off directly to the Jellyfin Web details route for 12.x. Live TV skips the movie launch animation. Recording and tuner configuration remain in Jellyfin. [12.1 OpenAPI](https://sgp1.mirror.jellyfin.org/main/openapi/stable/jellyfin-openapi-12.1.json) · [Jellyfin Live TV SDK](https://typescript-sdk.jellyfin.org/classes/generated-client.LiveTvApi.html)

The isolated Playwright fixture uses a temporary CE-10 store, approved synthetic cover and insert, and a loopback Jellyfin 12.1 fixture. It checks login, scoped collection filters, artwork delivery, permission loss, unavailable originals, guide channel isolation and the native redirect. The owner's catalog, guide provider, authentication, HTTPS proxy and native playback await an authorized real connection.

## Live Beta review

Open http://127.0.0.1:5175/ from the integration worktree. Live Beta continues the Live Alpha gateway and reads the [committed CE-11 artwork contract](cover-engine/FRONTEND-CONTRACT.md). The reviewed CE-11 contract is at `dea5219`. CE-12 subsequently committed the scoped sync and five-movie pilot at `bd3ff7d`. Its committed frontend contract is unchanged, and its documented delegated reader still uses the v1 manifests and approved derivatives. Project A read the contract without merging the independent branch or invoking its administrative pilot.

A browser reload reuses the gateway's active in-memory session and queries with the dedicated viewer's identity. The gateway expires sessions after one hour and starts with an empty session store when restarted. The browser remembers only that it was connected so it can offer reconnection after the session is lost. Use **Settings → Profile → Jellyfin connection** to reconnect in the browser. A connection loss reports a retry option. A rejected or expired session offers reconnection and keeps fictional titles outside the connected catalog.

Home requests configured sections that are available for the signed-in libraries. Default category sleeves use RetroFin's designed artwork. **Settings → Artwork** can use Jellyfin's library image when the session advertises one. Connected library pages query the server for paging, counts, search, sorting and filters. The filter facets load when opened. Continue Watching retains Jellyfin's saved progress and distinct episode identity. **Open in Jellyfin** hands off to native details. **Play in Jellyfin** and **Resume in Jellyfin** can show the configured Disc Launch before that same details handoff. Jellyfin Web owns the actual playback or resume action.

Details display authorized Jellyfin metadata and media sources. The optional **Case edition** picker changes the packaging and available stream information for that version. Source identifiers are represented in RetroFin by session-local handles. The gateway rechecks access to the title and verifies that the selected source is still offered for that title before forwarding an edition artwork request. An unavailable edition or disconnected engine leaves the basic Jellyfin poster and default physical case available.

The production server's public endpoint reported Jellyfin 12.1.0 during Live Beta. Authenticated integration was verified in a loopback Movies-only fixture and an independent CE-10 server exposing the CE-11-compatible access shape. The existing production browser session could not be observed through the available browser controls, so live title counts and authenticated catalog behavior await the owner signing in through the review browser. Automated handoff checks stopped at native details. [Jellyfin 12.1 OpenAPI](https://sgp1.mirror.jellyfin.org/main/openapi/stable/jellyfin-openapi-12.1.json)

## Live Gamma review

Open http://127.0.0.1:5175/ from the integration worktree. The repository starts in fictional demo mode. An authorized dedicated Jellyfin viewer can connect in **Settings → Profile → Jellyfin connection**. The loopback gateway keeps credentials and tokens out of project files. Restarting the gateway expires its in-memory session. Connected playback controls hand off to native Jellyfin Web details. The browser automation stops there.

Search opens over the current page. An empty input starts each visit. The overlay supports up and down selection, Enter to open a focused suggestion or the full results, and Escape to restore focus. Full results use the ordinary shelf renderer. Cover, Spine and Showcase reuse the same page and retain query, sort and filter state.

`GET /catalog-api/suggest` limits the viewer-scoped Jellyfin item query to six matches. The session-local frontend cache holds up to 18 queries for 20 seconds. Obsolete requests are aborted and late results are ignored. Search results request one page at a time. The fictional collection uses an in-memory search.

The detail shell starts with the authorized card. The gateway reads item access and rich details concurrently and returns metadata only after it verifies access. Section and edition reads stay scoped to the selected item. Rich scenes, portraits, the optional Cover Engine and supplementary information can arrive later. Leaving a title cancels its pending enrichments. The local gallery uses synthetic images and descriptions for the five named review fixtures.

Jellyfin thumbnails, shelf and viewer posters, portraits and scenes use distinct size ceilings. The gateway keys variants by the authorized session, image version and size. It retains up to 36 entries and 6 MiB of encoded artwork per session for at most 60 seconds, and rechecks item access before serving image bytes or replying with 304. Browser-origin responses require private revalidation. Cover Engine responses retain their existing no-store policy and edition checks. [Jellyfin image API](https://typescript-sdk.jellyfin.org/interfaces/generated-client.ImageApiGetItemImageByIndexRequest.html)

Live Gamma verification used loopback Jellyfin 12.1 fixtures plus an isolated Cover Engine. The administrator's earlier catalog observations supplied the regression cases. An authenticated production catalog, source logos and Cover Engine synchronization were unavailable for this verification.

## Live Delta review

Open http://127.0.0.1:5175/. Choose Cover, Spine or Showcase in the header. Use Sort to choose Community rating or Critic rating and see the shelf labels. Open a title to see its basic or approved case surfaces and the automatic related shelf. An authorized catalog review uses the existing non-administrator Movies account through **Settings → Profile → Jellyfin connection**. The integration gateway restarts with an empty in-memory session.

CE-13 retains the authorized v1 manifest and texture contract. RetroFin reads independently selected front, spine, back, disc and the optional interior texture used as an insert. The edition handle must still belong to the authorized Jellyfin title. Approvals can appear on reopening a title. Visible shelf spines refresh on reentry or window focus and use the returned artwork version to pick up replacements. The frontend neither creates nor approves Cover Engine artifacts.

The optional provider bridge remains server-side. Every response uses the current viewer's item access, even for cached Jellyfin variants and 304 responses. The 96px Primary thumbnail uses the same single viewer scope for both concurrent upstream reads and publishes no image bytes until the independent item check completes. Pending image jobs are tied to their browser request and viewer session.

The report and screenshots use an isolated 774-record fixture, synthetic artwork and browser-emulated viewports. The owner reported the real 774-title CE-13 synchronization. This assignment could not access an existing authenticated review tab, so live browse performance, current pilot approval delivery and physical-device behavior remain unverified.

## Live Epsilon artwork review

The port 5175 review gateway was running without a delegated Cover Engine connection. A scoped probe on that gateway returned `coverArtwork: false` and a manifest 404 while the separate Cover Engine health endpoint answered. A healthy Cover Engine process alone does not enable the connected-catalog bridge. The real Dune approval, normalized Jellyfin identity and selected edition still need verification in the existing authorized session.

### Operator setup

Use the existing Cover Engine read-grant configuration. Configure the RetroFin process environment or put these three settings in the ignored `.env.artwork.local` in the integration worktree. Replace the example values locally.

```dotenv
RETROFIN_COVER_ENGINE_URL=http://127.0.0.1:3210
RETROFIN_COVER_ENGINE_JELLYFIN_SERVER_ID=<same stable server ID as the synchronized Jellyfin catalog>
RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE=<absolute path to the existing shared read-grant key file>
```

The secret file must resolve outside the worktree. It must contain the same delegated key Cover Engine reads from `COVER_ENGINE_ARTWORK_GRANT_SECRET_FILE`. Keep that file private and provide only its path to the launcher. Use the authorized Cover Engine operator to provision the delegated key if the deployment does not yet have one. Restart the RetroFin integration preview after configuring it. `/catalog-api/artwork-status` returns only whether the bridge is configured. After sign-in, Profile separately shows whether the current Jellyfin server matches the configured server. Neither check alone confirms that Cover Engine accepts the grant.

### Verify the approved case

1. Open http://127.0.0.1:5175/ and reconnect through **Settings → Profile → Jellyfin connection** using the existing Movies-only account. The gateway keeps its session in memory, so a restart requires reconnecting. Keep credentials in the application's sign-in form.
2. Confirm Profile shows **delegated bridge configured**. Search for **Dune: Part Two** and open the title.
3. In **More actions and media info → Case artwork**, choose **Refresh case artwork**. If the approval in Cover Engine belongs to a named edition, select that exact edition in RetroFin. Use the default when the approval belongs to the default case. Check that the spine, back, disc and insert each show **Approved** and display a surface revision. **Selected** means RetroFin received an approved reference and has yet to confirm the displayed image decoded.
4. Rotate the case to check the back and spine. Open the lid to check the paper under the clips and the printed disc. Compare the displayed surfaces against the authorized Cover Engine preview for the same item and edition. The revision displayed by RetroFin fingerprints the selected CE-14 references and metadata. CE-14 does not publish a matching revision field in the v1 response.
5. Return to the library and check Cover, Spine and Showcase. Reopen Dune or reload the current page and confirm the approved surfaces and chosen edition. Following an authorized replacement, revisit Dune or use **Refresh case artwork**. Check that the replaced surface revision changes and unchanged surfaces keep their revisions. Do not start playback for this review.

The gateway uses the connected Jellyfin user to check item access and maps edition handles back to that title before requesting CE-14 v1. It revalidates a manifest before returning `304`, and Cover Engine independently authorizes each texture request. Each surface has its own versioned URL. The backend retains a selection for up to five seconds to coalesce texture reads. Browser manifest caching is bounded and held in memory, with no persisted manifests or protected artwork. Logout and session expiry clear the app's artwork caches. An already displayed image can remain visible until the page revalidates. Further protected delivery requires current permission.

The scoped automated test uses the exact CE-14 source at `db3b09454d91cb6997aadb6a9653644c6312a9e8` with synthetic Jellyfin identities and generated fixture artwork. It checks refresh, an open-case replacement, independent insert and disc approval, edition persistence, shelf consistency, Disc Launch texture selection, and permission revocation. The live session and artwork were unavailable to the test browser.

## Live Zeta review

Open http://127.0.0.1:5175/. This process runs from the integration worktree. The ignored `.env.artwork.local` references the existing owner-private CE-15 Project A configuration. The launcher loads only the server-side `RETROFIN_COVER_ENGINE_` settings. The delegated signing key stays outside the worktree and the file and config routes are denied by the preview web server. Starting the integration preview from this worktree reuses the connection and defaults to port 5175 with the separate bundled demo engine on 3212. Explicit port settings still take priority. Project B's service and local configuration remain under Project B's control.

An existing dedicated, non-administrator Movies-only account authorized the real HTTPS verification. It confirmed the 774-title scope and decoded the approved Dune: Part Two back, spine, disc and insert. The default case and known edition inherited the same four selected surfaces. The front was the viewer-authorized Jellyfin Primary poster. The authorized isolated browser verified the selected disc matches Disc Launch, then cancelled the animation. The local private review evidence contains the approved media and is excluded from Git and HTTP delivery. The browser used an existing server-side authorization with only read operations to Jellyfin. Normal interactive sign-in remains the review flow on port 5175.

After a preview restart, open **Settings → Profile → Jellyfin connection** and sign in with the existing Movies-only account. The gateway's browser session is in memory. Search for **Dune: Part Two**, open **More actions and media info → Case artwork** and look for **Approved** next to back, spine, disc and insert. Open the lid to check the printed disc and paper. Rotate the case to see the back and spine. Select the available edition, then choose **Refresh case artwork**. CE-15 supplies manifest and surface revisions. RetroFin maps these to its own opaque revision URLs and validates permissions before a conditional response or texture is sent. Actual policy revocation and replacing an approval were exercised with the isolated CE-15 fixture.

**A-Z** switches between the primary-genre view and one alphabetical list. **Filters** stages sorting and the supported viewer-scoped refinements until **Apply filters**. Escape or Cancel closes the draft. The three-dot menu includes **Edit category**, where local names, supplied covers, Jellyfin library artwork and validated local uploads can be previewed and saved. Category preferences use a stable opaque scope derived from the server, user and library. The same local override appears in navigation, on Home and in the category heading. No Jellyfin write is involved. The native filter request parameters are documented in the [Jellyfin SDK](https://typescript-sdk.jellyfin.org/interfaces/generated-client.LibraryApiGetItemsRequest.html).

## Live Eta review

Open http://127.0.0.1:5175/. The preview launches from the integration worktree with the existing private artwork bridge. After a service restart, sign in with the Movies-only account under **Settings → Profile → Jellyfin connection**. Enter **Movies** and return to Home a few times to review warm navigation. The local gateway keeps its login state in memory.

Search for **Dune: Part Two**, wait for the approved surfaces, and focus the physical case. Turn it with the left and right arrows or drag it. Review the print at a complete rear angle and at oblique angles on either side. **More actions and media info → Case artwork** shows each selected surface. Toggle **Open case** to view the paper and disc. Disc Launch may be cancelled before Jellyfin handoff.

The existing authorized 774-title Movies account supplied the live artwork. Chrome, Firefox and WebKit displayed the approved rear at 180°. Chrome also captured the print at 150° and 210°. The live browser checks used the same approved disc in the open case and Disc Launch. The isolated contract tests used the committed CE-16 source at `15d5d32`. The live traces used the active delegated bridge. Both paths preserve the Jellyfin Primary front. Edition changes and recrops are exercised by the isolated contract tests. The authorized live check also inspected Spectre, Interstellar, The Godfather and The Dark Knight. Their live manifests had no selected supplemental surfaces at the time, so those cases used Jellyfin and generated fallbacks. Real verification was limited to read access with playback handoff blocked. The harness observed zero upstream writes. Private captures include the baseline rear, the corrected rear and a short recording from the front through Disc Launch.

The renderer retains one decoded node for each unchanged surface. Rich metadata may update the synopsis and poster, while the mounted back, spine, disc and insert retain their decoded image data. During manual inspection and the automatic turn, the front lid is culled in the rear-facing half. This fixes WebKit compositing a mirrored front over the rear. The timed turn gives images a short preparation window, then shows the basic case if the server is slow or the artwork service is unavailable. Disc Launch prepares images before showing the animation and uses the existing Skip, Cancel and reduced-motion controls.

The private preview config, server catalog cache and local live captures are Git-ignored and denied through the preview web server. Exported diagnostics contain time, status and cache counters.

## Live Theta review

Open http://127.0.0.1:5175/ and reconnect your existing account under **Settings → Profile → Jellyfin connection**. Open **Movies** from Home. The selected **Genre** or **A-Z** control is marked beside Filters. The range and numbered pages appear above and below the shelves. **Titles per page** offers 100, 200 and 500. For 774 movies those settings produce eight, four and two pages. A genre that crosses a page boundary displays a continuation heading. Cover, Spine and Showcase are still in the top navigation.

The first shelf can appear while the initial authorized catalog index is still being assembled. Page controls become available when the index is complete. Coming back to Movies can restore the prior page and shelf focus. The page-size preference survives a reload. Search and filters cover the viewer's available titles, including titles beyond the current page.

Search for **Dune: Part Two**, let the artwork finish and turn the case through 90°, 150°, 180° and 210°. **Open case** reveals the approved paper and printed disc. Disc Launch uses the selected disc and can be cancelled before the Jellyfin handoff. The live read-only verification used the existing authorized account and delegated Cover Engine bridge. Chrome, Firefox and WebKit displayed the 904 px approved rear. The dedicated CE-17 contract check covered changing approved artwork and editions. Browser UI checks used desktop, mobile and television-sized viewports. Physical television hardware was outside this verification.

Files under `test-artifacts/live-theta/private/` contain local recordings, before and after captures, page coverage and request timings. The integration preview denies access to the evidence, cache and private bridge configuration over HTTP.

## Live Iota review

Open http://127.0.0.1:5175/ and choose **Movies**. New profiles open in Cover with primary-genre shelves, Comfortable density and 100 titles per page. The three presentation modes and previously saved preferences remain available. The 100, 200 and 500 settings expose eight, four and two pages for the authorized 774-movie library.

The reported alert was reproduced with the Theta UI and a legacy gateway. With the real viewer authorized, the legacy gateway returned HTTP 404 and the text **Catalog action unavailable** from both `/catalog-api/library-index` and `/catalog-api/library-access`. The same connection returned HTTP 200 and a total of 774 from `/catalog-api/items`. The matched Theta gateway accepted the index request during the baseline run. The isolated reproduction identifies a frontend/gateway route mismatch as a cause of the reported combination. The original browser session and its request trace were unavailable to inspect directly.

Iota discovers index support from the authenticated gateway session and can use the conventional listing during a version mismatch. A genuine loading, empty or recoverable error state gets one message. Retry repeats the current query. Existing authorized content may remain visible during revalidation. An expired or revoked session clears protected browser state.

The loopback launcher can restore an Iota sign-in after a restart. The browser keeps only its existing HttpOnly, strict same-site session cookie. The private gateway session directory holds the short-lived Jellyfin token and server/account identity behind a digest of the cookie value. Its directory and files use owner-only permissions, and the preview rejects HTTP requests for them. A new gateway verifies the server, viewer, account policy and libraries before returning an authenticated session. Sessions that existed only in a pre-Iota process need one sign-in to establish the new saved session. Transient restore failures offer Retry.

The owner-enabled **Settings → Profile → Shelf poster cache** can prepare shelf thumbnails. Select **Prepare posters** to start, **Pause** to stop new work or **Resume** to continue. Only the local launcher may enable this control. Nothing starts just by connecting, opening Movies or restarting the preview. The job reuses matching revisions, reports cache hits and failures, and gives foreground image work priority. The browser receives authorized image bytes through the usual routes. The SQLite cache and the session store remain private.

Search for **Alien: Resurrection** to review how the selected case retains the displayed poster while richer metadata, backdrop, logo and related titles resolve. For **Dune: Part Two**, inspect the approved front, printed spine, rear and open case, then cancel Disc Launch before handoff. The two tilt controls expose the top and bottom, and Shift with Up or Down tilts the case while it has keyboard focus. The visual and performance evidence is stored locally under `test-artifacts/live-iota/private/`.

## Live Kappa review

Open http://127.0.0.1:5175/ and choose **Movies**. In **Genre**, use **Jump to genre** to reach any primary genre. Each genre shows up to five shelves by default. **View all** opens that primary genre in alphabetical order with its full count. The separate library page controls expose every title at 100, 200 or 500 per page, and **A–Z** shows the full alphabetical catalog. **Back to genres** restores the overview. Recently Added uses Jellyfin’s date added and New Releases uses premiere date.

Search expands in the top bar and leaves the current browse surface in place. Escape returns focus to the previous control. Enter opens full results, which remain available across Cover, Spine and Showcase. Open **Dune: Part Two** to inspect the approved front, back, spine, disc and paper insert. Drag or use the direction keys on the case to turn and tilt it. Home levels it, Enter opens it, and Escape leaves inspection. The ellipsis opens the actions for the title, season or episode.

| Action | Behavior in the integrated preview |
| --- | --- |
| Play or Resume | If the viewer has playback permission, the title action runs the optional Disc Launch and opens the corresponding Jellyfin detail page. On season and episode menus, Open in Jellyfin delegates to the native detail page. |
| Trailer | Opens the server-provided HTTPS trailer when present. |
| Favorite, watched, playlist, collection | Read-only Jellyfin state can be browsed. Edits are performed in native Jellyfin under its own account permissions. |
| Media information and case artwork | Local detail disclosures, approved artwork status, edition selection, and case inserts. |
| Open in Jellyfin | Uses the authorized item or episode handoff route. |
| Administration | The integrated preview accepts a non-administrator user. It exposes no integrated administrative actions. |

In **Settings → Performance & storage**, **Prepare posters** prepares the authorized Movies library. The automatic mode is off by default. Enable it explicitly to prepare when connected. Pause, Resume and Cancel control the current job. Progress counts unique titles, cache hits, downloads, missing artwork, and failures separately from total variants and deduplicated blobs. The owner can cap the choices with `RETROFIN_POSTER_CACHE_MAX_MIB=128`, `256` or `512`. The default viewer budget is 256 MiB within a 512 MiB shared ceiling. Production preparation and handoff were not invoked during live verification.

CE-19 retains the signed /v1/artwork/shelf-manifests contract. Project A uses 24-item batches from the visible window, validates access before issuing individual grants, and supplies Jellyfin posters only within viewer scope. CE-19 owns approved packaging derivatives. The browser receives ordinary posters and approved artwork through separate authorized routes. The integration server blocks private SQLite files, session files, local references and evidence over HTTP.

The preview restored a valid session through the existing private Iota store. It keeps a non-secret server address for reconnecting after expiration and presents an explicit recovery state before a previously connected user chooses to open the demo.

## Live Lambda review

Use **http://127.0.0.1:5175/** for enhanced RetroFin. Use **http://127.0.0.1:5176/** to review the optional CSS in the official Jellyfin Web 12.1 front end with an isolated fixture. The [native CSS guide](NATIVE_CSS.md) covers installation, theme contrasts, configuration, compatibility and exclusions. Browser sessions at `localhost` and `127.0.0.1` are separate origins. Use `127.0.0.1` consistently to reuse the existing private enhanced preview session. Closing navbar search returns focus to its trigger and keeps the browse position, including when Chromium is adjusting its scroll anchor.

For connected review, open Settings → Account & server → Jellyfin connection and reconnect the existing viewer if prompted. Use Movies and Jump to genre to review the capped primary-genre previews and per-genre totals. The independent library pages still cover the whole authorized catalog. Search for Dune, open the ellipsis or Media information, and choose a physical package. The appearance preference and shell dimensions do not change the media version or signed texture mapping. The native account determines playback and write permissions.

Enable discovery sections from Settings → Browsing. Staff Picks selects one movie rated strictly above 6.0 from each of up to ten distinct genres. The selection is stable for the UTC day. By Decade uses the indexed release years, and Director’s Corner uses a bounded read of Jellyfin credits. Franchise Shelves lists native collections available to that viewer. Native flags supply Favorites, Date Created supplies Recently Added and premiere dates supply New Releases. Discovery reads start after the ordinary Home shelves when the relevant sections are enabled.

Prepare library artwork under Performance & storage. This is an explicit local operation. After an interruption or gateway restart, open the panel and choose Resume. The private checkpoint retains counts and the last saved position. It verifies the current viewer's authorized Movies library and the revision-aware plan before continuing. Pause and Cancel preserve existing cache bytes. A revision or membership change restarts the current plan with existing cache hits. Active progress checkpoints are saved after at most 16 titles and on a normal pause or completion.

Current signed artwork compatibility was checked against the CE-19 contract and the existing Dune surfaces. The project kept the private bridge configuration in place. No production Jellyfin Custom CSS, metadata or playback state is changed by the review procedure.
