import { expect, it } from 'vitest';
import { Identity } from 'spacetimedb';
import { createModuleTestHarness, TestAuth } from 'spacetimedb/server/test-utils';
import spacetimedb, * as mod from './index';

it('moves a unit toward its target, one tick at a time', () => {
  const test = createModuleTestHarness(spacetimedb, mod);
  const internal = TestAuth.internal();

  test.withReducerTx(internal, ctx => {
    const owner = ctx.sender;
    ctx.db.unit.insert({ id: 0n, owner, kind: 'villager', x: 1, y: 1, targetX: 1, targetY: 1 });
    mod.moveUnit(ctx, { unitId: 1n, x: 5, y: 1 });
  });

  test.withReducerTx(internal, ctx => {
    mod.tick(ctx, { timer: { scheduledId: 0n, scheduledAt: { tag: 'Interval', value: { __time_duration_micros__: 0n } } } as never });
  });

  test.withReducerTx(internal, ctx => {
    const u = ctx.db.unit.id.find(1n)!;
    expect(u.targetX).toBe(5);
    expect(u.x).toBeGreaterThan(1);
    expect(u.x).toBeLessThan(5);
    expect(u.y).toBe(1);
  });
});

it('clamps move targets to the map', () => {
  const test = createModuleTestHarness(spacetimedb, mod);
  test.withReducerTx(TestAuth.internal(), ctx => {
    ctx.db.unit.insert({ id: 0n, owner: ctx.sender, kind: 'soldier', x: 2, y: 2, targetX: 2, targetY: 2 });
    mod.moveUnit(ctx, { unitId: 1n, x: -100, y: 1000 });
    const u = ctx.db.unit.id.find(1n)!;
    expect(u.targetX).toBe(0.5);
    expect(u.targetY).toBeLessThan(1000);
  });
});

it('joins with a faction: base, faction peons and starting kWh', () => {
  const test = createModuleTestHarness(spacetimedb, mod);
  test.withReducerTx(TestAuth.internal(), ctx => {
    ctx.db.player.insert({ identity: ctx.sender, name: 'p', color: 0, online: true, faction: '', kwh: 0 });
    mod.chooseFaction(ctx, { faction: 'edf' });
    const me = ctx.db.player.identity.find(ctx.sender)!;
    expect(me.faction).toBe('edf');
    expect(me.kwh).toBe(200);
    const b = ctx.db.base.owner.find(ctx.sender)!;
    expect(b.buildRemaining).toBe(90);
    const peons = [...ctx.db.unit.owner.filter(ctx.sender)];
    expect(peons).toHaveLength(2);
    expect(peons.every(u => u.kind === 'chernob')).toBe(true);
    expect(() => mod.chooseFaction(ctx, { faction: 'total' })).toThrow(/already in the match/);
  });
});

it('rejects unknown and already-taken factions', () => {
  const test = createModuleTestHarness(spacetimedb, mod);
  test.withReducerTx(TestAuth.internal(), ctx => {
    ctx.db.player.insert({ identity: ctx.sender, name: 'p', color: 0, online: true, faction: '', kwh: 0 });
    expect(() => mod.chooseFaction(ctx, { faction: 'kraken' })).toThrow(/unknown faction/);
    ctx.db.base.insert({ id: 0n, owner: new Identity(42n), faction: 'octopus', slot: 0, x: 1, y: 1, hp: 1, maxHp: 1, buildRemaining: 0 });
    expect(() => mod.chooseFaction(ctx, { faction: 'octopus' })).toThrow(/faction already taken/);
    mod.chooseFaction(ctx, { faction: 'total' });
    expect(ctx.db.base.owner.find(ctx.sender)!.slot).toBe(1);
  });
});
