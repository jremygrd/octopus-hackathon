import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ranking } from '../src/ranking.ts'

test('Le classement départage les victoires au taux exact et conserve les ex æquo', () => {
  const pilot = (id: number, wins: number, played: number) => ({
    id,
    name: 'Pilote',
    wins,
    played,
    mine: id === 4,
  })
  const scores = ranking([
    pilot(2, 1, 2),
    pilot(3, 0, 1),
    pilot(4, 1, 2),
    pilot(5, 1, 1),
    pilot(1, 2, 10),
    pilot(6, 0, 5),
  ])
  assert.deepEqual(
    scores.map(({ id, rank }) => [id, rank]),
    [
      [1, 1],
      [5, 2],
      [2, 3],
      [4, 3],
      [3, 5],
      [6, 5],
    ],
  )
  assert.equal(scores.find((s) => s.mine)?.rank, 3)
  assert.deepEqual(ranking([]), [])
})
