import {
  initial,
  names,
  stats,
  type Board,
  type Entity,
  type Match,
} from '../../server/src/game.ts'
import { faction, t } from './i18n/index.ts'
import { tap } from './touch.ts'

// Missions locales courtes. Le plateau de démonstration et les règles multijoueur restent intacts.
export function trainingMatch(demo: Board, team: number, lesson: number) {
  const rival = (team + 1) % 3
  const board = structuredClone(demo)
  board.rocks = board.rocks.filter((p) => Math.hypot(p.x, p.y) > 110)
  board.nodes[team] = { x: -29, y: 0 }
  board.nodes[rival] = { x: 31, y: 0 }
  board.nodes[3 + team] = { x: -49, y: -26 }
  const m = initial('SOLO' + lesson, 101, board)
  m.phase = 'playing'
  m.players.forEach((p, i) => {
    p.name = names[i]
    p.alive = i === team || i === rival
  })
  // Un seul choix de filon, à portée et toujours visible.
  board.nodes = [...board.nodes.slice(0, 3), board.nodes[3 + team]]
  m.mines = [m.mines[team]]
  const worker = m.entities.find(
    (e) => e.team === team && e.kind === 'worker' && e.mode === 'idle',
  )!
  m.entities = m.entities.filter(
    (e) => e === worker || (e.kind === 'hq' && m.players[e.team].alive),
  )
  Object.assign(worker, { x: -46, y: 7 })
  m.entities.find((e) => e.team === rival)!.hp = 35
  m.players[team].metal =
    lesson === 1 ? stats.factory.metal + stats.scout.metal - 20 : 300
  if (lesson === 2) {
    const base = m.entities.find((e) => e.team === team && e.kind === 'hq')!
    const pos = { x: -10, y: 22 }
    m.entities.push({
      ...base,
      ...pos,
      dest: pos,
      id: m.nextId++,
      kind: 'factory',
      hp: stats.factory.hp,
      queue: [],
      path: [],
    })
  }
  return m
}

export type LessonStep = {
  focus: string
  title: string
  detail: string
  run?: boolean
  order?: string
  product?: string
}

export function lessonStep(
  m: Match,
  team: number,
  lesson: number,
  selection: Entity[],
  mode: string,
): LessonStep {
  const own = m.entities.filter((e) => e.team === team)
  const selected = selection[0]?.kind
  const worker = own.find((e) => e.kind === 'worker')!
  const p = m.players[team]
  const chooseWorker = {
    focus: 'worker',
    title: t('lesson.chooseWorker', { drone: faction(team, 'drone') }),
    detail: t('lesson.chooseWorkerDo'),
  }
  if (
    lesson === 1 &&
    p.metal < stats.factory.metal + stats.scout.metal &&
    !own.some((e) => e.kind === 'factory')
  ) {
    if (worker.mode === 'mine')
      return {
        focus: 'metal',
        title: t('lesson.firstDelivery'),
        detail: t('lesson.firstDeliveryDo'),
        run: true,
      }
    if (selected !== 'worker') return chooseWorker
    return {
      focus: 'mine',
      title: t('lesson.mine'),
      detail: t(tap('lesson.mineDo', 'lesson.mineDoTouch')),
      order: 'mine',
    }
  }
  const structures = lesson === 1 ? ['factory'] : ['plant', 'tower']
  for (const kind of structures) {
    const site = own.find((e) => e.kind === kind)
    const name =
      kind === 'factory'
        ? t('unit.factory')
        : kind === 'plant'
          ? faction(team, 'plant')
          : faction(team, 'defense')
    if (site?.mode === 'site')
      return {
        focus: 'site',
        title: t('lesson.siteBuilding', { name }),
        detail: t('lesson.siteBuildingDo'),
        run: true,
      }
    if (site) continue
    if (p.energy < stats[kind].energy)
      return {
        focus: 'energy',
        title: t('lesson.stockEnergy'),
        detail: t('lesson.stockEnergyDo', {
          plant: faction(team, 'plant'),
          product: faction(team, 'product'),
          n: stats[kind].energy,
        }),
        run: true,
      }
    if (selected !== 'worker') return chooseWorker
    if (mode !== kind)
      return {
        focus: kind,
        title: t('lesson.pick', { name }),
        detail: t(kind === 'tower' ? 'lesson.pickTower' : 'lesson.pickOther'),
        product: kind,
      }
    return {
      focus: 'place',
      title: t('lesson.place'),
      detail: t('lesson.placeDo'),
      order: 'build',
      product: kind,
    }
  }
  const kind = lesson === 1 ? 'scout' : 'tank'
  const name = lesson === 1 ? t('unit.scout') : faction(team, 'vehicle')
  const army = own.find((e) => e.kind === kind)
  if (!army) {
    const factory = own.find((e) => e.kind === 'factory')!
    if (factory.queue.length)
      return {
        focus: 'production',
        title: t('lesson.producing'),
        detail: t('lesson.producingDo'),
        run: true,
      }
    if (p.energy < stats[kind].energy)
      return {
        focus: 'energy',
        title: t('lesson.prepareTank'),
        detail: t('lesson.prepareTankDo', {
          n: stats[kind].energy,
          product: faction(team, 'product'),
        }),
        run: true,
      }
    if (selected !== 'factory')
      return {
        focus: 'selectFactory',
        title: t('lesson.selectFactory'),
        detail: t('lesson.selectFactoryDo'),
      }
    return {
      focus: kind,
      title: t('lesson.produce'),
      detail: t('lesson.produceDo', { name }),
      product: kind,
      order: 'train',
    }
  }
  if (army.mode === 'attack' || army.mode === 'advance')
    return {
      focus: 'enemy',
      title: t('lesson.assault'),
      detail: t('lesson.assaultDo'),
      run: true,
    }
  if (selected !== kind)
    return {
      focus: 'army',
      title: t('lesson.selectVehicle'),
      detail: t(tap('lesson.selectVehicleDo', 'lesson.selectVehicleDoTouch'), {
        name,
      }),
    }
  return {
    focus: 'enemy',
    title: t('lesson.destroyHq'),
    detail: t(tap('lesson.destroyHqDo', 'lesson.destroyHqDoTouch')),
    order: 'attack',
  }
}
