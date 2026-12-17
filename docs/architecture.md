# Architecture

> Source of truth for the current system shape. Update it in the same PR that changes the shape.
> Keep it short: diagrams and bullet points over prose. Link ADRs for the *why*.

## Overview

_TBD — what the system does in 3-5 lines._

## Components

| Component | Responsibility | Owner / area | Path |
| --- | --- | --- | --- |
| _TBD_ | | | |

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
