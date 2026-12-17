/**
 * Grid <-> world coordinates. Pure logic: NO rendering imports (simulation stays testable and renderer-agnostic).
 * 1 tile = 1 world unit. The grid is centred on the world origin; tile (0,0) is the corner with the smallest x/z.
 */
export const GRID_SIZE = 16;

export interface Tile {
  i: number;
  j: number;
}

export interface WorldXZ {
  x: number;
  z: number;
}

export function inBounds(i: number, j: number, size = GRID_SIZE): boolean {
  return Number.isInteger(i) && Number.isInteger(j) && i >= 0 && j >= 0 && i < size && j < size;
}

/** World position of the centre of tile (i, j). */
export function tileToWorld(i: number, j: number, size = GRID_SIZE): WorldXZ {
  return { x: i + 0.5 - size / 2, z: j + 0.5 - size / 2 };
}

/** Tile containing a world position, or null when outside the map. */
export function worldToTile(x: number, z: number, size = GRID_SIZE): Tile | null {
  const i = Math.floor(x + size / 2);
  const j = Math.floor(z + size / 2);
  return inBounds(i, j, size) ? { i, j } : null;
}
