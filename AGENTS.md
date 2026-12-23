# Repository conventions

- Keep the standalone demo independent of Jellyfin credentials, APIs and server installs.
- Use TypeScript with strict checking, semantic HTML and CSS custom properties for visual tokens.
- Keep media data, browsing state, viewer behavior and rendering in separate modules.
- Treat all eventual server metadata and artwork as untrusted. Render text as text, never HTML.
- Do not include copyrighted retail cover scans or real API keys.
- Respect keyboard use and reduced motion. Animations need a static path.
- Test behavioral changes with `npm test` and `npm run build`.
- Do not push, publish, or modify a live Jellyfin installation without explicit authorization.
