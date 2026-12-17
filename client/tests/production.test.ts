import { test } from 'node:test'
import assert from 'node:assert/strict'
import { schedule, incomeMeter } from '../src/production.ts'
import { costTime, ticks } from '../../server/src/game.ts'

test('Le suivi cumule le temps des unités après la production en cours', () => {
  const state = schedule({
    queue: ['scout', 'tank', 'scout'],
    work: 2 * ticks,
  })!
  assert.equal(state.progress, 0.5)
  assert.deepEqual(
    state.jobs.map((j) => j.seconds),
    [2, 9, 13],
  )
  assert.equal(state.total, 13)
  assert.equal(
    schedule({ queue: ['worker'], work: costTime('worker') - 1 })!.total,
    1,
  )
  assert.equal(schedule({ queue: [], work: 0 }), undefined)
})
test('Une sortie bloquée suspend les estimations de toute la file', () => {
  const state = schedule({ queue: ['tank', 'scout'], work: costTime('tank') })!
  assert.equal(state.progress, 1)
  assert.equal(state.blocked, true)
  assert.equal(state.total, null)
  assert.ok(state.jobs.every((j) => j.seconds === null))
})

test('La cadence dépend de la tête de file et tombe à zéro si la sortie est bloquée', () => {
  const queue = ['scout', 'tank']
  assert.equal(schedule({ queue, work: 5 })!.perMinute, 15)
  queue.shift()
  assert.equal(schedule({ queue, work: 0 })!.perMinute, 60 / 7)
  assert.equal(schedule({ queue, work: costTime('tank') })!.perMinute, 0)
})
test('Le débit compte les livraisons des dix dernières secondes, jamais les achats', () => {
  const record = incomeMeter()
  record(0, 0, 0)
  assert.equal(record(4 * ticks, 40, 0).metal, 10)
  assert.equal(record(4 * ticks, 0, 0).metal, 10)
  const state = record(10 * ticks, 20, 6)
  assert.equal(state.metal, 6)
  assert.equal(state.energy, 6)
  assert.equal(record(14 * ticks, 0, 12).metal, 2)
  assert.equal(record(18 * ticks, 0, 0, true).metal, 0)
})
