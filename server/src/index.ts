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
const db = schema({ simulation, board, timer, record, roomConfig })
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
    save(ctx, m)
  },
)
export const leave = db.reducer({ code: t.string() }, (ctx, { code }) => {
  const m = lookup(ctx, code),
    p = seat(ctx, m)
  if (m.phase === 'playing') score(ctx, p, false)
  p.owner = m.phase === 'playing' ? 'bot' : ''
  p.name = p.owner ? 'Pilote IA' : ''
  const next = m.players.find((p) => p.owner && p.owner !== 'bot')
  if (!next) {
    ctx.db.roomConfig.code.delete(code)
    for (const task of ctx.db.timer.iter())
      if (task.code === code) ctx.db.timer.scheduledId.delete(task.scheduledId)
    ctx.db.simulation.code.delete(code)
    ctx.db.board.code.delete(code)
  } else {
    const config = ctx.db.roomConfig.code.find(code)
    if (config?.host === ctx.sender.toHexString())
      ctx.db.roomConfig.code.update({ ...config, host: next.owner })
    save(ctx, m)
  }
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
      step(m, ctx.db.roomConfig.code.find(event.code)?.level ?? 0)
      save(ctx, m)
      if (m.phase === 'playing') return
      // Only the playing → done transition counts, in the same transaction.
      m.players.forEach((player, team) => score(ctx, player, team === m.winner))
    }
    ctx.db.timer.scheduledId.delete(event.scheduledId)
  },
)
