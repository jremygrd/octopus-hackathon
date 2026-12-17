import c from './rush.json' with { type: 'json' }
import { dist, inside, type Point } from './navigation.ts'
export { c }
export type Drive = { dx: number; dy: number; angle: number; fire: boolean }
export type Pilot = Point & {
  dash?: number
  jump?: Point
  slot?: number
  id: string
  name: string
  side: number
  buff: number
  duration: number
  armor: number
  skin: number
  home: Point
  angle: number
  hp: number
  load: number
  kills: number
  wait: number
  revealed: number
  hidden?: boolean
  shield: number
  ammo: number
  refill: number
  solar: number
  healing: number
  burst?: { angle: number; elapsed: number }
  cool: number
}
type Shot = Point & {
  sniper?: boolean
  ultimate?: boolean
  side?: number
  owner: string
  angle: number
  life: number
}
type Pack = Point & { amount: number; life: number }
export type Site = Point & { kind: 'wind' | 'solar'; ready: number }
export type Relay = Point & {
  side: number
  kind: number
  energy: number
  delivered: number
  drain: number
}
export type Race = {
  startCount?: number
  batterySeconds: number
  sites: Site[]
  idle: number
  siege: boolean
  cores: (Point & { hp: number })[]
  relays: Relay[]
  bonuses: (Point & { kind: number; life: number })[]
  scale: number
  seed: number
  bushes: Point[]
  tick: number
  countdown?: number
  phase: 'ready' | 'live' | 'done'
  pilots: Pilot[]
  shots: Shot[]
  packs: Pack[]
  readyAt: number[]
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
      m.relays.every((n) => dist(n, p) > 32) &&
      m.bonuses.every((n) => dist(n, p) > 18) &&
      (m.sites ?? []).every((t) => dist(t, p) > c.healRadius) &&
      m.pilots.every((q) => dist(q.home, p) > 35) &&
      m.nodes.every((n) => dist(n, p) > 34) &&
      m.bushes.every((n) => dist(n, p) > 30) &&
      m.rocks.every((n) => dist(n, p) > 29)
    )
      return p
  }
}
// Leave room for a pilot and steering corrections on both sides.
const pilotRadius = 5
const passage = 2 * pilotRadius + 5
function addRock(m: Race, rock: Point & { r: number }) {
  if (
    onMap(m, rock, rock.r + passage) &&
    m.rocks.every((w) => dist(w, rock) >= w.r + rock.r + passage)
  )
    m.rocks.push(rock)
}

export function layout(m: Race) {
  if (m.phase !== 'ready') return
  const count = m.pilots.length
  const radius = c.innerRadius + c.radiusPerPilot * count
  m.scale = (radius + 28) / 218
  m.relays = []
  m.cores = []
  m.bushes = []
  m.rocks = []
  m.sites = []
  m.readyAt = []
  m.nodes = []
  m.bonuses = []
  if (m.siege) {
    const span = c.siegeRadius + count * c.siegePerPilot
    m.scale = (span + c.relayOffset + 43) / 218
    for (const side of [0, 1]) {
      const sign = side ? 1 : -1
      m.cores.push({ x: sign * span, y: 0, hp: c.coreHp })
      for (const kind of [0, 1, 2]) {
        m.relays.push({
          side,
          kind,
          x: sign * (span + c.relayOffset),
          y: (kind - 1) * c.relaySpacing,
          energy: 0,
          delivered: 0,
          drain: 0,
        })
      }
      // A clear central lane and two mirrored flanking routes.
      for (const sy of [-1, 1]) {
        for (const [x, y, r] of [
          [0.33, 0.25, 11],
          [0.44, 0.31, 8],
          [0.18, 0.16, 8],
          [0.72, 0.52, 9],
          [1.01, 0.57, 8],
          [0.24, 0.78, 8],
          [0.65, 0.42, 14],
          [0.92, 0.68, 10],
          [0.38, 0.85, 15],
          [0.12, 0.66, 9],
          [0.62, 1.04, 9],
        ]) {
          const rock = { x: sign * x * span, y: sy * y * span, r }
          addRock(m, rock)
        }
        for (const [x, y] of [
          [0.52, 0.18],
          [0.32, 0.56],
          [0.78, 0.82],
          [0.08, 0.98],
          [0.18, 0.94],
          [0.43, 0.6],
        ]) {
          const bush = { x: sign * x * span, y: sy * y * span }
          if (onMap(m, bush, c.bushRadius + 8)) m.bushes.push(bush)
        }
      }
    }
    const wave = c.batteryWaves.find((w) => count >= w.minPilots)!
    m.batterySeconds = wave.seconds
    const pairs = (wave.pads - 1) / 2
    m.readyAt = Array.from(
      { length: wave.pads },
      (_, i) =>
        c.hz *
        (c.firstBatterySeconds +
          (Math.abs(i - pairs) > 1 ? wave.seconds / 2 : 0)),
    )
    for (let i = -pairs; i <= pairs; i++)
      m.nodes.push({ x: 0, y: i * span * 0.39 })
    m.pilots.forEach((p, i) => {
      p.side = (i + (m.seed & 1)) % 2
      p.skin = p.side
      const core = m.cores[p.side]
      p.home = { x: core.x, y: core.y }
      Object.assign(p, spawn(m, p), {
        angle: p.side ? -Math.PI / 2 : Math.PI / 2,
      })
    })
    return
  }
  m.pilots.forEach((p, i) => {
    const angle = (2 * Math.PI * i) / count
    p.home = polar(angle, radius)
    Object.assign(p, p.home, { angle: -angle - Math.PI / 2 })
  })
  // Repeat a sector for every pilot. Small lobbies get multiple sectors per pilot.
  const sectors = count ? count * Math.ceil(6 / count) : 6
  const turn = (2 * Math.PI) / sectors
  for (let i = 0; i < sectors; i++) {
    const angle = i * turn
    m.bushes.push(polar(angle, radius - 37))
    if (sectors <= 12) m.bushes.push(polar(angle + 0.17 * turn, radius - 38))
    // Stagger the rings so that each spawn has a clear route inward.
    addRock(m, { ...polar(angle + turn / 2, radius * 0.93), r: 10 })
    if (sectors <= 12)
      addRock(m, { ...polar(angle + turn * 0.27, radius * 0.66), r: 8 })
    const inner = radius * (sectors <= 12 ? 0.38 : 0.49)
    const halfGap = inner * Math.sin(turn / 2)
    addRock(m, {
      ...polar(angle + turn / 2, inner),
      r: Math.min(9, Math.floor(halfGap - passage / 2)),
    })
  }
}
function polar(angle: number, r: number) {
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r }
}
export const perks = ['Turbo', 'Blindage', 'Rafale', 'Sniper']
export function activated(r: Relay) {
  return (r.delivered ?? r.energy) >= c.relayCost
}
export function roomFor(m: Race, r: Relay) {
  return r.kind === 1
    ? c.maxCoreHp - m.cores[r.side].hp
    : c.towerCapacity - r.energy
}
export function charge(m: Race, r: Relay) {
  return r.kind === 1 ? Math.max(0, m.cores[r.side].hp - c.coreHp) : r.energy
}
export function armed(m: Race, side: number) {
  return (
    m.relays.filter((r) => r.side === side && activated(r)).length >=
    c.requiredRelays
  )
}
function multiplier(m: Race, side: number, kind: number, max: number) {
  const energy =
    m.relays.find((r) => r.side === side && r.kind === kind)?.energy ?? 0
  return 1 + ((max - 1) * energy) / c.towerCapacity
}
function drainTowers(m: Race) {
  for (const r of m.relays) {
    r.delivered ??= r.energy
    r.drain ??= 0
    if (!charge(m, r)) {
      r.drain = 0
      continue
    }
    if (++r.drain >= c.drainSeconds * c.hz) {
      r.drain = 0
      if (r.kind === 1) m.cores[r.side].hp--
      else r.energy--
    }
  }
}
function deposit(m: Race, p: Pilot, r: Relay) {
  const n = Math.min(p.load, roomFor(m, r))
  if (!n) return
  p.load -= n
  r.delivered += n
  if (r.kind === 1) m.cores[r.side].hp += n
  else r.energy += n
}
export function spawn(m: Race, p: Pilot) {
  if (!m.siege) return p.home
  const index = m.pilots.filter((q) => q.side === p.side).indexOf(p)
  return {
    x: p.home.x + (p.side ? -1 : 1) * (16 + Math.floor(index / 5) * 11),
    y: ((index % 5) - 2) * 11,
  }
}
function bonus(m: Race, random: () => number) {
  const point = spot(m, random)
  if (point)
    m.bonuses.push({
      ...point,
      life: c.bonusLife * c.hz,
      kind: Math.floor(random() * perks.length),
    })
}
export function inBush(m: Race, p: Pilot) {
  return !p.wait && m.bushes.some((b) => dist(p, b) <= c.bushRadius)
}
export function readyCells(m: Race) {
  return m.nodes.filter((_, i) => (m.readyAt?.[i] ?? 0) <= m.tick)
}
export function concealed(m: Race, p: Pilot) {
  return !p.revealed && inBush(m, p)
}
export function hiddenFrom(m: Race, viewer: Pilot, p: Pilot) {
  return (
    p !== viewer &&
    (!m.siege || p.side !== viewer.side) &&
    ((inBush(m, viewer) && dist(p, viewer) > c.bushSight) ||
      (concealed(m, p) && (!!viewer.wait || dist(p, viewer) > c.detectRange)))
  )
}
export function perspectiveRace(m: Race, id: string) {
  const viewer = m.pilots.find((p) => p.id === id)
  if (!viewer) return
  if (m.phase !== 'live') return m
  return {
    ...m,
    pilots: m.pilots.map((p) =>
      hiddenFrom(m, viewer, p)
        ? {
            ...p,
            x: p.home.x,
            y: p.home.y,
            angle: 0,
            jump: undefined,
            hidden: true,
          }
        : p,
    ),
  }
}
// Simulate every tick but publish every `publishEvery` ticks, the briefing included.
export function publishes(m: Race) {
  return (
    m.phase !== 'live' || (m.tick + (m.countdown ?? 0)) % c.publishEvery === 0
  )
}
export function race(random: () => number, siege = false): Race {
  const m: Race = {
    batterySeconds: 0,
    sites: [],
    idle: 0,
    siege,
    cores: [],
    relays: [],
    bonuses: [],
    seed: Math.floor(random() * 4294967296),
    scale: 1,
    bushes: [],
    tick: 0,
    phase: 'ready',
    pilots: [],
    shots: [],
    packs: [],
    readyAt: [],
    nodes: [],
    rocks: [],
  }
  return m
}
export function enter(m: Race, id: string, name: string, team: number) {
  if (m.pilots.some((p) => p.id === id)) return
  if (m.phase !== 'ready') throw Error('Partie déjà lancée')
  const home = { x: 0, y: 0 }
  if (
    m.pilots.length >= c.slots ||
    !name.trim() ||
    name.length > 18 ||
    !Number.isInteger(team) ||
    team < 0 ||
    team >= 27
  )
    throw Error('Salon complet, terminé ou indicatif invalide')
  m.pilots.push({
    ...home,
    side: m.pilots.length % 2,
    buff: -1,
    duration: 0,
    armor: 0,
    home,
    id,
    name: name.trim(),
    skin: ((m.seed >>> 1) + m.pilots.length * 7) % 27,
    hp: m.siege ? c.hp : c.survivalHp,
    angle: 0,
    load: 0,
    kills: 0,
    ammo: c.magazine,
    refill: 0,
    solar: 0,
    healing: 0,
    cool: 0,
    wait: 0,
    revealed: 0,
    shield: c.hz * c.shield,
  })
  layout(m)
}
function buildSites(m: Race, random: () => number) {
  const ready = m.tick + c.constructionSeconds * c.hz
  const radius = safeRadius({ ...m, tick: ready }) - c.healRadius
  m.sites = []
  if (radius < 0) return
  const first = random() < 0.5 ? 0 : 1
  for (let i = 0; i < c.sitePairs * 2; i++) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const point = polar(random() * 2 * Math.PI, Math.sqrt(random()) * radius)
      if (
        !free(m, point, c.healRadius) ||
        m.sites.some((t) => dist(t, point) < 2 * c.healRadius + 5) ||
        m.bushes.some((b) => dist(b, point) < c.bushRadius + 5) ||
        m.pilots.some((p) => dist(p, point) < c.healRadius) ||
        m.bonuses.some((b) => dist(b, point) < c.healRadius)
      )
        continue
      m.sites.push({
        ...point,
        ready,
        kind: (i + first) % 2 ? 'solar' : 'wind',
      })
      break
    }
  }
}
export function safeRadius(m: Race) {
  const progress =
    Math.max(0, m.tick / c.hz - c.clearSeconds) / c.closingSeconds
  return (1 - progress) * m.scale * 228
}
export function polluted(m: Race, p: Point) {
  return !m.siege && Math.hypot(p.x, p.y) >= safeRadius(m)
}
export function stationAt(m: Race, p: Point) {
  if (m.siege || polluted(m, p)) return
  return m.sites.find((t) => !polluted(m, t) && dist(t, p) <= c.healRadius)
}
export function ranking(m: Race) {
  return [...m.pilots].sort(
    (a, b) =>
      (m.siege ? 0 : (b.wait || Infinity) - (a.wait || Infinity)) ||
      b.kills - a.kills ||
      b.hp - a.hp,
  )
}
function free(m: Race, p: Point, r: number) {
  return onMap(m, p, r) && m.rocks.every((w) => dist(p, w) > w.r + r)
}
// Shared with short client-side extrapolation so movement respects the same obstacles.
export function move(
  m: Race,
  p: Pilot,
  dx: number,
  dy: number,
  seconds: number,
) {
  const step =
    (c.speed *
      seconds *
      (p.buff === 0 ? c.boostSpeed : 1) *
      multiplier(m, p.side, 0, c.teamSpeed)) /
    Math.max(1, Math.hypot(dx, dy))
  const next = { x: p.x, y: p.y }
  const steps = Math.max(
    1,
    Math.ceil((Math.hypot(dx, dy) * step) / pilotRadius),
  )
  for (let i = 0; i < steps; i++) {
    const target = {
      x: next.x + (dx * step) / steps,
      y: next.y + (dy * step) / steps,
    }
    // Project onto the rim, preserving tangential movement even on diagonals.
    for (const rock of m.rocks) {
      const d = dist(target, rock)
      const radius = rock.r + pilotRadius + 0.001
      if (d >= radius) continue
      const angle = Math.atan2(target.y - rock.y, target.x - rock.x)
      target.x = rock.x + radius * Math.cos(angle)
      target.y = rock.y + radius * Math.sin(angle)
    }
    if (onMap(m, target, pilotRadius)) Object.assign(next, target)
    else if (free(m, { x: target.x, y: next.y }, pilotRadius)) next.x = target.x
    else if (free(m, { x: next.x, y: target.y }, pilotRadius)) next.y = target.y
  }
  return next
}
function damage(m: Race, p: Pilot) {
  p.hp--
  if (p.hp > 0) return
  const amount = m.siege ? p.load : 0
  if (amount) m.packs.push({ x: p.x, y: p.y, amount, life: c.dropLife * c.hz })
  delete p.jump
  delete p.burst
  p.buff = -1
  p.duration = p.load = p.armor = p.solar = 0
  // Survival records elimination time for placement. Siege counts down to respawn.
  p.wait = m.siege ? c.respawn * c.hz : m.tick
}
function reloadTempo(m: Race, p: Pilot) {
  return (
    multiplier(m, p.side, 2, c.teamReload) * (p.buff === 2 ? c.boostReload : 1)
  )
}
// A discrete shot, separate from the continuous movement and fire input stream.
export function shoot(m: Race, p: Pilot, angle: number, ultimate = false) {
  const cost = ultimate ? c.magazine : 1
  if (
    m.phase !== 'live' ||
    m.countdown ||
    p.wait ||
    p.cool ||
    p.ammo < cost ||
    !Number.isFinite(angle)
  )
    return false
  p.angle = angle
  p.ammo -= cost
  p.revealed = c.hz * c.revealSeconds
  p.shield = 0
  p.cool = Math.max(1, Math.round(c.reload * c.hz * reloadTempo(m, p)))
  if (ultimate) p.burst = { angle, elapsed: 0 }
  fireRound(m, p, angle, ultimate)
  return true
}
function fireRound(m: Race, p: Pilot, angle: number, ultimate: boolean) {
  m.shots.push({
    sniper: p.buff === 3,
    ultimate,
    owner: p.id,
    side: p.side,
    x: p.x,
    y: p.y,
    angle,
    life: c.bulletLife * c.hz,
  })
}
// Pick a safe landing before takeoff. Obstacles between the two points can be vaulted.
export function dash(m: Race, p: Pilot, angle: number) {
  if (
    m.phase !== 'live' ||
    m.countdown ||
    p.wait ||
    p.dash ||
    !Number.isFinite(angle)
  )
    return false
  for (let distance = c.dashDistance; distance >= 6; distance--) {
    const target = {
      x: p.x + Math.sin(angle) * distance,
      y: p.y + Math.cos(angle) * distance,
    }
    if (!free(m, target, pilotRadius)) continue
    p.jump = target
    p.dash = c.dashSeconds * c.hz
    return true
  }
  return false
}
export function begin(m: Race) {
  // Stable roster indices keep the original map and player identities after a leave.
  m.startCount = m.pilots.length
  m.pilots.forEach((p, i) => (p.slot = i))
  m.phase = 'live'
  m.countdown = c.hz * c.briefingSeconds
}
export function advance(
  m: Race,
  inputs: Map<string, Drive>,
  random: () => number,
) {
  if (m.phase !== 'live') return
  if (m.countdown) {
    m.countdown--
    return
  }
  m.tick++
  if (m.siege) drainTowers(m)
  m.idle = inputs.size ? 0 : m.idle + 1
  m.bonuses = m.bonuses.filter((b) => --b.life > 0)
  if (m.tick === 1 || m.tick % (c.hz * c.bonusInterval) === 0) {
    for (let i = 0; i < Math.ceil(m.pilots.length / 8); i++) bonus(m, random)
  }
  if (
    !m.siege &&
    (!m.sites ||
      (m.tick - 1) % (c.hz * (c.siteSeconds + c.constructionSeconds)) === 0)
  ) {
    m.nodes = []
    m.packs = []
    buildSites(m, random)
  }
  for (const p of m.pilots) {
    if (p.wait) {
      if (p.dash) p.dash--
      if (!m.siege) continue
      if (!--p.wait)
        Object.assign(p, spawn(m, p), {
          hp: c.hp,
          ammo: c.magazine,
          refill: 0,
          cool: 0,
          healing: 0,
          shield: c.hz * c.shield,
        })
      continue
    }
    if (p.duration && !--p.duration) {
      p.buff = -1
      p.armor = 0
    }
    const item = m.bonuses.findIndex((b) => dist(p, b) <= c.pickupRadius)
    if (item >= 0) {
      p.buff = m.bonuses.splice(item, 1)[0].kind
      p.duration = c.bonusSeconds * c.hz
      p.armor = p.buff === 1 ? c.bonusArmor : 0
    }
    if (p.revealed) p.revealed--
    if (p.shield) p.shield--
    if (p.cool) p.cool--
    const tempo = reloadTempo(m, p)
    if (p.ammo < c.magazine) {
      p.refill += 1 / (c.refill * c.hz * tempo)
      if (p.refill >= 1 - 1e-8) {
        p.ammo++
        p.refill = 0
      }
    }
    const d = inputs.get(p.id)
    if (p.jump) {
      const left = c.dashTicks - (c.dashSeconds * c.hz - p.dash!)
      p.x += (p.jump.x - p.x) / left
      p.y += (p.jump.y - p.y) / left
      if (left === 1) delete p.jump
    } else if (d) Object.assign(p, move(m, p, d.dx, d.dy, 1 / c.hz))
    if (p.dash) p.dash--
    if (d) {
      p.angle = d.angle
      if (d.fire) shoot(m, p, d.angle)
    }
    if (p.burst) {
      const burst = p.burst
      burst.elapsed++
      if (burst.elapsed % c.burstTicks === 0) {
        const last = burst.elapsed === 2 * c.burstTicks
        fireRound(m, p, burst.angle + (last ? 1 : -1) * c.burstSpread, true)
        if (last) delete p.burst
      }
    }
    if (!m.siege) {
      if (polluted(m, p) && m.tick % (c.hz * c.pollutionInterval) === 0)
        damage(m, p)
      if (p.wait) continue
      const station = stationAt(m, p)
      if (
        station &&
        m.tick >= station.ready &&
        (station.kind === 'wind'
          ? p.hp < c.survivalHp
          : p.solar < c.solarCapacity)
      ) {
        if (++p.healing >= c.hz * c.healSeconds) {
          if (station.kind === 'wind') p.hp++
          else p.solar++
          p.healing = 0
        }
      } else p.healing = 0
      continue
    }
    let space = c.capacity - p.load
    for (const b of m.packs) {
      if (space > 0 && dist(p, b) <= c.pickupRadius) {
        const n = Math.min(space, b.amount)
        b.amount -= n
        space -= n
      }
    }
    if (space > 0) {
      const index = m.nodes.findIndex(
        (n, i) =>
          (m.readyAt?.[i] ?? 0) <= m.tick && dist(n, p) <= c.pickupRadius,
      )
      if (index >= 0) {
        space--
        m.readyAt[index] =
          m.tick + c.hz * (m.batterySeconds || c.batteryWaves.at(-1)!.seconds)
      }
    }
    p.load = Math.max(0, c.capacity - space)
    if (p.load) {
      const relay = m.relays.find(
        (r) => r.side === p.side && dist(r, p) <= c.range,
      )
      if (relay) deposit(m, p, relay)
    }
  }
  m.packs = m.packs.filter((b) => b.amount > 0 && --b.life > 0)
  m.shots = m.shots.filter((s) => {
    const travel = (c.bulletSpeed * (s.sniper ? c.sniperSpeed : 1)) / c.hz
    s.x += Math.sin(s.angle) * travel
    s.y += Math.cos(s.angle) * travel
    if (!free(m, s, 1)) return false
    const hit = m.pilots.find(
      (p) =>
        p.id !== s.owner &&
        (!m.siege || p.side !== s.side) &&
        !p.wait &&
        !p.shield &&
        dist(p, s) < 6,
    )
    if (!hit) {
      if (m.siege && s.side !== undefined) {
        const core = m.cores[1 - s.side]
        if (dist(core, s) <= 12) {
          if (armed(m, s.side)) core.hp = Math.max(0, core.hp - 1)
          return false
        }
      }
      return --s.life > 0
    }
    hit.revealed = c.hz * c.revealSeconds
    if (hit.armor) {
      if (!--hit.armor) {
        hit.buff = -1
        hit.duration = 0
      }
    } else if (hit.solar) hit.solar--
    else damage(m, hit)
    if (!hit.hp) {
      const shooter = m.pilots.find((p) => p.id === s.owner)
      if (shooter) shooter.kills++
    }
    return false
  })
  if (
    m.siege
      ? m.cores.some((core) => !core.hp)
      : m.pilots.filter((p) => !p.wait).length <= 1
  )
    m.phase = 'done'
}
