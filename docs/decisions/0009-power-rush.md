# 0009. Run Power Rush alongside strategy

- Status: proposed
- Date: 2026-12-17

## Context

One vehicle per player, up to 30 players, needs continuous movement and a shared view of the map.

## Decision

Use an independent 20 Hz scheduled reducer per active room. Keep inputs and simulation private. A per-player view masks concealed positions before sending room snapshots to participants. Generate the invitation locally with the qrcode package. The URL uses the same origin and a query parameter so the existing reverse proxy serves both modes.

## Alternatives considered

The strategy arena filters a three-company simulation by player vision. Sharing that simulation would couple scoring, timing and visibility to strategy.

## Consequences

Participants share the map and scores. The roster locks at launch to keep base positions stable. Full snapshots are simple but bandwidth grows with room size. Measure remote bandwidth and latency before increasing the cap. Rooms expire after 30 minutes waiting or five minutes after the result. A disconnected pilot keeps their slot for reconnection until the room expires or they explicitly leave.
