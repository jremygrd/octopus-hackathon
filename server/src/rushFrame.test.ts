import { test } from 'node:test'
import assert from 'node:assert/strict'
import { begin, enter, perspectiveRace, race, shoot } from './rush.ts'
import { encodeFrame, frameDecoder } from './rushFrame.ts'
import { dist } from './navigation.ts'

for (const siege of [true, false])
  test(
    'compact ' +
      (siege ? 'Siege' : 'Survival') +
      ' frames restore the map after a leave and a reconnect',
    () => {
      const m = race(() => 0.12345, siege)
      for (let i = 0; i < 30; i++)
        enter(m, String(i).padStart(64, 'a'), 'Player ' + i, 0)
      const viewer = m.pilots[17]
      const decode = frameDecoder()
      assert.deepEqual(decode(encodeFrame(m, viewer.id), viewer.id), m)
      begin(m)
      m.countdown = 0
      m.pilots.splice(2, 1)
      Object.assign(viewer, {
        x: 41.2345,
        y: -1.2356,
        angle: 0.123456,
        load: 2,
      })
      shoot(m, viewer, viewer.angle, true)
      const visible = perspectiveRace(m, viewer.id)!
      const wire = encodeFrame(visible, viewer.id)
      assert.ok(wire.length < JSON.stringify(visible).length / 4)
      assert.ok(!wire.includes(viewer.id))
      const frame = decode(wire, viewer.id)
      assert.deepEqual(frame.rocks, m.rocks)
      assert.deepEqual(frame.bushes, m.bushes)
      assert.deepEqual(frame.relays, m.relays)
      assert.deepEqual(frame.nodes, m.nodes)
      assert.deepEqual(frame.cores, m.cores)
      assert.equal(frame.shots[0].owner, viewer.id)
      assert.ok(frame.shots[0].ultimate)
      assert.equal(frame.pilots.length, 29)
      for (const [i, p] of frame.pilots.entries()) {
        const q = visible.pilots[i]
        assert.equal(p.side, q.side)
        assert.equal(p.name, q.name)
        assert.deepEqual(p.home, q.home)
        assert.equal(p.load, q.load)
        assert.equal(p.ammo, q.ammo)
        assert.ok(dist(p, q) < 0.008)
        assert.ok(Math.abs(p.angle - q.angle) < 0.001)
      }
      assert.equal(decode(wire, viewer.id).rocks, frame.rocks)
    },
  )
test('compact views never restore concealed enemy coordinates', () => {
  const m = race(() => 0.25)
  enter(m, 'alice', 'Alice', 0)
  enter(m, 'bob', 'Bob', 1)
  begin(m)
  Object.assign(m.pilots[1], m.bushes[1])
  const wire = encodeFrame(perspectiveRace(m, 'alice')!, 'alice')
  const enemy = frameDecoder()(wire, 'alice').pilots[1]
  assert.ok(enemy.hidden)
  assert.ok(dist(enemy, enemy.home) < 0.008)
  assert.ok(dist(enemy, m.pilots[1]) > 10)
})
