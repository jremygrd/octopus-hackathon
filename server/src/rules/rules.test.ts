import { describe, expect, it } from 'vitest';
import { FACTION_IDS, factionDef, isFactionId, peonPositions, pickSlot, spawnPoint } from './factions';
import { isBuilt, newBase, stepBase } from './base';

describe('factions', () => {
  it('has the three Surge factions with their talents', () => {
    expect(FACTION_IDS).toEqual(['total', 'edf', 'octopus']);
    expect(factionDef('edf').peons).toBe(2);
    expect(factionDef('total').startKwh).toBeGreaterThan(factionDef('edf').startKwh);
    expect(factionDef('octopus').damage).toBe(2);
    expect(isFactionId('kraken')).toBe(false);
  });

  it('places spawn slots on a circle around the centre, all distinct', () => {
    const pts = [0, 1, 2].map(s => spawnPoint(s, 96, 34));
    for (const p of pts) expect(Math.hypot(p.x - 48, p.y - 48)).toBeCloseTo(34);
    expect(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)).toBeGreaterThan(50);
  });

  it('picks the first free slot and reports a full match', () => {
    expect(pickSlot([])).toBe(0);
    expect(pickSlot([0, 2])).toBe(1);
    expect(pickSlot([0, 1, 2])).toBeNull();
  });

  it('spawns peons between the base and the centre', () => {
    const base = { x: 48, y: 82 };
    const [p] = peonPositions(base, 1, 96, 3);
    expect(p.y).toBeCloseTo(79);
    expect(peonPositions(base, 2, 96)).toHaveLength(2);
  });
});

describe('base', () => {
  it('builds slower for EDF (administrative validation)', () => {
    expect(newBase('edf').buildRemaining).toBeGreaterThan(newBase('total').buildRemaining);
  });

  it('counts construction down, then becomes active', () => {
    let b = newBase('octopus');
    b = stepBase(b, 'octopus', b.buildRemaining + 1);
    expect(isBuilt(b)).toBe(true);
    expect(b.hp).toBe(b.maxHp);
  });

  it('pollutes Total bases by 1 HP per minute once built', () => {
    let b = { ...newBase('total'), buildRemaining: 0 };
    for (let i = 0; i < 600; i++) b = stepBase(b, 'total', 0.1);
    expect(b.hp).toBeCloseTo(b.maxHp - 1, 5);
    const edf = stepBase({ ...newBase('edf'), buildRemaining: 0 }, 'edf', 60);
    expect(edf.hp).toBe(edf.maxHp);
  });

  it('does not pollute while under construction', () => {
    const b = stepBase(newBase('total'), 'total', 10);
    expect(b.hp).toBe(b.maxHp);
  });
});
