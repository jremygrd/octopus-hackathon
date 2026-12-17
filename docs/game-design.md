# Surge — game design

> **Unplug your enemies.**
> Source of truth for *what* the game is. Numbers are proposals: they live in `content/*.json` and are tuned there,
> not here. Update this doc in the same PR that changes a rule.

## Pitch

Isometric real-time strategy, **1v1v1**, in the browser. Three energy companies fight over a desert planet.
Each player starts with a **base: a giant power plug (prise)** with hit points, and a few peons.
**Goal: destroy the heart of the enemy bases** — the plug. A destroyed plug unplugs that player; the last base standing wins.

## Factions

| Faction | Peon | Talent | Drawback |
| --- | --- | --- | --- |
| **Total** | Tadmorv (living snot blob) | Rich: starts with more kWh | Pollution: its base loses 1 HP per minute |
| **EDF** | Chernob (deformed irradiated mutant) | Numerous: starts with 2 peons | Administrative validation: its base takes longer to build |
| **Octopus** | Constantine (octopus technician) | Power of friendship: hits for 2 damage instead of 1 | Intermittency: produces less energy at night |

Faction colours: Total orange, EDF Cherenkov blue, Octopus magenta (`client` palette).

## Resources

- **kWh** — the stockpile. Earned by peons harvesting energy sources and by events. Spent on units and buildings.
- **MW** — capacity. Each unit occupies MW; your MW cap limits your army size. The base gives a base cap;
  some events give temporary MW. *MW unlock the army, kWh pay for it.*

## Match flow

1. Players join a lobby, pick a faction (one per faction), match starts with 3 players.
2. Bases spawn at 3 points 120° apart around the map centre; the base starts as a construction site
   (EDF takes longer), then becomes active (produces units, collects kWh).
3. Day/night cycle runs for the whole match (affects Octopus production; eclipses force a night).
4. Centre objectives and planet events start after a grace period and pull armies together or apart.
5. A base at 0 HP is **unplugged**: that player is out. Last player with a base wins.

## Map

- Large: **96×96 tiles** (proposal), desert diorama style, centre zone for objectives.
- Geothermal vents (permanent energy sources) spread around; extractors are built on them.
- Open dunes (dangerous during sandstorms), rocks/canyons as chokepoints.

## Centre objectives ("go get something in the middle")

| Event | Rule | Reward |
| --- | --- | --- |
| **Orbital capsule** | A drifting freighter drops a capsule. Impact announced 20 s ahead (circle on minimap + spatialised whistle). First player to keep units **alone** in the circle for 10 s wins it. A passing drone is not enough. | +400 kWh, or a free tank that costs no MW |
| **Ancient pylon** | Relic wakes up at the centre, king of the hill. | Hold 45 s (cumulative): +15 MW for 3 min |
| **Scavenger caravan** | Slow neutral convoy crosses the map through the centre. Loot it (each destroyed wagon drops kWh) or escort it (if it arrives intact it pays the player with the most units around it). Octopus can siphon energy from it without killing it. | kWh |
| **Hackable satellite** | Hold a beacon 30 s. | One orbital strike, placed anywhere (comeback mechanic) |

## The planet moves (map events)

| Event | Rule |
| --- | --- |
| **Crystal rain** | Meteorites create 3–4 temporary golden deposits across the map, until depleted. Spreads armies out. |
| **Geothermal eruption** | Vents yield ×3 for 60 s, then deal area damage to units on them. Extractors become priority targets. |
| **Sandstorm → sand worm** | The storm announces the worm. During the storm, open dunes are dangerous. |
| **Eclipse** | Sudden 40 s night in daytime. Hurts Octopus (night penalty) → compensated with ×2 regeneration for Octopus during the eclipse. |

## Method: how we build it

- **Server-authoritative.** All rules run in the SpacetimeDB module (`server/`); the client renders tables and
  calls reducers. Never put a rule in the client.
- **Rules are pure functions** in `server/src/rules/` (no SpacetimeDB imports), unit-tested with Vitest.
  Reducers and the `tick` are thin: read rows → call rules → write rows. See [ADR 0004](decisions/0004-pure-rules-and-content-driven-balance.md).
- **All numbers in content** (`content/*.json`): faction traits, costs, HP, timings, event rewards.
- **Time** is the simulation tick (10 Hz). Durations in content are in seconds, converted once.
- **Randomness** only via `ctx.random` (deterministic per transaction), passed into rules as a function.
- **One mechanic = one PR**: content entry → rule + tests → table/reducer → regenerate bindings → client view.

## Roadmap (one PR each)

1. Design doc + ADR (this).
2. Factions & match setup: faction pick, bases (plug) with HP, starting peons/kWh, 3 spawns, 96×96 map.
3. Client: desert terrain, faction models (bases, peons), team colours, HUD (kWh, MW, base HP).
4. Economy: energy sources, harvesting, MW cap, day/night cycle, faction traits (pollution, night penalty, build delay).
5. Combat & victory: attack orders, damage (Octopus ×2), unplugged bases, winner.
6. Centre objectives: pylon, capsule, satellite, caravan.
7. Planet events: crystal rain, eruption, sandstorm/worm, eclipse.

## Open questions

- Event texts mention a **Kraken** faction ("Kraken siphon", "Kraken wins 3/12"): we assume Kraken = **Octopus**
  (night penalty, siphon ability). Confirm.
- Unit roster beyond peons (soldiers, tank, drones?), their MW cost and kWh price.
- How many MW does the base give, and what costs MW besides units?
- Match length target (15–20 min?) and lobby flow (fixed 3 players vs bots for missing seats).
