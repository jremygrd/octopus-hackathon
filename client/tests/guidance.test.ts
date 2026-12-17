import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  initial,
  order,
  step,
  ticks,
  stats,
  type Entity,
} from '../../server/src/game.ts'
import { generate } from '../../server/src/map.ts'
import { perspective } from '../../server/src/vision.ts'
import { objective, shortage, shortcuts } from '../src/guidance.ts'
import { buildersFor, intent, radarHit } from '../src/commands.ts'
import { trainingMatch, lessonStep } from '../src/tutorial.ts'

test('Les ordres et raccourcis restent associés aux mêmes actions', () => {
  assert.deepEqual(shortcuts, {
    factory: '1',
    plant: '2',
    tower: '3',
    scout: '4',
    tank: '5',
    worker: 'R',
    patrol: 'P',
    stop: 'S',
  })
  const m = initial('LOCAL', 101, generate(101))
  const worker = m.entities.find((e) => e.kind === 'worker')!
  const scout = m.entities.find((e) => e.kind === 'scout')!
  const hq = m.entities[0]
  assert.equal(intent([worker], { mine: 0 }, false)?.kind, 'mine')
  assert.equal(intent([scout], { mine: 0 }, false)?.kind, 'move')
  assert.equal(intent([scout], { mine: -1 }, true)?.kind, 'advance')
  assert.equal(intent([hq], { mine: -1 }, false)?.kind, 'rally')
  assert.equal(
    intent([worker], { mine: -1, unit: { ...hq, mode: 'site' } }, false)?.kind,
    'resume',
  )
})

test('Un clic sur le repère du QG sous la brume lance un assaut, puis une attaque ciblée en vue', () => {
  const m = initial('LOCAL', 101, generate(101))
  const hq = m.entities.find((e) => e.kind === 'hq' && e.team === 0)!
  const scout = m.entities.find((e) => e.team === 2 && e.kind === 'scout')!
  const hit = () =>
    radarHit({ ...perspective(m, 2), board: m.board }, 2, hq, 17)
  assert.equal(hit().unit, undefined)
  assert.equal(intent([scout], hit(), false)?.kind, 'advance')
  scout.x = hq.x + 42
  scout.y = hq.y
  assert.deepEqual(intent([scout], hit(), false), {
    kind: 'attack',
    target: hq.id,
    label: 'Attaquer',
  })
})

test('Treize éclaireurs Octopus en assaut détruisent le QG PDF, même avec un second ordre sur la mini-carte', () => {
  for (const seed of [101, 102, 547, 1924]) {
    const m = initial('LOCAL', seed, generate(seed))
    m.phase = 'playing'
    const hq = m.entities.find((e) => e.team === 0 && e.kind === 'hq')!
    m.entities = m.entities.filter((e) => e.team !== 1)
    const scout = m.entities.find((e) => e.team === 2 && e.kind === 'scout')!
    const army = [scout]
    for (let i = 0; i < 12; i++) {
      const u = {
        ...structuredClone(scout),
        id: m.nextId++,
        x: -158 + (i % 4) * 6,
        y: 115 + Math.floor(i / 4) * 6,
      }
      army.push(u)
      m.entities.push(u)
    }
    const go = () => {
      const hit = radarHit({ ...perspective(m, 2), board: m.board }, 2, hq, 18)
      const cmd = intent(army, hit, false)!
      assert.equal(
        order(m, 2, {
          ids: army.map((e) => e.id),
          kind: cmd.kind,
          value: '',
          x: hq.x,
          y: hq.y,
          target: cmd.target ?? 0,
        }),
        '',
      )
    }
    go()
    let fired = 0
    for (let i = 0; i < 80 * ticks && m.phase === 'playing'; i++) {
      if (i === 5 * ticks) go()
      step(m)
      fired += army.filter((e) => e.shot === hq.id).length
    }
    assert.ok(fired > 0)
    assert.ok(hq.hp <= 0)
    assert.equal(m.winner, 2)
    assert.equal(m.phase, 'done')
  }
})

test('Le manque de Vent et les objectifs changent avec les réserves et les effectifs', () => {
  const m = initial('LOCAL', 101, generate(101))
  const own = m.entities.filter((e) => e.team === 2)
  const p = m.players[2]
  const goal = () => objective(m, 2, own, undefined, '', {})[0]
  assert.match(goal(), /usine/)
  const hq = own[0]
  own.push({ ...hq, kind: 'factory' })
  assert.match(goal(), /Éolienne/)
  assert.match(shortage('tank', p, 2, own), /35 Vent.*Éolienne/)
  p.metal = 74
  p.energy = 20
  assert.match(shortage('tank', p, 2, own), /16 métal et 15 Vent/)
  const scout = own.find((e) => e.kind === 'scout')!
  for (let i = 0; i < 4; i++) own.push({ ...scout })
  assert.match(goal(), /Attaque/)
})

test('La première mission exige une vraie sélection et une livraison avant de proposer l’usine', () => {
  for (let team = 0; team < 3; team++) {
    const m = trainingMatch(generate(101), team, 1)
    const w = m.entities.find((e) => e.kind === 'worker')!
    const focus = (selection: Entity[]) =>
      lessonStep(m, team, 1, selection, '').focus
    assert.equal(focus([]), 'worker')
    assert.equal(focus([w]), 'mine')
    assert.equal(
      order(m, team, {
        kind: 'mine',
        target: 0,
        x: 0,
        y: 0,
        ids: [w.id],
        value: '',
      }),
      '',
    )
    assert.equal(focus([w]), 'metal')
    for (let i = 0; i < 80 && focus([w]) === 'metal'; i++) step(m)
    assert.equal(focus([w]), 'factory')
    assert.equal(m.players[team].metal, stats.factory.metal + stats.scout.metal)
  }
})

test('Le QG confie la pose à un seul ouvrier disponible et préserve le minage', () => {
  const m = initial('LOCAL', 101, generate(101))
  const own = m.entities.filter((e) => e.team === 2)
  const crew = own.filter((e) => e.kind === 'worker')
  const idle = crew.find((e) => e.mode === 'idle')!
  const hq = own.find((e) => e.kind === 'hq')!
  const miner = crew.find((e) => e.mode === 'mine')!
  assert.deepEqual(buildersFor(m, 2, [], miner), [idle])
  idle.mode = 'build'
  assert.deepEqual(buildersFor(m, 2, [hq], miner), [idle])
  assert.deepEqual(buildersFor(m, 2, crew, miner), crew)
  m.entities = m.entities.filter((e) => e.team !== 2 || e.kind !== 'worker')
  assert.deepEqual(buildersFor(m, 2, [], hq), [])
})
