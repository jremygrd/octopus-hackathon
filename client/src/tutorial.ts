import {
  initial,
  names,
  obstacles,
  plantOutput,
  type Board,
} from '../../server/src/game'
import { free } from '../../server/src/navigation'
import { titles } from './loadout'
import { faction, t } from './i18n/index.ts'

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
    ['teams', t('tuto.teams'), t('tuto.teamsDo')],
    [
      'stock',
      t('tuto.stock'),
      t('tuto.stockDo', {
        company: names[team],
        plant: faction(team, 'plant'),
        n: plantOutput,
        product: faction(team, 'product'),
      }),
    ],
    ['mine', t('tuto.mine'), t('tuto.mineDo', { worker: units.worker })],
    ['orders', t('tuto.factory'), t('tuto.factoryDo')],
    ['production', t('tuto.produce'), t('tuto.produceDo')],
    ['radar', t('tuto.explore'), t('tuto.exploreDo')],
    [
      'attack',
      t('tuto.attack'),
      t(training ? 'tuto.attackTraining' : 'tuto.attackMatch'),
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
    training = false,
    team = 0
  function show(n: number) {
    index = n
    const [target, title, body] = pages[n]
    get('app').dataset.tip = target
    get('guideCount').textContent = t(
      training ? 'tuto.countTraining' : 'tuto.countMatch',
      { n: n + 1, total: pages.length },
    )
    get('guideTitle').textContent = title
    get('guideText').textContent = body
    prev.disabled = n === 0
    next.textContent = t(
      n < pages.length - 1
        ? 'tuto.next'
        : training
          ? 'tuto.playFree'
          : 'tuto.finish',
    )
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
    open(player: number, practice: boolean) {
      training = practice
      team = player
      pages = lessons(team, practice)
      show(0)
    },
    /** Réécrit la page affichée après un changement de langue. */
    refresh() {
      if (!pages.length) return
      pages = lessons(team, training)
      if (!panel.hidden) show(index)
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
