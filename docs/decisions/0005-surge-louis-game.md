# 0005. Deploy the room-based game on surge-louis

- Status: proposed
- Date: 2026-12-17
- Scope: surge-louis

## Context

The playable client and the scaffold use different tables and reducers. The game also
needs the same terrain generator in the browser preview and on the server.

## Decision

Use the surge-frontier database for this branch. Keep simulation and timers private,
expose a player-specific arena view and a public board, and share the terrain generator
between both Docker builds. Keep the tested TypeScript SDK 2.17.0 with CLI and runtime 2.18.0.

## Alternatives considered

Reusing the scaffold database would trigger a destructive schema migration.

## Consequences

The previous database remains available for rollback. The generated bindings and the
publisher must match the game schema. CI verifies the bindings against the built module.
