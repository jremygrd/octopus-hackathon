import {
  initial,
  names,
  plants,
  products,
  stats,
  type Board,
  type Entity,
  type Match,
} from '../../server/src/game.ts'
import { equipment } from '../../server/src/equipment.ts'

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
  const kit = equipment[team]
  const p = m.players[team]
  const chooseWorker = {
    focus: 'worker',
    title: 'Sélectionne ton ' + kit.drone,
    detail:
      'Clique sur l’ouvrier entouré en jaune. Ta mission est de détruire le QG adverse.',
  }
  if (
    lesson === 1 &&
    p.metal < stats.factory.metal + stats.scout.metal &&
    !own.some((e) => e.kind === 'factory')
  ) {
    if (worker.mode === 'mine')
      return {
        focus: 'metal',
        title: 'Première livraison',
        detail:
          'Ton ouvrier rapporte 20 métal au QG. Regarde ton stock en haut à gauche.',
        run: true,
      }
    if (selected !== 'worker') return chooseWorker
    return {
      focus: 'mine',
      title: 'Récolte du métal',
      detail: 'Fais un clic droit sur le filon jaune pour envoyer ton ouvrier.',
      order: 'mine',
    }
  }
  const structures = lesson === 1 ? ['factory'] : ['plant', 'tower']
  for (const kind of structures) {
    const site = own.find((e) => e.kind === kind)
    const name =
      kind === 'factory'
        ? 'Usine'
        : kind === 'plant'
          ? plants[team]
          : kit.defense
    if (site?.mode === 'site')
      return {
        focus: 'site',
        title: name + ' en construction',
        detail: 'La barre au-dessus du chantier indique sa progression.',
        run: true,
      }
    if (site) continue
    if (p.energy < stats[kind].energy)
      return {
        focus: 'energy',
        title: 'Stocke la ressource de faction',
        detail:
          plants[team] +
          ' fournit la ressource ' +
          products[team] +
          '. Ta défense en demande ' +
          stats[kind].energy +
          '.',
        run: true,
      }
    if (selected !== 'worker') return chooseWorker
    if (mode !== kind)
      return {
        focus: kind,
        title: 'Choisis « ' + name + ' »',
        detail:
          kind === 'tower'
            ? 'Clique sur la défense en bas pour protéger ton QG.'
            : 'Clique sur son bouton dans la barre du bas.',
        product: kind,
      }
    return {
      focus: 'place',
      title: 'Place le bâtiment',
      detail:
        'Clique sur du sable libre près de ta base quand la silhouette est verte.',
      order: 'build',
      product: kind,
    }
  }
  const kind = lesson === 1 ? 'scout' : 'tank'
  const name = lesson === 1 ? 'Éclaireur' : kit.vehicle
  const army = own.find((e) => e.kind === kind)
  if (!army) {
    const factory = own.find((e) => e.kind === 'factory')!
    if (factory.queue.length)
      return {
        focus: 'production',
        title: 'Production en cours',
        detail: 'Le temps restant s’affiche au-dessus de ton usine.',
        run: true,
      }
    if (p.energy < stats[kind].energy)
      return {
        focus: 'energy',
        title: 'Prépare ton blindé',
        detail:
          'Il consomme ' +
          stats[kind].energy +
          ' ' +
          products[team] +
          '. La réserve se remplit en haut à gauche.',
        run: true,
      }
    if (selected !== 'factory')
      return {
        focus: 'selectFactory',
        title: 'Sélectionne ton usine',
        detail: 'Clique sur le bâtiment entouré en jaune.',
      }
    return {
      focus: kind,
      title: 'Produis un véhicule',
      detail: 'Clique sur « ' + name + ' » en bas.',
      product: kind,
      order: 'train',
    }
  }
  if (army.mode === 'attack' || army.mode === 'advance')
    return {
      focus: 'enemy',
      title: 'Assaut en cours',
      detail:
        'Les tirs font baisser les PV du QG. Sa destruction te donne la victoire.',
      run: true,
    }
  if (selected !== kind)
    return {
      focus: 'army',
      title: 'Sélectionne ton véhicule',
      detail: 'Clique sur ton ' + name + ' ou appuie sur F2.',
    }
  return {
    focus: 'enemy',
    title: 'Détruis le QG adverse',
    detail: 'Fais un clic droit sur le QG affaibli à droite pour l’attaquer.',
    order: 'attack',
  }
}
