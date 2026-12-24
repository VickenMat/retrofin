# Security boundary

By default the local prototype makes no remote requests. CE-8 can opt into one operator-configured Jellyfin endpoint under the conditions below. Its HTTP server binds to `127.0.0.1`, validates the Host header, protects every artwork route with an ephemeral cookie token and protects mutations with same-origin and admin-header checks. The admin page has a restrictive CSP, and artwork metadata enters the DOM only through `textContent`. Future fetchers must allowlist HTTPS hosts, resolve and reject private/link-local addresses at connect time, disable or validate redirects, stream under a byte cap, enforce timeouts and keep credentials server-side. Provider terms must be checked before enabling acquisition.

Image imports enforce byte, edge and total pixel limits and require a successful libvips decode. Filenames for stored objects are derived from validated hashes and fixed variant names. The local provider accepts only simple filenames from its configured directory and rejects symlinks or paths resolving outside it. No metadata is rendered as HTML. The data directory should have restrictive permissions and be excluded from Git and public static serving.

Current limitations: libvips is native code and should be patched with dependency updates; image processing is not yet isolated in a restricted subprocess. The token is suitable only for a single-user local development service. The Jellyfin adapter checks a dedicated account and its visible libraries. The sections below describe how CE-10 delegates individual frontend reads and limits explicitly requested Jellyfin image fetches. Do not bind the service to non-loopback interfaces before those controls exist. Private or copyrighted local art belongs only in ignored storage and must never be committed.

## CE-4 import boundary

Watched roots are canonicalized and must be separate from the cache. Recursive scans skip symbolic links and cap depth at eight directories. Before processing, the engine resolves the image path and confirms it remains inside the configured root; it checks the file signature before and after stabilization. Sidecars are capped at 16 KiB, schema-validated and limited to image basenames, preventing `../` references. Image bytes still pass CE-3 byte, pixel and decode limits. The admin API returns opaque IDs and filenames, not source paths. The operating-system account should have read-only access to imports.

The watcher is a development implementation, not a hardened multi-user filesystem boundary. A malicious local writer could race path checks or mutate a file between validation and read. Production deployments should mount imports read-only for the service and use descriptor-based, no-follow traversal before accepting less-trusted writers. The admin token remains a localhost-only development control.

## CE-5 generated artwork

The generation renderer constructs SVG from fixed markup only and XML-escapes metadata before insertion. It does not interpret user-provided SVG, HTML or remote URLs. Raster inputs pass the CE-3 byte, pixel and decode checks before composition. Generated files use the existing content-addressed storage and authenticated image routes. The admin generation routes retain same-origin and session checks. No external provider keys or Jellyfin credentials are needed. Generation jobs run outside normal browsing at one worker by default. Font rendering and native image decoding remain environment dependencies; a production multi-user service still requires process isolation and a permission-aware catalog adapter.

## Local development sessions

`npm run cover:dev` provides direct loopback browser access on a trusted workstation. Container binding or production mode rejects that opt-in. Origin and Host validation, an admin request header and the same-origin browser signal guard session creation. The socket must have loopback endpoints and the request cannot come with forwarding headers. API handlers still require a server-issued session and protect writes with Origin and the admin header. There are no credentials in the page, script, CSS, or URL. The session expires in 30 minutes and is lost when the process restarts. Regular launches continue to use administrator token sign-in.


## Jellyfin adapter boundary

The operator configures one trusted upstream at startup using HTTPS with normal certificate validation. HTTP is accepted only for an explicit IPv4 loopback fixture. Credentials are read from a protected server-side file once and sent only in the documented Jellyfin authorization and login requests. Startup-managed connections use a fixed server URL. CE-10 also provides scoped browser setup, described below. Upstream redirects are refused, responses have byte and time limits, and errors contain fixed summaries instead of upstream bodies, request URLs, or headers. The only remote write request is a password-based sign-in when that method is configured.

Jellyfin's authenticated `/Users/Me` must report an enabled non-admin account. Library discovery and item queries use that user and only verified selected libraries. A data directory binds to the server and account. The engine starts with an empty scoped catalog after restart, and it hides the prior catalog after a failed authorization or sync. Artwork objects remain in protected local storage. Existing cookie, origin and admin-header authorization still applies at the Cover Engine boundary. See [CE-8](CE-8.md) for the single-account scope and Project A authorization requirements.

## CE-9 production boundary

Use a protected administrator token file in production. The process no longer prints a file-backed administrator token. Automatic localhost login remains limited to the explicit development command and requires exact matching loopback Host, Origin and browser Fetch Metadata. Docker and production startup reject development login. A separately configured HTTPS reverse-proxy origin must match exactly and receives a Secure session cookie.

Container imports are confined to the mounted import root. The image decoder rejects unsupported formats, oversized inputs and malformed images, and checks pixel limits before processing. Artwork reads validate canonical paths, reject final symlinks and stream bytes. Cleanup runs exclusively with image workers and only removes files that have no artwork references.

CE-9 startup file configuration remains available alongside the CE-10 setup flow. The adapter disallows redirects and limits outbound requests to its configured origin. A scoped Jellyfin account with permission for its selected libraries is required. Production credentials and private paths stay in deployment configuration. RetroFin must still enforce browsing-user ACLs before exposing the scoped artwork service through any frontend proxy.


## CE-10 scoped connection and artwork delivery

Only an authenticated administrator can submit connection details, with the normal origin and mutation-header checks. Approved origins are exact HTTPS URLs configured by the deployment operator, with standard certificate validation. Redirects and URL credentials, query strings and fragments are rejected. HTTP is limited to an explicitly enabled IPv4 loopback fixture in development. An allowlisted endpoint can be on a trusted LAN, and its DNS and TLS trust must be managed by the deployment operator.

The password is used for the Jellyfin user login. The UI-managed data directory stores only the result's scoped token, using a mode-0700 directory and atomic mode-0600 file replacement. The token and password never appear in the browser response. Backups containing that file require the same protection as other credentials. Old grants are limited to the short expiry. Rotate the distinct Project A signing key on both services together. Per-item authorization remains Project A's responsibility, and the Cover Engine independently enforces its own current catalog and approved texture selections.

An explicitly requested admin thumbnail or generation job may fetch a Primary image from the scoped Jellyfin account. Outbound image requests use the approved origin, the documented image endpoint, a six-second timeout and a four-MiB cap. Untrusted files remain subject to decoder and dimensions checks. Browsing and synchronization never fetch poster bytes.


## CE-11 authorization and deployment checks

An anonymous connectivity probe checks `System/Info/Public` only after the exact origin is in the deployment allowlist and the administrator confirms it. The staged UI supplies an expiring probe reference at account verification. The service rechecks the public server identity before sending credentials. It refuses destinations outside the allowlist and continues to disable redirect following.

When Cover Engine detects a removed library or a failed Jellyfin authorization, the affected published scope is closed. Scoped artwork delivery also rechecks visibility and selection after resolving a file and before sending bytes. Project A still verifies each user's Jellyfin access and supplies the short-lived grant. The realistic tests exercise expired grants and sessions, inaccessible items, revoked scope and recovery.

The production entrypoint acquires a single data-volume lease and releases it on shutdown or process death. The runtime disables automatic local sign-in, requires the token file and mounts imports read-only. The isolated Linux/amd64 runtime verified restart, backup/restore and the single-writer check.
