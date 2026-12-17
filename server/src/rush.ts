import c from './rush.json' with { type: 'json' }
import { dist, inside, type Point } from './navigation.ts'
export { c }
export type Drive = { dx: number; dy: number; angle: number; fire: boolean }
export type Pilot = Point & {
  id: string
  name: string
  team: number
  home: Point
  angle: number
  hp: number
  load: number
  bank: number
  kills: number
  wait: number
  revealed: number
  hidden?: boolean
  shield: number
  cool: number
}
type Shot = Point & { owner: string; angle: number; life: number }
type Pack = Point & { amount: number; life: number }
export type Race = {
  scale: number
  seed: number
  bushes: Point[]
  tick: number
  phase: 'ready' | 'live' | 'done'
  pilots: Pilot[]
  shots: Shot[]
  packs: Pack[]
  nodes: Point[]
  rocks: (Point & { r: number })[]
}

function onMap(m: Race, p: Point, r: number) {
  return inside({ x: p.x / m.scale, y: p.y / m.scale }, r / m.scale)
}
function spot(m: Race, random: () => number) {
  for (let i = 0; i < 500; i++) {
    const p = {
      x: (random() - 0.5) * 460 * m.scale,
      y: (random() - 0.5) * 460 * m.scale,
    }
    if (
      onMap(m, p, 19) &&
      m.pilots.every((q) => dist(q.home, p) > 35) &&
      m.nodes.every((n) => dist(n, p) > 34) &&
      m.bushes.every((n) => dist(n, p) > 30) &&
      m.rocks.every((n) => dist(n, p) > 29)
    )
      return p
  }
}
export function layout(m: Race) {
  if (m.phase !== 'ready') return
  let seed = m.seed
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const count = m.pilots.length
  const radius = c.innerRadius + c.radiusPerPilot * count
  m.scale = (radius + 28) / 218
  m.bushes = []
  m.rocks = []
  m.nodes = []
  const polar = (angle: number, r: number) => ({
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
  })
  m.pilots.forEach((p, i) => {
    const angle = (2 * Math.PI * i) / count
    p.home = polar(angle, radius)
    Object.assign(p, p.home, { angle: -angle - Math.PI / 2 })
  })
  // Equally accessible cover on the approach to each base.
  const patches = Math.max(4, count)
  for (let i = 0; i < patches; i++)
    m.bushes.push(polar((2 * Math.PI * (i + 0.3)) / patches, radius - 37))
  for (
    let i = 0;
    i < Math.max(3, Math.ceil((count * c.sources) / c.slots));
    i++
  ) {
    const n = spot(m, random)
    if (n) m.nodes.push(n)
  }
  for (let i = 0; i < 4 + Math.floor(count / 2); i++) {
    const p = spot(m, random)
    if (p) m.rocks.push({ ...p, r: 8 + random() * 5 })
  }
}
export function concealed(m: Race, p: Pilot) {
  return (
    !p.wait && !p.revealed && m.bushes.some((b) => dist(p, b) <= c.bushRadius)
  )
}
export function perspectiveRace(m: Race, id: string) {
  const viewer = m.pilots.find((p) => p.id === id)
  if (!viewer) return
  if (m.phase !== 'live') return m
  return {
    ...m,
    pilots: m.pilots.map((p) =>
      p !== viewer &&
      concealed(m, p) &&
      (viewer.wait || dist(p, viewer) > c.detectRange)
        ? { ...p, x: p.home.x, y: p.home.y, angle: 0, hidden: true }
        : p,
    ),
  }
}
export function race(random: () => number): Race {
  const m: Race = {
    seed: Math.floor(random() * 4294967296),
    scale: 1,
    bushes: [],
    tick: 0,
    phase: 'ready',
    pilots: [],
    shots: [],
    packs: [],
    nodes: [],
    rocks: [],
  }
  return m
}
export function enter(m: Race, id: string, name: string, team: number) {
  if (m.pilots.some((p) => p.id === id)) return
  if (m.phase !== 'ready') throw Error('Course déjà lancée')
  const home = { x: 0, y: 0 }
  if (
    m.pilots.length >= c.slots ||
    !name.trim() ||
    name.length > 18 ||
    team > 2
  )
    throw Error('Salon complet, terminé ou indicatif invalide')
  m.pilots.push({
    ...home,
    home,
    id,
    name: name.trim(),
    team,
    hp: c.hp,
    angle: 0,
    bank: 0,
    load: 0,
    kills: 0,
    cool: 0,
    wait: 0,
    revealed: 0,
    shield: c.hz * c.shield,
  })
  layout(m)
}
export function ranking(m: Race) {
  return [...m.pilots].sort(
    (a, b) => b.bank - a.bank || b.kills - a.kills || b.load - a.load,
  )
}
function free(m: Race, p: Point, r: number) {
  return onMap(m, p, r) && m.rocks.every((w) => dist(p, w) > w.r + r)
}
// Shared with short client-side extrapolation so movement respects the same obstacles.
export function move(
  m: Race,
  p: Point,
  dx: number,
  dy: number,
  seconds: number,
) {
  const step = (c.speed * seconds) / Math.max(1, Math.hypot(dx, dy))
  const next = { x: p.x, y: p.y }
  const x = p.x + dx * step,
    y = p.y + dy * step
  if (free(m, { x, y: p.y }, 5)) next.x = x
  if (free(m, { x: next.x, y }, 5)) next.y = y
  return next
}
export function advance(
  m: Race,
  inputs: Map<string, Drive>,
  random: () => number,
) {
  if (m.phase !== 'live') return
  m.tick++
  if (m.tick % (c.hz * c.relocate) === 0) {
    const previous = m.nodes.shift()!
    m.nodes.push(spot(m, random) ?? previous)
  }
  for (const p of m.pilots) {
    if (p.wait) {
      if (!--p.wait)
        Object.assign(p, p.home, { hp: c.hp, shield: c.hz * c.shield })
      continue
    }
    if (p.revealed) p.revealed--
    if (p.shield) p.shield--
    if (p.cool) p.cool--
    const d = inputs.get(p.id)
    if (d) {
      Object.assign(p, move(m, p, d.dx, d.dy, 1 / c.hz))
      p.angle = d.angle
      if (d.fire && !p.cool) {
        p.revealed = c.hz * c.revealSeconds
        p.shield = 0
        p.cool = c.reload * c.hz
        m.shots.push({
          owner: p.id,
          x: p.x,
          y: p.y,
          angle: p.angle,
          life: c.bulletLife * c.hz,
        })
      }
    }
    for (const b of m.packs)
      if (dist(p, b) < 9) {
        const n = Math.min(c.capacity - p.load, b.amount)
        b.amount -= n
        p.load += n
      }
    if (dist(p, p.home) <= c.range) {
      const n = Math.min(p.load, c.deposit / c.hz, c.target - p.bank)
      p.load -= n
      p.bank += n
    } else if (m.nodes.some((n) => dist(n, p) <= c.range)) {
      p.load = Math.min(c.capacity, p.load + c.charge / c.hz)
    } else {
      const victim = m.pilots.find((q) => q !== p && dist(q.home, p) <= c.range)
      if (victim) {
        const n = Math.min(c.capacity - p.load, victim.bank, c.steal / c.hz)
        p.load += n
        victim.bank -= n
      }
    }
  }
  m.packs = m.packs.filter((b) => b.amount > 0 && --b.life > 0)
  m.shots = m.shots.filter((s) => {
    s.x += (Math.sin(s.angle) * c.bulletSpeed) / c.hz
    s.y += (Math.cos(s.angle) * c.bulletSpeed) / c.hz
    if (!free(m, s, 1)) return false
    const hit = m.pilots.find(
      (p) => p.id !== s.owner && !p.wait && !p.shield && dist(p, s) < 6,
    )
    if (!hit) return --s.life > 0
    hit.revealed = c.hz * c.revealSeconds
    if (!--hit.hp) {
      if (hit.load)
        m.packs.push({
          x: hit.x,
          y: hit.y,
          amount: hit.load,
          life: c.dropLife * c.hz,
        })
      hit.load = 0
      hit.wait = c.respawn * c.hz
      const shooter = m.pilots.find((p) => p.id === s.owner)
      if (shooter) shooter.kills++
    }
    return false
  })
  if (m.tick >= c.seconds * c.hz || m.pilots.some((p) => p.bank >= c.target))
    m.phase = 'done'
}
