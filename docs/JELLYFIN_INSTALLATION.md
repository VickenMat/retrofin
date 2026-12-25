# Install RetroFin alongside Jellyfin

Live Mu runs the existing RetroFin application as a browser companion to an existing Jellyfin server. The RetroFin origin serves the production build and its authenticated catalog gateway. Jellyfin supplies the viewer identity, authorized libraries, metadata and art. Jellyfin Web opens the selected title for native playback. The two browser origins retain independent sessions. Users bookmark or open the RetroFin URL for physical browsing and can open their usual Jellyfin URL directly.

The supplied Lambda screenshots show native library tiles and poster grids with CSS colors, borders and a centered label. The native Details page shows a poster and metadata. Neither screen has the RetroFin Video Store room, physical category cases, three browsing presentations or the case viewer. CSS selectors can restyle existing elements. State, input, per-edition access, physical geometry and playback handoff require the existing application and gateway. Jellyfin Custom CSS is available only to clients using Jellyfin Web. [Jellyfin Custom CSS](https://jellyfin.org/docs/general/clients/css-customization/) · [Web 12.1 release](https://github.com/jellyfin/jellyfin-web/releases/tag/v12.1)

## Architecture options

| Approach | Installation and server changes | Versions and upgrades | Authentication and security | Playback, devices and renderer |
| --- | --- | --- | --- | --- |
| Native Custom CSS | Paste or import one stylesheet in supported Web settings | Jellyfin provides the setting. Layout selectors are version-specific. Lambda targeted 12.1. | Uses the existing Web session. Remote CSS resources load on the client. | Native Web playback stays available. Web clients only. CSS cannot reuse the interactive case renderer or call the signed artwork gateway. |
| CSS with user-managed JavaScript | Install a browser userscript or extension on every device and manage its updates | Coupled to browser extension support and Jellyfin Web DOM. Each Web upgrade requires regression checks. | Scripts running in Jellyfin’s origin can access its client state. Connecting a signed engine still needs a trusted gateway. | Native playback can remain if hooks survive. Parts of the renderer can be bundled, although recreating the application inside another DOM adds work. Desktop browser only unless the device supports the same extension. |
| Server plugin injecting Web JavaScript | Install a third-party administrator plugin and restart Jellyfin. It patches the Web shell at runtime, or can fall back to a file modification in older versions. | The injector publishes separate builds for 10.11 and 12. Its development docs and code establish injection. This project did not install or verify a binary on 12.1. | Injected code has Jellyfin Web origin privileges. Plugin ABI and supply chain become server concerns. A separate CE signer is still required. | Can load browser JavaScript, including rotation and open-case code after adaptation. Cannot replace native Fire TV or Android TV app screens. Existing playback can remain if injected code leaves it intact. [JavaScript Injector](https://github.com/n00bcodr/Jellyfin-JavaScript-Injector) · [File Transformation](https://github.com/IAmParadox27/jellyfin-plugin-file-transformation) |
| Maintained Web configuration | Set Jellyfin Web’s supported config or branding settings | Upgrade with Jellyfin and check the supported keys. | Same Jellyfin Web permissions. No supported key bootstraps a second JavaScript application. | Existing Web playback and clients. Works for the settings Jellyfin exposes. [Jellyfin Web configuration](https://jellyfin.org/docs/general/clients/web-config/) |
| Custom Jellyfin Web build | Build or deploy a separately maintained Web bundle | Rebase against each specific Web/server release and retest supported players. | Shares Jellyfin origin and needs special care around dependencies, authentication and permissions. | A fork could embed the renderer, rotation and opening. Would need to integrate native route/player services and a separate CE signer. Applies to clients that can load that Web build. |
| Reverse proxy rewriting `/web` | Deploy response rewriting and inject an owned bundle on the Jellyfin origin | HTML, content-security policy, compression and hashed assets can change on a Web upgrade. | Injected code shares Jellyfin session privileges. Cache or log mistakes can expose data. | A Web-only overlay is possible with substantial integration work. Native clients receive no UI change. |
| **Selected: sibling Web deployment** | Serve built RetroFin on a dedicated origin and optionally put it behind the existing TLS proxy. Jellyfin installation stays in place. | The real 12.1 server was exercised. The gateway accepts 12.x and 10.11; this proof does not certify every minor release. The 10.11 handoff currently opens Jellyfin Web without the 12.x detail deep link. | Viewers sign into RetroFin with an enabled non-admin Jellyfin account. An operator pins the Jellyfin address. Server-side ACLs and signing stay at the gateway. | Reuses the room, shelves, geometry, controls and animations. Desktop and mobile browsers use the companion URL. Jellyfin Web takes over playback. Optional CE-20 v1 integration keeps approved surfaces. [Jellyfin reverse proxy](https://jellyfin.org/docs/general/post-install/networking/reverse-proxy/) |

The selected option does not rely on Jellyfin DOM hooks. Recovering the entire experience inside Jellyfin Web would require loading trusted JavaScript and maintaining a second integration with the Web client. No supported single CSS import provides that runtime.

## Deployment

1. Choose a dedicated hostname such as `retrofin.example.org` and retain the browser-facing Jellyfin server address, for example `https://jellyfin.example.org/`. A configured Jellyfin base path is allowed. The address must also be reachable from the RetroFin gateway. This service is intended for a trusted household or private network. The current gateway supports eight concurrent viewer sessions.
2. From the RetroFin repository on a host with Node 24 or newer, build the application and start the service. Give its local service account write access to the private state directory.

```sh
npm ci
npm run build
RETROFIN_PORT=5177 \
RETROFIN_PUBLIC_ORIGIN=https://retrofin.example.org \
RETROFIN_JELLYFIN_URL=https://jellyfin.example.org/ \
RETROFIN_INSTALL_DATA=/var/lib/retrofin/catalog \
  npm run serve:jellyfin
```

3. Add the dedicated site to the TLS proxy on the same host. The internal listener stays on IPv4 loopback. The proxy must forward the original Host and Origin. This example uses Caddy. [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

```caddyfile
retrofin.example.org {
    encode zstd gzip
    reverse_proxy 127.0.0.1:5177
}
```

4. Open the RetroFin URL, then **Settings → Account & server → Jellyfin connection**. Enter the configured Jellyfin address and the viewer’s Jellyfin credentials. Choose **Connect**. Use **Open in Jellyfin** from a title to reach the native details page. **Play in Jellyfin** hands off after the optional Disc Launch. If the native Web session has expired or uses a different account, authenticate in Jellyfin Web and try the handoff again. Playback progress, streams and server writes are owned by Jellyfin.
5. To use Cover Engine, set the existing server-side `RETROFIN_COVER_ENGINE_URL`, `RETROFIN_COVER_ENGINE_JELLYFIN_SERVER_ID` and `RETROFIN_COVER_ENGINE_GRANT_SECRET_FILE` in the service environment. Store the signing file outside the served build with service-account access. Configure the published server binding and reader grants according to the existing contract. No engine is required for basic browsing. [Cover Engine contract](cover-engine/FRONTEND-CONTRACT.md)

To give users a direct entry from Jellyfin Web, an operator can optionally add a **RetroFin** item to Jellyfin Web’s documented `menuLinks` array. For a container, keep the existing configuration keys and mount the edited copy at the Web config location. This installs a link only and needs a separately authorized configuration change on a live server. [Jellyfin Web custom menu links](https://jellyfin.org/docs/general/clients/web-config/#custom-menu-links)

```json
{"name":"RetroFin","url":"https://retrofin.example.org/","icon":"movie"}
```

Remove the proxy site and stop the RetroFin service to uninstall. The private catalog directory can be retired separately. Jellyfin’s Web files, Branding and plugins are independent of this installation.

### Access boundaries

The runtime only serves built HTML, scripts, styles and media assets plus the bounded catalog API. It checks the configured Host and the loopback socket peer. It uses the configured origin for browser POST checks and ignores forwarded identity headers. Credentials can be sent only to the operator-selected Jellyfin base and upstream redirects are refused. Requests are scoped to the viewer and ordinary and approved artwork are reauthorized before serving. Case handles are opaque. The secure host-only HttpOnly cookie identifies a one-hour same-origin session. The installed service keeps sessions in memory and the separately scoped catalog and poster cache on disk. Do not expose the internal listener or log password bodies, cookies, tokens, or Jellyfin handoff query strings. For wider deployment place the proxy behind the site’s network access controls and monitor authentication limits. Native Jellyfin signs the user into its own playback session.

## Reuse and compatibility

| Capability | RetroFin companion | Jellyfin ownership or limit |
| --- | --- | --- |
| Logo, blue-brick Video Store, ceiling lights, flooring, shelf geometry, signage, physical category cases and hover | Existing theme assets in `public/art`, theme styles and shelf components render directly. Video Store is default, with Home Cinema Light and Dark under the existing Modern Collector and Private Theater names in Appearance. | Stock and Lambda CSS keep Jellyfin’s own tiles and grid. |
| Cover, Spine and Showcase, genre and A–Z, discovery, settings | Existing browse renderer, route state, genre index, preferences and virtualization render directly. | Library visibility and metadata come from the signed-in account. |
| Rotation, six faces, latch, opening, printed disc and paper, packaging choices, Disc Launch | Existing renderer, motion, input and dialog paths render directly. Repo packaging variants and catalogue/edition mappings stay in place. | Numbered CE-20 discs, printed bleed geometry and new optional packaging fields are outside this proof. The first approved disc uses the existing v1 mapping. |
| Cinematic Details | Existing title/logo fallback, backdrops, metadata, credits, related titles, media information and action menu. Displays a remote trailer when supplied. | Native account decides ability to play. RetroFin’s preview layer performs no metadata mutations. |
| Native playback, SyncPlay, casting and administration | Browser handoff preserves the existing routes and player. | Run these in Jellyfin. The proof ends at the native detail page. |
| Desktop and phone | Use the companion URL in Chrome, Firefox, Safari or another supported browser. | The Jellyfin desktop and mobile app are separate clients. An app’s Web wrapper is eligible for Jellyfin’s own CSS only when it loads Jellyfin Web. |
| Fire TV and Android TV | Keyboard/remote layouts can be evaluated in a compatible external browser. | The official Android TV / Fire TV app uses native screens. It keeps the Jellyfin URL and its existing playback. Physical hardware and third-party TV browsers remain unverified. [Official Jellyfin clients](https://jellyfin.org/clients/) |

The application adds a static launch service, an origin and server policy, and explicit Pascal-case response negotiation for Jellyfin 12.1. It reuses Lambda’s catalog gateway, poster storage, renderer, CE v1 signing and handoff. There is no plugin, in-place Web replacement or second renderer to upgrade.

## Local review

Open **http://127.0.0.1:5177/** for the installed proof. Use **http://127.0.0.1:5186/** as the Jellyfin address and sign in with `fixture-viewer` / `fixture-password`. The earlier reference is **http://127.0.0.1:5175/**. Port **5176** shows the earlier Lambda CSS fixture. Port **5186** offers stock Jellyfin 12.1 against the same original fictional catalog. The non-admin fixture is local to this test. Choose **Orchard Signal** for the feature-length details example.

The review environment was seeded into a fresh official `ghcr.io/jellyfin/jellyfin:12.1` instance mounted with separate config, cache and media directories and published only on `127.0.0.1:5186`. The seed script refuses a server that has completed the startup wizard. Supply a fresh host media directory mounted at `/review-media`, with one synthetic `review-source.mp4`, and run `node scripts/seed-jellyfin-review.mjs /path/to/media 774`. The setup generates folders, local covers, plots, credits, captions and an inert trailer reference. It does not contact media catalog services to acquire artwork. Then use `node scripts/review-jellyfin-installation.mjs` with the two existing previews and fixture running. The compatibility shim inside that review script lets the running Lambda gateway read the 12.1 fixture’s Pascal-case responses. It is a review tool and is not part of deployment.

The real fixture confirmed Jellyfin’s **RetroFin** Web menu link in Chrome and the reverse **Open in Jellyfin** handoff to the correct native title, with no stream requested. A separate Caddy HTTPS test used an isolated CA, confirmed the Secure HttpOnly session cookie and rejected a cross-origin login. The production Jellyfin settings, Web files and playback were left untouched. The authorized Dune session exercised the existing signed bridge without applying approvals or modifying the running Cover Engine. [Performance and review conditions](PERFORMANCE.md#live-mu-installation-comparison)
