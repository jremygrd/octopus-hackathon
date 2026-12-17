import { test } from 'node:test'
import assert from 'node:assert/strict'
import { showcase } from '../src/rushDemo.ts'
import { armed, c } from '../../server/src/rush.ts'

test('Siege film collects cells, activates the right towers and breaks the enemy HQ', () => {
  const film = showcase(true)
  const { m, p } = film.sample(3.4)!
  assert.equal(p.load, 2)
  film.sample(6.9)
  assert.equal(m.relays[0].energy, 2)
  assert.equal(armed(m, p.side), false)
  film.sample(10.4)
  assert.equal(m.cores[p.side].hp, c.coreHp + 2)
  assert.equal(armed(m, p.side), true)
  film.sample(13.9)
  assert.equal(m.relays[2].energy, 2)
  film.sample(17.4)
  assert.equal(p.load, 2)
  assert.equal(p.kills, 1)
  film.sample(20.9)
  assert.equal(m.cores[1].hp, 0)
  assert.equal(film.sample(21), undefined)
})
test('Survival film shows construction, healing, solar shields and site rotation', () => {
  const film = showcase(false)
  const { m, p } = film.sample(1)!
  assert.ok(m.sites[0].ready > m.tick)
  film.sample(3.5)
  assert.equal(p.hp, c.survivalHp - 1)
  film.sample(6.9)
  assert.equal(p.hp, c.survivalHp)
  film.sample(10.4)
  assert.equal(p.solar, 1)
  const original = m.sites
  film.sample(20)
  assert.notEqual(m.sites, original)
  assert.ok(m.sites[0].ready > m.tick)
  film.sample(24.4)
  assert.equal(m.phase, 'done')
  assert.ok(!p.wait)
})
