/**
 * Units and a simple idle "wander around home" behaviour. Pure logic: no rendering imports.
 * Randomness is injected so behaviour is deterministic in tests.
 */
import { worldToTile, type WorldXZ } from "./grid";
import type { TeamId } from "./teams";

export const UNIT_DEFS = {
  tadmor_snot: { name: "Snot blob", model: "models/units/tadmor_snot.glb", speed: 0.45 },
  chernob_mutant: { name: "Mutant", model: "models/units/chernob_mutant.glb", speed: 0.7 },
  okpus_octo: { name: "Octo tech", model: "models/units/okpus_octo.glb", speed: 0.6 },
} as const satisfies Record<string, { name: string; model: string; speed: number }>;

export type UnitType = keyof typeof UNIT_DEFS;

export interface Unit {
  id: number;
  type: UnitType;
  team: TeamId;
  pos: WorldXZ;
  home: WorldXZ;
  target: WorldXZ;
  /** Seconds to idle before picking the next target. */
  wait: number;
}

export type Rng = () => number;
/** Returns true when a world position can be walked on (inside the map, no building). */
export type Walkable = (p: WorldXZ) => boolean;

export const WANDER_RADIUS = 2.4;

export function pickTarget(home: WorldXZ, rng: Rng, walkable: Walkable, radius = WANDER_RADIUS): WorldXZ {
  for (let attempt = 0; attempt < 12; attempt++) {
    const a = rng() * Math.PI * 2;
    const r = radius * (0.35 + 0.65 * rng());
    const p = { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r };
    if (worldToTile(p.x, p.z) && walkable(p)) return p;
  }
  return { ...home };
}

/** Advances all units by dt seconds (mutates in place). */
export function stepUnits(units: Unit[], dt: number, rng: Rng, walkable: Walkable): void {
  for (const u of units) {
    if (u.wait > 0) {
      u.wait -= dt;
      if (u.wait <= 0) u.target = pickTarget(u.home, rng, walkable);
      continue;
    }
    const dx = u.target.x - u.pos.x;
    const dz = u.target.z - u.pos.z;
    const dist = Math.hypot(dx, dz);
    const step = UNIT_DEFS[u.type].speed * dt;
    if (dist <= step) {
      u.pos = { ...u.target };
      u.wait = 0.8 + rng() * 2.5;
    } else {
      u.pos = { x: u.pos.x + (dx / dist) * step, z: u.pos.z + (dz / dist) * step };
    }
  }
}
