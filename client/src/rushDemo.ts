import {
  advance,
  c,
  enter,
  race,
  shoot,
  type Drive,
} from '../../server/src/rush.ts'
import { t } from './i18n/index.ts'

// Staged camera cuts in a private arena. Pickups, deposits, healing and combat
// all run through the same simulation as a round. No room or inputs are shared.
export function showcase(siege: boolean) {
  let seed = 42
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const m = race(() => 0.5, siege)
  enter(m, 'lead', t('rush.demoPilot'), 0)
  enter(m, 'rival', t('rush.demoPilot'), 1)
  const [p, q] = m.pilots
  m.phase = 'live'
  m.tick = 1
  m.rocks = []
  m.bushes = siege ? [] : [{ x: 0, y: 52 }]
  p.shield = q.shield = 0
  Object.assign(q, { x: 94, y: -40 })
  const inputs = new Map<string, Drive>()
  let frame = 0
  const duration = 3.5
  const chapters = siege
    ? [
        t('rush.briefSiege'),
        '⚡ ' + t('rush.perk0') + ' · 2 × ' + t('rush.battery') + ' → +20%',
        '♥ ' +
          t('rush.repair') +
          ' · 2 × ' +
          t('rush.battery') +
          ' → +2 ' +
          t('rush.hp'),
        t('rush.perk2') +
          ' · 2 × ' +
          t('rush.battery') +
          ' → −20% ' +
          t('rush.reloadTime'),
        'Ultimate · 3/3 → 0/3 · ' + t('rush.dropDemo'),
        t('rush.missionSiege', { goal: t('rush.goalSiege') }) + ' 🔓',
      ]
    : [
        t('rush.buildDemo'),
        '✚ ' +
          t('rush.targetTurbine') +
          ' · +1 ' +
          t('rush.hp') +
          ' / ' +
          c.healSeconds +
          ' s',
        '◆ ' +
          t('rush.panel') +
          ' · +1 ' +
          t('rush.shield') +
          ' / ' +
          c.healSeconds +
          ' s',
        t('rush.briefPerks') + ' · ' + c.bonusSeconds + ' s',
        t('rush.bushDemo') + ' · Ultimate 3/3 → 0/3',
        t('rush.buildDemo'),
        t('rush.pollution', { arrow: '→' }) + ' · ' + t('rush.goalSolo'),
      ]
  const cut = c.hz * duration
  function step() {
    const scene = Math.floor(frame / cut),
      i = frame % cut
    let dx = 0,
      dy = 0,
      fire = false
    if (siege) {
      if (scene === 0) {
        if (!i) {
          Object.assign(p, { x: 0, y: 48 })
          m.nodes = [
            { x: 0, y: 23 },
            { x: 0, y: -16 },
          ]
          m.readyAt = [0, 0]
        }
        if (i < 44) dy = -1
      } else if (scene <= 3) {
        const r = m.relays[scene - 1]
        if (!i) Object.assign(p, { x: r.x + 54, y: r.y, load: 2 })
        if (p.x > r.x + 12) dx = -0.72
      } else if (scene === 4) {
        if (!i) {
          Object.assign(p, { x: -26, y: 0, angle: Math.PI / 2 })
          Object.assign(q, { x: 25, y: 0, load: 2, hp: c.ultimateDamage })
          m.readyAt = m.nodes.map(() => m.tick + cut)
        }
        if (i === 14) shoot(m, p, p.angle, true)
        if (i > 34 && p.x < 25) dx = 1
      } else {
        const core = m.cores[1]
        if (!i) {
          Object.assign(p, {
            x: core.x - 55,
            y: 0,
            ammo: c.magazine,
            refill: 0,
            angle: Math.PI / 2,
          })
          core.hp = 3
        }
        fire = i > 10
      }
    } else {
      if (!i && scene === 0) {
        Object.assign(p, { x: -65, y: 0, hp: c.survivalHp - 1 })
        m.sites = [
          {
            x: -23,
            y: 0,
            kind: 'wind',
            ready: 1 + c.hz * c.constructionSeconds,
          },
          {
            x: 23,
            y: 0,
            kind: 'solar',
            ready: 1 + c.hz * c.constructionSeconds,
          },
        ]
      }
      if (scene === 0 && p.x < -34) dx = 0.14
      if (scene === 2 && p.x < 14) dx = 1
      if (scene === 3) {
        if (!i) {
          Object.assign(p, { x: -48, y: -32 })
          m.bonuses = [0, 1, 2].map((kind) => ({
            kind,
            x: -20 + kind * 32,
            y: -32,
            life: cut + 1,
          }))
        }
        if (p.x < 45) dx = 0.76
      }
      if (scene === 4) {
        if (!i) {
          Object.assign(p, { x: -36, y: 52, angle: Math.PI / 2 })
          Object.assign(q, { x: 34, y: 52, hp: 4 })
        }
        if (p.x < 0) dx = 0.7
        if (i === 42) shoot(m, p, Math.PI / 2, true)
      }
      if (scene === 5 && !i) {
        // Jump to just before the real site rotation, then follow a new site.
        m.tick = (c.constructionSeconds + c.siteSeconds - 1) * c.hz
        Object.assign(p, { x: 0, y: 0 })
      }
      if (scene === 5 && i === c.hz + 1) {
        const site = m.sites[0]
        Object.assign(p, { x: site.x * 0.76, y: site.y * 0.76 })
      }
      if (scene === 6) {
        if (!i) {
          m.tick = Math.round((c.clearSeconds + 0.65 * c.closingSeconds) * c.hz)
          Object.assign(p, { x: 75, y: 0 })
          Object.assign(q, { x: -75, y: 0, hp: 3 })
        }
        if (p.x > 5) dx = -0.72
      }
    }
    if (siege || scene !== 3) m.bonuses = []
    inputs.set(p.id, {
      dx,
      dy,
      angle: dx || dy ? Math.atan2(dx, dy) : p.angle,
      fire,
    })
    advance(m, inputs, random)
    if (!siege && scene === 0) advance(m, inputs, random)
    frame++
  }
  function sample(elapsed: number) {
    const index = Math.floor(elapsed / duration)
    if (index >= chapters.length) return
    while (frame <= elapsed * c.hz) step()
    return {
      m,
      p,
      index,
      caption: chapters[index],
      count: chapters.length,
      progress: elapsed / (duration * chapters.length),
    }
  }
  return { sample }
}
