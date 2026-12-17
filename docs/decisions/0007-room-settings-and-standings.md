# 0007. Keep AI settings and pilot results on the game server

- Status: proposed
- Date: 2026-12-17
- Scope: surge-louis

## Context

Every player in a room needs the same bot behavior. The leaderboard must outlive
individual rooms, including when several pilots use the same display name.

## Decision

Store the host and AI level in a private row per room. Transfer control on explicit
departure. The host may change the level during play. Use the existing arena view
to send each participant the level and a flag indicating whether they control it.

Update private per-identity totals in the transaction that finishes a game.
An explicit departure during play records one game without a win before the bot
takes over. A public standings view returns an opaque row number, last display
name, wins, games played and a flag identifying the viewer’s own row.

## Alternatives considered

Browser-only scores cannot span rooms. Using display names as keys would merge
unrelated players. Adding columns directly to the simulation would complicate
upgrades for existing rooms.

## Consequences

The client and module must be deployed together because join and arena changed.
Rooms already open at migration use Easy until recreated. Earlier matches have
no stored results. Clients subscribe to standings only on demand and after a game.
The full list is appropriate for the hackathon. Larger deployments may need pagination.
