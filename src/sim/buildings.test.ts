import { describe, expect, it } from "vitest";
import { buildingAt, canPlace, footprint, footprintCenter, type Placement } from "./buildings";
import { GRID_SIZE, tileToWorld } from "./grid";

describe("buildings", () => {
  const refinery: Placement = { type: "refinery", team: "tadmor", i: 3, j: 10 };
  const turbine: Placement = { type: "wind_turbine", team: "okpus", i: 8, j: 8 };

  it("computes footprints from the building size", () => {
    expect(footprint(turbine)).toEqual([{ i: 8, j: 8 }]);
    expect(footprint(refinery)).toHaveLength(4);
  });

  it("centres 1x1 buildings on their tile and 2x2 buildings on the shared corner", () => {
    expect(footprintCenter(turbine)).toEqual(tileToWorld(8, 8));
    const c = tileToWorld(3, 10);
    expect(footprintCenter(refinery)).toEqual({ x: c.x + 0.5, z: c.z + 0.5 });
  });

  it("finds the building occupying a tile", () => {
    expect(buildingAt([refinery, turbine], 4, 11)).toBe(refinery);
    expect(buildingAt([refinery, turbine], 0, 0)).toBeNull();
  });

  it("rejects overlaps and out-of-bounds placements", () => {
    const placed = [refinery];
    expect(canPlace(placed, { type: "wind_turbine", team: "okpus", i: 4, j: 11 })).toBe(false);
    expect(canPlace(placed, { type: "nuclear_plant", team: "chernob", i: GRID_SIZE - 1, j: 0 })).toBe(false);
    expect(canPlace(placed, { type: "nuclear_plant", team: "chernob", i: 11, j: 3 })).toBe(true);
  });
});
