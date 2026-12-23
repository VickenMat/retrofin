# Security boundary

The local prototype does not fetch network URLs or serve image bytes over HTTP. That removes SSRF and unauthorized HTTP access from its present attack surface. Future fetchers must allowlist HTTPS hosts, resolve and reject private/link-local addresses at connect time, disable or validate redirects, stream under a byte cap, enforce timeouts and keep credentials server-side. Provider terms must be checked before enabling acquisition.

Image imports enforce byte, edge and total pixel limits and require a successful libvips decode. Filenames for stored objects are derived from validated hashes and fixed variant names. The local provider accepts only simple filenames from its configured directory and rejects symlinks or paths resolving outside it. No metadata is rendered as HTML. The data directory should have restrictive permissions and be excluded from Git and public static serving.

Current limitations: libvips is native code and should be patched with dependency updates; image processing is not yet isolated in a restricted subprocess. There is no HTTP auth layer, download handler or provider credential store to audit yet. Do not expose the design API before those controls exist. Private or copyrighted local art belongs only in ignored storage and must never be committed.
