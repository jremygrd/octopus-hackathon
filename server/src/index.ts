import {
  schema,
  table,
  t,
  SenderError,
  type ReducerCtx,
  type InferSchema,
  type ViewCtx,
} from 'spacetimedb/server'
import { ScheduleAt } from 'spacetimedb'
import { knockout, perspective } from './vision.ts'
import { difficulties } from './difficulty.ts'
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
const matchFields = {
  code: t.string().primaryKey(),
  seed: t.u32(),
  players: t.array(Crew),
  entities: t.array(Entity),
  nextId: t.u32(),
  mines: t.array(t.u32()),
  phase: t.string(),
  step: t.u32(),
  winner: t.i8(),
}
const simulation = table({}, matchFields)
const roomConfig = table(
  {},
  {
    code: t.string().primaryKey(),
    host: t.string(),
    level: t.u8(),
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
const totals = { name: t.string(), wins: t.u32(), played: t.u32() }
const record = table(
  {},
  {
    id: t.u32().primaryKey().autoInc(),
    owner: t.string().unique(),
    ...totals,
  },
)
// Les connexions au lobby général ne maintiennent aucun salon en vie.
const presence = table(
  {},
  {
    connection: t.connectionId().primaryKey(),
    code: t.string().index('btree'),
    owner: t.string(),
  },
)
const departure = table(
  {},
  {
    scheduledId: t.u64().primaryKey().autoInc(),
    scheduledAt: t.scheduleAt(),
    code: t.string(),
    owner: t.string(),
  },
)
import {
  advance,
  begin,
  dash,
  shoot,
  c,
  enter,
  layout,
  perspectiveRace,
  publishes,
  race,
  type Race,
} from './rush.ts'
import { encodeFrame } from './rushFrame.ts'
const rushState = table(
  {},
  { code: t.string().primaryKey(), state: t.string() },
)
// Last published state. The rush views read this, so subscribers refresh every
// `publishEvery` ticks instead of on every simulation tick.
const rushSnapshot = table(
  {},
  { code: t.string().primaryKey(), state: t.string() },
)
// Lets the rush views look up the viewer's rooms instead of scanning them all.
const rushSeat = table(
  {},
  {
    key: t.string().primaryKey(),
    owner: t.string().index('btree'),
    code: t.string().index('btree'),
  },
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
const db = schema({
  rushState,
  rushSnapshot,
  rushSeat,
  drive,
  pulse,
  simulation,
  board,
  timer,
  record,
  roomConfig,
  presence,
  departure,
})
export default db
// Only the server sees the identity behind a score.
export const standings = db.view(
  { name: 'standings', public: true },
  t.array(
    t.row('PilotScore', {
      id: t.u32().primaryKey(),
      ...totals,
      mine: t.bool(),
    }),
  ),
  (ctx) => {
    const me = ctx.sender.toHexString()
    return Array.from(ctx.db.record.iter(), ({ owner, ...score }) => ({
      ...score,
      mine: owner === me,
    }))
  },
)
// Keep the original view available to already-open game clients.
// Published snapshots of the rooms the viewer sits in.
function seated(ctx: ViewCtx<InferSchema<typeof db>>, id: string) {
  const rows = []
  for (const seat of ctx.db.rushSeat.owner.filter(id)) {
    const row = ctx.db.rushSnapshot.code.find(seat.code)
    if (row) rows.push(row)
  }
  return rows
}
export const rush = db.view(
  { name: 'rush', public: true },
  t.array(rushState.rowType),
  (ctx) => {
    const id = ctx.sender.toHexString()
    const rows = []
    for (const row of seated(ctx, id)) {
      const view = perspectiveRace(JSON.parse(row.state), id)
      if (view) rows.push({ code: row.code, state: JSON.stringify(view) })
    }
    return rows
  },
)
export const rushFrame = db.view(
  { name: 'rush_frame', public: true },
  t.array(rushState.rowType),
  (ctx) => {
    const id = ctx.sender.toHexString()
    const rows = []
    for (const row of seated(ctx, id)) {
      const view = perspectiveRace(JSON.parse(row.state), id)
      if (view) rows.push({ code: row.code, state: encodeFrame(view, id) })
    }
    return rows
  },
)
export const arena = db.view(
  { name: 'arena', public: true },
  t.array(
    t.row('ArenaSnapshot', { ...matchFields, level: t.u8(), isHost: t.bool() }),
  ),
  (ctx) => {
    const owner = ctx.sender.toHexString()
    const rows = []
    for (const row of ctx.db.simulation.iter()) {
      const team = row.players.findIndex((p) => p.owner === owner)
      if (team < 0) continue
      const board = ctx.db.board.code.find(row.code)
      const config = ctx.db.roomConfig.code.find(row.code)
      if (board)
        rows.push({
          ...perspective({ ...row, board }, team),
          level: config?.level ?? 0,
          isHost: config?.host === owner,
        })
    }
    return rows
  },
)
type Ctx = ReducerCtx<InferSchema<typeof db>>
function score(
  ctx: Ctx,
  { owner, name }: { owner: string; name: string },
  won: boolean,
) {
  if (!owner || owner === 'bot') return
  const previous = ctx.db.record.owner.find(owner)
  const result = {
    owner,
    name,
    wins: (previous?.wins ?? 0) + Number(won),
    played: (previous?.played ?? 0) + 1,
  }
  if (previous) ctx.db.record.id.update({ id: previous.id, ...result })
  else ctx.db.record.insert({ id: 0, ...result })
}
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
function checkLevel(level: number) {
  if (!difficulties[level]) throw new SenderError('Niveau inconnu')
}
export const setDifficulty = db.reducer(
  { code: t.string(), level: t.u8() },
  (ctx, { code, level }) => {
    checkLevel(level)
    const config = ctx.db.roomConfig.code.find(code)
    if (!config || config.host !== ctx.sender.toHexString())
      throw new SenderError('Seul l’hôte peut régler l’IA')
    if (lookup(ctx, code).phase === 'done')
      throw new SenderError('Partie terminée')
    ctx.db.roomConfig.code.update({ ...config, level })
  },
)
function attach(ctx: Ctx, code: string) {
  // Legacy strategy rooms predate AI settings. Restore their host on reconnect.
  if (!ctx.db.roomConfig.code.find(code)) {
    const host =
      lookup(ctx, code).players.find(human)?.owner ?? ctx.sender.toHexString()
    ctx.db.roomConfig.insert({ code, host, level: 0 })
  }
  const connection = ctx.connectionId
  if (!connection) throw new SenderError('Connexion requise')
  const owner = ctx.sender.toHexString()
  const previous = ctx.db.presence.connection.find(connection)
  if (previous && previous.code !== code)
    throw new SenderError('Quitte ton salon actuel')
  if (!previous) ctx.db.presence.insert({ connection, code, owner })
  for (const task of ctx.db.departure.iter())
    if (task.owner === owner && task.code === code)
      ctx.db.departure.scheduledId.delete(task.scheduledId)
}
export const resume = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = lookup(ctx, code)
  const p = seat(ctx, m)
  attach(ctx, code)
  if (
    m.phase === 'playing' &&
    p.alive &&
    !Array.from(ctx.db.timer.iter()).some((t) => t.code === code)
  )
    startClock(ctx, code)
})
export const disconnected = db.clientDisconnected((ctx) => {
  if (!ctx.connectionId) return
  const link = ctx.db.presence.connection.find(ctx.connectionId)
  if (!link) return
  ctx.db.presence.connection.delete(ctx.connectionId)
  const { code, owner } = link
  const m = ctx.db.simulation.code.find(code)
  if (!m) return
  const remaining = Array.from(ctx.db.presence.code.filter(code))
  if (remaining.some((link) => link.owner === owner)) return
  if (
    !remaining.some((link) =>
      m.players.some((p) => p.owner === link.owner && p.alive),
    )
  )
    stopClock(ctx, code)
  ctx.db.departure.insert({
    scheduledId: 0n,
    code,
    owner,
    scheduledAt: ScheduleAt.time(
      ctx.timestamp.microsSinceUnixEpoch + 15_000_000n,
    ),
  })
})
export const join = db.reducer(
  {
    code: t.string(),
    name: t.string(),
    choice: t.u8(),
    create: t.bool(),
    level: t.u8(),
  },
  (ctx, { code, name, choice, create, level }) => {
    if (!/^[A-Z0-9]{5}$/.test(code) || !name.trim() || name.length > 18)
      throw new SenderError('Vérifie ton pseudo et le code')
    if (create) {
      if (ctx.db.simulation.code.find(code))
        throw new SenderError('Code déjà pris')
      checkLevel(level)
      ctx.db.roomConfig.insert({ code, host: ctx.sender.toHexString(), level })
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
    attach(ctx, code)
    save(ctx, m)
  },
)
type Game = ReturnType<typeof lookup>
function human(p: Game['players'][number]) {
  return !!p.owner && p.owner !== 'bot'
}
function stopClock(ctx: Ctx, code: string) {
  for (const task of ctx.db.timer.iter())
    if (task.code === code) ctx.db.timer.scheduledId.delete(task.scheduledId)
}
function finishIfEliminated(m: Game) {
  if (m.phase === 'playing' && !m.players.some((p) => human(p) && p.alive)) {
    m.phase = 'done'
    m.winner = knockout
  }
}
function depart(ctx: Ctx, m: Game, owner: string) {
  const { code } = m
  const p = m.players.find((p) => p.owner === owner)
  if (!p) return
  for (const link of ctx.db.presence.code.filter(code))
    if (link.owner === owner) ctx.db.presence.connection.delete(link.connection)
  if (m.phase === 'playing' && p.alive) score(ctx, p, false)
  p.owner = m.phase === 'playing' && p.alive ? 'bot' : ''
  p.name = p.owner ? 'Pilote IA' : ''
  const next =
    m.players.find((p) => human(p) && p.alive) ?? m.players.find(human)
  if (!next) {
    stopClock(ctx, code)
    ctx.db.roomConfig.code.delete(code)
    ctx.db.simulation.code.delete(code)
    ctx.db.board.code.delete(code)
    return
  }
  finishIfEliminated(m)
  if (m.phase === 'done') stopClock(ctx, code)
  const config = ctx.db.roomConfig.code.find(code)
  if (config?.host === owner)
    ctx.db.roomConfig.code.update({ ...config, host: next.owner })
  save(ctx, m)
}
export const leave = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = lookup(ctx, code)
  depart(ctx, m, seat(ctx, m).owner)
})
export const expire = db.reducer(
  { onSchedule: departure },
  { event: departure.rowType },
  (ctx, { event }) => {
    if (!ctx.sender.isEqual(ctx.databaseIdentity))
      throw new SenderError('Horloge réservée au serveur')
    if (ctx.db.simulation.code.find(event.code))
      depart(ctx, lookup(ctx, event.code), event.owner)
  },
)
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
  startClock(ctx, code)
})
function startClock(ctx: Ctx, code: string) {
  ctx.db.timer.insert({
    scheduledId: 0n,
    scheduledAt: ScheduleAt.interval(BigInt(1000000 / ticks)),
    code,
  })
}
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
      const connected = Array.from(ctx.db.presence.code.filter(m.code)).some(
        (link) => m.players.some((p) => p.alive && p.owner === link.owner),
      )
      if (!connected) {
        ctx.db.timer.scheduledId.delete(event.scheduledId)
        return
      }
      const alive = m.players.map((p) => p.alive)
      step(m, ctx.db.roomConfig.code.find(event.code)?.level ?? 0)
      finishIfEliminated(m)
      // Une élimination est définitive même si les deux autres factions continuent.
      m.players.forEach((player, team) => {
        if (alive[team] && (!player.alive || m.phase === 'done'))
          score(ctx, player, team === m.winner)
      })
      const config = ctx.db.roomConfig.code.find(m.code)
      if (
        config &&
        !m.players.some((p) => p.alive && p.owner === config.host)
      ) {
        const next = m.players.find((p) => p.alive && human(p))
        if (next) ctx.db.roomConfig.code.update({ ...config, host: next.owner })
      }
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
function writeRace(ctx: Ctx, code: string, m: Race, publish = true) {
  const state = JSON.stringify(m)
  ctx.db.rushState.code.update({ code, state })
  if (!publish) return
  const fresh = !ctx.db.rushSnapshot.code.find(code)
  if (fresh) ctx.db.rushSnapshot.insert({ code, state })
  else ctx.db.rushSnapshot.code.update({ code, state })
  // Seats change only in the lobby. Rooms that predate seats get them here.
  if (fresh || m.phase === 'ready') seatPilots(ctx, code, m)
}
function seatPilots(ctx: Ctx, code: string, m: Race) {
  const ids = new Set(m.pilots.map((p) => p.id))
  for (const seat of ctx.db.rushSeat.code.filter(code))
    if (!ids.has(seat.owner)) ctx.db.rushSeat.key.delete(seat.key)
  for (const owner of ids)
    if (!ctx.db.rushSeat.key.find(code + owner))
      ctx.db.rushSeat.insert({ key: code + owner, owner, code })
}
function dropRace(ctx: Ctx, code: string) {
  ctx.db.rushState.code.delete(code)
  ctx.db.rushSnapshot.code.delete(code)
  for (const seat of ctx.db.rushSeat.code.filter(code))
    ctx.db.rushSeat.key.delete(seat.key)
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
export const rushRematch = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const previous = readRace(ctx, code)
  if (
    previous.phase !== 'done' ||
    !previous.pilots.some((p) => p.id === ctx.sender.toHexString())
  )
    return
  const next = race(() => ctx.random(), previous.siege)
  // Keep the seat order and host. No damage, scores or held inputs carry over.
  next.seed = ((next.seed & ~1) | (previous.seed & 1)) >>> 0
  for (const p of previous.pilots) {
    ctx.db.drive.key.delete(code + p.id)
    enter(next, p.id, p.name, 0)
  }
  clearTimers(ctx, code)
  expiry(ctx, code, 1800)
  writeRace(ctx, code, next)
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
  ctx.db.rushSeat.key.delete(code + id)
  if (m.pilots.length) writeRace(ctx, code, m)
  else {
    clearTimers(ctx, code)
    dropRace(ctx, code)
  }
})
export const rushDash = db.reducer(
  { code: t.string(), angle: t.f64() },
  (ctx, { code, angle }) => {
    const m = readRace(ctx, code)
    const p = m.pilots.find((p) => p.id === ctx.sender.toHexString())
    if (p && dash(m, p, angle)) writeRace(ctx, code, m)
  },
)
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
      dropRace(ctx, code)
      return
    }
    const inputs = new Map()
    for (const p of m.pilots) {
      const d = ctx.db.drive.key.find(code + p.id)
      if (d && ctx.timestamp.microsSinceUnixEpoch - d.at < 400000n)
        inputs.set(p.id, d)
    }
    advance(m, inputs, () => ctx.random())
    writeRace(ctx, code, m, publishes(m))
    if (m.phase === 'done') {
      ctx.db.pulse.scheduledId.delete(event.scheduledId)
      expiry(ctx, code, 300)
    }
  },
)
