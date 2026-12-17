import { equipment } from '../../server/src/equipment'
import { names, plants, products, plantOutput } from '../../server/src/game'

import type { Portrait } from './portraits'
export function gear(i: number) {
  const k = equipment[i]
  const drone = k.heal
    ? 'Répare une unité proche de 1 PV/s.'
    : k.droneDamage
      ? 'Ouvrier armé · 6 dégâts/s sur ordre.'
      : 'Ouvrier rapide · 14 m/s.'
  const shield =
    'Tour · ' +
    (13 + k.turret) +
    ' dégâts/s · −' +
    k.reduction +
    ' % de dégâts subis à proximité.'
  const stats =
    k.hp +
    ' PV · ' +
    k.speed +
    ' m/s · ' +
    k.damage +
    ' dégâts/s' +
    (k.intercept ? ' · +3 contre une unité en déplacement.' : '')
  return [
    { name: k.drone, info: drone },
    { name: k.defense, info: shield },
    { name: k.vehicle, info: stats },
  ]
}
export function titles(team: number): Record<string, string> {
  const kit = equipment[team]
  return {
    hq: 'QG',
    worker: kit.drone,
    plant: plants[team],
    tower: kit.defense,
    factory: 'Usine',
    scout: 'Éclaireur',
    tank: kit.vehicle,
  }
}

export function roles(team: number): Record<string, string> {
  return {
    hq: 'Quartier général · forme les ouvriers',
    worker: 'Ouvrier · mine et construit',
    plant: '+' + plantOutput + ' ' + products[team] + ' par seconde',
    tower: 'Tour de défense automatique',
    factory: 'Produit des véhicules de combat',
    scout: 'Véhicule léger de reconnaissance',
    tank: 'Blindé · attaque les bases et les unités',
  }
}

export function showKit(i: number, portrait: Portrait) {
  const panel = document.getElementById('loadout')!
  if (i === 3) {
    panel.innerHTML =
      '<strong>Tirage au sort</strong><span>La roue attribue une compagnie libre et son équipement à ton entrée dans le salon.</span>'
    panel.className = 'random'
    return
  }
  panel.className = 'c' + i
  panel.innerHTML =
    '<strong>' +
    names[i] +
    '<small>' +
    equipment[i].role +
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
