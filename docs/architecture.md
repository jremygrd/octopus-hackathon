# Architecture

> Source of truth for the current system shape. Update it in the same PR that changes the shape.
> Keep it short: diagrams and bullet points over prose. Link ADRs for the *why*.

## Overview

Isometric RTS rendered in the browser with Three.js (orthographic camera, true isometric angle, flat-shaded low-poly diorama).
`src/sim` holds pure game logic (no rendering imports); `src/render` holds Three.js code; `src/main.ts` wires them together.

```
src/
  sim/      grid, teams, buildings, units (+ tests)   <- no three.js imports
  render/   terrain (procedural slab), models (GLB)   <- three.js only here
  palette.ts  shared colours (single source of truth)
public/models/  GLB assets (see docs/assets.md)
```

## Components

| Component | Responsibility | Owner / area | Path |
| --- | --- | --- | --- |
| _TBD_ | | | |

## Teams (1v1v1)

| Team | HQ | Unit | Colour |
| --- | --- | --- | --- |
| Tadmor | Refinery | Snot blob | orange |
| Chernob | Nuclear plant | Mutant | Cherenkov blue |
| Okpus | Wind turbine | Octopus technician | magenta |

Defined in `src/sim/teams.ts`; colours in `src/palette.ts`.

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

_TBD — data model, external APIs, contracts between components._

## Conventions

_TBD — naming, folder layout, error handling, logging._

## Environments & config

Env variable **names** are listed in `.env.example`. Never document values here.
