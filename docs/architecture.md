# Architecture

> Source of truth for the current system shape. Update it in the same PR that changes the shape.
> Keep it short: diagrams and bullet points over prose. Link ADRs for the *why*.

## Overview

On `surge-louis`, the browser keeps a SpacetimeDB identity per tab in sessionStorage.
Players create or join a room and choose one of three companies. The server simulates the match
and exposes a per-player view with fog of war. Three.js renders the result.

```
browser ──HTTP/WS──▶ web (nginx) ──/v1 subscribe + websocket-token──▶ spacetimedb
                         └── static client (Three.js)                   ▲
                                              publisher (one-shot) ─────┘ publishes server/ module
```

## Components

| Component | Responsibility | Owner / area | Path |
| --- | --- | --- | --- |
| Client | Render, camera, selection/move input, reducer calls | Rendering, Input & UI | `client/src/` |
| Intro | Opening cinematic: overlay with its own renderer and synthesised audio. Plays once per tab. Replay via **Réglages** in the lobby or match toolbar, or with `?intro`. Esc skips it. Disabled under automation and reduced motion | Rendering | `client/src/intro*.{ts,css}` |
| Module | Tables, reducers, 10 Hz `tick` simulation (`ticks` in `server/src/game.ts`) | Simulation core | `server/src/` |
| Content | Map generation, equipment and balance | Content / data | `design/terrain.js`, `server/src/{game,equipment}.ts` |
| Bindings | Generated TS client API for the module (don't edit) | — | `client/src/module_bindings/` |
| Runtime | `docker-compose.yml`: `spacetimedb`, `publisher`, `web` | — | `docker/`, `*/Dockerfile` |

## Game modules (proposed split — confirm in an ADR once the engine is chosen)

Splitting along these lines lets people/agents work in parallel with few file conflicts:

| Area | Scope |
| --- | --- |
| Simulation core | Tick loop, entities, resources, combat, AI; no rendering imports |
| Map & pathfinding | Isometric grid/tile coordinates, terrain, fog of war, A*/flow fields |
| Rendering | Isometric projection, depth sorting, sprites/animation, camera |
| Input & UI | Selection box, commands, minimap, HUD, menus |
| Content / data | Unit, building, tech definitions and balance (data files) |
| Assets | Art, audio, maps — see below |

Key contract to agree on early (ADR): grid ↔ screen coordinate conversion, entity/command model, and the
sim ↔ renderer interface.

## Assets

- Binary files (images, audio, maps/scenes) can't be merged: one owner per file at a time.
- Open decision: Git LFS vs plain git for large assets (needs `git lfs` installed and LFS quota on the repo owner). Decide via ADR **before** the first large asset is committed — history can't be cleaned cheaply afterwards.
- Source/license of every asset: `docs/assets.md`.

## Data & interfaces

- The server stores private simulation and timer rows per room. The board contains terrain and deposits.
- The arena view filters units by player visibility. Clients subscribe by room code.
- Players call join, launch, command and leave. A scheduled clock advances the simulation.
- The room host can call setDifficulty. The private roomConfig row holds the host and shared AI level. The arena view includes the level and whether the viewer is host.
- Presence is tracked per connection and room. After disconnect, resume restores a seat for 15 seconds. The last active connection stops the clock immediately. See [ADR 0008](decisions/0008-room-presence.md).
- The standings view exposes global results without account identities. The clock records eliminations and wins, while departures record forfeits only for live pilots. See [ADR 0007](decisions/0007-room-settings-and-standings.md).
- Public HTTP surface (nginx): `POST /v1/identity/websocket-token`, `GET /v1/database/<db>/subscribe` (websocket). Everything else under `/v1/` is 403.

## Conventions

- **UI text is translated** (fr, en, es, de, it, ja): never hard-code player-facing strings. Add the key to
  `client/src/i18n/fr.ts`, then to every other language in `client/src/i18n/` (typecheck fails until you do);
  use `t('key', { param })` in code or `data-i18n="key"` in HTML. Details: [ADR 0006](decisions/0006-client-ui-translations.md).
- Other conventions _TBD — naming, folder layout, error handling, logging._

- **Touch input** (`client/src/world.ts`, `radar.ts`): every mouse-only action needs a touch path. One finger pans, two fingers pinch-zoom, a long press then drag draws the selection box, a tap selects or gives the order, a long press on the minimap replaces its right click, and `#army` replaces F2. Hints that name a mouse button or a key pick a `*Touch` translation key through `tap()` in `client/src/touch.ts`.

## Environments & config

Env variable **names** are listed in `.env.example`. Never document values here.

Pushes to `surge-louis` deploy the game to its dedicated environment.
See [deployment](deploy.md) and [ADR 0004](decisions/0004-per-person-environment-branches.md).
