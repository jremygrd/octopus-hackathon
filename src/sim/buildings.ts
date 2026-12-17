/**
 * Building definitions and map placement rules. Pure logic: no rendering imports.
 * Content is data-driven: add a building here, then its model in public/models (see docs/assets.md).
 */
import { GRID_SIZE, inBounds, tileToWorld, type Tile, type WorldXZ } from "./grid";
import type { TeamId } from "./teams";

export const BUILDING_DEFS = {
  wind_turbine: { name: "Wind turbine", model: "models/wind_turbine.glb", size: 1 },
  refinery: { name: "Snot refinery", model: "models/refinery.glb", size: 2 },
  nuclear_plant: { name: "Nuclear plant", model: "models/nuclear_plant.glb", size: 2 },
} as const satisfies Record<string, { name: string; model: string; size: number }>;

export type BuildingType = keyof typeof BUILDING_DEFS;

/** A building on the map; (i, j) is its footprint corner with the smallest indices. */
export interface Placement {
  type: BuildingType;
  team: TeamId;
  i: number;
  j: number;
}

export function footprint(p: Placement): Tile[] {
  const size = BUILDING_DEFS[p.type].size;
  const tiles: Tile[] = [];
  for (let di = 0; di < size; di++) for (let dj = 0; dj < size; dj++) tiles.push({ i: p.i + di, j: p.j + dj });
  return tiles;
}

/** World position of the centre of the footprint. */
export function footprintCenter(p: Placement, gridSize = GRID_SIZE): WorldXZ {
  const size = BUILDING_DEFS[p.type].size;
  const c = tileToWorld(p.i, p.j, gridSize);
  return { x: c.x + (size - 1) / 2, z: c.z + (size - 1) / 2 };
}

export function buildingAt(placements: readonly Placement[], i: number, j: number): Placement | null {
  return placements.find((p) => footprint(p).some((t) => t.i === i && t.j === j)) ?? null;
}

/** True when the footprint is inside the map and doesn't overlap an existing building. */
export function canPlace(placements: readonly Placement[], p: Placement, gridSize = GRID_SIZE): boolean {
  return footprint(p).every((t) => inBounds(t.i, t.j, gridSize) && buildingAt(placements, t.i, t.j) === null);
}
