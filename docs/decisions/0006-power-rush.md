# 0006. Run Power Rush alongside strategy

- Status: proposed
- Date: 2026-12-17

## Context

One vehicle per player, up to 30 players, needs continuous movement and a shared view of the map.

## Decision

Use an independent 20 Hz scheduled reducer per active room. Keep inputs private and publish a JSON snapshot keyed by room code. Generate the invitation locally with the qrcode package. The URL uses the same origin and a query parameter so the existing reverse proxy serves both modes.

## Alternatives considered

The strategy arena filters a three-company simulation by player vision. Sharing that simulation would couple scoring, timing and visibility to strategy.

## Consequences

The map and scores are public. Room codes are invitations, not access controls. Full snapshots are simple but bandwidth grows with room size. Measure remote bandwidth and latency before increasing the cap. Rooms expire after 30 minutes waiting or five minutes after the result. A disconnected pilot keeps their slot for reconnection until the room expires or they explicitly leave.
