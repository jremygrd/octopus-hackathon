import { enter, race, type Race } from './rush.ts'

// Only encode a viewer-filtered race. Each snapshot stands alone on reconnect.
// Positions are in centimetres, angles in milliradians. Simulation stays full precision.
const cm = (n: number) => Math.round(n * 100)
const rad = (n: number) => Math.round(n * 1000)
function compact(m: Race, viewer: string) {
  const slots = new Map(m.pilots.map((p) => [p.id, p.slot!]))
  const frame = {
    v: 1,
    count: m.startCount!,
    seed: m.seed,
    siege: m.siege,
    tick: m.tick,
    countdown: m.countdown,
    self: slots.get(viewer)!,
    pilots: m.pilots.map(
      (p) =>
        [
          p.slot!,
          p.name,
          cm(p.x),
          cm(p.y),
          rad(p.angle),
          p.hp,
          p.load,
          p.kills,
          p.wait,
          p.buff,
          p.duration,
          p.armor,
          p.solar,
          p.healing,
          p.shield,
          p.revealed,
          p.cool,
          p.ammo,
          Math.round(p.refill * 1000),
          Number(!!p.hidden),
          p.dash ?? 0,
        ] as const,
    ),
    shots: m.shots.map(
      (s) =>
        [
          slots.get(s.owner) ?? -1,
          cm(s.x),
          cm(s.y),
          rad(s.angle),
          s.life,
          s.side,
          Number(!!s.ultimate),
          Number(!!s.sniper),
        ] as const,
    ),
    cores: m.cores.map((c) => c.hp),
    relays: m.relays.map((r) => [r.energy, r.delivered, r.drain] as const),
    readyAt: m.readyAt,
    sites: m.sites,
    bonuses: m.bonuses,
    packs: m.packs,
  }
  return frame
}

export function encodeFrame(m: Race, viewer: string) {
  // Old matches, waiting rooms and final rankings retain their full shape.
  return JSON.stringify(
    m.startCount && m.phase === 'live' ? compact(m, viewer) : m,
  )
}

export function frameDecoder() {
  let map: Race | undefined
  return (state: string, owner: string): Race => {
    const f = JSON.parse(state) as Race | ReturnType<typeof compact>
    if (!('v' in f)) return f
    if (
      !map ||
      map.seed !== f.seed ||
      map.siege !== f.siege ||
      map.pilots.length !== f.count
    ) {
      const arena = race(() => 0, f.siege)
      arena.seed = f.seed
      for (let i = 0; i < f.count; i++) enter(arena, String(i), 'Pilot', 0)
      map = arena
    }
    const base = map
    const id = (slot: number) => (slot === f.self ? owner : String(slot))
    return {
      ...base,
      phase: 'live',
      tick: f.tick,
      countdown: f.countdown,
      startCount: f.count,
      pilots: f.pilots.map(
        ([
          slot,
          name,
          x,
          y,
          angle,
          hp,
          load,
          kills,
          wait,
          buff,
          duration,
          armor,
          solar,
          healing,
          shield,
          revealed,
          cool,
          ammo,
          refill,
          hidden,
          dash,
        ]) => ({
          ...base.pilots[slot],
          id: id(slot),
          slot,
          name,
          x: x / 100,
          y: y / 100,
          angle: angle / 1000,
          hp,
          load,
          kills,
          wait,
          buff,
          duration,
          armor,
          solar,
          healing,
          shield,
          revealed,
          cool,
          ammo,
          refill: refill / 1000,
          hidden: !!hidden,
          dash,
        }),
      ),
      shots: f.shots.map(
        ([slot, x, y, angle, life, side, ultimate, sniper]) => ({
          owner: id(slot),
          x: x / 100,
          y: y / 100,
          angle: angle / 1000,
          life,
          side,
          ultimate: !!ultimate,
          sniper: !!sniper,
        }),
      ),
      cores: f.cores.map((hp, i) => ({ ...base.cores[i], hp })),
      relays: f.relays.map(([energy, delivered, drain], i) => ({
        ...base.relays[i],
        energy,
        delivered,
        drain,
      })),
      readyAt: f.readyAt,
      sites: f.sites,
      bonuses: f.bonuses,
      packs: f.packs,
    }
  }
}
