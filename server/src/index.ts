import {
  schema,
  table,
  t,
  SenderError,
  type ReducerCtx,
  type InferSchema,
} from 'spacetimedb/server'
import { ScheduleAt } from 'spacetimedb'
import { perspective } from './vision.ts'
import { generate } from './map.ts'
import { empty, step, order, initial, ticks } from './game.ts'

const Point = t.object('Point', { x: t.f64(), y: t.f64() })
const Rock = t.object('Rock', { x: t.f64(), y: t.f64(), r: t.f64() })
const Crew = t.object('Crew', {
  alive: t.bool(),
  owner: t.string(),
  name: t.string(),
  metal: t.f64(),
  energy: t.u32(),
})
const Entity = t.object('Entity', {
  id: t.u32(),
  team: t.u8(),
  kind: t.string(),
  x: t.f64(),
  y: t.f64(),
  hp: t.u16(),
  mode: t.string(),
  target: t.u32(),
  dest: Point,
  path: t.array(Point),
  cargo: t.u16(),
  work: t.u32(),
  queue: t.array(t.string()),
  cool: t.u8(),
  shot: t.u32(),
})
const board = table(
  { public: true },
  {
    code: t.string().primaryKey(),
    nodes: t.array(Point),

    rocks: t.array(Rock),
  },
)
const simulation = table(
  {},
  {
    code: t.string().primaryKey(),
    seed: t.u32(),
    players: t.array(Crew),
    entities: t.array(Entity),
    nextId: t.u32(),
    mines: t.array(t.u32()),
    phase: t.string(),
    step: t.u32(),
    winner: t.i8(),
  },
)
const timer = table(
  {},
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
    code: t.string(),
  },
)
import {
  advance,
  begin,
  shoot,
  c,
  enter,
  layout,
  perspectiveRace,
  race,
  type Race,
} from './rush.ts'
const rushState = table(
  {},
  { code: t.string().primaryKey(), state: t.string() },
)
const drive = table(
  {},
  {
    key: t.string().primaryKey(),
    dx: t.f64(),
    dy: t.f64(),
    angle: t.f64(),
    fire: t.bool(),
    at: t.i64(),
  },
)
const pulse = table(
  {},
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
    code: t.string(),
    expire: t.bool(),
  },
)
const db = schema({ simulation, board, timer, rushState, drive, pulse })
export default db
export const rush = db.view(
  { name: 'rush', public: true },
  t.array(rushState.rowType),
  (ctx) => {
    const id = ctx.sender.toHexString()
    const rows = []
    for (const row of ctx.db.rushState.iter()) {
      const view = perspectiveRace(JSON.parse(row.state), id)
      if (view) rows.push({ code: row.code, state: JSON.stringify(view) })
    }
    return rows
  },
)
export const arena = db.view(
  { name: 'arena', public: true },
  t.array(simulation.rowType),
  (ctx) => {
    const owner = ctx.sender.toHexString()
    const rows = []
    for (const row of ctx.db.simulation.iter()) {
      const team = row.players.findIndex((p) => p.owner === owner)
      if (team < 0) continue
      const board = ctx.db.board.code.find(row.code)
      if (board) rows.push(perspective({ ...row, board }, team))
    }
    return rows
  },
)
type Ctx = ReducerCtx<InferSchema<typeof db>>
function lookup(ctx: Ctx, code: string) {
  const row = ctx.db.simulation.code.find(code)
  const board = ctx.db.board.code.find(code)
  if (!row || !board) throw new SenderError('Salon introuvable')
  return { ...row, board }
}
function save(ctx: Ctx, { board, ...row }: ReturnType<typeof lookup>) {
  ctx.db.simulation.code.update(row)
}
function seat(ctx: Ctx, m: ReturnType<typeof lookup>) {
  const p = m.players.find((p) => p.owner === ctx.sender.toHexString())
  if (!p) throw new SenderError('Rejoins une faction')
  return p
}
export const join = db.reducer(
  { code: t.string(), name: t.string(), choice: t.u8(), create: t.bool() },
  (ctx, { code, name, choice, create }) => {
    if (!/^[A-Z0-9]{5}$/.test(code) || !name.trim() || name.length > 18)
      throw new SenderError('Vérifie ton pseudo et le code')
    if (create) {
      if (ctx.db.simulation.code.find(code))
        throw new SenderError('Code déjà pris')
      const seed = Math.floor(ctx.random() * 1000000)
      const map = generate(seed)
      ctx.db.board.insert({ code, ...map })
      const { board, ...row } = initial(code, seed, map)
      ctx.db.simulation.insert(row)
    }
    const m = lookup(ctx, code)
    const owner = ctx.sender.toHexString()
    if (m.phase !== 'lobby') throw new SenderError('Partie déjà lancée')
    const available = m.players
      .map((_, i) => i)
      .filter((i) => !m.players[i].owner || m.players[i].owner === owner)
    if (!available.length) throw new SenderError('Salon complet')
    const i =
      choice === 3
        ? available[Math.floor(ctx.random() * available.length)]
        : choice
    if (!available.includes(i)) throw new SenderError('Faction déjà prise')
    m.players.forEach((p, j) => {
      if (p.owner === owner) m.players[j] = empty()
    })
    m.players[i].owner = owner
    m.players[i].name = name.trim()
    save(ctx, m)
  },
)
export const leave = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = lookup(ctx, code),
    p = seat(ctx, m)
  p.owner = m.phase === 'playing' ? 'bot' : ''
  p.name = p.owner ? 'Pilote IA' : ''
  if (!m.players.some((p) => p.owner && p.owner !== 'bot')) {
    for (const task of ctx.db.timer.iter())
      if (task.code === code) ctx.db.timer.scheduledId.delete(task.scheduledId)
    ctx.db.simulation.code.delete(code)
    ctx.db.board.code.delete(code)
  } else save(ctx, m)
})
export const launch = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = lookup(ctx, code)
  seat(ctx, m)
  if (m.phase !== 'lobby') throw new SenderError('Partie déjà lancée')
  for (const p of m.players)
    if (!p.owner) {
      p.owner = 'bot'
      p.name = 'Pilote IA'
    }
  m.phase = 'playing'
  save(ctx, m)
  ctx.db.timer.insert({
    scheduledId: 0n,
    scheduledAt: ScheduleAt.interval(BigInt(1000000 / ticks)),
    code,
  })
})
export const command = db.reducer(
  {
    code: t.string(),
    kind: t.string(),
    value: t.string(),
    ids: t.array(t.u32()),
    target: t.u32(),
    x: t.f64(),
    y: t.f64(),
  },
  (ctx, args) => {
    const m = lookup(ctx, args.code)
    const error = order(m, m.players.indexOf(seat(ctx, m)), args)
    if (error) throw new SenderError(error)
    save(ctx, m)
  },
)
export const clock = db.reducer(
  { onSchedule: timer },
  { event: timer.rowType },
  (ctx, { event }) => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity))
      throw new SenderError('Horloge réservée au serveur')
    if (ctx.db.simulation.code.find(event.code)?.phase === 'playing') {
      const m = lookup(ctx, event.code)
      step(m)
      save(ctx, m)
      if (m.phase === 'playing') return
    }
    ctx.db.timer.scheduledId.delete(event.scheduledId)
  },
)

function readRace(ctx: Ctx, code: string): Race {
  const row = ctx.db.rushState.code.find(code)
  if (!row) throw new SenderError('Salon introuvable')
  return JSON.parse(row.state)
}
function writeRace(ctx: Ctx, code: string, m: Race) {
  ctx.db.rushState.code.update({ code, state: JSON.stringify(m) })
}
function expiry(ctx: Ctx, code: string, seconds: number) {
  ctx.db.pulse.insert({
    code,
    scheduledId: 0n,
    expire: true,
    scheduledAt: ScheduleAt.time(
      ctx.timestamp.microsSinceUnixEpoch + BigInt(seconds * 1000000),
    ),
  })
}
function clearTimers(ctx: Ctx, code: string) {
  for (const task of ctx.db.pulse.iter())
    if (task.code === code) ctx.db.pulse.scheduledId.delete(task.scheduledId)
}
export const rushJoin = db.reducer(
  {
    code: t.string(),
    name: t.string(),
    team: t.u8(),
    create: t.bool(),
    siege: t.bool(),
  },
  (ctx, { code, name, team, create, siege }) => {
    if (!/^[A-Z0-9]{5}$/.test(code))
      throw new SenderError('Code à cinq caractères requis')
    if (create) {
      if (ctx.db.rushState.code.find(code))
        throw new SenderError('Code déjà utilisé')
      ctx.db.rushState.insert({
        code,
        state: JSON.stringify(race(() => ctx.random(), siege)),
      })
      expiry(ctx, code, 1800)
    }
    const m = readRace(ctx, code)
    try {
      enter(m, ctx.sender.toHexString(), name, team)
    } catch (e) {
      throw new SenderError(String(e))
    }
    writeRace(ctx, code, m)
  },
)
export const rushStart = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = readRace(ctx, code)
  if (m.phase !== 'ready' || m.pilots[0]?.id !== ctx.sender.toHexString())
    throw new SenderError('Départ réservé à l’hôte')
  if (m.pilots.length < 2) throw new SenderError('Il faut deux pilotes')
  clearTimers(ctx, code)
  begin(m)
  writeRace(ctx, code, m)
  ctx.db.pulse.insert({
    code,
    scheduledId: 0n,
    expire: false,
    scheduledAt: ScheduleAt.interval(BigInt(1000000 / c.hz)),
  })
})
export const rushLeave = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = readRace(ctx, code),
    id = ctx.sender.toHexString()
  m.pilots = m.pilots.filter((p) => p.id !== id)
  if (m.siege && m.phase === 'live')
    for (const [i, core] of m.cores.entries())
      if (!m.pilots.some((p) => p.side === i)) core.hp = 0
  layout(m)
  ctx.db.drive.key.delete(code + id)
  if (m.pilots.length) writeRace(ctx, code, m)
  else {
    clearTimers(ctx, code)
    ctx.db.rushState.code.delete(code)
  }
})
export const rushUltimate = db.reducer(
  { code: t.string(), angle: t.f64() },
  (ctx, { code, angle }) => {
    const m = readRace(ctx, code)
    const p = m.pilots.find((p) => p.id === ctx.sender.toHexString())
    if (p && shoot(m, p, angle, true)) writeRace(ctx, code, m)
  },
)
export const rushDrive = db.reducer(
  {
    code: t.string(),
    dx: t.f64(),
    dy: t.f64(),
    angle: t.f64(),
    fire: t.bool(),
  },
  (ctx, { code, dx, dy, angle, fire }) => {
    const id = ctx.sender.toHexString(),
      key = code + id
    if (
      ![dx, dy, angle].every(Number.isFinite) ||
      Math.abs(dx) > 1 ||
      Math.abs(dy) > 1
    )
      return
    const row = {
      key,
      dx,
      dy,
      angle,
      fire,
      at: ctx.timestamp.microsSinceUnixEpoch,
    }
    if (ctx.db.drive.key.find(key)) ctx.db.drive.key.update(row)
    else if (readRace(ctx, code).pilots.some((p) => p.id === id))
      ctx.db.drive.insert(row)
  },
)
export const rushTick = db.reducer(
  { onSchedule: pulse },
  { event: pulse.rowType },
  (ctx, { event }) => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity))
      throw new SenderError('Horloge réservée')
    const { code } = event,
      m = readRace(ctx, code)
    if (event.expire || (m.siege && m.idle >= 120 * c.hz)) {
      if (!event.expire) ctx.db.pulse.scheduledId.delete(event.scheduledId)
      for (const p of m.pilots) ctx.db.drive.key.delete(code + p.id)
      ctx.db.rushState.code.delete(code)
      return
    }
    const inputs = new Map()
    for (const p of m.pilots) {
      const d = ctx.db.drive.key.find(code + p.id)
      if (d && ctx.timestamp.microsSinceUnixEpoch - d.at < 400000n)
        inputs.set(p.id, d)
    }
    advance(m, inputs, () => ctx.random())
    writeRace(ctx, code, m)
    if (m.phase === 'done') {
      ctx.db.pulse.scheduledId.delete(event.scheduledId)
      expiry(ctx, code, 300)
    }
  },
)
