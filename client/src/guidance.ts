import {
  combatUnit,
  mobile,
  stats,
  type Entity,
  type Match,
  type Crew,
} from '../../server/src/game.ts'
import { construction } from './production.ts'
import { faction, list, t } from './i18n/index.ts'
import { tap } from './touch.ts'

export const shortcuts: Record<string, string> = {
  factory: '1',
  plant: '2',
  tower: '3',
  scout: '4',
  tank: '5',
  worker: 'R',
  patrol: 'P',
  stop: 'S',
}

export function shortage(kind: string, p: Crew, team: number, own: Entity[]) {
  const metal = stats[kind].metal - p.metal,
    energy = stats[kind].energy - p.energy
  const missing = []
  if (metal > 0) missing.push(t('shortage.metal', { n: metal }))
  if (energy > 0)
    missing.push(
      t('shortage.energy', { n: energy, product: faction(team, 'product') }),
    )
  if (!missing.length) return ''
  const plant =
    own.find((e) => e.kind === 'plant' && e.mode !== 'site') ??
    own.find((e) => e.kind === 'plant')
  const name = faction(team, 'plant')
  const advice =
    energy > 0
      ? !plant
        ? t('shortage.buildPlant', { plant: name })
        : plant.mode === 'site'
          ? t('shortage.plantBuilding', { plant: name })
          : t('shortage.filling')
      : t('shortage.sendWorker')
  return t('shortage.missing', { list: list(missing), advice })
}

export function objective(
  m: Match,
  team: number,
  own: Entity[],
  selected: Entity | undefined,
  mode: string,
  title: Record<string, string>,
): [string, string] {
  const p = m.players[team]
  const army = own.filter(combatUnit)
  const has = (kind: string) => own.some((e) => e.kind === kind)
  if (!p.alive) return [t('goal.hqDestroyed'), t('goal.hqDestroyedDo')]
  if (mode === 'advance') return [t('goal.assault'), t('goal.assaultDo')]
  if (mode)
    return [
      t('goal.placing', { name: title[mode] }),
      shortage(mode, p, team, own) || t(tap('goal.placingDo', 'goal.placingDoTouch')),
    ]
  if (army.some((e) => e.mode === 'defend'))
    return [t('state.defend'), t('goal.defendDo')]
  if (selected?.mode === 'site') {
    const job = construction(selected, own)
    if (job.active)
      return [
        t('goal.building'),
        t('goal.buildingDo', { name: title[selected.kind], label: job.label }),
      ]
    return [
      job.label,
      job.label === t('site.onTheWay')
        ? t('goal.siteOnTheWay')
        : t(tap('goal.siteWaiting', 'goal.siteWaitingTouch')),
    ]
  }
  if (army.some((e) => e.mode === 'attack' || e.mode === 'advance'))
    return [t('goal.attacking'), t(tap('goal.attackingDo', 'goal.attackingDoTouch'))]
  if (selected?.mode === 'patrol')
    return [t('goal.patrolling'), t(tap('goal.patrollingDo', 'goal.patrollingDoTouch'))]
  if (army.length >= 5)
    return [t('goal.attackHq'), t(tap('goal.attackHqDo', 'goal.attackHqDoTouch'))]
  if (!has('worker'))
    return [t('goal.recruit'), t('goal.recruitDo', { worker: title.worker })]
  const stalled = own.find(
    (e) =>
      e.mode === 'site' &&
      !own.some((w) => w.mode === 'build' && w.target === e.id),
  )
  if (stalled)
    return [
      t('goal.resume'),
      t(tap('goal.resumeDo', 'goal.resumeDoTouch'), { name: title[stalled.kind] }),
    ]
  if (
    !own.some((e) => e.mode === 'mine') &&
    p.metal < 140 &&
    m.mines.some(Boolean)
  )
    return [t('goal.mine'), t(tap('goal.mineDo', 'goal.mineDoTouch'))]
  if (!has('factory'))
    return [t('goal.factory'), t('goal.factoryDo')]
  const site = own.find((e) => e.mode === 'site')
  if (site)
    return [
      t('goal.siteBuilding', { name: title[site.kind] }),
      t('goal.siteBuildingDo', { label: construction(site, own).label }),
    ]
  if (!has('plant') && p.energy === 0)
    return [
      t('goal.plant', { plant: faction(team, 'plant') }),
      t('goal.plantDo', { product: faction(team, 'product') }),
    ]
  if (p.metal >= 450 || army.length < 2)
    return [
      t('goal.army'),
      p.energy >= stats.tank.energy
        ? t('goal.armyTank', { tank: title.tank })
        : t('goal.armyScout'),
    ]
  if (
    !has('tower') &&
    p.energy >= stats.tower.energy &&
    p.metal >= stats.tower.metal
  )
    return [t('goal.tower'), t('goal.towerDo', { tower: title.tower })]
  if (
    own.filter(mobile).length < 10 &&
    p.metal >= 200 &&
    own.filter((e) => e.kind === 'worker').length < 3
  )
    return [
      t('goal.moreWorkers'),
      t('goal.moreWorkersDo', { worker: title.worker }),
    ]
  return [t('goal.explore'), t(tap('goal.exploreDo', 'goal.exploreDoTouch'))]
}
