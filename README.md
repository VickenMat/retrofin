# RetroFin

**Your digital library. Your physical collection.**

RetroFin is a physical media inspired interface concept for Jellyfin. This repository currently contains an **offline, standalone prototype with fictional titles**. It does not connect to Jellyfin or play media yet.

## Run the prototype

Requires Node.js 22.12+.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. `npm run build` checks TypeScript and creates a production build; `npm test` runs the model tests. `npm run test:browser -- --workers=1` runs the Chrome browser suite when Chrome is installed.

For the isolated Integration Alpha worktree, `npm run dev:integration` starts both the frontend and Cover Engine on localhost. Open `http://127.0.0.1:5174`. See [Integration Alpha](docs/INTEGRATION.md) for authentication, private reference import and shutdown details.

## What is here

- A compact horizontal navigation bar and five home sections: Continue Watching, Movies, TV Shows, Collections and Live TV.
- Cover, Spine and Showcase shelf views, search, filters, and desktop or 10-Foot Mode.
- Directional keyboard and gamepad browsing with focus restoration after details.
- DVD and Blu-ray cases with original fictional cinematic artwork and configurable shelf materials.
- One selected physical case with rotation, front/back/spine inspection, opening, keyboard controls and a static mode.
- Movie and series details, seasons, episodes and related titles.
- An optional mock Disc Launch sequence. It never starts real playback.
- Local-only full-wrap image testing through Settings; reference artwork stays out of Git.

## Project direction

The next milestone is a tested Jellyfin integration. See [Architecture](docs/ARCHITECTURE.md), [design](docs/DESIGN.md), [renderer decision](docs/RENDERER.md), [integration](docs/INTEGRATION.md), [roadmap](docs/ROADMAP.md), [performance](docs/PERFORMANCE.md) and [compatibility research](docs/COMPATIBILITY.md). 10-Foot Mode applies to this web prototype; native Jellyfin television clients are untested.

The proposed license is MIT for RetroFin-authored code, pending a dependency and integration review before public release. No retail cover art is included.
