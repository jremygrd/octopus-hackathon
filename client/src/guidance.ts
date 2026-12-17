import {
  combatUnit,
  mobile,
  plants,
  products,
  stats,
  type Entity,
  type Match,
  type Crew,
} from '../../server/src/game.ts'
import { construction } from './production.ts'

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
  if (metal > 0) missing.push(metal + ' métal')
  if (energy > 0) missing.push(energy + ' ' + products[team])
  if (!missing.length) return ''
  const plant =
    own.find((e) => e.kind === 'plant' && e.mode !== 'site') ??
    own.find((e) => e.kind === 'plant')
  const advice =
    energy > 0
      ? !plant
        ? 'Construis une ' + plants[team] + '.'
        : plant.mode === 'site'
          ? plants[team] + ' en construction.'
          : 'La réserve se remplit.'
      : 'Envoie un ouvrier sur un filon.'
  return 'Il manque ' + missing.join(' et ') + '. ' + advice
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
  if (!p.alive)
    return ['QG détruit', 'Les autres compagnies poursuivent la partie.']
  if (mode === 'advance')
    return [
      'Assaut',
      'Clique sur le terrain pour avancer en combattant. Échap pour annuler.',
    ]
  if (mode)
    return [
      title[mode] + ' · Pose en série',
      shortage(mode, p, team, own) ||
        'Un clic par silhouette verte. Clic droit ou Échap pour finir.',
    ]
  if (selected?.mode === 'site') {
    const job = construction(selected, own)
    if (job.active)
      return [
        'Construction en cours',
        title[selected.kind] +
          ' · ' +
          job.label +
          '. Envoie d’autres ouvriers pour accélérer.',
      ]
    return [
      job.label,
      job.label === 'En route'
        ? 'Les ouvriers se dirigent vers le chantier.'
        : 'Sélectionne un ouvrier puis clic droit sur le chantier.',
    ]
  }
  if (army.some((e) => e.mode === 'attack' || e.mode === 'advance'))
    return [
      'Attaque en cours',
      'Les tirs et les PV indiquent les dégâts. S interrompt l’ordre.',
    ]
  if (selected?.mode === 'patrol')
    return [
      'Patrouille autour du QG',
      'Les véhicules engagent les ennemis à portée. S pour arrêter.',
    ]
  if (army.length >= 5)
    return [
      'Attaque un QG adverse',
      'F2 sélectionne ton armée. Clic droit sur une base adverse dans la mini-carte.',
    ]
  if (!has('worker'))
    return [
      'Recrute un ouvrier',
      'Clique sur ton QG puis sur ' + title.worker + '.',
    ]
  const stalled = own.find(
    (e) =>
      e.mode === 'site' &&
      !own.some((w) => w.mode === 'build' && w.target === e.id),
  )
  if (stalled)
    return [
      'Reprends le chantier',
      'Sélectionne un ouvrier puis clic droit sur ' + title[stalled.kind] + '.',
    ]
  if (
    !own.some((e) => e.mode === 'mine') &&
    p.metal < 140 &&
    m.mines.some(Boolean)
  )
    return [
      'Récolte du métal',
      'Sélectionne un ouvrier puis fais un clic droit sur un filon.',
    ]
  if (!has('factory'))
    return [
      'Construis une usine',
      'Sélectionne un ouvrier, choisis Usine puis clique sur le sable.',
    ]
  const site = own.find((e) => e.mode === 'site')
  if (site)
    return [
      title[site.kind] + ' en construction',
      'Les ouvriers libres viennent en renfort. ' +
        construction(site, own).label,
    ]
  if (!has('plant') && p.energy === 0)
    return [
      'Construis une ' + plants[team],
      'Avec un ouvrier, lance la production de ' +
        products[team] +
        ' pour débloquer les blindés.',
    ]
  if (p.metal >= 450 || army.length < 2)
    return [
      'Renforce ton armée',
      'Sélectionne une usine et produis ' +
        (p.energy >= stats.tank.energy ? 'un ' + title.tank : 'un éclaireur') +
        '.',
    ]
  if (
    !has('tower') &&
    p.energy >= stats.tower.energy &&
    p.metal >= stats.tower.metal
  )
    return [
      'Protège ton QG',
      'Avec un ouvrier, place une défense « ' +
        title.tower +
        ' » près de la base.',
    ]
  if (
    own.filter(mobile).length < 10 &&
    p.metal >= 200 &&
    own.filter((e) => e.kind === 'worker').length < 3
  )
    return [
      'Recrute un ouvrier',
      'Sélectionne le QG puis ' + title.worker + ' pour augmenter la récolte.',
    ]
  return [
    'Explore les bases adverses',
    'Envoie un éclaireur vers un repère de la mini-carte avec un clic droit.',
  ]
}
