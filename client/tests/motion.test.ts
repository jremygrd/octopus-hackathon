import { test } from 'node:test'
import assert from 'node:assert/strict'
import { motion } from '../src/motion.ts'
import { ticks } from '../../server/src/game.ts'

const dt = 1000 / ticks
const a = { x: 0, y: 1 },
  b = { x: 4, y: 1 },
  c = { x: 8, y: 1 }

test('Un grand écart de position est corrigé immédiatement sans extrapolation', () => {
  const m = motion(a)
  const target = { x: 24, y: 1 }
  m.receive(a, target, { x: 0, z: 1 }, dt)
  assert.deepEqual(m.sample(target, c, dt), target)
  assert.deepEqual(m.sample(target, c, dt * 3), target)
})

test('Le déplacement dépend du temps et reste continu après un message précoce', () => {
  const m = motion(a)
  m.receive(a, b, { x: 0, z: 1 }, 0)
  assert.deepEqual(m.sample(b, c, dt / 2), { x: 2, y: 1 })
  assert.deepEqual(m.sample(b, c, dt * 0.75), { x: 3, y: 1 })
  m.receive(b, c, { x: 3, z: 1 }, dt * 0.75)
  assert.deepEqual(m.sample(c, undefined, dt * 0.75), { x: 3, y: 1 })
  assert.deepEqual(m.sample(c, undefined, dt * 1.75), c)
})

test('Un retard ne permet jamais de dépasser un virage ou de deviner la route ennemie', () => {
  const m = motion(a)
  m.receive(a, b, { x: 0, z: 1 }, 0)
  assert.deepEqual(m.sample(b, undefined, dt * 2), b)
  assert.deepEqual(m.sample(b, c, dt * 1.25), { x: 5, y: 1 })
  assert.deepEqual(m.sample(b, c, dt * 10), { x: 6, y: 1 })
  const turn = { x: 4, y: 2 }
  assert.deepEqual(m.sample(b, turn, dt * 2), turn)
  m.receive(b, b, { x: 5, z: 1 }, dt * 2)
  assert.deepEqual(m.sample(b, undefined, dt * 3), b)
})

test('Le déplacement reste uniforme à 30, 60 ou 120 images par seconde', () => {
  for (const fps of [30, 60, 120]) {
    const m = motion(a)
    m.receive(a, b, { x: 0, z: 1 }, 0)
    const frames = fps / ticks
    let x = 0
    for (let i = 1; i <= frames; i++) {
      const p = m.sample(b, c, (i * 1000) / fps)
      assert.ok(Math.abs(p.x - x - 4 / frames) < 1e-8)
      x = p.x
    }
    assert.equal(x, b.x)
  }
})
