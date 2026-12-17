import { describe, expect, it } from "vitest";
import { pickTarget, stepUnits, UNIT_DEFS, WANDER_RADIUS, type Unit } from "./units";

/** Small deterministic PRNG (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const home = { x: 0, z: 0 };
const unit = (): Unit => ({ id: 1, type: "chernob_mutant", team: "chernob", pos: { ...home }, home, target: { x: 1, z: 0 }, wait: 0 });

describe("units", () => {
  it("picks wander targets within the radius and on walkable ground", () => {
    const rng = seeded(1);
    const walkable = (p: { x: number; z: number }) => p.x > 0;
    for (let k = 0; k < 50; k++) {
      const t = pickTarget(home, rng, walkable);
      expect(Math.hypot(t.x, t.z)).toBeLessThanOrEqual(WANDER_RADIUS + 1e-9);
      expect(t.x > 0 || (t.x === 0 && t.z === 0)).toBe(true);
    }
  });

  it("falls back to home when nothing is walkable", () => {
    expect(pickTarget(home, seeded(2), () => false)).toEqual(home);
  });

  it("moves at the unit's speed and stops on the target", () => {
    const u = unit();
    stepUnits([u], 0.5, seeded(3), () => true);
    expect(u.pos.x).toBeCloseTo(UNIT_DEFS.chernob_mutant.speed * 0.5);
    stepUnits([u], 10, seeded(3), () => true);
    expect(u.pos).toEqual({ x: 1, z: 0 });
    expect(u.wait).toBeGreaterThan(0);
  });

  it("picks a new target after waiting", () => {
    const u = { ...unit(), wait: 0.1 };
    stepUnits([u], 0.2, seeded(4), () => true);
    expect(u.target).not.toEqual({ x: 1, z: 0 });
  });
});
