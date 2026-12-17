# 0002. TypeScript + Vite + Three.js, stylized low-poly isometric diorama

- Status: accepted
- Date: 2026-12-17
- Deciders: @jremygrd

## Context

We need a browser-playable isometric RTS in hackathon time, with a look close to the concept art
(stylized low-poly diorama: sand terrain slab, chunky buildings, faction colours, glowing energy effects).
Little or no dedicated art capacity.

## Decision

- **Stack:** TypeScript, Vite (dev server + build), Three.js (render), Vitest (tests).
- **Camera:** orthographic, true isometric angle (looking down the (1,1,1) diagonal), pan + zoom only.
- **Look:** flat-shaded low-poly, one shared palette (`src/palette.ts`), faction colours via a material named `faction`.
- **Assets:** procedural geometry or small GLB models (< ~2k tris) built in Blender (MCP for Blender works well). 1 unit = 1 tile, origin at base centre.
- **Architecture rule:** `src/sim` never imports `three`; rendering reads sim state.

## Alternatives considered

- Phaser/PixiJS with 2D iso sprites: needs a sprite pipeline and manual depth sorting; no artists available.
- Godot/Unity: heavier toolchain, binary scene files conflict badly with many contributors.

## Consequences

- Z-buffer handles depth sorting; shadows and lighting come for free.
- Contributors need a recent Node.js (developed on v26). Run `npm install` in every new worktree.
- Large binary assets still need an LFS decision before they are committed.
