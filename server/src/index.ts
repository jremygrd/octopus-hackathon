// SpacetimeDB module: the authoritative game simulation.
// Clients only call reducers and render the public tables; no game logic lives in the client.
// Rules live in ./rules (pure functions, ADR 0004); this file only wires tables, reducers and the tick.
import { ScheduleAt } from 'spacetimedb';
import { schema, table, t, SenderError } from 'spacetimedb/server';
import content from '../../content/units.json';
import { factionDef, isFactionId, peonPositions, pickSlot, spawnPoint, type FactionId } from './rules/factions';
import { newBase, stepBase } from './rules/base';

const TICK_MICROS = 100_000n; // 10 simulation ticks per second
const TICK_SECONDS = Number(TICK_MICROS) / 1_000_000;
const MAP_SIZE = content.map.size;
const NEUTRAL_COLOR = 0xcccccc;

type UnitKind = keyof typeof content.units;

const player = table(
  { name: 'player', public: true },
  {
    identity: t.identity().primaryKey(),
    name: t.string(),
    color: t.u32(),
    online: t.bool(),
    /** '' until the player picks a faction (see content/factions.json). */
    faction: t.string(),
    kwh: t.f64(),
  }
);

/** A player's base: the plug ("prise"). Destroy it to unplug the player. */
const base = table(
  { name: 'base', public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    owner: t.identity().unique(),
    faction: t.string(),
    slot: t.u8(),
    x: t.f32(),
    y: t.f32(),
    hp: t.f32(),
    maxHp: t.f32(),
    /** Seconds of construction left; 0 = active. */
    buildRemaining: t.f32(),
  }
);

const unit = table(
  { name: 'unit', public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    owner: t.identity().index('btree'),
    kind: t.string(),
    x: t.f32(),
    y: t.f32(),
    targetX: t.f32(),
    targetY: t.f32(),
  }
);

const tickTimer = table(
  { name: 'tick_timer' },
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
  }
);

const spacetimedb = schema({ player, base, unit, tickTimer });
export default spacetimedb;

function clampToMap(v: number): number {
  return Math.min(MAP_SIZE - 0.5, Math.max(0.5, v));
}

export const init = spacetimedb.init(ctx => {
  ctx.db.tickTimer.insert({ scheduledId: 0n, scheduledAt: ScheduleAt.interval(TICK_MICROS) });
});

export const onConnect = spacetimedb.clientConnected(ctx => {
  const existing = ctx.db.player.identity.find(ctx.sender);
  if (existing) {
    ctx.db.player.identity.update({ ...existing, online: true });
  } else {
    ctx.db.player.insert({
      identity: ctx.sender,
      name: `Player ${ctx.sender.toHexString().slice(0, 6)}`,
      color: NEUTRAL_COLOR,
      online: true,
      faction: '',
      kwh: 0,
    });
  }
});

/** Leaving forfeits the seat: units and base are removed and the faction is freed. */
export const onDisconnect = spacetimedb.clientDisconnected(ctx => {
  const existing = ctx.db.player.identity.find(ctx.sender);
  if (existing) ctx.db.player.identity.update({ ...existing, online: false, faction: '', kwh: 0, color: NEUTRAL_COLOR });
  for (const u of [...ctx.db.unit.owner.filter(ctx.sender)]) ctx.db.unit.id.delete(u.id);
  const b = ctx.db.base.owner.find(ctx.sender);
  if (b) ctx.db.base.id.delete(b.id);
});

export const setName = spacetimedb.reducer({ name: t.string() }, (ctx, { name }) => {
  const trimmed = name.trim().slice(0, 24);
  if (!trimmed) throw new SenderError('name must not be empty');
  const existing = ctx.db.player.identity.find(ctx.sender);
  if (!existing) throw new SenderError('unknown player');
  ctx.db.player.identity.update({ ...existing, name: trimmed });
});

/** Joins the match with a faction: one player per faction, one base per player. */
export const chooseFaction = spacetimedb.reducer({ faction: t.string() }, (ctx, { faction }) => {
  if (!isFactionId(faction)) throw new SenderError('unknown faction');
  const me = ctx.db.player.identity.find(ctx.sender);
  if (!me) throw new SenderError('unknown player');
  if (ctx.db.base.owner.find(ctx.sender)) throw new SenderError('already in the match');
  const bases = [...ctx.db.base.iter()];
  if (bases.some(b => b.faction === faction)) throw new SenderError('faction already taken');
  const slot = pickSlot(bases.map(b => b.slot));
  if (slot === null) throw new SenderError('match is full');

  const def = factionDef(faction);
  const pos = spawnPoint(slot, MAP_SIZE);
  const b = newBase(faction);
  ctx.db.base.insert({ id: 0n, owner: ctx.sender, faction, slot, x: pos.x, y: pos.y, ...b });
  for (const p of peonPositions(pos, def.peons, MAP_SIZE)) {
    ctx.db.unit.insert({ id: 0n, owner: ctx.sender, kind: def.peon, x: p.x, y: p.y, targetX: p.x, targetY: p.y });
  }
  ctx.db.player.identity.update({ ...me, faction, kwh: def.startKwh, color: def.color });
});

export const moveUnit = spacetimedb.reducer(
  { unitId: t.u64(), x: t.f32(), y: t.f32() },
  (ctx, { unitId, x, y }) => {
    const u = ctx.db.unit.id.find(unitId);
    if (!u) throw new SenderError('unknown unit');
    if (!u.owner.isEqual(ctx.sender)) throw new SenderError('not your unit');
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new SenderError('invalid target');
    ctx.db.unit.id.update({ ...u, targetX: clampToMap(x), targetY: clampToMap(y) });
  }
);

export const tick = spacetimedb.reducer(
  { onSchedule: tickTimer },
  { timer: tickTimer.rowType },
  ctx => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity)) throw new SenderError('tick is internal');
    for (const u of [...ctx.db.unit.iter()]) {
      const dx = u.targetX - u.x;
      const dy = u.targetY - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-3) continue;
      const speed = content.units[u.kind as UnitKind]?.speed ?? 2;
      const step = Math.min(dist, speed * TICK_SECONDS);
      ctx.db.unit.id.update({ ...u, x: u.x + (dx / dist) * step, y: u.y + (dy / dist) * step });
    }
    for (const b of [...ctx.db.base.iter()]) {
      const next = stepBase(b, b.faction as FactionId, TICK_SECONDS);
      if (next.hp !== b.hp || next.buildRemaining !== b.buildRemaining) ctx.db.base.id.update({ ...b, ...next });
    }
  }
);
