# 0004. Game rules as pure functions, balance in content JSON

- Status: proposed
- Date: 2026-12-17
- Deciders: @jremygrd

## Context

Surge has many interacting mechanics (factions, economy, day/night, centre objectives, planet events) and many
contributors working in parallel. The SpacetimeDB module is authoritative ([ADR 0002](0002-threejs-client-spacetimedb-server.md)),
but reducers that mix database access with rules are hard to test and to review.

## Decision

- Game rules live in **`server/src/rules/*.ts` as pure functions**: plain data in, plain data out, no
  `spacetimedb` imports, randomness passed as a `() => number`. Each file has a Vitest test next to it.
- **Reducers and `tick` stay thin**: load rows, call rules, write rows, throw `SenderError` on invalid input.
- **Balance and definitions in `content/*.json`** (factions, units, buildings, events). Durations in seconds;
  converted to ticks in one place.
- **Match state** (clock, phase, day/night, active events) lives in singleton/event tables, so clients can render
  timers and announcements from subscriptions.
- One mechanic per PR; any table/reducer change regenerates `client/src/module_bindings/` in the same PR.

## Alternatives considered

- Rules inside reducers: fewer files, but needs the module harness for every test and invites duplication.
- Client-side prediction of rules: not needed at 10 Hz for an RTS; risks divergence. Clients interpolate only.

## Consequences

- Rules are fast to unit-test and easy to reason about; the harness tests only cover wiring.
- Contributors must keep `rules/` free of database access (reviewers check imports).
- Tuning is a JSON-only change, reviewable by non-programmers.
