import { equipment } from '../../server/src/equipment'
import { names, plantOutput } from '../../server/src/game'
import { faction, t } from './i18n/index.ts'

import type { Portrait } from './portraits'
export function gear(i: number) {
  const k = equipment[i]
  const drone = t(
    k.heal ? 'gear.heal' : k.droneDamage ? 'gear.armedWorker' : 'gear.fastWorker',
  )
  const shield = t('gear.tower', {
    damage: 13 + k.turret,
    reduction: k.reduction,
  })
  const stats =
    t('gear.vehicle', { hp: k.hp, speed: k.speed, damage: k.damage }) +
    (k.intercept ? t('gear.intercept') : '')
  return [
    { name: faction(i, 'drone'), info: drone },
    { name: faction(i, 'defense'), info: shield },
    { name: faction(i, 'vehicle'), info: stats },
  ]
}
export function titles(team: number): Record<string, string> {
  return {
    hq: t('unit.hq'),
    worker: faction(team, 'drone'),
    plant: faction(team, 'plant'),
    tower: faction(team, 'defense'),
    factory: t('unit.factory'),
    scout: t('unit.scout'),
    tank: faction(team, 'vehicle'),
  }
}

export function roles(team: number): Record<string, string> {
  return {
    hq: t('role.hq'),
    worker: t('role.worker'),
    plant: t('role.plant', {
      n: plantOutput,
      product: faction(team, 'product'),
    }),
    tower: t('role.tower'),
    factory: t('role.factory'),
    scout: t('role.scout'),
    tank: t('role.tank'),
  }
}

export function showKit(i: number, portrait: Portrait) {
  const panel = document.getElementById('loadout')!
  if (i === 3) {
    panel.innerHTML =
      '<strong>' +
      t('lobby.randomTitle') +
      '</strong><span>' +
      t('lobby.randomInfo') +
      '</span>'
    panel.className = 'random'
    return
  }
  panel.className = 'c' + i
  panel.innerHTML =
    '<strong>' +
    names[i] +
    '<small>' +
    faction(i, 'role') +
    '</small></strong>' +
    gear(i)
      .map(
        (item, j) =>
          '<div><img alt="" src="' +
          portrait(i, ['worker', 'tower', 'tank'][j]) +
          '"><span><b>' +
          item.name +
          '</b>' +
          item.info +
          '</span></div>',
      )
      .join('')
}
