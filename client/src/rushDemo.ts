import {
  advance,
  c,
  enter,
  race,
  shoot,
  type Drive,
} from '../../server/src/rush.ts'
import { t } from './i18n/index.ts'

// Five two-second shots. Accelerate the simulation, then interpolate the lead
// between fixed steps so 60/120 Hz displays never have to repeat a pose.
export function showcase(siege: boolean) {
  const m = race(() => 0.5, siege)
  enter(m, 'lead', t('rush.demoPilot'), 0)
  enter(m, 'rival', t('rush.demoPilot'), 1)
  const [p, q] = m.pilots
  m.phase = 'live'
  m.tick = 1
  m.rocks = []
  m.bushes = siege ? [] : [{ x: 0, y: 52 }]
  p.shield = q.shield = 0
  const inputs = new Map<string, Drive>()
  const chapters = siege
    ? [
        t('rush.goalSiege'),
        t('rush.briefSiege'),
        '⚡ ' +
          t('rush.perk0') +
          ' +20%  ·  ♥ ' +
          t('rush.repair') +
          ' +2 ' +
          t('rush.hp'),
        t('rush.perk2') + ' · −20% ' + t('rush.reloadTime'),
        '🔓 ' + t('rush.targetCore') + ' · Ultimate 3/3',
      ]
    : [
        t('rush.goalSolo') + ' · ' + t('rush.pollution', { arrow: '→' }),
        '✚ ' + t('rush.windDemo'),
        '◆ ' + t('rush.sunDemo'),
        t('rush.briefPerks') + ' · ' + c.bonusSeconds + ' s',
        t('rush.bushDemo') + ' · Ultimate 3/3',
      ]
  const rate = c.hz * 2,
    cut = rate * 2
  let frame = 0,
    previous = { x: 0, y: 0 }
  function step() {
    const scene = Math.floor(frame / cut),
      i = frame % cut
    let dx = 0,
      dy = 0,
      fire = false
    const core = m.cores[1]
    if (siege) {
      if (scene === 0) {
        if (!i) {
          Object.assign(p, { x: core.x - 48, y: 0, angle: Math.PI / 2 })
          Object.assign(q, { x: core.x - 5, y: 23, angle: -Math.PI / 2 })
        }
        if (i < 30) dx = 0.4
        fire = i === 12 || i === 34
      } else if (scene === 1) {
        if (!i) {
          Object.assign(p, { x: 0, y: 44 })
          m.nodes = [
            { x: 0, y: 22 },
            { x: 0, y: -16 },
          ]
          m.readyAt = [0, 0]
        }
        if (i < 58) dy = -0.8
      } else if (scene === 2) {
        const r = m.relays[0]
        if (!i) Object.assign(p, { x: r.x + 45, y: r.y })
        if (p.x > r.x + 9) dx = -1
        else if (i > 32 && p.y < -6) {
          if (i === 44) p.load = 2
          dy = 0.8
        }
      } else if (scene === 3) {
        const r = m.relays[2]
        if (i === 20) p.load = 2
        if (p.y < r.y - 6) dy = 0.65
      } else {
        if (!i) {
          Object.assign(p, { x: core.x - 53, y: 0, angle: Math.PI / 2 })
          core.hp = c.ultimateDamage
        }
        if (i < 35) dx = 0.4
        if (i === 25) shoot(m, p, p.angle, true)
      }
    } else {
      if (scene === 0) {
        if (!i) {
          m.tick = Math.round((c.clearSeconds + 0.64 * c.closingSeconds) * c.hz)
          Object.assign(p, { x: 72, y: 0 })
          Object.assign(q, { x: -25, y: 10, angle: Math.PI / 2 })
        }
        if (p.x > 8) dx = -0.7
      } else if (scene <= 2) {
        if (scene === 1 && !i) {
          m.tick = 3
          Object.assign(p, { x: -52, y: 0, hp: c.survivalHp - 1 })
          Object.assign(q, { x: 92, y: -52 })
          m.sites = [
            { x: -22, y: 0, kind: 'wind', ready: 1 },
            { x: 22, y: 0, kind: 'solar', ready: 1 },
          ]
        }
        if (p.x < (scene === 1 ? -31 : 13)) dx = 0.94
      } else if (scene === 3) {
        if (!i) {
          Object.assign(p, { x: -49, y: -32 })
          m.bonuses = [0, 1, 2].map((kind) => ({
            kind,
            x: -20 + kind * 32,
            y: -32,
            life: cut + 1,
          }))
        }
        if (p.x < 46) dx = 0.7
      } else {
        if (!i) {
          Object.assign(p, { x: -36, y: 52, angle: Math.PI / 2 })
          Object.assign(q, { x: 33, y: 52, hp: c.ultimateDamage })
        }
        if (p.x < 9) dx = 0.55
        if (i === 37) shoot(m, p, Math.PI / 2, true)
      }
    }
    previous = { x: p.x, y: p.y }
    inputs.set(p.id, {
      dx,
      dy,
      angle: dx || dy ? Math.atan2(dx, dy) : p.angle,
      fire,
    })
    advance(m, inputs, () => 0.5)
    if (siege || scene !== 3) m.bonuses = []
    frame++
  }
  function sample(elapsed: number) {
    const time = elapsed * rate,
      index = Math.floor(time / cut)
    if (index >= chapters.length) return
    while (frame <= time) step()
    const f = time % 1
    const lead = {
      ...p,
      x: previous.x + (p.x - previous.x) * f,
      y: previous.y + (p.y - previous.y) * f,
    }
    return {
      m: { ...m, pilots: [lead, q] },
      p: lead,
      index,
      caption: chapters[index],
      count: chapters.length,
      progress: time / (cut * chapters.length),
    }
  }
  return { sample }
}
