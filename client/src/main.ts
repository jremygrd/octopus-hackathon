import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import { DbConnection, tables, type SubscriptionHandle } from './module_bindings'
import {
  initial,
  stats,
  names,
  plants,
  products,
  ticks,
  cap,
  priceOk,
  maxHp,
  mobile,
  costTime,
  type Order,
  type Board,
  type Match,
} from '../../server/src/game'
import { gear, showKit } from './loadout'
import { world } from './world'

declare const __DEMO_BOARD__: Board
const $ = (id: string) => document.getElementById(id)!
const input = (id: string) => $(id) as HTMLInputElement
const button = (id: string) => $(id) as HTMLButtonElement
const format = (n: number) => Math.floor(n).toLocaleString('fr-FR')
function child(parent: string, tag: string, cls: string) {
  const node = document.createElement(tag)
  node.className = cls
  $(parent).append(node)
  return node
}
let timeout = 0
function notify(text: string) {
  $('message').textContent = text
  $('message').hidden = false
  clearTimeout(timeout)
  timeout = window.setTimeout(() => ($('message').hidden = true), 3600)
}
const report = (e: unknown) =>
  notify(e instanceof Error ? e.message : String(e))
const uri =
  import.meta.env.VITE_SPACETIME_URI || location.origin.replace(/^http/, 'ws')
const database = import.meta.env.VITE_DATABASE || 'surge-frontier'
const key = uri + '/' + database
let owner = '',
  online = false,
  code = sessionStorage.getItem(key + '/room') || ''
let sub: SubscriptionHandle | undefined,
  match: Match | undefined,
  local = -1,
  ready = false
let selected = 2,
  rolling = false,
  turns = 0
const demo = __DEMO_BOARD__
const view = world(
  $('terrain') as HTMLCanvasElement,
  $('markers'),
  send,
  controls,
  notify,
)
function preview() {
  view.update(initial('', 101, demo), -1)
}
preview()
input('nick').value =
  localStorage.getItem('surge-name') ||
  'Pilote ' + Math.floor(100 + Math.random() * 900)
input('code').value =
  new URLSearchParams(location.search)
    .get('salon')
    ?.slice(0, 5)
    .toUpperCase() || ''
input('code').oninput = () => {
  input('code').value = input('code')
    .value.toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}
const choices = names.map((name, i) => {
  const b = child('choices', 'button', 'c' + i)
  b.textContent = name
  b.onclick = () => choose(i)
  return b
})
function choose(i: number) {
  selected = i
  showKit(i)
  choices.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
  $('spin').setAttribute('aria-pressed', String(i === 3))
  $('spin').textContent =
    i === 3 ? '⟳　Tirage à l’entrée du salon' : '⟳　Tirer au sort'
  if (i !== 3)
    $('wheel').style.transform = 'rotate(' + (turns * 360 - i * 120) + 'deg)'
}
choose(input('code').value ? 3 : selected)
$('spin').onclick = () => choose(3)
function state() {
  $('connection').classList.toggle('ok', online)
  $('connection').querySelector('span')!.textContent = online
    ? 'Réseau connecté'
    : 'Réseau indisponible'
  button('create').disabled = button('join').disabled = !online || rolling
  button('start').disabled = !online
  $('setup').inert = rolling
}
function watch(room: string) {
  sub?.unsubscribe()
  code = room
  sessionStorage.setItem(key + '/room', room)
  ready = false
  sub = conn
    .subscriptionBuilder()
    .onApplied(() => {
      if (code === room) {
        ready = true
        sync()
      }
    })
    .onError(() => notify('Synchronisation interrompue'))
    .subscribe([
      tables.arena.where((r) => r.code.eq(room)),
      tables.board.where((r) => r.code.eq(room)),
    ])
}
function reset() {
  ready = false
  sub?.unsubscribe()
  sub = undefined
  match = undefined
  local = -1
  code = ''
  sessionStorage.removeItem(key + '/room')
  $('sector').textContent = 'SECTEUR 101'
  $('app').classList.remove('playing')
  $('hud').hidden = $('waiting').hidden = $('result').hidden = true
  $('lobby').hidden = $('setup').hidden = false
  preview()
  choose(selected)
  state()
}
const conn = DbConnection.builder()
  .withUri(uri)
  .withDatabaseName(database)
  .withToken(sessionStorage.getItem(key) ?? undefined)
  .withAutomaticReconnect()
  .onConnect((_, identity, token) => {
    owner = identity.toHexString()
    sessionStorage.setItem(key, token)
    online = true
    state()
    if (code) watch(code)
  })
  .onAutomaticReconnect((_, identity, token) => {
    owner = identity.toHexString()
    sessionStorage.setItem(key, token)
    online = true
    state()
  })
  .onConnectError(() => {
    online = false
    state()
    notify(
      'Connexion impossible. Vérifie le serveur local puis recharge la page.',
    )
  })
  .onDisconnect(() => {
    online = false
    ready = false
    state()
    notify('Connexion perdue. Reconnexion en cours…')
  })
  .build()
conn.db.arena.onInsert(() => sync())
conn.db.arena.onUpdate(() => sync())
conn.db.arena.onDelete(() => sync())
function sync() {
  if (!ready || !code) return
  const row = Array.from(conn.db.arena.iter()).find((r) => r.code === code),
    board = match?.board ?? conn.db.board.code.find(code)
  if (!row || !board) return reset()
  local = row.players.findIndex((p) => p.owner === owner)
  if (local < 0) return reset()
  match = { ...row, board }
  if (rolling) return
  render(match)
}
async function enter(create: boolean) {
  const name = input('nick').value.trim()
  if (!name) return notify('Choisis un indicatif')
  const room = create
    ? crypto
        .getRandomValues(new Uint32Array(1))[0]
        .toString(36)
        .toUpperCase()
        .padStart(5, '0')
        .slice(-5)
    : input('code').value
  if (!/^[A-Z0-9]{5}$/.test(room))
    return notify('Saisis les cinq caractères du code')
  const choice = selected
  rolling = true
  state()
  try {
    await conn.reducers.join({ code: room, name, choice, create })
    localStorage.setItem('surge-name', name)
    watch(room)
    if (choice === 3) {
      // La roue affiche uniquement la place que le serveur a attribuée.
      await new Promise<void>((resolve) => {
        const deadline = performance.now() + 4000
        const reveal = () => {
          if (local < 0 && performance.now() < deadline)
            return setTimeout(reveal, 50)
          resolve()
        }
        reveal()
      })
      if (local >= 0) {
        const end = (turns += 5) * 360 - 120 * local
        const wheel = $('wheel')
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          await wheel.animate(
            [
              { transform: wheel.style.transform || 'rotate(0deg)' },
              { transform: 'rotate(' + (end + 14) + 'deg)', offset: 0.91 },
              { transform: 'rotate(' + end + 'deg)' },
            ],
            { duration: 2450, easing: 'cubic-bezier(.15,.55,.2,1)' },
          ).finished
        }
        choose(local)
      }
    }
  } catch (e) {
    report(e)
  } finally {
    rolling = false
    state()
    sync()
  }
}
$('create').onclick = () => enter(true)
$('join').onclick = () => enter(false)
$('start').onclick = () => conn.reducers.launch({ code }).catch(report)
$('copy').onclick = async () => {
  const url = new URL(location.href)
  url.searchParams.set('salon', code)
  try {
    await navigator.clipboard.writeText(url.href)
    notify('Lien copié')
  } catch {
    notify(url.href)
  }
}
document.querySelectorAll<HTMLButtonElement>('.exit').forEach(
  (b) =>
    (b.onclick = async () => {
      if (
        match?.phase === 'playing' &&
        !confirm(
          'Quitter la partie et confier ta base et tes unités à un pilote IA ?',
        )
      )
        return
      try {
        await conn.reducers.leave({ code })
        reset()
      } catch (e) {
        report(e)
      }
    }),
)
function send(o: Order) {
  if (!online || !ready || match?.phase !== 'playing') return
  conn.reducers.command({ code, ...o }).catch(report)
}
const icons = [
  'M3 20h18M5 20V9l6 3V9l5 3V4h3v16M8 16h1m4 0h1',
  'M8 12H3m18 0h-5M3 8v8m18-8v8M8 9h8v6H8zM10 18h4',
  'M3 20V5h4v4h3V5h4v4h3V5h4v15zm7 0v-5h4v5',
  'M3 13h18l-2 6H5zm4 0V8h8l2 5m-4-5 8-4M7 16h10',
  'M13 2 4 14h7l-1 8 10-13h-8z',
  'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M11 12h2',
]
const orders = icons.map((_, i) => {
  const b = child('orders', 'button', 'order') as HTMLButtonElement
  b.innerHTML =
    '<kbd>' +
    (i + 1) +
    '</kbd><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="' +
    icons[i] +
    '"/></svg><b></b><small></small>'

  return b
})
window.addEventListener('keydown', (e) => {
  if (
    match?.phase !== 'playing' ||
    e.repeat ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return
  const k = e.key.toLowerCase()
  if (/^[1-6]$/.test(k)) orders[Number(k) - 1].click()
  if (k === ' ') {
    e.preventDefault()
    view.home()
  }
  if (k === 'escape') view.mode ? view.setMode('') : view.select([])
  if (k === 'a' && view.current().some(mobile)) view.setMode('advance')
  if (k === 's' && view.current().some(mobile)) view.command('stop')
  if (k === 'f2') {
    e.preventDefault()
    army()
  }
})
function army() {
  if (match)
    view.select(
      match.entities
        .filter((e) => e.team === local && mobile(e) && e.kind !== 'worker')
        .map((e) => e.id),
    )
}
const headers = names.map((n, i) => child('teams', 'span', 'c' + i))
const seats = names.map((name, i) => {
  const row = child('seats', 'div', 'seat c' + i)
  row.innerHTML = '<strong>' + name + '</strong><span></span>'
  return row
})
function render(m: Match) {
  const p = m.players[local],
    play = m.phase === 'playing'
  $('app').classList.toggle('playing', play)
  $('lobby').hidden = play
  $('setup').hidden = true
  $('hud').hidden = !play
  $('waiting').hidden = m.phase !== 'lobby'
  $('result').hidden = m.phase !== 'done'
  $('sector').textContent = 'SECTEUR ' + m.seed
  view.update(m, local)
  if (!play) {
    showKit(local)
    $('room').textContent = m.code
    seats.forEach(
      (s, i) =>
        (s.lastElementChild!.textContent =
          (m.players[i].name || 'Disponible') + (i === local ? ' · toi' : '')),
    )
    $('win').textContent =
      m.winner < 0
        ? 'Égalité'
        : m.winner === local
          ? 'Victoire !'
          : names[m.winner] + ' gagne'
    $('scores').textContent =
      m.winner < 0
        ? 'Tous les QG ont été détruits.'
        : 'Dernier QG debout après ' + Math.floor(m.step / ticks) + ' secondes.'
    return
  }
  const seconds = Math.floor(m.step / ticks)
  $('clock').textContent = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  $('hud').className = 'c' + local
  $('stock').innerHTML =
    'Métal <b>' +
    format(p.metal) +
    '</b><span>' +
    products[local] +
    ' <b>' +
    format(p.energy) +
    '</b></span>'
  headers.forEach((el, i) => {
    const h = m.entities.find((e) => e.kind === 'hq' && e.team === i)
    el.textContent =
      names[i] +
      ' ' +
      (h
        ? Math.floor((100 * h.hp) / maxHp(h)) + ' %'
        : m.players[i].alive
          ? '?'
          : '×')
    el.title = m.players[i].name
  })
  controls()
}
function controls() {
  const m = match
  if (!m || m.phase !== 'playing') return
  const own = m.entities.filter((e) => e.team === local),
    p = m.players[local]
  const units = own.filter(mobile),
    group = view.current(),
    u = group[0],
    mode = view.mode
  const items = gear(local)
  const title: Record<string, string> = {
    hq: 'QG',
    worker: items[0].name,
    plant: plants[local],
    tower: items[1].name,
    factory: 'Usine',
    scout: 'Éclaireur',
    tank: items[2].name,
  }
  const states: Record<string, string> = {
    idle: 'Disponible',
    move: 'En route',
    attack: 'Attaque ciblée',
    advance: 'Assaut',
    mine: u?.cargo ? 'Retour au QG' : 'Extraction',
    build: 'Construction',
    site: 'Chantier',
  }
  $('company').textContent =
    names[local] + ' · ' + units.length + '/' + cap + ' unités'
  $('action').textContent = !own.length
    ? 'QG détruit'
    : !u
      ? 'Aucune sélection'
      : group.length > 1
        ? group.length + ' unités'
        : title[u.kind] + ' · ' + states[u.mode]
  const next = u?.queue[0]
  $('health').textContent = !u
    ? 'Clic gauche ou rectangle de sélection'
    : next
      ? title[next] +
        ' · ' +
        Math.ceil((costTime(next) - u.work) / ticks) +
        ' s · File ' +
        u.queue.length +
        '/5'
      : u.mode === 'site'
        ? Math.floor((100 * u.work) / costTime(u.kind)) +
          ' % · ' +
          (own.some((e) => e.mode === 'build' && e.target === u.id)
            ? 'En construction'
            : 'Ouvrier requis')
        : group.reduce((n, u) => n + u.hp, 0) +
          ' / ' +
          group.reduce((n, u) => n + maxHp(u), 0) +
          ' PV' +
          (group.length === 1 && u.kind === 'worker'
            ? ' · Ouvrier · ' + u.cargo + ' métal'
            : '')
  const hint = (a: string, b: string) => {
    $('hint').textContent = a
    $('detail').textContent = b
  }
  let count = 0
  function add(
    label: string,
    sub: string,
    path: string,
    fn: () => void,
    disabled = false,
    tip = '',
    active = false,
  ) {
    const b = orders[count++]
    b.hidden = false
    b.disabled = disabled || !online
    b.onclick = fn
    b.title = tip || label
    b.classList.toggle('active', active)
    b.querySelector('path')!.setAttribute('d', path)
    b.querySelector('b')!.textContent = label
    b.querySelector('small')!.textContent = sub
  }
  function product(kind: string, path: string, tip: string) {
    const s = stats[kind],
      train = !!s.speed,
      afford = priceOk(p, kind)
    const price = s.energy
      ? s.metal + ' M · ' + s.energy + ' ' + products[local]
      : s.metal + ' métal'
    add(
      title[kind],
      price,
      path,
      () => (train ? view.command('train', kind) : view.setMode(kind)),
      !afford || (train && u.queue.length >= 5),
      tip + ' · ' + s.time + ' s · ' + price,
      mode === kind,
    )
  }
  const workers = group.some((u) => u.kind === 'worker')
  if (!own.length)
    hint('Partie en cours', 'Les autres compagnies continuent le combat.')
  else if (!u)
    hint(
      'Sélectionne une unité',
      'Maj + clic pour en ajouter. Clic droit pour donner un ordre.',
    )
  else if (u.mode === 'site')
    hint(
      'Termine le chantier',
      'Sélectionne un ouvrier et fais un clic droit sur le chantier.',
    )
  else if (u.kind === 'hq' || u.kind === 'factory') {
    if (u.kind === 'hq') product('worker', items[0].path, items[0].info)
    else {
      product('scout', icons[3], 'Véhicule léger et rapide')
      product('tank', items[2].path, items[2].info)
    }
    hint(
      u.kind === 'hq' ? 'Recrute des ouvriers' : 'Produis des véhicules',
      'Clic droit sur le sable pour fixer le point de ralliement.',
    )
  } else if (mobile(u)) {
    if (workers) {
      product('factory', icons[0], 'Produit des éclaireurs et des blindés')
      product('plant', icons[4], '+6 ' + products[local] + '/s')
      product('tower', items[1].path, items[1].info)
      if (!own.some((e) => e.kind === 'factory'))
        hint(
          'Construis une usine',
          'Deux ouvriers récoltent déjà. Choisis Usine puis clique sur le sable.',
        )
      else if (u.mode === 'build')
        hint(
          'Construction en cours',
          'Sélectionne un autre ouvrier pour récolter ou construire.',
        )
      else
        hint(
          'Clic droit sur un filon',
          'Clique sur ton usine pour produire des unités. ' +
            plants[local] +
            ' fournit la ressource des blindés.',
        )
    } else
      hint(
        'Clic droit pour donner un ordre',
        'Sur le sable pour se déplacer, sur une unité ou un bâtiment ennemi pour attaquer.',
      )
    add(
      'Assaut',
      'A + clic',
      icons[5],
      () => view.setMode('advance'),
      false,
      'Avancer en engageant les ennemis à portée',
      mode === 'advance',
    )
    add('Stop', 'S', 'M5 5h14v14H5z', () => view.command('stop'))
  } else if (u.kind === 'plant')
    hint(
      '+6 ' + products[local] + ' / s',
      'Cette ressource alimente tes blindés et tes défenses.',
    )
  else hint('Défense automatique', items[1].info)
  if (own.length) {
    add(
      'Armée',
      'F2',
      icons[2],
      army,
      !units.some((e) => e.kind !== 'worker'),
      'Sélectionner toutes les unités de combat',
    )
    if (count < 6) {
      const worker =
        units.find((e) => e.kind === 'worker' && e.mode === 'idle') ??
        units.find((e) => e.kind === 'worker')
      add(
        'Ouvrier',
        'Sélection',
        items[0].path,
        () => view.select([worker!.id]),
        !worker,
      )
    }
  }
  if (mode)
    hint(
      mode === 'advance' ? 'Choisis une cible' : 'Place le bâtiment',
      mode === 'advance'
        ? 'Clique sur le terrain pour avancer en combattant. Échap pour annuler.'
        : 'Clique dans une zone verte. Clic droit ou Échap pour annuler.',
    )
  for (const b of orders.slice(count)) {
    b.hidden = b.disabled = true
    b.onclick = null
  }
}
