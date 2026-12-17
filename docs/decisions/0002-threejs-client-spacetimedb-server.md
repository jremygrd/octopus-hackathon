# 0002. Use a Three.js client and a SpacetimeDB TypeScript module, all in Docker

- Status: proposed
- Date: 2026-12-17
- Deciders: @jremygrd

## Context

We need a multiplayer isometric RTS that runs in a browser, is built fast by many people and agents,
and keeps simulation separate from rendering (AGENTS.md).

## Decision

- **Client:** TypeScript + Vite + Three.js (`client/`), orthographic camera at an isometric angle. Rendering and input only.
- **Server:** SpacetimeDB 2.18 with a **TypeScript module** (`server/`). The module is the authoritative simulation:
  tables (`player`, `unit`), reducers (`moveUnit`, `setName`) and a 10 Hz scheduled `tick`.
- **Content:** balance and unit definitions in `content/*.json`, read by both module and client.
- **Bindings:** `client/src/module_bindings/` is generated (`scripts/gen-bindings.sh`) and committed. Never edit it by hand.
- **Everything runs in Docker** (`docker-compose.yml`): `spacetimedb` (server), `publisher` (one-shot: builds and
  publishes the module), `web` (nginx: static client + proxy of the two public SpacetimeDB endpoints).
- The browser always talks to its own origin; nginx (or the Vite proxy in dev) forwards `/v1/*`. Only
  `POST /v1/identity/websocket-token` and the `subscribe` websocket are public; publish/SQL/admin APIs are not.

## Alternatives considered

- Rust module: better documented, but a second language for a TS team.
- Colyseus / custom Node websocket server: we would have to write persistence, sync and auth ourselves.
- SpacetimeDB Maincloud: zero ops, but we want everything on our own AWS account.

## Consequences

- One language (TypeScript) everywhere; unit tests of the module run with Vitest (`server/`).
- A breaking schema change wipes the game data on publish (`--delete-data=on-conflict`). OK for a hackathon.
- The `stdb-keys` volume holds the server's signing keys: losing it invalidates every player token.
- SpacetimeDB version is pinned in `server/package.json`, `client/package.json` and both Dockerfiles: bump them together.
