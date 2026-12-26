# Live Upsilon native review

RetroFin v0.9.0 installs as one pasteable theme on Jellyfin Web. The base distribution uses the native front poster, a molded case, a generic optical disc and a paper insert. Seven material presets and the Eco, Balanced, Ultra and inspection presets are optional additions. They describe packaging independently of video resolution.

## Local review

- Use `http://127.0.0.1:5186/web/index.html#/home` for the fictional catalog and native playback tests.
- Use the authenticated native Chrome window at `http://127.0.0.1:5187/web/index.html#/home` for the private catalog. Choose Dune: Part Two, wait for the poster and backdrop, then hover the case or Tab to a native Details action. Arrival keeps the standard disc and liner. The normal Jellyfin sign-in creates the optional review session. A window that previously signed in directly to the older mirror needs to sign in again through the gateway and reload the native page once to load its protected CSS.
- Port 5175 serves the original enhanced renderer reference. Port 3210 remains the independently maintained Cover Engine.

The six screenshots referred to in the assignment were absent from the attachment. The same Arrival, Dune, Movies and Cast views were reproduced on Tau at 5187 before editing. The review compares the same titles and selected case states with Upsilon, alongside the original enhanced renderer's fictional Orchard Signal.

The mirror contains 36 authorized movies, including Spectre, Interstellar, The Godfather, The Dark Knight and Dune: Part Two. Four movies lack a source title logo. The catalog includes a range of years, genres and poster and logo aspect ratios. Two local franchise collections supplement the original science-fiction collection. Existing cast artwork was retained and 36 additional portraits were added. The files the mirror plays are links to the same synthetic clip. Its TV library uses fictional episodes.

The source Arrival synopsis is already 233 characters and ends mid-word. The mirrored data matches it. The stylesheet removes the layout clamp for complete source descriptions. It preserves the native metadata and expansion controls. The mirror shows validated source runtimes when present and labels native runtime, estimated completion and technical fields as sample playback. Dune reports 166 minutes from the source and 106 minutes for the clip. Source runtimes were available for 33 titles. The remaining titles identify the sample clip without giving an original runtime.

Native Web 12.1 adds the logo background and replaces its hidden lazy state after the image loads. The desktop rule uses that verified state and visually clips the existing heading while keeping it accessible. Native text remains visible for a pending, absent or failed logo. The logo uses `contain` with the original aspect ratio. Compact layouts keep the text heading. CSS cannot access a logo's alpha crop or fetch a better backdrop than the native client supplies.

## Optional private artwork

Tau's Dune proof supplied a temporary scoped style to one review browser. Ordinary Tau Branding had no item-specific rule or image requests. Upsilon keeps that rule out of the public theme and serves a protected overlay to the ordinary private mirror session.

Project A reuses the actual CE-22 v1 manifest and delegated, item-scoped texture delivery. The CE-22 export's synthetic `data-rf-ce-item` attributes are unavailable in Jellyfin Web. The gateway maps the explicitly reviewed source stable ID to the verified separate mirror ID. It emits CSS targeting the existing native Details control's exact `data-id` or `data-itemid`, scoped to the active page and portrait case. The public theme consumes only the existing optional surface properties. Dune has approved spine, rear, printed disc and interior surfaces. The native Primary remains the front. Arrival and titles without a mapping fall back independently on each surface.

The optional runtime is `scripts/native-review-gateway.mts`. It binds to IPv4 loopback port 5187 and proxies the isolated Jellyfin Web container on loopback 5191. It reads the owner-private configuration with mode 0600 and validates the mirror identity before listening. The configuration maps the non-admin mirror viewer and Dune's mirror item to the approved source account, server and item. Existing protected Cover Engine settings and grant keys remain server-side. Installation adds `@import url("/_retrofin/review.css");` before the pasteable stylesheet in the **local mirror only**. There are no protected asset URLs, title IDs or credentials in the release ZIP. The original container is retained as a local rollback point. The production server and companion worktree are untouched.

A local operator starting the optional process points it at the protected JSON and the existing authorized Cover Engine store:

```sh
node --experimental-strip-types scripts/native-review-gateway.mts /private/path/review.json /private/path/cover-engine-data
```

The private JSON stores `viewerId`, `mirrorServerId`, `mirrorItemId`, a `source` object with `serverId`, `userId` and `mediaId`, and optional `runtimes` keyed by mirror item ID in minutes. The gateway uses the existing server-side artwork configuration from `.env.artwork.local`. This proof selects the approved default package. It does not infer a retail edition or redirect a native browser to Cover Engine.

## Authorization and limits

- The gateway accepts native sign-in from its verified loopback origin. It never stores the password. A 15-minute, bounded in-memory session uses an opaque host-only `HttpOnly` and `SameSite=Strict` cookie. The token remains in memory and is checked against native `Users/Me`. Native logout invalidates the gateway session. A direct native token revocation also blocks reads.
- Every art request checks access to the exact mirror item and the approved source item, resolves the approved manifest revision, and delegates the surface read to Cover Engine through its existing signed grant. The runtime labels are generated only for items in the current authorized native Movies view. Missing or denied surfaces fall back to CSS and native art.
- CSS and images use `private, no-store`. Image responses are constrained to allowed image types, a size limit and same-origin use. Cross-title, cross-site, anonymous, stale revision and revoked requests fail. Authorization precedes conditional delivery. Revocation applies to future reads. Pixels already loaded or captured cannot be recalled.
- This is a loopback review gateway. A network deployment needs HTTPS, a host-only `Secure` cookie, trusted-origin and CSP checks, review of proxy and WebSocket configuration, and a per-viewer production authorization model. The proof pairs one dedicated local viewer with the existing approved source account. It does not enable Quick Connect–based artwork sessions or multi-tenant production delivery. Browsers may need one native login and refresh to reestablish the review cookie.
- Native CSS cannot create a persistent touch-only hinge toggle or enable Android TV and Fire TV native application theming. The real metadata mirror does not play production videos.

[Jellyfin Custom CSS](https://jellyfin.org/docs/general/clients/css-customization/) · [Jellyfin reverse proxy guidance](https://jellyfin.org/docs/general/post-install/networking/reverse-proxy/) · [HTTP cookie attributes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)
