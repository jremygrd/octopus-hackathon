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
  shield: number
  cool: number
}
type Shot = Point & { owner: string; angle: number; life: number }
type Pack = Point & { amount: number; life: number }
export type Race = {
  tick: number
  phase: 'ready' | 'live' | 'done'
  pilots: Pilot[]
  shots: Shot[]
  packs: Pack[]
  nodes: Point[]
  rocks: (Point & { r: number })[]
}
function spot(m: Race, random: () => number) {
  for (let i = 0; i < 500; i++) {
    const p = { x: random() * 440 - 220, y: random() * 440 - 220 }
    if (
      inside(p, 20) &&
      homes.every((h) => dist(h, p) > 34) &&
      m.nodes.every((n) => dist(n, p) > 38) &&
      m.rocks.every((r) => dist(r, p) > 28)
    )
      return p
  }
  throw Error('Terrain saturé')
}
// Reserve every pad before placing moving sources, even for late arrivals.
const homes = Array.from({ length: c.slots }, (_, i) => {
  const a = (i * 11 * Math.PI * 2) / c.slots,
    r = i % 2 ? 124 : 201
  return { x: Math.cos(a) * r, y: Math.sin(a) * r }
})
export function race(random: () => number): Race {
  const m: Race = {
    tick: 0,
    phase: 'ready',
    pilots: [],
    shots: [],
    packs: [],
    nodes: [],
    rocks: [],
  }
  for (let i = 0; i < 16; i++)
    m.rocks.push({ ...spot(m, random), r: 8 + random() * 5 })
  for (let i = 0; i < c.sources; i++) m.nodes.push(spot(m, random))
  return m
}
export function enter(m: Race, id: string, name: string, team: number) {
  if (m.pilots.some((p) => p.id === id)) return
  const home = homes.find((h) => !m.pilots.some((p) => dist(h, p.home) < 1))
  if (
    !home ||
    m.phase === 'done' ||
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
    shield: c.hz * c.shield,
  })
}
export function ranking(m: Race) {
  return [...m.pilots].sort(
    (a, b) => b.bank - a.bank || b.kills - a.kills || b.load - a.load,
  )
}
function free(m: Race, p: Point, r: number) {
  return inside(p, r) && m.rocks.every((w) => dist(p, w) > w.r + r)
}
export function advance(
  m: Race,
  inputs: Map<string, Drive>,
  random: () => number,
) {
  if (m.phase !== 'live') return
  m.tick++
  if (m.tick % (c.hz * c.relocate) === 0) {
    m.nodes.shift()
    m.nodes.push(spot(m, random))
  }
  for (const p of m.pilots) {
    if (p.wait) {
      if (!--p.wait)
        Object.assign(p, p.home, { hp: c.hp, shield: c.hz * c.shield })
      continue
    }
    if (p.shield) p.shield--
    if (p.cool) p.cool--
    const d = inputs.get(p.id)
    if (d) {
      const step = c.speed / c.hz / Math.max(1, Math.hypot(d.dx, d.dy))
      const x = p.x + d.dx * step,
        y = p.y + d.dy * step
      if (free(m, { x, y: p.y }, 5)) p.x = x
      if (free(m, { x: p.x, y }, 5)) p.y = y
      p.angle = d.angle
      if (d.fire && !p.cool) {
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
