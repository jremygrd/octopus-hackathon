import { equipment } from '../../server/src/equipment'
import { names } from '../../server/src/game'

const glyphs = [
  [
    'M12 2 21 7v10l-9 5-9-5V7zM12 7v10M7 12h10',
    'M2 18a10 10 0 0 1 20 0zM12 8c-5 3-5 6-5 10m5-10c5 3 5 6 5 10M5 21h14',
    'M3 4h4v16H3zm14 0h4v16h-4zM7 7h10M7 17h10M12 2v10m-3-1v3h6v-3',
  ],
  [
    'M3 7h18v7H3zM6 3v4m12-4v4M5 14v4m14-4v4M9 10h6l-3 11z',
    'M12 2c1 6-6 7-5 12l-3-2a8 8 0 1 0 15-3l-2 4c0-5-2-9-5-11zm0 12c-5 5-1 7 0 7s5-2 0-7z',
    'M3 16h18v4H3zM6 16V9h12v7M9 9V2m6 7V2M5 6h14',
  ],
  [
    'M2 17 12 4l10 13-10-4zM12 4v16',
    'M8 21h8l-4-10zM5 4a9 9 0 0 0 0 12M19 4a9 9 0 0 1 0 12M8 7a5 5 0 0 0 0 6M16 7a5 5 0 0 1 0 6',
    'M12 2 2 18l7-2 3 5 3-5 7 2zM12 2v13M3 7l4 4m14-4-4 4',
  ],
]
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
  ].map((item, j) => ({ ...item, path: glyphs[i][j] }))
}
export function showKit(i: number) {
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
        (item) =>
          '<div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="' +
          item.path +
          '"/></svg><span><b>' +
          item.name +
          '</b>' +
          item.info +
          '</span></div>',
      )
      .join('')
}
