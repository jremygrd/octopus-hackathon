import {
  initial,
  names,
  obstacles,
  plants,
  products,
  plantOutput,
  type Board,
} from '../../server/src/game'
import { free } from '../../server/src/navigation'
import { titles } from './loadout'

export function trainingMatch(board: Board, team: number) {
  const match = initial('GUIDE', 101, board)
  match.phase = 'playing'
  match.players.forEach((p, i) => {
    p.name = names[i]
  })
  // Une cible passive dans le rayon de vision du QG. Aucun pilote IA.
  const enemy = match.entities.find(
    (e) => e.team !== team && e.kind === 'worker' && e.mode === 'idle',
  )!
  const hq = board.nodes[team]
  const target = free({ x: hq.x * 0.7, y: hq.y * 0.7 }, obstacles(match))
  if (target) Object.assign(enemy, target, { dest: target })
  return match
}

function lessons(team: number, training: boolean) {
  const units = titles(team)
  return [
    [
      'teams',
      'Garde ton QG en vie',
      'Détruis les deux QG adverses pour gagner. En haut, chaque pourcentage indique la vie d’un QG. Un « ? » signifie qu’il est hors de vue.',
    ],
    [
      'stock',
      'Lis tes réserves',
      'En haut à gauche, suis tes stocks et tes gains par seconde. Tous exploitent le métal. Chez ' +
        names[team] +
        ', construis le bâtiment « ' +
        plants[team] +
        ' » pour obtenir ' +
        plantOutput +
        ' ' +
        products[team] +
        '/s et financer les blindés.',
    ],
    [
      'mine',
      'Récolte du métal',
      'Clique sur un ouvrier (' +
        units.worker +
        '), puis fais un clic droit sur un filon ◆. Il rapportera le métal au QG en boucle. Clique sur le QG pour recruter d’autres ouvriers.',
    ],
    [
      'orders',
      'Construis une usine',
      'Choisis un ouvrier puis Usine en bas. Clique une fois par bâtiment quand le cercle est vert. Clic droit pour finir. Les ouvriers libres aident automatiquement. À deux, ils construisent deux fois plus vite.',
    ],
    [
      'production',
      'Produis un véhicule',
      'Clique sur l’usine terminée, puis sur Éclaireur en bas. La file en haut à gauche indique le temps restant. Clic droit sur le sable pour fixer le ralliement.',
    ],
    [
      'radar',
      'Explore la carte',
      'Clique sur la mini-carte en bas à droite pour déplacer la caméra. Sélectionne un éclaireur et fais un clic droit dans la brume pour explorer. Espace te ramène au QG. Pour le défendre, sélectionne ton armée avec F2 puis lance la patrouille avec P.',
    ],
    [
      'attack',
      'Lance un assaut',
      'Trace un rectangle pour sélectionner des unités ou appuie sur F2 pour toute l’armée. Clic droit sur ' +
        (training ? 'l’ouvrier ennemi près de ton QG' : 'un ennemi') +
        ' pour attaquer. A puis clic gauche engage les ennemis en chemin.',
    ],
  ]
}

export function tutorial() {
  const get = (id: string) => document.getElementById(id)!
  const panel = get('guide'),
    help = get('help')
  const prev = get('guidePrev') as HTMLButtonElement,
    next = get('guideNext')
  let pages: string[][] = [],
    index = 0,
    training = false
  function show(n: number) {
    index = n
    const [target, title, body] = pages[n]
    get('app').dataset.tip = target
    get('guideCount').textContent =
      (training ? 'Entraînement' : 'Aide en partie') +
      '  ·  ' +
      (n + 1) +
      ' / ' +
      pages.length
    get('guideTitle').textContent = title
    get('guideText').textContent = body
    prev.disabled = n === 0
    next.textContent =
      n < pages.length - 1
        ? 'Suivant →'
        : training
          ? 'Jouer librement'
          : 'Terminer'
    panel.hidden = false
    help.setAttribute('aria-expanded', 'true')
  }
  function hide() {
    panel.hidden = true
    delete get('app').dataset.tip
    help.setAttribute('aria-expanded', 'false')
  }
  prev.onclick = () => show(index - 1)
  next.onclick = () => (index + 1 < pages.length ? show(index + 1) : hide())
  get('guideClose').onclick = hide
  return {
    hide,
    open(team: number, practice: boolean) {
      training = practice
      pages = lessons(team, practice)
      show(0)
    },
    toggle() {
      if (panel.hidden) show(index)
      else hide()
    },
    get visible() {
      return !panel.hidden
    },
    reset() {
      hide()
      pages = []
      index = 0
    },
    get started() {
      return pages.length > 0
    },
  }
}
