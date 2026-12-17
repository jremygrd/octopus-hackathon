import {
  names,
  combatUnit,
  mobile,
  type Entity,
  type Match,
  type Point,
} from '../../server/src/game.ts'
import { dist } from '../../server/src/navigation.ts'
import { visible } from '../../server/src/vision.ts'

export type Hit = { unit?: Entity; mine: number; base?: Point }

// Le secteur de départ est public. Une cible précise exige un contact visible.
export function radarHit(
  m: Match,
  team: number,
  p: Point,
  tolerance: number,
): Hit {
  const bases = m.board.nodes.slice(0, 3)
  const target = bases.findIndex(
    (b, i) =>
      i !== team &&
      m.players[i].alive &&
      (dist(p, b) <= Math.max(20, tolerance) ||
        (Math.abs(p.x - b.x) <= names[i].length * 10 &&
          Math.abs(p.y - b.y - (b.y < 0 ? 40 : -39)) < 14)),
  )
  if (target >= 0)
    return {
      base: bases[target],
      mine: -1,
      unit: m.entities.find((e) => e.team === target && e.kind === 'hq'),
    }
  let unit: Entity | undefined,
    nearest = tolerance * 0.65
  for (const e of m.entities) {
    const d = dist(e, p)
    if (d < nearest) {
      nearest = d
      unit = e
    }
  }
  const mine = m.board.nodes
    .slice(3)
    .findIndex(
      (b) => dist(p, b) < tolerance * 0.6 && visible(m.entities, team, b),
    )
  return { unit, mine }
}

export function intent(group: Entity[], hit: Hit, advance: boolean) {
  const first = group[0],
    unit = hit.unit
  if (!first) return
  if (!mobile(first)) {
    if (first.mode !== 'site' && ['factory', 'hq'].includes(first.kind))
      return { kind: 'rally', label: 'Fixer le ralliement' }
    return
  }
  if (unit && unit.team !== first.team)
    return { kind: 'attack', target: unit.id, label: 'Attaquer' }
  if (advance || (hit.base && group.some(combatUnit)))
    return { kind: 'advance', label: 'Avancer en combattant' }
  if (group.some((e) => e.kind === 'worker')) {
    if (unit?.mode === 'site')
      return { kind: 'resume', target: unit.id, label: 'Construire' }
    if (hit.mine >= 0) return { kind: 'mine', target: hit.mine, label: 'Miner' }
  }
  return { kind: 'move', label: 'Se déplacer' }
}
