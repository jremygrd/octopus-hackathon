# Architecture

> Source of truth for the current system shape. Update it in the same PR that changes the shape.
> Keep it short: diagrams and bullet points over prose. Link ADRs for the *why*.

## Overview

On `surge-louis`, the browser keeps a SpacetimeDB identity per tab in sessionStorage.
Players create or join a room and choose one of three companies. The server simulates the match
and exposes a per-player view with fog of war. Three.js renders the result.

```
browser ──HTTP/WS──▶ web (nginx) ──/v1 subscribe + websocket-token──▶ spacetimedb
                         └── static client (Three.js)                   ▲
                                              publisher (one-shot) ─────┘ publishes server/ module
```

## Components

| Component | Responsibility | Owner / area | Path |
| --- | --- | --- | --- |
| Client | Render, camera, selection/move input, reducer calls | Rendering, Input & UI | `client/src/` |
| Intro | Opening cinematic: overlay with its own renderer and synthesised audio. Plays once per tab. Replay via **Réglages** in the lobby or match toolbar, or with `?intro`. Esc skips it. Disabled under automation and reduced motion | Rendering | `client/src/intro*.{ts,css}` |
| Module | Tables, reducers, 10 Hz `tick` simulation (`ticks` in `server/src/game.ts`) | Simulation core | `server/src/` |
| Content | Map generation, equipment and balance | Content / data | `design/terrain.js`, `server/src/{game,equipment}.ts` |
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
- Rendered MP4 trailers use [Git LFS](decisions/0010-trailer-lfs.md). For new or updated large files, follow the [LFS and PR artifact instructions](../AGENTS.md#large-files-and-pr-artifacts).
- Source/license of every asset: `docs/assets.md`.

## Data & interfaces

- The server stores private simulation and timer rows per room. The board contains terrain and deposits.
- The arena view filters units by player visibility. Clients subscribe by room code.
- Players call join, launch, command and leave. A scheduled clock advances the simulation.
- The room host can call setDifficulty. The private roomConfig row holds the host and shared AI level. The arena view includes the level and whether the viewer is host.
- Presence is tracked per connection and room. After disconnect, resume restores a seat for 15 seconds. The last active connection stops the clock immediately. See [ADR 0008](decisions/0008-room-presence.md).
- The standings view exposes global results without account identities. The clock records eliminations and wins, while departures record forfeits only for live pilots. See [ADR 0007](decisions/0007-room-settings-and-standings.md).
- Public HTTP surface (nginx): `POST /v1/identity/websocket-token`, `GET /v1/database/<db>/subscribe` (websocket). Everything else under `/v1/` is 403.

## Conventions

- **UI text is translated** (fr, en, es, de, it, ja): never hard-code player-facing strings. Add the key to
  `client/src/i18n/fr.ts`, then to every other language in `client/src/i18n/` (typecheck fails until you do);
  use `t('key', { param })` in code or `data-i18n="key"` in HTML. Details: [ADR 0006](decisions/0006-client-ui-translations.md).
- Other conventions _TBD — naming, folder layout, error handling, logging._

- **Touch input** (`client/src/world.ts`, `radar.ts`): every mouse-only action needs a touch path. One finger pans, two fingers pinch-zoom, a long press then drag draws the selection box, a tap selects or gives the order, a long press on the minimap replaces its right click, and `#army` replaces F2. Hints that name a mouse button or a key pick a `*Touch` translation key through `tap()` in `client/src/touch.ts`.

## Environments & config

Env variable **names** are listed in `.env.example`. Never document values here.

Pushes to `surge-louis` deploy the game to its dedicated environment.
See [deployment](deploy.md) and [ADR 0004](decisions/0004-per-person-environment-branches.md).

## Power Rush

Open `?rush` to play. Both modes freeze simulation for a 6.5-second briefing with a final five-second countdown. Survival gives each pilot one life with six HP. Siege pilots start and respawn with four HP. Random wind and solar sites take five seconds to build and stay active for twenty seconds. Every two seconds in range a turbine restores one HP up to six or a solar panel adds one shield point up to three. Shield points absorb shells. After 18 seconds pollution closes in over 105 seconds. Outside the safe circle players lose one HP per second and cannot heal. The last surviving player wins. Simultaneous final eliminations draw. Eliminated players spectate until the result or leave from the corner. Construction timers and charge rings follow simulation ticks. Particle effects interpolate locally and respect reduced motion.

Dash (Shift or the turquoise button) vaults up to 36 units in the movement direction and recharges in five seconds. Sniper increases projectile speed and range by 50% for ten seconds. Players have a three-shot magazine and regenerate one round every 1.15 seconds before upgrades. Ultimate (yellow button or E) spends a full magazine on three regular rounds spaced 100 ms apart, aimed straight ahead and then slightly left and right. Armor and solar shields absorb damage first. Each round stops at the first opponent, wall or enemy HQ. The arena grows with the lobby. Survival spawns sit at equal angular intervals on a single ring. Starting locks the map and roster, with reconnects allowed. Bushes hide a pilot from opponents beyond 9 m. Bots discard cached firing orders when they lose sight of a target. Shooting or taking a hit reveals the pilot for 1.2 seconds. While in cover the pilot cannot see enemies beyond 37 m, even when revealed.

The rules and settings live in `server/src/rush.ts` and `server/src/rush.json`. See [ADR 0009](decisions/0009-power-rush.md). For phone invitations use a host reachable from both devices. A localhost QR only works on the host itself.

With a local server running, run `cd client && node tests/rush.mjs` with Playwright Chromium installed or set `CHROME_CHANNEL=chrome`. Set `SURGE_URL` to override the Vite URL.

The host sees the invitation QR code. Guests see their name, their team in Siege and the host who can start the match. After the results, any remaining player can reopen the same room with a fresh round. The host starts it once at least two players are present.

The private simulation keeps full precision. During play the `rush_frame` view sends a complete snapshot of the changing state after applying each viewer’s visibility rules. Stable seat numbers identify pilots and projectiles. Clients rebuild terrain once from the original player count, seed and mode, even after a departure. Positions use hundredths of a world unit and angles use milliradians. The original `rush` view remains available for clients already connected. The simulation runs at `hz` (20 Hz) and rewrites the private `rushState` every tick. Every `publishEvery` ticks (2, so 10 Hz) it copies the state to `rushSnapshot`. Both views read only `rushSnapshot`, and only for the rooms the viewer sits in, found through `rushSeat` (indexed by owner). A room's ticks therefore never trigger work for players in other rooms. Clients extrapolate shells and predict the local tank over one snapshot interval. Unchanged controls are refreshed every 150 ms, ahead of the server’s 400 ms timeout.

## Launch and Siege

The root screen links to strategy (`?strategy`) and Power Rush (`?rush`). Strategy invites use `?salon=CODE`. Power Rush invitations carry the room code and, for Siege, the `siege` flag. The server owns the room rules.

Run `node tests/modes.mjs` from `client/` to verify both routes, language persistence, the strategy intro and the Power Rush demo. Run `node tests/presence.mjs` to test strategy reconnect and room expiry. Both accept `SURGE_URL` with a trailing slash. When an older strategy room has no difficulty record, the first reconnect restores its first human seat as host with the default difficulty.

Siege randomly chooses the first side, then alternates teams to keep them balanced. Both teams draw from the central lane. Each speed or burst battery adds 10% movement speed or reduces reload time by 10%, up to three levels. A heart battery adds one HQ hit point up to 45. Each tower loses one bonus level every 15 seconds, with HQ decay stopping at 30 HP. Damage below 30 can be repaired permanently. Depositing at least two batteries cumulatively at each of any two towers unlocks attacks for the rest of the round. There is no friendly fire or round timer. Leaving the last seat on a team forfeits the round. The server reclaims a Siege with no client inputs for two minutes.

Both Power Rush modes spawn random pickups on open ground at kickoff and every 12 seconds. A new pickup replaces the previous personal buff. Turbo gives 50% more speed, Blindage absorbs two hits, and Rafale halves reload time. Effects last up to ten seconds or until knockout. Team upgrades stack with these effects.

Run the room browser test with `SIEGE=1 node tests/rush.mjs` from the client directory for the two-team variant.

## Power Rush practice

Use **Jouer avec IA** or open `?rush&bots=6` for free-for-all and `?rush&bots=6&siege` for 3v3. The number includes the human. Practice supports up to ten pilots (5v5). Solo games run in the browser with the shared simulation and per-pilot visibility rules. They never join or populate a multiplayer room. Escape pauses the match. Switching tabs also pauses it. Reloading starts a fresh round.

Tune practice sizes and bot reaction settings in `client/src/practice.json`. Run `node tests/practice.mjs` from the client directory against the running Vite instance.

## Power Rush terrain

Free-for-all repeats the same sector around the center for every player. Construction zones spawn on open terrain within the safe area. Personal bonuses still spawn randomly.

In Siege, batteries only power the three rear relays. Players can carry three. Batteries keep spawning throughout the match and unused batteries stay with the carrier when a tower is full.

The three central pads first release one battery each after five seconds. Each pad refills independently after collection. The interval is five seconds for 2–4 pilots, seven for 5–7, ten for 8–15 and twelve for 16–30. From 16 pilots two outer pads join six seconds after the central pads. The starting roster fixes the rate. The terrain is mirrored. Each base connects to three indestructible relays behind it. Their icons and colors match the HUD and radar. Only the core takes building damage.

## Power Rush on phones

All Power Rush pilots, bots and demos use the same eight-armed octopus. Siege colors follow the team. Survival highlights the local octopus in blue and rivals in pink. The ten-second demos start with the objective and interpolate movement between simulation steps. Spectators can drag to pan and pinch or scroll to zoom. Ultimate fires on press while moving or stationary and requires all three rounds. Strategy keeps its company picker.

Open the deployed game, create a room and scan the QR with a second device. The QR, copy and share buttons use the same room URL. A localhost URL only works on the host computer. Touch controls track each thumb independently. The blue stick sets both movement and aim. Releasing it retains the last heading. Tap the pink fire button for one shot or hold to keep firing. Coarse pointers use a lower render resolution without dynamic shadows.

Power Rush renders shells on a continuous clock bounded to one snapshot interval around the latest snapshot. The simulation owns impacts. On desktop the mouse controls the weapon independently of movement. Only the local ammunition arc is shown. Carried cells follow visible pilots and disappear when their carrier is hidden. In Survival the guide points injured pilots to an active turbine and warns of approaching pollution. Mobile entry requests fullscreen on a user gesture and follows the device orientation.
