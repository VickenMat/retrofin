# RetroFin

**Your digital library. Your physical collection.**

RetroFin is a physical media inspired interface concept for Jellyfin. This repository currently contains an **offline, standalone prototype with fictional titles**. It does not connect to Jellyfin or play media yet.

## Run the prototype

Requires Node.js 22.12+.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. `npm run build` checks TypeScript and creates a production build; `npm test` runs the model tests.

## What is here

- Three shelf views, responsive layouts, search and library filters.
- DVD and Blu-ray cases built from CSS and fictional cover art.
- A selected case with rotation, opening, keyboard controls and a static mode.
- Movie and series details, seasons, episodes and related titles.
- An optional mock Disc Launch sequence. It never starts real playback.

## Project direction

The next milestone is a tested Jellyfin integration. See [Architecture](docs/ARCHITECTURE.md), [design](docs/DESIGN.md), [roadmap](docs/ROADMAP.md), [performance](docs/PERFORMANCE.md) and [compatibility research](docs/COMPATIBILITY.md). No compatibility claim is made for the prototype.

The proposed license is MIT for RetroFin-authored code, pending a dependency and integration review before public release. No retail cover art is included.
