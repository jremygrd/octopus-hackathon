import { test } from 'node:test'
import assert from 'node:assert/strict'
import { showcase } from '../src/rushDemo.ts'
import { armed, c } from '../../server/src/rush.ts'

test('Siege opens on the HQ, powers the towers and wins in ten seconds', () => {
  const film = showcase(true)
  assert.match(film.sample(0)!.caption, /QG adverse/)
  assert.equal(film.sample(3.95)!.p.load, 2)
  const { m, p } = film.sample(5.95)!
  assert.equal(m.relays[0].energy, 2)
  assert.equal(m.cores[p.side].hp, c.coreHp + 2)
  assert.ok(armed(m, p.side))
  assert.equal(film.sample(7.95)!.m.relays[2].energy, 2)
  assert.equal(film.sample(9.95)!.m.cores[1].hp, 0)
  assert.equal(film.sample(10), undefined)
})
test('Survival starts with the goal, shows both sites and interpolates movement', () => {
  const film = showcase(false)
  assert.match(film.sample(0)!.caption, /dernier en vie/i)
  const a = film.sample(2)!,
    b = film.sample(2.01)!
  assert.equal(a.m.sites.length, 2)
  assert.equal(a.p.hp, c.survivalHp - 1)
  assert.ok(b.p.x > a.p.x && b.p.x - a.p.x < 1)
  assert.equal(film.sample(3.95)!.p.hp, c.survivalHp)
  assert.equal(film.sample(5.95)!.p.solar, 1)
  assert.equal(film.sample(9.95)!.p.kills, 1)
  assert.equal(film.sample(10), undefined)
})
