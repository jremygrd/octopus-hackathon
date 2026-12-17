import { dist, type Point } from './navigation.ts'
import type { Entity, Match } from './game.ts'

export const knockout = -2
const radius: Record<string, number> = {
  hq: 65,
  worker: 34,
  scout: 60,
  tank: 43,
  tower: 50,
  plant: 36,
  factory: 40,
}
export const sight = (e: Entity) => (e.mode === 'site' ? 0 : radius[e.kind])
export function visible(entities: Entity[], team: number, p: Point) {
  return entities.some(
    (e) => e.team === team && sight(e) > 0 && dist(e, p) <= sight(e),
  )
}

// Le serveur n'envoie que les contacts à portée. Les ordres adverses,
// leurs itinéraires et leurs files de production restent privés.
export function perspective(m: Match, team: number) {
  const { board, ...row } = m
  const observed = (p: Point) =>
    m.phase === 'done' || visible(m.entities, team, p)
  const contacts = m.entities.filter((e) => e.team === team || observed(e))
  const ids = new Set(contacts.map((e) => e.id))
  return {
    ...row,
    ...(m.phase === 'playing' && !m.players[team].alive
      ? { phase: 'done', winner: knockout }
      : {}),
    nextId: 0,
    players: m.players.map((p, i) =>
      i === team ? p : { ...p, owner: '', metal: 0, energy: 0 },
    ),
    mines: m.mines.map((n, i) => (observed(board.nodes[3 + i]) ? n : 0)),
    entities: contacts.map((e) => {
      if (e.team === team) return e
      // Ne montrer la projection de chantier que si les deux objets sont visibles.
      const building = e.mode === 'build' && e.work > 0 && ids.has(e.target)
      // Le feu signale l’extraction visible sans révéler sa progression.
      const mining =
        e.mode === 'mine' &&
        e.work > 0 &&
        m.mines[e.target] > 0 &&
        observed(board.nodes[e.target + 3])
      return {
        ...e,
        dest: { x: e.x, y: e.y },
        path: [],
        target: building || mining ? e.target : 0,
        cargo: 0,
        cool: 0,
        work: e.mode === 'site' || building ? e.work : mining ? 1 : 0,
        queue: [],
        shot: ids.has(e.shot) ? e.shot : 0,
      }
    }),
  }
}
