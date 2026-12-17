import { test } from 'node:test'
import assert from 'node:assert/strict'
import { practice, config } from '../src/practice.ts'
import { c, armed } from '../../server/src/rush.ts'

const idle = { dx: 0, dy: 0, angle: 0, fire: false }
function start(siege: boolean, size: number) {
  let seed = 42
  return practice(
    siege,
    size,
    'Test',
    () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
  )
}
test('solo practice fills every format and splits Siege teams evenly', () => {
  for (const size of config.sizes)
    for (const siege of [true, false]) {
      const game = start(siege, size)
      game.step(idle)
      const m = game.view()
      assert.equal(m.pilots.length, size)
      assert.equal(m.pilots[0].id, 'local')
      if (siege)
        assert.equal(m.pilots.filter((p) => p.side === 0).length, size / 2)
    }
})
test('survival ends with at most one tank alive', () => {
  const game = start(false, 6)
  for (
    let i = 0;
    i <
    (c.clearSeconds +
      c.closingSeconds +
      c.briefingSeconds +
      c.survivalHp +
      c.solarCapacity +
      1) *
      c.hz;
    i++
  )
    game.step(idle)
  assert.equal(game.view().phase, 'done')
  assert.ok(game.view().pilots.filter((p) => !p.wait).length <= 1)
})
test('Siege bots power relays and destroy a shielded base without human help', () => {
  const game = start(true, 6)
  for (let i = 0; i < 180 * c.hz; i++) game.step(idle)
  const m = game.view()
  assert.equal(m.phase, 'done')
  const loser = m.cores.findIndex((core) => core.hp === 0)
  assert.ok(loser >= 0)
  assert.ok(armed(m, 1 - loser))
  assert.ok(m.relays.some((r) => r.side === 0 && r.delivered > 0))
})
test('practice is limited to five per side even on direct entry', () => {
  assert.equal(Math.max(...config.sizes), 10)
  assert.throws(() => start(true, 12), RangeError)
})
