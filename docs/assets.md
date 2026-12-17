# Assets register

Every non-code asset (art, audio, fonts, maps) must be listed with its source and license.
Only own, AI-generated (check the tool's terms), or properly licensed assets are allowed.
Never commit assets ripped from Age of Empires or any other commercial game.

| Asset / folder | Owner | Source | License | Notes |
| --- | --- | --- | --- | --- |
| `public/models/wind_turbine.glb` | @jremygrd | Built in Blender 5.3 via MCP for Blender (procedural primitives, no external assets) | own | 302 tris. Nodes: `rotor` (hub pivot, spin on Z), material `faction` = team colour. Source `.blend` not committed. |
| `public/models/refinery.glb` | @jremygrd | Built in Blender 5.3 via MCP for Blender (procedural) | own | 2x2 tiles, ~1.1k tris. Snot props: nodes `snot_pile*` (breathing), material `snot`. |
| `public/models/nuclear_plant.glb` | @jremygrd | Built in Blender 5.3 via MCP for Blender (procedural) | own | 2x2 tiles, ~1.3k tris. Nodes `steam_*`, `mutant_*`; emissive materials `glow`, `eye`. |
| `public/models/units/tadmor_snot.glb` | @jremygrd | Blender MCP (procedural) | own | Tadmor unit: living snot blob. Node `body*` (hop/squash), `faction` hat. |
| `public/models/units/chernob_mutant.glb` | @jremygrd | Blender MCP (procedural) | own | Chernob unit: irradiated mutant, 3 eyes, extra arm, glowing rod. `faction` suit. |
| `public/models/units/okpus_octo.glb` | @jremygrd | Blender MCP (procedural) | own | Okpus unit: octopus technician. Nodes `tentacle_*` (wiggle), `faction` hardhat. |
