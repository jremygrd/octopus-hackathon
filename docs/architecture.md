# Architecture

> Source of truth for the current system shape. Update it in the same PR that changes the shape.
> Keep it short: diagrams and bullet points over prose. Link ADRs for the *why*.

## Overview

Browser RTS. Players open the web page, get an anonymous SpacetimeDB identity (token kept in localStorage),
receive starting units and give move orders. All game state and rules live in the SpacetimeDB module;
clients subscribe to public tables and render them with Three.js. Everything runs in Docker
([ADR 0002](decisions/0002-threejs-client-spacetimedb-server.md)).

```
browser ──HTTP/WS──▶ web (nginx) ──/v1 subscribe + websocket-token──▶ spacetimedb
                         └── static client (Three.js)                   ▲
                                              publisher (one-shot) ─────┘ publishes server/ module
```

## Components

| Component | Responsibility | Owner / area | Path |
| --- | --- | --- | --- |
| Client | Render, camera, selection/move input, reducer calls | Rendering, Input & UI | `client/src/` |
| Module | Tables, reducers, 10 Hz `tick` simulation | Simulation core | `server/src/` |
| Content | Unit kinds, speeds, map size, starting units | Content / data | `content/` |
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

- Grid ↔ world: grid `(x, y)` is world `(x, 0, y)`; map is `content.map.size` tiles square, coordinates are floats.
- `player(identity PK, name, color, online, faction, kwh)`, `base(id PK, owner unique, faction, slot, x, y, hp, maxHp, buildRemaining)`, `unit(id PK, owner, kind, x, y, targetX, targetY)` — all public.
- Reducers: `chooseFaction(faction)` (one player per faction, spawns base + faction peons + starting kWh), `moveUnit(unitId, x, y)` (owner only, clamped to map), `setName(name)`. Lifecycle: disconnect forfeits the seat (units and base removed).
- Rules: pure functions in `server/src/rules/` ([ADR 0005](decisions/0005-pure-rules-and-content-driven-balance.md)); factions in `content/factions.json`.
- Public HTTP surface (nginx): `POST /v1/identity/websocket-token`, `GET /v1/database/<db>/subscribe` (websocket). Everything else under `/v1/` is 403.

## Conventions

_TBD — naming, folder layout, error handling, logging._

## Environments & config

Env variable **names** are listed in `.env.example`. Never document values here.

Single public environment on AWS (EC2 + docker compose behind CloudFront), deployed on every merge to `main`:
[docs/deploy.md](deploy.md), [ADR 0003](decisions/0003-single-ec2-docker-host-behind-cloudfront.md).
