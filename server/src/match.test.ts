import { test } from 'node:test'
import assert from 'node:assert/strict'
import { perspective, visible } from './vision.ts'
import { generate } from './map.ts'
import { clear, dist, inside, route } from './navigation.ts'
import {
  initial,
  step,
  order,
  obstacles,
  stats,
  costTime,
  ticks,
  maxHp,
  type Match,
  type Entity,
  type Order,
} from './game.ts'
function game(seed = 102) {
  const m = initial('LOCAL', seed, generate(seed))
  m.phase = 'playing'
  return m
}
const run = (m: Match, n: number, level = 0) => {
  for (let i = 0; i < n; i++) step(m, level)
}
const pick = (m: Match, kind: string, team = 0) =>
  m.entities.find((u) => u.kind === kind && u.team === team)!
function issue(m: Match, u: Entity, kind: string, extras: Partial<Order> = {}) {
  return order(m, u.team, {
    kind,
    ids: [u.id],
    target: 0,
    x: 0,
    y: 0,
    value: '',
    ...extras,
  })
}
test('Six filons accessibles, trois départs équitables, aucune route dans le plateau', () => {
  for (let i = 0; i < 80; i++) {
    const m = game(i)
    assert.equal('roads' in m.board, false)
    assert.equal(m.mines.length, 6)
    for (const p of m.board.nodes.slice(3))
      assert.ok(m.board.rocks.every((r) => dist(r, p) > r.r + 5))
    for (let j = 0; j < 3; j++) {
      assert.ok(
        Math.abs(dist(m.board.nodes[j], m.board.nodes[j + 3]) - 27) < 1e-6,
      )
      const u = pick(m, 'scout', j),
        target = pick(m, 'hq', (j + 1) % 3)
      assert.ok(dist(u, target) > 280)
      assert.ok(issue(m, u, 'attack', { target: target.id }))
      assert.equal(issue(m, u, 'move', { x: target.x, y: target.y }), '')
    }
    run(m, 38 * ticks)
    for (const h of m.entities.filter((u) => u.kind === 'hq'))
      assert.ok(h.hp < maxHp(h))
    for (const p of m.players) assert.ok(p.metal > 320)
  }
})
test('Le métal est retiré du filon avant d’être livré au QG', () => {
  const m = game(),
    p = m.players[0]
  m.mines[0] = 13
  const miner = m.entities.find((e) => e.team === 0 && e.mode === 'mine')!
  for (let i = 0; i < 60 && m.mines[0]; i++) step(m)
  assert.equal(p.metal, 320)
  assert.equal(m.mines[0], 0)
  assert.equal(
    m.entities.reduce((n, e) => n + (e.team === 0 ? e.cargo : 0), 0),
    13,
  )
  run(m, 5 * ticks)
  assert.equal(p.metal, 333)
  assert.equal(miner.mode, 'idle')
})
test('A* contourne les obstacles et atteint des coordonnées fractionnaires', () => {
  const start = { x: -35, y: 0 },
    goal = { x: 34.21, y: -0.74 },
    walls = [{ x: 0, y: 0, r: 14 }]
  const path = route(start, goal, walls)
  assert.ok(path.length > 1)
  let from = start
  for (const to of path) {
    assert.ok(clear(from, to, walls))
    from = to
  }
  assert.deepEqual(from, goal)
  assert.ok(inside({ x: 80, y: 90 }))
  assert.ok(!inside({ x: 160, y: 180 }))
})
test('Un contre-ordre remplace le trajet immédiatement, un groupe se déploie', () => {
  const m = game(),
    u = pick(m, 'scout'),
    w = pick(m, 'worker')
  assert.equal(issue(m, u, 'move', { x: -20, y: 10 }), '')
  run(m, 4)
  const p = { x: 1.75, y: 2.25 }
  assert.equal(issue(m, u, 'move', p), '')
  assert.deepEqual(u.dest, p)
  run(m, 24 * ticks)
  assert.ok(dist(u, p) < 0.01)
  assert.equal(issue(m, u, 'move', { ids: [u.id, w.id], x: 0, y: 0 }), '')
  run(m, 26 * ticks)
  assert.ok(dist(u, w) >= 5.9)
  assert.ok(dist(u, { x: 0, y: 0 }) < 4)
  assert.ok(dist(w, { x: 0, y: 0 }) < 4)
})
test('Validation du propriétaire, des coordonnées, des prérequis et du budget', () => {
  const m = game(),
    worker = pick(m, 'worker'),
    hq = pick(m, 'hq'),
    enemy = pick(m, 'worker', 1)
  const before = structuredClone(m)
  assert.ok(issue(m, worker, 'move', { ids: [enemy.id, worker.id] }))
  assert.ok(issue(m, worker, 'move', { x: NaN }))
  assert.ok(issue(m, worker, 'move', { x: 400 }))
  assert.ok(issue(m, worker, 'attack', { target: hq.id }))
  assert.ok(issue(m, worker, 'build', { value: 'tower' }))
  assert.ok(issue(m, hq, 'train', { value: 'tank' }))
  assert.ok(issue(m, worker, 'build', { value: 'factory', x: hq.x, y: hq.y }))
  assert.deepEqual(m, before)
})
test('Chantier payé une fois, interrompu et repris par un autre ouvrier', () => {
  const m = game(),
    w = pick(m, 'worker')
  assert.equal(issue(m, w, 'build', { value: 'plant' }), '')
  const site = pick(m, 'plant')
  assert.equal(m.players[0].metal, 240)
  for (let n = 0; n < 20 * ticks && !site.work; n++) step(m)
  assert.ok(site.work > 0)
  issue(m, w, 'stop')
  const progress = site.work
  run(m, 6 * ticks)
  assert.equal(site.work, progress)
  assert.equal(m.players[0].energy, 0)
  const other = m.entities.find((e) => e.team === 0 && e.mode === 'mine')!
  assert.equal(issue(m, other, 'resume', { target: site.id }), '')
  run(m, 22 * ticks)
  assert.equal(site.mode, 'idle')
  assert.equal(site.hp, stats.plant.hp)
  assert.ok(m.players[0].energy > 0)
})
test('Usine, file FIFO, points de ralliement et blindés propres à chaque faction', () => {
  for (let team = 0; team < 3; team++) {
    const m = game(),
      builder = pick(m, 'worker', team)
    issue(m, builder, 'build', { value: 'factory' })
    const f = pick(m, 'factory', team)
    assert.ok(issue(m, f, 'train', { value: 'scout' }))
    run(m, 32 * ticks)
    assert.equal(f.mode, 'idle')
    assert.ok(issue(m, f, 'train', { value: 'tank' }))
    m.players[team].energy = 35
    const goal = { x: 12, y: 0 }
    assert.equal(issue(m, f, 'rally', goal), '')
    assert.equal(issue(m, f, 'train', { value: 'tank' }), '')
    assert.equal(issue(m, f, 'train', { value: 'scout' }), '')
    assert.equal(m.players[team].energy, 0)
    run(m, 7 * ticks)
    assert.deepEqual(f.queue, ['scout'])
    const tank = pick(m, 'tank', team)
    assert.equal(tank.hp, [260, 180, 150][team])
    assert.deepEqual(tank.dest, goal)
    run(m, 5 * ticks)
    assert.equal(
      m.entities.filter((u) => u.kind === 'scout' && u.team === team).length,
      2,
    )
  }
})
test('Un ordre de déplacement ignore le combat, un assaut engage à portée', () => {
  const m = game(),
    u = pick(m, 'scout'),
    v = pick(m, 'scout', 1)
  Object.assign(u, { x: -5, y: 0 })
  Object.assign(v, { x: 4, y: 0 })
  issue(m, u, 'move', { x: 10 })
  step(m)
  assert.equal(v.hp, maxHp(v))
  issue(m, u, 'advance', { x: 10 })
  step(m)
  assert.equal(v.hp, maxHp(v) - 7)
  assert.equal(u.shot, v.id)
})
test('Un bâtiment nouvellement posé bloque un trajet déjà engagé', () => {
  const m = game(),
    u = pick(m, 'scout'),
    w = pick(m, 'worker')
  m.board.rocks = []
  Object.assign(u, { x: -24, y: 0 })
  issue(m, u, 'move', { x: 24 })
  step(m)
  assert.equal(issue(m, w, 'build', { value: 'factory' }), '')
  const walls = obstacles(m)
  for (let i = 0; i < 50; i++) {
    const prev = { x: u.x, y: u.y }
    step(m)
    assert.ok(clear(prev, u, walls))
  }
  assert.ok(dist(u, { x: 24, y: 0 }) < 0.1)
})
test('Perdre son QG retire la faction, le dernier survivant gagne', () => {
  const m = game(),
    u = pick(m, 'scout')
  for (let j = 1; j <= 2; j++) {
    const h = pick(m, 'hq', j)
    h.hp = 1
    Object.assign(u, { x: h.x - 21, y: h.y })
    assert.equal(issue(m, u, 'attack', { target: h.id }), '')
    for (let t = 0; t < 100 && h.hp > 0; t++) step(m)
    assert.equal(
      m.entities.some((e) => e.team === j),
      false,
    )
    assert.equal(m.phase, j === 1 ? 'playing' : 'done')
    assert.equal(perspective(m, j).phase, 'done')
    if (j === 1) {
      assert.equal(perspective(m, j).winner, -2)
      assert.equal(perspective(m, 2).phase, 'playing')
    }
  }
  assert.equal(m.winner, 0)
  assert.ok(issue(m, u, 'move'))
})
test('Les IA difficiles construisent, produisent et terminent une partie sans objectif central', () => {
  const m = game(101)
  m.players.forEach((p) => (p.owner = 'bot'))
  run(m, 35 * ticks, 2)
  assert.ok(m.entities.some((e) => e.kind === 'tank'))
  run(m, 250 * ticks, 2)
  assert.equal(m.phase, 'done')
  assert.ok(m.winner >= 0)
})
test('Le brouillard suit chaque joueur et masque les contacts perdus', () => {
  const m = game()
  for (let i = 0; i < 3; i++) {
    const view = perspective(m, i)
    assert.equal(view.entities.length, 5)
    assert.ok(view.entities.every((u) => u.team === i))
    assert.equal(view.mines.filter(Boolean).length, 1)
  }
  const scout = pick(m, 'scout'),
    enemy = pick(m, 'scout', 1)
  Object.assign(scout, { x: 10, y: 0 })
  Object.assign(enemy, { x: 45, y: 0, path: [{ x: 1, y: 2 }] })
  const contact = perspective(m, 0).entities.find((u) => u.id === enemy.id)!
  assert.ok(contact)
  assert.deepEqual(contact.path, [])
  assert.equal(issue(m, scout, 'attack', { target: enemy.id }), '')
  enemy.x = 92
  assert.ok(!visible(m.entities, 0, enemy))
  step(m)
  assert.equal(scout.mode, 'move')
  assert.deepEqual(scout.dest, { x: 45, y: 0 })
  assert.ok(!perspective(m, 0).entities.some((u) => u.id === enemy.id))
})

test('Le groupe construit une seule fois à vitesse ×3 et peut reprendre ensemble', () => {
  const m = game()
  m.board.rocks = []
  const workers = m.entities.filter((e) => e.team === 0 && e.kind === 'worker')
  const ids = workers.map((e) => e.id)
  const [a, b, c] = workers
  Object.assign(a, { x: -10, y: 0 })
  Object.assign(b, { x: 10, y: 0 })
  Object.assign(c, { x: 0, y: 10 })
  assert.equal(issue(m, a, 'build', { value: 'factory', ids }), '')
  const site = pick(m, 'factory')
  assert.equal(m.players[0].metal, 180)
  assert.ok(workers.every((w) => w.target === site.id))
  step(m)
  assert.equal(site.work, 3)
  assert.equal(issue(m, a, 'stop', { ids }), '')
  run(m, 5)
  assert.equal(site.work, 3)
  assert.equal(issue(m, a, 'resume', { ids, target: site.id }), '')
  const stepsToBuild = Math.ceil(costTime('factory') / workers.length)
  run(m, stepsToBuild - 2)
  assert.equal(site.work, (stepsToBuild - 1) * workers.length)
  step(m)
  assert.equal(site.mode, 'idle')
  assert.equal(site.hp, stats.factory.hp)
  assert.ok(workers.every((w) => w.mode === 'idle'))
})

test('Un ouvrier enchaîne cinq chantiers dans l’ordre sans reprendre les mineurs', () => {
  const m = game()
  m.board.rocks = []
  m.players[0].metal = 400
  const w = pick(m, 'worker')
  const miners = m.entities.filter((e) => e.team === 0 && e.mode === 'mine')
  for (const x of [0, 20, 40, 60, 80]) {
    assert.equal(issue(m, w, 'build', { value: 'plant', x }), '')
    assert.equal(w.target, pick(m, 'plant').id)
  }
  assert.equal(m.players[0].metal, 0)
  assert.ok(issue(m, w, 'build', { value: 'plant', x: 100 }))
  const sites = m.entities.filter((e) => e.kind === 'plant')
  assert.equal(sites.length, 5)
  for (const site of sites) {
    assert.equal(w.target, site.id)
    for (let n = 0; n < ticks * 30 && site.mode === 'site'; n++) step(m)
    assert.equal(site.mode, 'idle')
    assert.ok(miners.every((e) => e.mode === 'mine'))
  }
  assert.equal(w.mode, 'idle')
})

test('Les ouvriers libres se répartissent, renforcent et remplacent un constructeur perdu', () => {
  const m = game()
  m.board.rocks = []
  const [a, b, c] = m.entities.filter(
    (e) => e.team === 0 && e.kind === 'worker',
  )
  const enemy = pick(m, 'worker', 1)
  assert.equal(issue(m, a, 'build', { value: 'plant' }), '')
  assert.equal(issue(m, a, 'build', { value: 'plant', x: 20 }), '')
  const [first, second] = m.entities.filter((e) => e.mode === 'site')
  Object.assign(b, { mode: 'idle', cargo: 0 })
  Object.assign(c, { mode: 'idle', cargo: 0 })
  step(m)
  assert.equal(b.target, second.id)
  assert.equal(c.target, first.id)
  assert.equal(enemy.mode, 'idle')
  b.hp = 0
  first.hp = 0
  step(m)
  assert.equal(a.target, second.id)
  assert.equal(c.target, second.id)
  run(m, 30 * ticks)
  assert.equal(second.mode, 'idle')
  assert.ok(!m.entities.includes(first))
  assert.ok(!m.entities.includes(b))
})

test('Une extraction adverse ne se voit que si le filon et le mineur sont visibles', () => {
  const m = game()
  const w = pick(m, 'worker')
  const scout = pick(m, 'scout', 1)
  m.board.nodes[6] = { x: 0, y: 0 }
  Object.assign(w, { x: 7, y: 0, mode: 'mine', target: 3, work: 12 })
  const contact = () => perspective(m, 1).entities.find((e) => e.id === w.id)!
  Object.assign(scout, { x: 65, y: 0 })
  assert.equal(contact().work, 0)
  assert.equal(contact().target, 0)
  scout.x = 50
  assert.equal(contact().target, 3)
  assert.equal(contact().work, 1)
  assert.equal(perspective(m, 0).entities.find((e) => e.id === w.id)!.work, 12)
  scout.x = -56
  assert.equal(contact(), undefined)
  scout.x = 50
  m.mines[3] = 0
  assert.equal(contact().work, 0)
  m.mines[3] = 20
  w.work = 0
  assert.equal(contact().work, 0)
  assert.equal(contact().target, 0)
})

test('Un chantier hors de vue reste masqué pendant les projections de construction', () => {
  const m = game()
  m.board.rocks = []
  const w = pick(m, 'worker')
  const scout = pick(m, 'scout', 1)
  Object.assign(w, { x: 8, y: 0 })
  assert.equal(issue(m, w, 'build', { value: 'plant' }), '')
  step(m)
  const site = pick(m, 'plant')
  const contact = () => perspective(m, 1).entities.find((e) => e.id === w.id)!
  Object.assign(scout, { x: 66, y: 0 })
  assert.equal(contact().target, 0)
  assert.equal(contact().work, 0)
  scout.x = 55
  assert.equal(contact().target, site.id)
  assert.equal(contact().work, 1)
})

test('Patrouille autour du QG, interruption au contact et reprise après le combat', () => {
  const m = game()
  const scout = pick(m, 'scout'),
    enemy = pick(m, 'worker', 1),
    hq = pick(m, 'hq')
  assert.equal(issue(m, scout, 'patrol'), '')
  const sectors = new Set<number>()
  for (let i = 0; i < 35 * ticks; i++) {
    step(m)
    sectors.add(scout.target)
    assert.equal(scout.mode, 'patrol')
    assert.ok(dist(hq, scout) < 55)
  }
  assert.equal(sectors.size, 12)
  const dest = { ...scout.dest },
    pos = { x: scout.x, y: scout.y }
  Object.assign(enemy, { x: scout.x + 8, y: scout.y, hp: 1 })
  step(m)
  assert.equal(scout.shot, enemy.id)
  assert.ok(!m.entities.includes(enemy))
  assert.equal(dist(pos, scout), 0)
  assert.deepEqual(scout.dest, dest)
  run(m, 5)
  assert.equal(scout.mode, 'patrol')
  assert.ok(dist(pos, scout) > 2)
  assert.equal(issue(m, scout, 'stop'), '')
  const stopped = { x: scout.x, y: scout.y }
  run(m, 10)
  assert.equal(scout.mode, 'idle')
  assert.equal(dist(stopped, scout), 0)
})

test('Patrouille en groupe, des secteurs différents et des mineurs laissés au travail', () => {
  const m = game()
  const miner = m.entities.find((e) => e.team === 0 && e.mode === 'mine')!
  const scout = pick(m, 'scout')
  const tank = { ...scout, id: m.nextId++, kind: 'tank', x: scout.x + 6 }
  m.entities.push(tank)
  assert.ok(issue(m, miner, 'patrol'))
  assert.ok(
    issue(m, scout, 'patrol', { ids: [scout.id, pick(m, 'scout', 1).id] }),
  )
  assert.equal(
    issue(m, scout, 'patrol', { ids: [miner.id, scout.id, tank.id] }),
    '',
  )
  assert.equal(miner.mode, 'mine')
  assert.ok(dist(scout.dest, tank.dest) > 40)
  run(m, ticks * 4)
  assert.equal(tank.mode, 'patrol')
  assert.equal(issue(m, scout, 'move', { x: 0, y: 0 }), '')
  step(m)
  assert.equal(scout.mode, 'move')
  assert.equal(tank.mode, 'patrol')
})

test('Un assaut groupé vers un secteur adverse détruit son QG', () => {
  const m = game(101),
    hq = pick(m, 'hq'),
    target = pick(m, 'hq', 1)
  // Treize véhicules envoyés comme depuis la mini-carte : vers le centre du QG adverse.
  const ids = Array.from({ length: 13 }, (_, i) => {
    const u = structuredClone(pick(m, 'scout'))
    Object.assign(u, {
      id: m.nextId++,
      kind: i % 2 ? 'tank' : 'scout',
      x: hq.x + (i % 4) * 5 - 8,
      y: hq.y + Math.floor(i / 4) * 5 + 16,
    })
    u.hp = maxHp(u)
    m.entities.push(u)
    return u.id
  })
  const { x, y } = m.board.nodes[1]
  assert.equal(
    order(m, 0, { kind: 'advance', ids, target: 0, x, y, value: '' }),
    '',
  )
  run(m, 60 * ticks)
  assert.ok(!m.entities.includes(target))
  assert.equal(m.players[1].alive, false)
})

test('L’IA attaque à 180, 100 ou 60 secondes selon le niveau, facile par défaut', () => {
  for (const [level, first, wave] of [
    [undefined, 180, 2],
    [1, 100, 4],
    [2, 60, 6],
  ] as const) {
    const m = game(101)
    m.players[0].owner = 'bot'
    const attackers = () =>
      m.entities.filter((e) => e.team === 0 && e.mode === 'advance')
    for (let i = 0; i < first * ticks - 1; i++) {
      step(m, level)
      assert.equal(attackers().length, 0)
    }
    step(m, level)
    assert.ok(attackers().length > 0 && attackers().length <= wave)
    assert.equal(
      m.entities.filter((e) => e.team === 0 && e.kind === 'worker').length,
      level === 2 ? 4 : 3,
    )
  }
})

test('En facile, les deux éclaireurs au front empêchent la production de renforts', () => {
  const m = game(101)
  m.players[0].owner = 'bot'
  run(m, 180 * ticks)
  const wave = m.entities.filter((e) => e.team === 0 && e.mode === 'advance')
  assert.deepEqual(wave.map((e) => e.kind), ['scout', 'scout'])
  const factory = pick(m, 'factory')
  // Au départ de la vague, puis au prochain créneau de recrutement.
  assert.deepEqual(factory.queue, [])
  run(m, 30 * ticks)
  assert.ok(wave.every((u) => m.entities.includes(u)))
  assert.deepEqual(factory.queue, [])
  // Après la perte de la vague, le remplaçant attend le prochain assaut.
  m.entities = m.entities.filter((e) => !wave.includes(e))
  run(m, 45 * ticks - 1)
  const scout = pick(m, 'scout')
  assert.equal(scout.mode, 'idle')
  step(m)
  assert.equal(scout.mode, 'advance')
})

test('En facile, les blindés arrivent après cinq minutes et restent limités à un par IA', () => {
  const m = game(101)
  m.players[0].owner = 'bot'
  run(m, 60 * ticks)
  const factory = pick(m, 'factory')
  const removeScouts = () => {
    m.entities = m.entities.filter((u) => u.team !== 0 || u.kind !== 'scout')
  }
  removeScouts()
  m.step = 270 * ticks - 1
  step(m)
  assert.deepEqual(factory.queue, ['scout'])
  run(m, 4 * ticks)
  removeScouts()
  run(m, 26 * ticks)
  assert.deepEqual(factory.queue, ['tank'])
  run(m, 30 * ticks)
  assert.ok(pick(m, 'tank'))
  assert.deepEqual(factory.queue, ['scout'])
})

test('Une salve sur la base rappelle les défenseurs, les ordres du joueur restent prioritaires', () => {
  const m = game(101)
  const hq = pick(m, 'hq')
  const enemy = pick(m, 'scout', 1)
  const guard = pick(m, 'scout')
  const tank = {
    ...guard,
    kind: 'tank',
    id: m.nextId++,
    x: hq.x + 46,
    y: hq.y + 17,
  }
  const escort = { ...guard, id: m.nextId++, x: hq.x - 43, y: hq.y + 10 }
  m.entities.push(tank, escort)
  m.board.rocks = []
  Object.assign(guard, { x: hq.x + 47, y: hq.y })
  Object.assign(enemy, { x: hq.x - 20, y: hq.y })
  issue(m, enemy, 'attack', { target: hq.id })
  issue(m, escort, 'advance', { x: 0, y: 0 })
  issue(m, tank, 'patrol')
  step(m)
  assert.equal(guard.mode, 'defend')
  assert.equal(guard.target, enemy.id)
  assert.equal(tank.mode, 'defend')
  assert.equal(escort.mode, 'advance')
  const d = dist(enemy, guard)
  run(m, 5)
  assert.ok(dist(enemy, guard) < d)
  issue(m, guard, 'stop')
  const pos = { x: guard.x, y: guard.y }
  run(m, 2 * ticks)
  assert.equal(dist(guard, pos), 0)
  assert.equal(guard.mode, 'hold')
  issue(m, guard, 'move', { x: 0, y: 0 })
  run(m, ticks)
  assert.equal(guard.mode, 'move')
  Object.assign(enemy, { x: 0, y: 0, mode: 'idle' })
  step(m)
  assert.equal(tank.mode, 'patrol')
})

test('Un avant-poste isolé ne détourne pas les défenseurs du QG', () => {
  const m = game(101)
  const scout = pick(m, 'scout')
  const rival = pick(m, 'scout', 1)
  const factory = {
    ...pick(m, 'hq'),
    id: m.nextId++,
    kind: 'factory',
    x: 0,
    y: 0,
  }
  m.entities.push(factory)
  Object.assign(rival, { x: 18, y: 0 })
  step(m)
  assert.ok(factory.hp < 950)
  assert.equal(scout.mode, 'idle')
})
