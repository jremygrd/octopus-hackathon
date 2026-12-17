import { difficulties } from './difficulty.ts'
import { sight, visible } from './vision.ts'
import { equipment } from './equipment.ts'
import {
  clear,
  dist,
  free,
  inside,
  route,
  type Disk,
  type Point,
} from './navigation.ts'
export type { Point }
export type Board = { nodes: Point[]; rocks: Disk[] }
export type Crew = {
  alive: boolean
  owner: string
  name: string
  metal: number
  energy: number
}
export type Entity = Point & {
  id: number
  team: number
  kind: string
  hp: number
  mode: string
  target: number
  dest: Point
  path: Point[]
  cargo: number
  work: number
  queue: string[]
  cool: number
  shot: number
}
export type Match = {
  code: string
  seed: number
  board: Board
  players: Crew[]
  mines: number[]
  entities: Entity[]
  nextId: number
  phase: string
  step: number
  winner: number
}
export const ticks = 10
export const plantOutput = 6
export const patrolRadius = 34
const patrolSectors = 12
export const names = ['EDF', 'Total', 'Octopus']
export const products = ['Uranium', 'Pétrole', 'Vent']
export const plants = ['Centrale', 'Raffinerie', 'Éolienne']
export const cap = 32
export const queueLimit = 5
export const stats: Record<
  string,
  {
    r: number
    hp: number
    time: number
    metal: number
    energy: number
    speed: number
    range: number
  }
> = {
  hq: { r: 10, hp: 950, time: 0, metal: 0, energy: 0, speed: 0, range: 0 },
  factory: {
    r: 7,
    hp: 480,
    time: 8,
    metal: 140,
    energy: 0,
    speed: 0,
    range: 0,
  },
  plant: { r: 5, hp: 260, time: 5, metal: 80, energy: 0, speed: 0, range: 0 },
  tower: {
    r: 4,
    hp: 310,
    time: 6,
    metal: 100,
    energy: 30,
    speed: 0,
    range: 24,
  },
  worker: { r: 2, hp: 60, time: 4, metal: 45, energy: 0, speed: 11, range: 5 },
  scout: { r: 2, hp: 85, time: 4, metal: 55, energy: 0, speed: 14, range: 13 },
  tank: { r: 3, hp: 180, time: 7, metal: 90, energy: 35, speed: 8, range: 18 },
}
export const mobile = (e: Entity) => !!stats[e.kind].speed
export const combatUnit = (e: Entity) => mobile(e) && e.kind !== 'worker'
export const maxHp = (e: Entity) =>
  e.kind === 'tank' ? equipment[e.team].hp : stats[e.kind].hp
export const costTime = (kind: string) => stats[kind].time * ticks
export const priceOk = (p: Crew, kind: string) =>
  p.metal >= stats[kind].metal && p.energy >= stats[kind].energy
export const empty = (): Crew => ({
  alive: true,
  owner: '',
  name: '',
  metal: 320,
  energy: 0,
})
const pos = (p: Point) => ({ x: p.x, y: p.y })
function spawn(m: Match, team: number, kind: string, p: Point) {
  const e: Entity = {
    ...pos(p),
    id: m.nextId++,
    team,
    kind,
    hp: 0,
    mode: 'idle',
    target: 0,
    dest: pos(p),
    path: [],
    cargo: 0,
    work: 0,
    queue: [],
    cool: 0,
    shot: 0,
  }
  e.hp = maxHp(e)
  m.entities.push(e)
  return e
}
export function obstacles(m: Match): Disk[] {
  return [
    ...m.board.rocks.map((w) => ({ ...w, r: w.r + 1.5 })),
    ...m.board.nodes.slice(3).map((p) => ({ ...p, r: 5 })),
    ...m.entities
      .filter((e) => !mobile(e))
      .map((e) => ({ ...pos(e), r: stats[e.kind].r + 1.5 })),
  ]
}
function assign(e: Entity, mode: string, point: Point = e, target = 0) {
  e.mode = mode
  e.target = target
  e.dest = pos(point)
  e.path = []
  e.work = 0
}
export function initial(code: string, seed: number, board: Board): Match {
  const m: Match = {
    code,
    seed,
    board,
    players: names.map(empty),
    mines: [1800, 1800, 1800, 6000, 6000, 6000],
    entities: [],
    nextId: 1,
    phase: 'lobby',
    step: 0,
    winner: -1,
  }
  board.nodes.slice(0, 3).forEach((b, i) => spawn(m, i, 'hq', b))
  const walls = obstacles(m)
  for (let i = 0; i < 3; i++) {
    const h = board.nodes[i],
      mine = board.nodes[i + 3],
      a = Math.atan2(mine.y - h.y, mine.x - h.x)
    for (const [j, offset] of [-1.4, -0.23, 0.23, 1.4].entries()) {
      const p = free(
        {
          x: h.x + 14 * Math.cos(a + offset),
          y: h.y + 14 * Math.sin(a + offset),
        },
        walls,
      )!
      const u = spawn(m, i, j === 3 ? 'scout' : 'worker', p)
      if (j === 1 || j === 2) assign(u, 'mine', mine, i)
    }
  }
  return m
}
export function placement(m: Match, kind: string, p: Point) {
  const r = stats[kind].r
  return (
    inside(p, r + 1) &&
    obstacles(m).every((w) => dist(p, w) > w.r + r + 3) &&
    m.entities.every((e) => !mobile(e) || dist(p, e) > r + 1.6)
  )
}
// En patrouille, target désigne le secteur à rejoindre autour du QG.
// Recalculer chaque destination au passage pour tenir compte des nouveaux bâtiments.
function patrolLeg(unit: Entity, hq: Entity, sector: number, walls: Disk[]) {
  const angle = (sector * 2 * Math.PI) / patrolSectors
  const p = {
    x: hq.x + patrolRadius * Math.cos(angle),
    y: hq.y + patrolRadius * Math.sin(angle),
  }
  assign(unit, 'patrol', free(p, walls) ?? p, sector)
}

export type Order = Point & {
  kind: string
  value: string
  ids: number[]
  target: number
}
export function order(m: Match, team: number, o: Order): string {
  const { kind, value, ids, target } = o
  if (
    m.phase !== 'playing' ||
    !Number.isFinite(o.x) ||
    !Number.isFinite(o.y) ||
    ids.length > cap
  )
    return 'Ordre invalide'
  const group = m.entities.filter((e) => e.team === team && ids.includes(e.id))
  const u = group[0],
    p = m.players[team]
  if (!u || group.length !== new Set(ids).size) return 'Sélection indisponible'
  if (kind === 'build' || kind === 'train') {
    const build = kind === 'build'
    const builders = group.filter((e) => e.kind === 'worker')
    if (
      build
        ? !builders.length || !['plant', 'factory', 'tower'].includes(value)
        : u.mode === 'site' ||
          !(u.kind === 'hq'
            ? value === 'worker'
            : u.kind === 'factory' && ['scout', 'tank'].includes(value))
    )
      return 'Production impossible'
    if (!priceOk(p, value)) return 'Ressources insuffisantes'
    if (build) {
      if (!placement(m, value, o)) return 'Emplacement occupé ou hors carte'
      if (m.entities.filter((e) => e.team === team && !mobile(e)).length >= 16)
        return 'Limite de bâtiments atteinte'
      const walls = obstacles(m)
      if (!builders.some((w) => route(w, o, walls).length))
        return 'Chantier inaccessible'
      const site = spawn(m, team, value, o)
      site.mode = 'site'
      site.hp = Math.ceil(maxHp(site) * 0.2)
      // Les chantiers payés font office de file commune, dans l’ordre de pose.
      for (const w of builders)
        if (w.mode !== 'build') assign(w, 'build', site, site.id)
    } else {
      if (u.queue.length >= queueLimit) return 'File complète'
      if (
        m.entities.reduce(
          (n, e) =>
            n + (e.team === team ? (mobile(e) ? 1 : e.queue.length) : 0),
          0,
        ) >= cap
      )
        return 'Limite de population atteinte'
      u.queue.push(value)
    }
    p.metal -= stats[value].metal
    p.energy -= stats[value].energy
    return ''
  }
  if (kind === 'rally' && ['hq', 'factory'].includes(u.kind) && inside(o)) {
    u.dest = pos(o)
    return ''
  }
  const victim = m.entities.find((e) => e.id === target)
  const units = group.filter(mobile)
  if (!units.length) return 'Sélectionne une unité'
  if (kind === 'patrol') {
    const army = units.filter(combatUnit)
    if (!army.length) return 'Sélectionne des unités de combat'
    const hq = m.entities.find((e) => e.team === team && e.kind === 'hq')
    if (!hq) return 'QG introuvable'
    const walls = obstacles(m)
    const lead = army[0]
    const bearing = Math.atan2(lead.y - hq.y, lead.x - hq.x)
    const start = Math.round((bearing * patrolSectors) / (Math.PI * 2))
    army.forEach((unit, i) => {
      const sector =
        (patrolSectors +
          start +
          Math.floor((i * patrolSectors) / army.length)) %
        patrolSectors
      patrolLeg(unit, hq, sector, walls)
    })
    return ''
  }
  if (
    kind === 'attack' &&
    victim &&
    victim.team !== team &&
    visible(m.entities, team, victim)
  ) {
    units.forEach((e) => assign(e, 'attack', victim, target))
  } else if (kind === 'mine' || kind === 'resume') {
    const worker = units.filter((e) => e.kind === 'worker')
    if (!worker.length) return 'Sélectionne un ouvrier'
    if (
      kind === 'mine' &&
      target < m.mines.length &&
      (m.mines[target] > 0 || worker.some((e) => e.cargo))
    )
      worker.forEach((e) =>
        assign(e, 'mine', m.board.nodes[3 + target], target),
      )
    else if (
      kind === 'resume' &&
      victim?.mode === 'site' &&
      victim.team === team
    )
      worker.forEach((w) => assign(w, 'build', victim, target))
    else return 'Cible indisponible'
  } else if (kind === 'stop') {
    const alarm = m.entities.some(
      (e) => e.kind === 'hq' && e.team === team && e.cool > 0,
    )
    units.forEach((e) =>
      assign(e, e.kind === 'worker' || alarm ? 'hold' : 'idle'),
    )
  } else if ((kind === 'move' || kind === 'advance') && inside(o, 0)) {
    const cols = Math.ceil(Math.sqrt(units.length)),
      walls = obstacles(m)
    units.forEach((e, i) => {
      const x =
        o.x +
        ((i % cols) -
          (Math.min(cols, units.length - Math.floor(i / cols) * cols) - 1) /
            2) *
          6
      const y =
        o.y +
        (Math.floor(i / cols) - (Math.ceil(units.length / cols) - 1) / 2) * 6
      assign(e, kind, free({ x, y }, walls) ?? o)
    })
  } else return 'Cible invalide'
  return ''
}
function walk(e: Entity, p: Point, walls: Disk[]) {
  const last = e.path.at(-1)
  if (!last || dist(last, p) > 4 || !clear(e, e.path[0], walls))
    e.path = route(e, p, walls)
  const next = e.path[0]
  if (!next) return false
  const speed =
    e.kind === 'tank'
      ? equipment[e.team].speed
      : e.kind === 'worker'
        ? equipment[e.team].workerSpeed
        : stats[e.kind].speed
  const f = Math.min(1, speed / ticks / dist(e, next))
  e.x += (next.x - e.x) * f
  e.y += (next.y - e.y) * f
  if (f === 1) e.path.shift()
  return e.path.length > 0
}
function approach(
  e: Entity,
  p: Point,
  r: number,
  walls: Disk[],
  crowd: Entity[] = [],
) {
  const d = dist(e, p)
  if (d <= r) return true
  const k = (r - 0.6) / d
  const spot = { x: p.x + (e.x - p.x) * k, y: p.y + (e.y - p.y) * k }
  walk(e, spot, walls)
  // Une autre unité garée sur la place visée repousse celle-ci à chaque tick (écartement en fin de
  // step) : sans cette tolérance, elle attend à vie juste hors de portée.
  return (
    dist(e, p) <= r + 3 &&
    crowd.some((u) => u !== e && mobile(u) && dist(u, spot) < 4.6)
  )
}
// Libérer toute l’équipe dès la fin ou la destruction d’un chantier.
// Un ordre explicite (y compris Stop) prime sur l’affectation automatique.
function dispatchBuilders(entities: Entity[]) {
  const sites = entities.filter((e) => e.mode === 'site')
  const assigned = new Map<number, number>()
  const idle: Entity[] = []
  for (const w of entities) {
    if (w.kind !== 'worker') continue
    if (w.mode === 'build') {
      if (sites.some((s) => s.id === w.target)) {
        assigned.set(w.target, (assigned.get(w.target) ?? 0) + 1)
        continue
      }
      assign(w, 'idle')
    }
    if (w.mode === 'idle') idle.push(w)
  }
  for (const w of idle) {
    let next: Entity | undefined
    let fewest = Infinity
    for (const site of sites) {
      if (site.team !== w.team) continue
      const count = assigned.get(site.id) ?? 0
      if (count < fewest) {
        next = site
        fewest = count
        if (!count) break
      }
    }
    if (!next) continue
    assign(w, 'build', next, next.id)
    assigned.set(next.id, fewest + 1)
  }
}

function worker(m: Match, e: Entity, h: Entity, walls: Disk[]) {
  if (e.mode === 'build') {
    const site = m.entities.find((b) => b.id === e.target)
    if (!site || site.mode !== 'site' || site.hp <= 0) {
      assign(e, 'idle')
      return
    }
    // Une contribution par ouvrier et par tick, uniquement une fois à portée.
    e.work = 0
    if (!approach(e, site, stats[site.kind].r + 6, walls, m.entities)) return
    e.work = 1
    const total = costTime(site.kind),
      extra = maxHp(site) - Math.ceil(0.2 * maxHp(site))
    site.hp +=
      Math.floor((extra * (site.work + 1)) / total) -
      Math.floor((extra * site.work) / total)
    if (++site.work >= total) {
      site.mode = 'idle'
      site.work = 0
      assign(e, 'idle')
    }
  } else if (e.cargo) {
    if (!approach(e, h, 14, walls, m.entities)) return
    m.players[e.team].metal += e.cargo
    e.cargo = 0
    e.path = []
  } else {
    if (!m.mines[e.target]) {
      assign(e, 'idle')
      return
    }
    if (!approach(e, e.dest, 7, walls, m.entities)) return
    if (++e.work >= ticks * 2) {
      e.cargo = Math.min(m.mines[e.target], 20)
      m.mines[e.target] -= e.cargo
      e.work = 0
      e.path = []
    }
  }
}
function produce(m: Match, e: Entity, walls: Disk[]) {
  const kind = e.queue[0]
  if (!kind || ++e.work < costTime(kind)) return
  const a = Math.atan2(e.dest.y - e.y, e.dest.x - e.x)
  for (let j = 0; j < 20; j++) {
    const angle = a + j * 2.4,
      r = stats[e.kind].r + 4 + Math.floor(j / 8) * 5
    const p = { x: e.x + r * Math.cos(angle), y: e.y + r * Math.sin(angle) }
    if (
      !inside(p) ||
      !clear(p, p, walls) ||
      m.entities.some((u) => dist(u, p) < 4)
    )
      continue
    const u = spawn(m, e.team, kind, p)
    e.work = 0
    e.queue.shift()
    if (dist(e, e.dest) > stats[e.kind].r) assign(u, 'move', e.dest)
    return
  }
  e.work = costTime(kind)
}
// Le QG ne tire pas. Son délai de récupération maintient l’alerte entre deux salves.
function alertBase(m: Match, victim: Entity, attacker: Entity) {
  const hq = m.entities.find((h) => h.kind === 'hq' && h.team === victim.team)
  if (!hq || dist(victim, hq) > sight(hq) || dist(attacker, hq) > sight(hq))
    return
  const firstHit = !hq.cool
  hq.cool = 3 * ticks
  for (const u of m.entities) {
    if (u.team !== victim.team || !combatUnit(u)) continue
    // Les ordres manuels en cours restent prioritaires.
    if (u.mode !== 'idle' && !(firstHit && u.mode === 'patrol')) continue
    if (
      u.mode === 'idle' &&
      m.entities.some(
        (t) =>
          t.team !== u.team &&
          t.hp > 0 &&
          dist(u, t) <= stats[u.kind].range + stats[t.kind].r,
      )
    )
      continue
    const patrol = u.mode === 'patrol' ? u.target + 1 : 0
    assign(u, 'defend', attacker, attacker.id)
    u.work = patrol // secteur à reprendre après l'interception
  }
}
function fight(m: Match, e: Entity, walls: Disk[]) {
  const spec = stats[e.kind],
    kit = equipment[e.team]
  const gap = (u: Entity) => dist(e, u) - stats[u.kind].r
  let enemy: Entity | undefined
  if (e.mode === 'defend') {
    const hq = m.entities.find((h) => h.team === e.team && h.kind === 'hq')
    enemy = m.entities.find((u) => u.id === e.target && u.hp > 0)
    if (!hq || !enemy || dist(enemy, hq) > sight(hq)) {
      if (hq && e.work) patrolLeg(e, hq, e.work - 1, walls)
      else assign(e, 'idle')
      return
    }
    e.dest = pos(enemy)
  } else if (e.mode === 'attack') {
    enemy = m.entities.find((u) => u.id === e.target)
    if (!enemy || !visible(m.entities, e.team, enemy)) {
      // Fin de poursuite à la dernière position connue.
      assign(e, 'move', e.dest)
      return
    }
    e.dest = pos(enemy)
  } else if (e.kind !== 'worker' || e.mode === 'advance') {
    for (const u of m.entities) {
      if (u.team === e.team || u.hp <= 0 || gap(u) > spec.range) continue
      // Un assaut dirigé vers un QG le prend pour cible dès qu’il est à portée.
      if (
        e.mode === 'advance' &&
        u.kind === 'hq' &&
        dist(e.dest, u) <= stats.hq.r + spec.range
      ) {
        enemy = u
        break
      }
      if (!enemy || gap(u) < gap(enemy)) enemy = u
    }
  }
  if (!enemy) {
    if (e.mode === 'advance' && !walk(e, e.dest, walls)) assign(e, 'idle')
    if (
      e.mode === 'patrol' &&
      (dist(e, e.dest) < 2 || !walk(e, e.dest, walls))
    ) {
      const hq = m.entities.find((h) => h.kind === 'hq' && h.team === e.team)
      if (hq) patrolLeg(e, hq, (e.target + 1) % patrolSectors, walls)
      else assign(e, 'idle')
    }
    return
  }
  if (gap(enemy) > spec.range) {
    if (
      !approach(e, enemy, spec.range + stats[enemy.kind].r, walls, m.entities)
    )
      return
  }
  if (e.cool) return
  if (!mobile(enemy) || enemy.kind === 'worker') alertBase(m, enemy, e)
  e.shot = enemy.id
  e.cool = ticks
  const damage =
    e.kind === 'tank'
      ? kit.damage + (enemy.mode === 'move' ? kit.intercept : 0)
      : e.kind === 'tower'
        ? 13 + kit.turret
        : e.kind === 'scout'
          ? 7
          : 3 + kit.droneDamage
  const shield = m.entities.some(
    (t) =>
      t.team === enemy!.team &&
      t.kind === 'tower' &&
      t.mode !== 'site' &&
      dist(t, enemy!) <= 17,
  )
  enemy.hp -= Math.ceil(
    damage * (shield ? 1 - equipment[enemy.team].reduction / 100 : 1),
  )
}
function bot(m: Match, team: number, h: Entity, level: number) {
  const profile = difficulties[level]
  const seconds = m.step / ticks
  const own = m.entities.filter((e) => e.team === team)
  const issue = (
    units: Entity[],
    kind: string,
    value = '',
    p: Point = h,
    target = 0,
  ) =>
    order(m, team, {
      ids: units.map((u) => u.id),
      kind,
      value,
      ...pos(p),
      target,
    })
  const idle = own.filter(
    (e) => e.kind === 'worker' && (e.mode === 'idle' || e.mode === 'hold'),
  )
  const missing = ['factory', 'plant'].find(
    (k) => !own.some((e) => e.kind === k),
  )
  const spare =
    idle[0] ??
    own.find((e) => e.kind === 'worker' && e.mode === 'mine' && !e.cargo)
  const unfinished = own.find(
    (e) =>
      e.mode === 'site' &&
      !own.some((u) => u.mode === 'build' && u.target === e.id),
  )
  if (spare && unfinished) {
    issue([spare], 'resume', '', unfinished, unfinished.id)
  } else if (missing && spare && priceOk(m.players[team], missing)) {
    const builder = spare
    for (let j = 0; j < 36; j++) {
      const a = j * 2.4,
        r = 24 + Math.floor(j / 12) * 7
      const p = { x: h.x + r * Math.cos(a), y: h.y + r * Math.sin(a) }
      if (!issue([builder], 'build', missing, p)) break
    }
  }
  for (const u of idle) {
    if (u.mode !== 'idle') continue
    const index = m.mines
      .map((n, i) => (n ? i : -1))
      .filter((i) => i >= 0)
      .sort(
        (a, b) => dist(h, m.board.nodes[a + 3]) - dist(h, m.board.nodes[b + 3]),
      )[0]
    if (index !== undefined) issue([u], 'mine', '', h, index)
  }
  if (
    !h.queue.length &&
    own.filter((u) => u.kind === 'worker').length < profile.workers
  )
    issue([h], 'train', 'worker')
  const factory = own.find((e) => e.kind === 'factory' && e.mode !== 'site')
  const army = own.filter(combatUnit)
  const ready = army.filter((u) => u.mode === 'idle')
  const limits = 'limits' in profile ? profile.limits : undefined
  // En facile, les unités au front et en défense comptent aussi dans la limite.
  if (
    factory &&
    !factory.queue.length &&
    ready.length < profile.wave &&
    (!limits || army.length < limits.army) &&
    seconds % profile.recruit === 0
  ) {
    const canTrainTank =
      !limits ||
      (seconds >= limits.firstTank &&
        army.filter((u) => u.kind === 'tank').length < limits.tanks)
    issue(
      [factory],
      'train',
      canTrainTank && priceOk(m.players[team], 'tank') ? 'tank' : 'scout',
    )
  }
  const target =
    m.entities.find((e) => e.team === (team + 1) % 3 && e.kind === 'hq') ??
    m.entities.find((e) => e.kind === 'hq' && e.team !== team)
  if (
    target &&
    seconds >= profile.first &&
    (seconds - profile.first) % profile.period === 0 &&
    ready.length
  )
    issue(
      ready.slice(0, profile.wave),
      'advance',
      '',
      m.board.nodes[target.team],
    )
}
export function step(m: Match, level = 0) {
  if (m.phase !== 'playing') return
  m.step++
  const hqs = m.entities.filter((e) => e.kind === 'hq')
  if (m.step % ticks === 0)
    for (const h of hqs)
      if (m.players[h.team].owner === 'bot') bot(m, h.team, h, level)
  const walls = obstacles(m)
  for (const e of m.entities.slice()) {
    e.shot = 0
    if (e.cool) e.cool--
    if (e.mode === 'site') continue
    if (e.kind === 'plant' && m.step % ticks === 0)
      m.players[e.team].energy += plantOutput
    if (e.kind === 'hq' || e.kind === 'factory') produce(m, e, walls)
    if (
      combatUnit(e) &&
      e.mode === 'hold' &&
      !hqs.some((h) => h.team === e.team && h.cool)
    )
      assign(e, 'idle')
    if (e.mode === 'move') {
      if (!walk(e, e.dest, walls)) {
        const alarm =
          combatUnit(e) && hqs.some((h) => h.team === e.team && h.cool)
        assign(e, alarm ? 'hold' : 'idle')
      }
    } else if (e.mode === 'mine' || e.mode === 'build') {
      worker(
        m,
        e,
        hqs.find((h) => h.team === e.team)!,
        walls,
      )
    } else if (stats[e.kind].range) fight(m, e, walls)
    if (e.kind === 'worker' && equipment[e.team].heal && m.step % ticks === 0) {
      const ally = m.entities.find(
        (u) =>
          u.team === e.team &&
          mobile(u) &&
          u.hp > 0 &&
          u.hp < maxHp(u) &&
          dist(u, e) < 12,
      )
      if (ally) ally.hp++
    }
  }
  // Écarter les véhicules au même point de ralliement, sans traverser un obstacle.
  const units = m.entities.filter(mobile)
  for (const [i, u] of units.entries())
    for (let j = 0; j < i; j++) {
      const v = units[j],
        d = dist(u, v)
      if (d >= 4.6) continue
      const k = (4.6 - d) / 2
      const dx = d ? (u.x - v.x) / d : 1,
        dy = d ? (u.y - v.y) / d : 0
      for (const a of [u, v]) {
        const sign = a === u ? 1 : -1
        const p = { x: a.x + sign * k * dx, y: a.y + sign * k * dy }
        if (inside(p) && clear(a, p, walls)) Object.assign(a, p)
      }
    }
  const alive = hqs.filter((h) => h.hp > 0).map((h) => h.team)
  m.entities = m.entities.filter((e) => e.hp > 0 && alive.includes(e.team))
  dispatchBuilders(m.entities)
  m.players.forEach((p, i) => (p.alive = alive.includes(i)))
  if (alive.length <= 1) {
    m.phase = 'done'
    m.winner = alive[0] ?? -1
  }
}
