import { describe, expect, it } from "vitest";
import { GRID_SIZE, inBounds, tileToWorld, worldToTile } from "./grid";

describe("grid coordinates", () => {
  it("centres the grid on the origin", () => {
    const first = tileToWorld(0, 0);
    const last = tileToWorld(GRID_SIZE - 1, GRID_SIZE - 1);
    expect(first.x + last.x).toBeCloseTo(0);
    expect(first.z + last.z).toBeCloseTo(0);
  });

  it("round-trips every tile", () => {
    for (let i = 0; i < GRID_SIZE; i++) {
      for (let j = 0; j < GRID_SIZE; j++) {
        const { x, z } = tileToWorld(i, j);
        expect(worldToTile(x, z)).toEqual({ i, j });
      }
    }
  });

  it("returns null outside the map", () => {
    expect(worldToTile(-GRID_SIZE / 2 - 0.01, 0)).toBeNull();
    expect(worldToTile(0, GRID_SIZE / 2 + 0.01)).toBeNull();
  });

  it("validates bounds", () => {
    expect(inBounds(0, 0)).toBe(true);
    expect(inBounds(GRID_SIZE, 0)).toBe(false);
    expect(inBounds(-1, 3)).toBe(false);
    expect(inBounds(1.5, 3)).toBe(false);
  });
});
