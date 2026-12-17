import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, enter, race, c, ranking } from './rush.ts'
import { dist, inside } from './navigation.ts'
function setup() {
  let seed = 42
  const m = race(
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  )
  enter(m, 'a', 'Alice', 0)
  enter(m, 'b', 'Bob', 1)
  m.phase = 'live'
  return m
}
function run(m: ReturnType<typeof setup>, count: number) {
  for (let i = 0; i < count; i++) advance(m, new Map(), Math.random)
}
test('30 distinct safe bases, idempotent reconnect and capacity', () => {
  const m = setup()
  for (let i = 2; i < 30; i++) enter(m, String(i), 'Player', i % 3)
  enter(m, 'a', 'Alice', 0)
  assert.throws(() => enter(m, '31', 'Full', 1))
  for (const p of m.pilots) {
    assert.ok(inside(p.home, 15))
    assert.ok(m.nodes.every((n) => dist(n, p.home) > c.range * 2))
    assert.ok(
      m.pilots.every((q) => q === p || dist(p.home, q.home) > c.range * 2),
    )
  }
})
test('charge, deposit, steal and bank the stolen charge', () => {
  const m = setup(),
    [a, b] = m.pilots
  Object.assign(a, m.nodes[0])
  run(m, 100)
  assert.equal(a.load, 100)
  Object.assign(a, a.home)
  run(m, 40)
  assert.equal(a.bank, 100)
  Object.assign(b, a.home)
  run(m, 20)
  assert.equal(b.load, 15)
  assert.equal(a.bank, 85)
  Object.assign(b, b.home)
  run(m, 10)
  assert.equal(b.bank, 15)
})
test('KO drops carried charge, pickup respects capacity and victim respawns', () => {
  const m = setup(),
    [a, b] = m.pilots
  a.shield = b.shield = 0
  b.hp = 1
  b.load = 55
  b.bank = 32
  a.load = 80
  a.x = 190
  Object.assign(b, { x: a.x - 10, y: a.y })
  advance(
    m,
    new Map([['a', { dx: 0, dy: 0, angle: -Math.PI / 2, fire: true }]]),
    Math.random,
  )
  assert.equal(b.hp, 0)
  assert.equal(b.bank, 32)
  assert.equal(m.packs[0].amount, 55)
  Object.assign(a, { x: b.x - 7, y: b.y })
  run(m, 1)
  assert.equal(a.load, 100)
  assert.equal(m.packs[0].amount, 32.5)
  run(m, c.respawn * c.hz)
  assert.equal(b.hp, c.hp)
  assert.equal(dist(b.home, b), 0)
  assert.equal(b.load, 0)
})
test('target and time limit both freeze scores', () => {
  const m = setup(),
    [a] = m.pilots
  a.bank = 499
  a.load = 10
  run(m, 5)
  assert.equal(m.phase, 'done')
  assert.equal(a.bank, 500)
  const n = setup()
  n.tick = c.seconds * c.hz - 1
  n.pilots[1].bank = 1
  run(n, 1)
  assert.equal(n.phase, 'done')
  assert.equal(ranking(n)[0].id, 'b')
})
