import { test } from 'node:test'
import assert from 'node:assert/strict'
import { race, enter } from '../../server/src/rush.ts'
import { dist } from '../../server/src/navigation.ts'
import { preview } from '../src/rushPreview.ts'

test('lobby loops keep all eight pilots clear of rocks without starting a game', () => {
  for (const siege of [false, true]) {
    const m = race(() => 0.42, siege)
    for (let i = 0; i < 8; i++) enter(m, String(i), 'Preview', i)
    for (let frame = 0; frame < 240; frame++) {
      preview(m, frame / 20)
      for (const p of m.pilots) {
        assert.ok(m.rocks.every((r) => dist(r, p) > r.r + 5))
        if (p.load) assert.ok(m.siege && p.angle * p.home.x > 0)
      }
    }
    assert.equal(m.phase, 'ready')
    assert.equal(m.tick, 0)
    if (siege) assert.ok(m.pilots.some((p) => p.load))
    else {
      preview(m, 6)
      assert.ok(m.pilots.every((p) => Math.hypot(p.x, p.y) < 30))
    }
  }
})
