// SpacetimeDB module: the authoritative game simulation.
// Clients only call reducers and render the public tables; no game logic lives in the client.
import { ScheduleAt } from 'spacetimedb';
import { schema, table, t, SenderError } from 'spacetimedb/server';
import content from '../../content/units.json';

const TICK_MICROS = 100_000n; // 10 simulation ticks per second
const TICK_SECONDS = Number(TICK_MICROS) / 1_000_000;
const MAP_SIZE = content.map.size;
const PALETTE = [0xe6194b, 0x3cb44b, 0xffe119, 0x4363d8, 0xf58231, 0x911eb4, 0x42d4f4, 0xf032e6];

type UnitKind = keyof typeof content.units;

const player = table(
  { name: 'player', public: true },
  {
    identity: t.identity().primaryKey(),
    name: t.string(),
    color: t.u32(),
    online: t.bool(),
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

const spacetimedb = schema({ player, unit, tickTimer });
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
      color: PALETTE[ctx.random.integerInRange(0, PALETTE.length - 1)],
      online: true,
    });
  }

  if ([...ctx.db.unit.owner.filter(ctx.sender)].length > 0) return;
  const cx = ctx.random.integerInRange(3, MAP_SIZE - 4);
  const cy = ctx.random.integerInRange(3, MAP_SIZE - 4);
  for (const { kind, count } of content.startingUnits) {
    for (let i = 0; i < count; i++) {
      const x = clampToMap(cx + ctx.random() * 2 - 1);
      const y = clampToMap(cy + ctx.random() * 2 - 1);
      ctx.db.unit.insert({ id: 0n, owner: ctx.sender, kind, x, y, targetX: x, targetY: y });
    }
  }
});

export const onDisconnect = spacetimedb.clientDisconnected(ctx => {
  const existing = ctx.db.player.identity.find(ctx.sender);
  if (existing) ctx.db.player.identity.update({ ...existing, online: false });
  for (const u of [...ctx.db.unit.owner.filter(ctx.sender)]) ctx.db.unit.id.delete(u.id);
});

export const setName = spacetimedb.reducer({ name: t.string() }, (ctx, { name }) => {
  const trimmed = name.trim().slice(0, 24);
  if (!trimmed) throw new SenderError('name must not be empty');
  const existing = ctx.db.player.identity.find(ctx.sender);
  if (!existing) throw new SenderError('unknown player');
  ctx.db.player.identity.update({ ...existing, name: trimmed });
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
  }
);
