import { test } from 'node:test'
import assert from 'node:assert/strict'
import { perspective, visible } from './vision.ts'
import { generate } from './map.ts'
import { clear, dist, inside, route } from './navigation.ts'
import {
  initial,
  step,
  order,
  obstacles,
  stats,
  ticks,
  maxHp,
  type Match,
  type Entity,
  type Order,
} from './game.ts'
function game(seed = 102) {
  const m = initial('LOCAL', seed, generate(seed))
  m.phase = 'playing'
  return m
}
const run = (m: Match, n: number) => {
  for (let i = 0; i < n; i++) step(m)
}
const pick = (m: Match, kind: string, team = 0) =>
  m.entities.find((u) => u.kind === kind && u.team === team)!
function issue(m: Match, u: Entity, kind: string, extras: Partial<Order> = {}) {
  return order(m, u.team, {
    kind,
    ids: [u.id],
    target: 0,
    x: 0,
    y: 0,
    value: '',
    ...extras,
  })
}
test('Six filons accessibles, trois départs équitables, aucune route dans le plateau', () => {
  for (let i = 0; i < 80; i++) {
    const m = game(i)
    assert.equal('roads' in m.board, false)
    assert.equal(m.mines.length, 6)
    for (const p of m.board.nodes.slice(3))
      assert.ok(m.board.rocks.every((r) => dist(r, p) > r.r + 5))
    for (let j = 0; j < 3; j++) {
      assert.ok(
        Math.abs(dist(m.board.nodes[j], m.board.nodes[j + 3]) - 27) < 1e-6,
      )
      const u = pick(m, 'scout', j),
        target = pick(m, 'hq', (j + 1) % 3)
      assert.ok(dist(u, target) > 280)
      assert.ok(issue(m, u, 'attack', { target: target.id }))
      assert.equal(issue(m, u, 'move', { x: target.x, y: target.y }), '')
    }
    run(m, 38 * ticks)
    for (const h of m.entities.filter((u) => u.kind === 'hq'))
      assert.ok(h.hp < maxHp(h))
    for (const p of m.players) assert.ok(p.metal > 320)
  }
})
test('Le métal est retiré du filon avant d’être livré au QG', () => {
  const m = game(),
    p = m.players[0]
  m.mines[0] = 13
  const miner = m.entities.find((e) => e.team === 0 && e.mode === 'mine')!
  for (let i = 0; i < 60 && m.mines[0]; i++) step(m)
  assert.equal(p.metal, 320)
  assert.equal(m.mines[0], 0)
  assert.equal(
    m.entities.reduce((n, e) => n + (e.team === 0 ? e.cargo : 0), 0),
    13,
  )
  run(m, 5 * ticks)
  assert.equal(p.metal, 333)
  assert.equal(miner.mode, 'idle')
})
test('A* contourne les obstacles et atteint des coordonnées fractionnaires', () => {
  const start = { x: -35, y: 0 },
    goal = { x: 34.21, y: -0.74 },
    walls = [{ x: 0, y: 0, r: 14 }]
  const path = route(start, goal, walls)
  assert.ok(path.length > 1)
  let from = start
  for (const to of path) {
    assert.ok(clear(from, to, walls))
    from = to
  }
  assert.deepEqual(from, goal)
  assert.ok(inside({ x: 80, y: 90 }))
  assert.ok(!inside({ x: 160, y: 180 }))
})
test('Un contre-ordre remplace le trajet immédiatement, un groupe se déploie', () => {
  const m = game(),
    u = pick(m, 'scout'),
    w = pick(m, 'worker')
  assert.equal(issue(m, u, 'move', { x: -20, y: 10 }), '')
  run(m, 4)
  const p = { x: 1.75, y: 2.25 }
  assert.equal(issue(m, u, 'move', p), '')
  assert.deepEqual(u.dest, p)
  run(m, 24 * ticks)
  assert.ok(dist(u, p) < 0.01)
  assert.equal(issue(m, u, 'move', { ids: [u.id, w.id], x: 0, y: 0 }), '')
  run(m, 26 * ticks)
  assert.ok(dist(u, w) >= 5.9)
  assert.ok(dist(u, { x: 0, y: 0 }) < 4)
  assert.ok(dist(w, { x: 0, y: 0 }) < 4)
})
test('Validation du propriétaire, des coordonnées, des prérequis et du budget', () => {
  const m = game(),
    worker = pick(m, 'worker'),
    hq = pick(m, 'hq'),
    enemy = pick(m, 'worker', 1)
  const before = structuredClone(m)
  assert.ok(issue(m, worker, 'move', { ids: [enemy.id, worker.id] }))
  assert.ok(issue(m, worker, 'move', { x: NaN }))
  assert.ok(issue(m, worker, 'move', { x: 400 }))
  assert.ok(issue(m, worker, 'attack', { target: hq.id }))
  assert.ok(issue(m, worker, 'build', { value: 'tower' }))
  assert.ok(issue(m, hq, 'train', { value: 'tank' }))
  assert.ok(issue(m, worker, 'build', { value: 'factory', x: hq.x, y: hq.y }))
  assert.deepEqual(m, before)
})
test('Chantier payé une fois, interrompu et repris par un autre ouvrier', () => {
  const m = game(),
    w = pick(m, 'worker')
  assert.equal(issue(m, w, 'build', { value: 'plant' }), '')
  const site = pick(m, 'plant')
  assert.equal(m.players[0].metal, 240)
  for (let n = 0; n < 20 * ticks && !site.work; n++) step(m)
  assert.ok(site.work > 0)
  issue(m, w, 'stop')
  const progress = site.work
  run(m, 6 * ticks)
  assert.equal(site.work, progress)
  assert.equal(m.players[0].energy, 0)
  const other = m.entities.find((e) => e.team === 0 && e.mode === 'mine')!
  assert.equal(issue(m, other, 'resume', { target: site.id }), '')
  run(m, 22 * ticks)
  assert.equal(site.mode, 'idle')
  assert.equal(site.hp, stats.plant.hp)
  assert.ok(m.players[0].energy > 0)
})
test('Usine, file FIFO, points de ralliement et blindés propres à chaque faction', () => {
  for (let team = 0; team < 3; team++) {
    const m = game(),
      builder = pick(m, 'worker', team)
    issue(m, builder, 'build', { value: 'factory' })
    const f = pick(m, 'factory', team)
    assert.ok(issue(m, f, 'train', { value: 'scout' }))
    run(m, 32 * ticks)
    assert.equal(f.mode, 'idle')
    assert.ok(issue(m, f, 'train', { value: 'tank' }))
    m.players[team].energy = 35
    const goal = { x: 12, y: 0 }
    assert.equal(issue(m, f, 'rally', goal), '')
    assert.equal(issue(m, f, 'train', { value: 'tank' }), '')
    assert.equal(issue(m, f, 'train', { value: 'scout' }), '')
    assert.equal(m.players[team].energy, 0)
    run(m, 7 * ticks)
    assert.deepEqual(f.queue, ['scout'])
    const tank = pick(m, 'tank', team)
    assert.equal(tank.hp, [260, 180, 150][team])
    assert.deepEqual(tank.dest, goal)
    run(m, 5 * ticks)
    assert.equal(
      m.entities.filter((u) => u.kind === 'scout' && u.team === team).length,
      2,
    )
  }
})
test('Un ordre de déplacement ignore le combat, un assaut engage à portée', () => {
  const m = game(),
    u = pick(m, 'scout'),
    v = pick(m, 'scout', 1)
  Object.assign(u, { x: -5, y: 0 })
  Object.assign(v, { x: 4, y: 0 })
  issue(m, u, 'move', { x: 10 })
  step(m)
  assert.equal(v.hp, maxHp(v))
  issue(m, u, 'advance', { x: 10 })
  step(m)
  assert.equal(v.hp, maxHp(v) - 7)
  assert.equal(u.shot, v.id)
})
test('Un bâtiment nouvellement posé bloque un trajet déjà engagé', () => {
  const m = game(),
    u = pick(m, 'scout'),
    w = pick(m, 'worker')
  m.board.rocks = []
  Object.assign(u, { x: -24, y: 0 })
  issue(m, u, 'move', { x: 24 })
  step(m)
  assert.equal(issue(m, w, 'build', { value: 'factory' }), '')
  const walls = obstacles(m)
  for (let i = 0; i < 50; i++) {
    const prev = { x: u.x, y: u.y }
    step(m)
    assert.ok(clear(prev, u, walls))
  }
  assert.ok(dist(u, { x: 24, y: 0 }) < 0.1)
})
test('Perdre son QG retire la faction, le dernier survivant gagne', () => {
  const m = game(),
    u = pick(m, 'scout')
  for (let j = 1; j <= 2; j++) {
    const h = pick(m, 'hq', j)
    h.hp = 1
    Object.assign(u, { x: h.x - 21, y: h.y })
    assert.equal(issue(m, u, 'attack', { target: h.id }), '')
    for (let t = 0; t < 100 && h.hp > 0; t++) step(m)
    assert.equal(
      m.entities.some((e) => e.team === j),
      false,
    )
    assert.equal(m.phase, j === 1 ? 'playing' : 'done')
  }
  assert.equal(m.winner, 0)
  assert.ok(issue(m, u, 'move'))
})
test('Les IA construisent, produisent et terminent une partie sans objectif central', () => {
  const m = game(101)
  m.players.forEach((p) => (p.owner = 'bot'))
  run(m, 35 * ticks)
  assert.ok(m.entities.some((e) => e.kind === 'tank'))
  run(m, 250 * ticks)
  assert.equal(m.phase, 'done')
  assert.ok(m.winner >= 0)
})
test('Le brouillard suit chaque joueur et masque les contacts perdus', () => {
  const m = game()
  for (let i = 0; i < 3; i++) {
    const view = perspective(m, i)
    assert.equal(view.entities.length, 5)
    assert.ok(view.entities.every((u) => u.team === i))
    assert.equal(view.mines.filter(Boolean).length, 1)
  }
  const scout = pick(m, 'scout'),
    enemy = pick(m, 'scout', 1)
  Object.assign(scout, { x: 10, y: 0 })
  Object.assign(enemy, { x: 45, y: 0, path: [{ x: 1, y: 2 }] })
  const contact = perspective(m, 0).entities.find((u) => u.id === enemy.id)!
  assert.ok(contact)
  assert.deepEqual(contact.path, [])
  assert.equal(issue(m, scout, 'attack', { target: enemy.id }), '')
  enemy.x = 92
  assert.ok(!visible(m.entities, 0, enemy))
  step(m)
  assert.equal(scout.mode, 'move')
  assert.deepEqual(scout.dest, { x: 45, y: 0 })
  assert.ok(!perspective(m, 0).entities.some((u) => u.id === enemy.id))
})
