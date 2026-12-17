import {
  advance,
  begin,
  shoot,
  dash,
  hiddenFrom,
  safeRadius,
  armed,
  activated,
  roomFor,
  c,
  enter,
  perspectiveRace,
  readyCells,
  race,
  type Drive,
  type Pilot,
  type Race,
} from '../../server/src/rush.ts'
import { clear, dist, route, type Point } from '../../server/src/navigation.ts'
import config from './practice.json' with { type: 'json' }
import { t } from './i18n/index.ts'
export { config }

function nearest<T extends Point>(p: Point, points: T[]) {
  return points.reduce<T | undefined>(
    (best, q) => (!best || dist(q, p) < dist(best, p) ? q : best),
    undefined,
  )
}

function objective(m: Race, p: Pilot, index: number): Point {
  const open = m.siege && armed(m, p.side)
  // One support runner per squad of three. Others keep pressure on the HQ.
  const support = Math.floor(index / 2) % 3 === 2
  if (open && !support) return m.cores[1 - p.side]
  const available = readyCells(m)
  const nodes = available.length ? available : m.nodes
  if (!m.siege) {
    const center = { x: 0, y: 0 }
    const safe = (q: Point) =>
      Math.hypot(q.x, q.y) < safeRadius(m) - c.healRadius
    if (!safe(p)) return center
    const sites = m.sites.filter(safe)
    const heal = nearest(
      p,
      sites.filter((t) => t.kind === 'wind'),
    )
    if (p.hp < c.survivalHp && heal) return heal
    const panel = nearest(
      p,
      sites.filter((t) => t.kind === 'solar'),
    )
    if (p.solar < c.solarCapacity && panel) return panel
    return (
      nearest(
        p,
        m.pilots.filter((q) => q !== p && !q.hidden && !q.wait && safe(q)),
      ) ?? center
    )
  }
  const source = nodes[Math.floor(index / 2) % nodes.length]
  if (p.load >= config.delivery || (p.load > 0 && dist(p, source) > c.range)) {
    const options = m.relays.filter(
      (r) => r.side === p.side && roomFor(m, r) > 0,
    )
    const pending = options.filter((r) => !activated(r))
    if (!options.length) return m.cores[1 - p.side]
    if (!open && pending.length)
      return pending[Math.floor(index / 2) % pending.length]
    const repair = options.find((r) => r.kind === 1)
    if (repair && m.cores[p.side].hp < c.coreHp) return repair
    return (
      options.sort((a, b) => a.energy - b.energy).find((r) => r.kind !== 1) ??
      options[0]
    )
  }
  const pack = nearest(p, m.packs)
  if (pack && dist(p, pack) < Math.min(32, dist(p, source))) return pack
  return source
}

// The same filtered snapshot as a human player. No access to hidden targets.
function decide(
  m: Race,
  index: number,
  random: () => number,
): Drive & { targetId?: string } {
  const p = m.pilots[index],
    goal = objective(m, p, index)
  const core = m.siege ? m.cores[1 - p.side] : undefined
  const attack =
    goal === core &&
    dist(p, goal) < config.siegeRange &&
    clear(p, goal, m.rocks)
  const enemy = nearest(
    p,
    m.pilots.filter(
      (q) =>
        q !== p &&
        !q.hidden &&
        !q.wait &&
        !q.shield &&
        (!m.siege || q.side !== p.side) &&
        dist(p, q) < config.fireRange &&
        clear(p, q, m.rocks),
    ),
  )
  const target = attack ? goal : enemy
  const aim = target ?? goal
  const angle =
    Math.atan2(aim.x - p.x, aim.y - p.y) +
    (attack ? 0 : (random() * 2 - 1) * config.accuracy)
  const stop = attack || dist(p, goal) < 6
  // The navigation grid uses the original planet's coordinates.
  const scaled = (q: Point) => ({ x: q.x / m.scale, y: q.y / m.scale })
  const waypoint = stop
    ? undefined
    : route(
        scaled(p),
        scaled(goal),
        m.rocks.map((w) => ({ ...scaled(w), r: (w.r + 6) / m.scale })),
      )[0]
  const next = stop
    ? p
    : waypoint
      ? { x: waypoint.x * m.scale, y: waypoint.y * m.scale }
      : goal
  const length = Math.max(1, dist(p, next))
  // Stagger shots to give a pilot time to cross the contested center.
  return {
    dx: (next.x - p.x) / length,
    dy: (next.y - p.y) / length,
    angle,
    targetId: attack ? undefined : enemy?.id,
    fire: !!target && (attack || random() < 0.34),
  }
}

export function practice(
  siege: boolean,
  size: number,
  name: string,
  random = Math.random,
) {
  if (!config.sizes.includes(size))
    throw new RangeError('Invalid practice size')
  const game = race(random, siege)
  enter(game, 'local', name.trim() || t('rush.botMe'), 0)
  for (let i = 1; i < size; i++)
    enter(game, 'bot' + i, t('rush.botName', { n: i }), (i * 7) % 27)
  begin(game)
  const inputs = new Map<string, ReturnType<typeof decide>>()
  function step(human: Drive) {
    if (game.countdown) return advance(game, inputs, random)
    inputs.set('local', human)
    for (let i = 1; i < game.pilots.length; i++) {
      const p = game.pilots[i]
      if (p.wait) {
        inputs.delete(p.id)
        continue
      }
      const id = inputs.get(p.id)?.targetId
      const target = id && game.pilots.find((q) => q.id === id)
      if (target && (target.wait || hiddenFrom(game, p, target)))
        inputs.delete(p.id)
      if (!inputs.has(p.id) || (game.tick + i) % config.reactionTicks === 0)
        inputs.set(p.id, decide(perspectiveRace(game, p.id)!, i, random))
    }
    advance(game, inputs, random)
  }
  function view() {
    const snapshot = perspectiveRace(game, 'local')!
    // Keep the previous frame available for damage and pickup sounds.
    return { ...snapshot, pilots: snapshot.pilots.map((p) => ({ ...p })) }
  }
  return {
    step,
    view,
    dash: (angle: number) => dash(game, game.pilots[0], angle),
    ultimate: (angle: number) => shoot(game, game.pilots[0], angle, true),
  }
}
