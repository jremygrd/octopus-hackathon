import { gameScreen } from './rushScreen'
import { sides, tint } from './rushColors'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import './rush.css'
import { objective } from './objective'
import QR from 'qrcode'
import { DbConnection, tables } from './module_bindings'
import {
  c,
  race,
  enter,
  ranking,
  safeRadius,
  polluted,
  healingZone,
  turbines,
  readyCells,
  armed,
  perks,
  layout,
  type Race,
  type Pilot,
} from '../../server/src/rush'
import { dist } from '../../server/src/navigation'
import { field, relayColors, relayIcons, relayEffects } from './rushView'
import { practice, config } from './practice'
import { sounds } from './sound'

const $ = (id: string) => document.getElementById(id)!
const input = (id: string) => $(id) as HTMLInputElement
const app = $('app')
document
  .querySelector('meta[name=viewport]')
  ?.setAttribute(
    'content',
    'width=device-width, initial-scale=1, viewport-fit=cover',
  )
const manifest = document.createElement('link')
manifest.rel = 'manifest'
manifest.href = '/rush.webmanifest'
document.head.append(manifest)
document.title = 'Surge · Power Rush'
app.innerHTML = `
<section id="field">
<header><h1>SU<span>R</span>GE</h1><div id="brand">Power Rush</div></header>
<div id="arena"><canvas id="ground"></canvas><canvas id="tags"></canvas></div>
<div id="legend"><strong>ϟ Power Rush</strong>　2 – 30 pilotes　 /　Une seule vie</div>
</section>
<aside id="lobby">
<div id="connection"><i></i><span id="status">Connexion…</span></div>
<div id="setup">
<div class="trio" id="modes"><button id="solo">Survie solo</button><button id="siege">Siège · 2 équipes</button></div>
<h2 id="title">Survie · Dernier char</h2>
<p id="rules"></p>
<p id="teams"><b style="color:${tint[0]}">● Bleus</b>　/　<b style="color:${tint[1]}">● Roses</b> · Équipe attribuée automatiquement</p>
<details id="guide"><summary>Comment jouer ?</summary>
<p id="detail"></p>
<p> Les buissons te cachent et réduisent ta vision. Les bonus améliorent temporairement la vitesse, le blindage ou la cadence.</p>
<p id="controls"></p></details>
<label for="nick">Indicatif</label><input id="nick" placeholder="Ton pseudo" maxlength="18">
<div id="training"><select id="size" aria-label="Taille de la partie"></select><button id="bots">Jouer avec IA　→</button></div>
<button class="primary" id="create" disabled>Créer un salon　→</button>
<div class="join"><input id="code" maxlength="5" placeholder="CODE" aria-label="Code"><button id="join" disabled>Rejoindre</button></div>
<a class="rush-link" href="./">←　Modes de jeu</a>
</div>
<div id="room" hidden>
<h2 id="format"></h2><p id="mission"></p><label>Scanne pour rejoindre</label><h2 id="pin"></h2>
<canvas id="qr"></canvas><button class="link" id="share" hidden>Partager</button><button class="link" id="copy">Copier le lien</button>
<strong id="count"></strong><p id="names"></p>
<button id="start" class="primary">Lancer la partie　→</button>
<p id="wait">En attente du départ…</p>
<button class="link" id="back">Quitter</button>
</div>
</aside>
<section id="race" hidden>
<div id="bar"><strong id="clock"></strong><div><span id="unit">QG</span> <b id="score"></b><meter id="bank"></meter></div><div>Batterie <b id="charge"></b><meter id="battery"></meter></div>
<button id="full" hidden>⛶</button><button id="pause" hidden aria-label="Pause">Ⅱ</button><button id="sound" aria-pressed="false" title="Activer les sons">♫</button><button id="exit" aria-label="Quitter">×</button></div>
<div id="rotate" hidden>↻ Tourne ton téléphone en paysage</div><div id="top"></div><div id="upgrades" hidden><div>Relais indestructibles · derrière le QG</div>${perks.map((name, i) => `<span style="color:${relayColors[i]}">${relayIcons[i]} ${name} <b id="progress${i}"></b><small>${relayEffects[i]}</small></span>`).join('')}</div><div id="buff" hidden></div><div id="hint"><div id="goal"></div><span id="action"></span></div>
<div id="keys">ZQSD / WASD ou flèches　·　Souris pour viser　·　Clic pour tirer</div>
<div id="move" class="stick" aria-label="Déplacement">✥</div><div id="fire" class="stick" aria-label="Viser et tirer">◎</div>
<button id="retry" hidden>↻ Rejouer</button><div id="paused" hidden>Pause · <button id="resume">Reprendre</button> <button id="restart">Rejouer</button></div>
<div id="end" hidden><label>Fin de partie</label><h2 id="winner"></h2><ol id="results"></ol><button id="replay" hidden>Rejouer avec IA</button><button id="again" class="primary">Retour aux salons</button></div>
</section><output id="message" hidden></output>`
const enterScreen = gameScreen($('full'), $('rotate'))
const briefing = objective($('race'))
const goalText = (siege: boolean) =>
  siege ? 'Détruis le QG adverse' : 'Sois le dernier char en vie'
const instructions = (siege: boolean) =>
  siege
    ? 'Ramasse les batteries au centre. Active deux relais derrière ton QG avec deux batteries chacun, puis tire sur le QG ennemi.'
    : 'Les énergies fossiles ont créé un nuage de pollution. Fuis vers le centre ! Les batteries donnent +1 PV et les éoliennes te soignent.'
const render = field(
  $('ground') as HTMLCanvasElement,
  $('tags') as HTMLCanvasElement,
)
const sound = sounds()
const demo = race(Math.random)
for (let i = 0; i < 9; i++) {
  enter(demo, String(i), 'Pilote', 2)
}
let owner = '',
  code = '',
  match: Race | undefined,
  me: Pilot | undefined,
  heading = 0,
  aim = 0
const params = new URLSearchParams(location.search)
const size = $('size') as HTMLSelectElement
let local: ReturnType<typeof practice> | undefined
let paused = false
$('controls').textContent = matchMedia('(pointer: coarse)').matches
  ? 'Le joystick gauche dirige le char. À droite, touche pour viser automatiquement ou glisse pour viser puis relâche pour tirer. Reviens au centre pour annuler.'
  : 'ZQSD, WASD ou flèches pour rouler. Vise à la souris et clique pour tirer.'
function mode(siege: boolean) {
  const selected = Number(size.value || params.get('bots'))
  size.replaceChildren(
    ...config.sizes.map(
      (n) =>
        new Option(
          siege ? n / 2 + ' contre ' + n / 2 : n - 1 + ' IA',
          String(n),
        ),
    ),
  )
  size.value = String(
    config.sizes.includes(selected) ? selected : config.defaultSize,
  )
  demo.siege = siege
  layout(demo)
  if (!siege)
    for (const [i, p] of demo.pilots.entries()) {
      p.x *= 0.8
      p.y *= 0.8
      p.angle = i
    }
  $('solo').setAttribute('aria-pressed', String(!siege))
  $('siege').setAttribute('aria-pressed', String(siege))
  $('title').textContent = siege ? 'Siège du réseau' : 'Survie · Dernier char'
  $('teams').hidden = !siege
  $('rules').textContent = goalText(siege) + '. ' + instructions(siege)
  $('detail').textContent = siege
    ? 'Porte jusqu’à 3 batteries. Un KO fait tomber ta cargaison et tu réapparais après 4 s. Les relais sont indestructibles. Turbo augmente la vitesse de 20 %, Blindage ajoute 1 PV et Rafale réduit le temps de recharge de 25 %. Le troisième relais est facultatif. Le QG a ' +
      c.coreHp +
      ' PV.'
    : 'Une seule vie. Chaque batterie donne 1 PV, jusqu’à 7. Les éoliennes soignent jusqu’à 4 PV. Le nuage violet te coûte 1 PV par seconde.'
  $('legend').textContent = siege
    ? 'ϟ Siège　 /　 2 – 30 pilotes'
    : 'ϟ Survie solo　 /　 2 – 30 pilotes　 /　Une seule vie'
}
$('solo').onclick = () => mode(false)
$('siege').onclick = () => mode(true)
mode(new URLSearchParams(location.search).has('siege'))
const invite = new URLSearchParams(location.search).get('rush') || ''
input('code').value = invite
input('nick').value = localStorage.rushNick || ''
if (invite) {
  $('setup').classList.add('invited')
  $('modes').hidden = true
}
let timer = 0
function error(e: unknown) {
  $('message').textContent = String(e)
  $('message').hidden = false
  clearTimeout(timer)
  timer = window.setTimeout(() => ($('message').hidden = true), 3500)
}
const uri =
  import.meta.env.VITE_SPACETIME_URI || location.origin.replace(/^http/, 'ws')
const db = import.meta.env.VITE_DATABASE || 'surge-frontier'
const key = uri + '/' + db + '/rush'
function online(ok: boolean) {
  $('connection').classList.toggle('ok', ok)
  $('status').textContent = ok ? 'Réseau connecté' : 'Réseau indisponible'
  input('create').disabled = input('join').disabled = !ok
}
const conn = DbConnection.builder()
  .withUri(uri)
  .withDatabaseName(db)
  .withToken(sessionStorage.getItem(key) ?? undefined)
  .withAutomaticReconnect()
  .onConnect((_, id, token) => {
    if (!local) owner = id.toHexString()
    sessionStorage.setItem(key, token)
    online(true)
    if (invite && sessionStorage.getItem(key + '/room') === invite)
      watch(invite)
  })
  .onAutomaticReconnect(() => online(true))
  .onConnectError(() => online(false))
  .onDisconnect(() => {
    online(false)
    if (!local) error('Connexion interrompue')
  })
  .build()
function watchUrl(siege: boolean) {
  history.replaceState(null, '', '?rush=' + code + (siege ? '&siege' : ''))
  QR.toCanvas($('qr'), location.href, { width: 186, margin: 4 }).catch(error)
}
function watch(room: string) {
  code = room
  sessionStorage.setItem(key + '/room', code)
  watchUrl(demo.siege)
  $('pin').textContent = code

  conn
    .subscriptionBuilder()
    .onApplied(sync)
    .onError(() => error('Salon indisponible'))
    .subscribe(tables.rush.where((r) => r.code.eq(code)))
}
async function join(create: boolean) {
  if (!create) enterScreen()
  const name =
    input('nick').value.trim() || 'Pilote ' + Math.floor(Math.random() * 1000)
  const room = create
    ? Array.from(
        crypto.getRandomValues(new Uint8Array(5)),
        (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32],
      ).join('')
    : input('code').value.trim().toUpperCase()
  input('create').disabled = input('join').disabled = true
  try {
    await conn.reducers.rushJoin({
      code: room,
      name,
      team: 2,
      create,
      siege: demo.siege,
    })
    localStorage.rushNick = name
    watch(room)
  } catch (e) {
    error(e)
  } finally {
    online(true)
  }
}
$('create').onclick = () => join(true)
$('join').onclick = () => join(false)
if (typeof navigator.share === 'function') {
  $('share').hidden = false
  $('share').onclick = async () => {
    try {
      await navigator.share({
        title: 'Power Rush · ' + code,
        url: location.href,
      })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) error(e)
    }
  }
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href)
    $('copy').textContent = 'Lien copié ✓'
  } catch {
    prompt('Lien du salon', location.href)
  }
}
$('start').onclick = () => {
  enterScreen()
  void conn.reducers.rushStart({ code }).catch(error)
}
async function leave() {
  if (local) {
    location.href = '?rush' + (demo.siege ? '&siege' : '')
    return
  }
  sessionStorage.removeItem(key + '/room')
  try {
    await conn.reducers.rushLeave({ code })
  } finally {
    location.href = '?rush'
  }
}
$('back').onclick = $('exit').onclick = $('again').onclick = leave
function sync() {
  const row = Array.from(conn.db.rush.iter()).find((r) => r.code === code)
  if (!row) {
    sessionStorage.removeItem(key + '/room')
    if (match) location.href = '?rush'
    return
  }
  displayRace(JSON.parse(row.state))
}
function displayRace(m: Race) {
  const p = m.pilots.find((p) => p.id === owner)
  if (!p) return
  if (me) {
    if (p.hp < me.hp) sound('boom')
    else if (p.cool > me.cool) sound('shot')
    else if (p.load > me.load || p.hp > me.hp) sound('ore')
  }
  if (m.phase === 'live' && (!me || match?.phase !== 'live')) {
    $('hint').hidden = false
    heading = aim = p.angle
    $('clock').style.color = m.siege ? tint[p.side] : ''
    briefing.show(
      m.siege ? 'Siège · ' + sides[p.side] : 'Survie solo',
      goalText(m.siege),
      instructions(m.siege),
    )
  }
  if (m.phase === 'done') briefing.hide()
  match = m
  me = p
  const ready = m.phase === 'ready'
  $('setup').hidden = true
  $('room').hidden = !ready
  $('lobby').hidden = !ready
  $('race').hidden = ready
  app.classList.toggle('racing', !ready)
  if (ready) {
    $('format').style.color = m.siege ? tint[p.side] : ''
    $('mission').textContent =
      goalText(m.siege) +
      ' · ' +
      (m.siege ? 'Active deux relais pour lever le bouclier.' : 'Une seule vie')
    $('count').textContent = m.pilots.length + ' / ' + c.slots + ' pilotes'
    $('format').textContent = m.siege
      ? 'Siège · ' + sides[p.side]
      : 'Survie solo'
    $('names').textContent = m.siege
      ? sides
          .map(
            (name, i) =>
              name +
              ' · ' +
              m.pilots
                .filter((q) => q.side === i)
                .map((q) => q.name)
                .join(', '),
          )
          .join(' / ')
      : m.pilots.map((q) => q.name).join(' · ')
    input('start').disabled = m.pilots.length < 2
    $('start').textContent = input('start').disabled
      ? 'En attente d’un adversaire'
      : 'Lancer la partie　→'
    if (demo.siege !== m.siege) {
      demo.siege = m.siege
      watchUrl(m.siege)
    }
    $('start').hidden = p !== m.pilots[0]
    $('wait').hidden = !$('start').hidden
    return
  }
  const order = ranking(m)
  $('unit').textContent = m.siege ? 'QG' : 'PV'
  $('charge').parentElement!.hidden = !m.siege
  $('charge').textContent = p.load + ' / ' + c.capacity
  ;($('battery') as HTMLMeterElement).value = p.load / c.capacity
  $('race').classList.toggle('spectating', !m.siege && !!p.wait)
  $('retry').hidden = !(local && !m.siege && p.wait && m.phase === 'live')
  if (!m.siege) {
    const alive = m.pilots.filter((q) => !q.wait).length
    $('clock').textContent = alive + ' en vie'
    $('score').textContent = p.hp + ' / ' + (c.hp + c.capacity)
    ;($('bank') as HTMLMeterElement).value = p.hp / (c.hp + c.capacity)
    $('top').textContent = p.kills + ' KO · ' + code
    const margin = safeRadius(m) - Math.hypot(p.x, p.y)
    const stations = turbines(m)
      .filter((t) => !polluted(m, t))
      .sort((a, b) => dist(p, a) - dist(p, b))
    const heal = stations[0]
    const danger = margin < c.healRadius
    const destination = danger ? { x: 0, y: 0 } : heal
    const arrow = destination
      ? '→↘↓↙←↖↑↗'[
          (Math.round(
            (Math.atan2(destination.y - p.y, destination.x - p.x) * 4) /
              Math.PI,
          ) +
            8) %
            8
        ]
      : ''
    $('goal').textContent = p.wait ? 'Éliminé · Spectateur' : goalText(false)
    $('action').textContent = p.wait
      ? alive + ' en vie'
      : danger
        ? arrow + ' Pollution · Fuis vers le centre !'
        : p.hp < c.hp && heal
          ? healingZone(m, p)
            ? '✚ Soin en cours'
            : arrow + ' Éolienne · ' + Math.round(dist(p, heal)) + ' m'
          : m.tick < c.clearSeconds * c.hz
            ? 'Batterie +1 PV · Éolienne = soins'
            : 'Reste dans le cercle clair'
  }
  const available = [...readyCells(m), ...m.packs]
  const nearest = (available.length ? available : m.nodes).reduce((a, b) =>
    dist(p, a) < dist(p, b) ? a : b,
  )
  if (m.siege && p.wait)
    $('action').textContent = 'Retour dans ' + Math.ceil(p.wait / c.hz) + ' s'
  $('buff').hidden = !p.duration
  $('buff').textContent =
    perks[p.buff] +
    ' · ' +
    Math.ceil(p.duration / c.hz) +
    ' s' +
    (p.armor ? ' · ' + p.armor + ' coups' : '')
  if (m.siege) {
    const ally = m.cores[p.side],
      enemy = m.cores[1 - p.side]
    const open = armed(m, p.side)
    const relays = m.relays.filter((r) => r.side === p.side)
    const completed = relays.filter((r) => r.energy >= c.relayCost).length
    $('goal').textContent = open
      ? 'Détruis le QG adverse · ' + enemy.hp + ' PV'
      : 'Active 2 relais · ' + completed + '/2 pour attaquer le QG'
    const next = relays
      .filter((r) => r.energy < c.relayCost)
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    const dest = open ? enemy : p.load && next ? next : nearest
    const direction = '→↘↓↙←↖↑↗'[
      (Math.round((Math.atan2(dest.y - p.y, dest.x - p.x) * 4) / Math.PI) + 8) %
        8
    ]
    $('clock').textContent = sides[p.side]
    $('score').textContent = ally.hp + ' / ' + c.coreHp
    ;($('bank') as HTMLMeterElement).value = ally.hp / c.coreHp
    $('top').textContent =
      'QG adverse · ' + enemy.hp + ' PV ' + (open ? '' : '🔒') + '　' + code
    $('upgrades').hidden = false
    for (const r of relays)
      $('progress' + r.kind).textContent =
        r.energy >= c.relayCost ? '✓' : r.energy + '/' + c.relayCost
    if (!p.wait)
      $('action').textContent =
        direction +
        ' ' +
        (open
          ? 'Tire sur le QG'
          : dest === nearest
            ? available.length
              ? 'Batterie'
              : 'Prochaine batterie'
            : relayIcons[next.kind] +
              ' ' +
              perks[next.kind] +
              ' · derrière le QG') +
        ' · ' +
        Math.round(dist(p, dest)) +
        ' m'
  }
  if (m.phase === 'done') {
    $('hint').hidden = true
    $('end').hidden = false
    $('winner').textContent = m.siege
      ? m.cores.every((b) => !b.hp)
        ? 'Égalité'
        : sides[m.cores[0].hp ? 0 : 1] + ' · Victoire !'
      : order[0].wait
        ? 'Égalité'
        : order[0].name + ' gagne !'
    $('results').replaceChildren(
      ...order.map((q) => {
        const li = document.createElement('li')
        li.textContent =
          q.name +
          ' · ' +
          (m.siege ? sides[q.side] : q.wait ? 'Éliminé' : 'Survivant') +
          ' · ' +
          q.kills +
          ' KO'
        return li
      }),
    )
  }
}
conn.db.rush.onUpdate(sync)
conn.db.rush.onInsert(sync)
conn.db.rush.onDelete(sync)
const keys = new Set<string>()
let firing = false,
  tap = false,
  x = 0,
  y = 0
onkeydown = (e) => keys.add(e.code)
onkeyup = (e) => keys.delete(e.code)
onblur = () => {
  resetPads.forEach((reset) => reset())
  keys.clear()
  firing = tap = false
  x = y = 0
}
const active = () => !paused && match?.phase === 'live'
function playSolo() {
  owner = 'local'
  code = 'IA'
  const name = input('nick').value.trim()
  if (name) localStorage.rushNick = name
  local = practice(demo.siege, Number(size.value), name)
  $('pause').hidden = $('replay').hidden = false
  $('again').textContent = 'Changer de mode'
  $('end').hidden = $('paused').hidden = true
  paused = false
  $('pause').textContent = 'Ⅱ'
  me = undefined
  aim = local.view().pilots[0].angle
  history.replaceState(
    null,
    '',
    '?rush&bots=' + size.value + (demo.siege ? '&siege' : ''),
  )
  displayRace(local.view())
}
function pause() {
  if (!local || match?.phase !== 'live') return
  briefing.hide()
  paused = !paused
  $('paused').hidden = !paused
  $('pause').textContent = paused ? '▶' : 'Ⅱ'
  resetPads.forEach((reset) => reset())
  keys.clear()
  firing = tap = false
  x = y = 0
}
$('retry').onclick =
  $('bots').onclick =
  $('replay').onclick =
  $('restart').onclick =
    () => {
      enterScreen()
      playSolo()
    }
$('resume').onclick = $('pause').onclick = pause
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) pause()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && local && !paused) pause()
})

let mouse: { x: number; y: number } | undefined
onpointermove = (e) => {
  if (active() && e.pointerType === 'mouse')
    mouse = { x: e.clientX, y: e.clientY }
}
$('arena').onpointerdown = (e) => {
  if (active() && e.pointerType === 'mouse' && e.button === 0)
    firing = tap = true
}
onpointerup = (e) => {
  if (e.pointerType === 'mouse') firing = false
}
let aiming = false
function quickAim(m: Race, p: Pilot) {
  const targets = m.pilots.filter(
    (q) =>
      q !== p &&
      !q.wait &&
      !q.hidden &&
      !q.shield &&
      (!m.siege || q.side !== p.side),
  )
  const candidates =
    m.siege && armed(m, p.side) ? [...targets, m.cores[1 - p.side]] : targets
  const closest = candidates
    .filter((q) => dist(p, q) <= c.bulletLife * c.bulletSpeed)
    .sort((a, b) => dist(p, a) - dist(p, b))[0]
  if (closest) aim = Math.atan2(closest.x - p.x, closest.y - p.y)
}
const resetPads: (() => void)[] = []
for (const id of ['move', 'fire']) {
  const pad = $(id)
  let pointer: number | undefined,
    dragged = false
  let cx = 0,
    cy = 0,
    radius = 0
  function drag(e: PointerEvent) {
    const dx = e.clientX - cx,
      dy = e.clientY - cy
    const length = Math.hypot(dx, dy)
    const ratio = radius / Math.max(radius, length)
    pad.style.setProperty('--x', dx * ratio + 'px')
    pad.style.setProperty('--y', dy * ratio + 'px')
    if (id === 'move') {
      const r = length < 4 ? Infinity : Math.max(radius, length)
      x = dx / r
      y = dy / r
    } else {
      mouse = undefined
      aiming = length > 9
      if (aiming) {
        dragged = true
        aim = Math.atan2(dx, dy / 0.8)
      }
    }
  }
  function reset() {
    pointer = undefined
    pad.style.removeProperty('--x')
    pad.style.removeProperty('--y')
    if (id === 'move') x = y = 0
    else aiming = false
  }
  resetPads.push(reset)
  pad.onpointerdown = (e) => {
    if (!active() || pointer !== undefined) return
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    const b = pad.getBoundingClientRect()
    radius = b.width * 0.32
    cx = id === 'move' ? b.left + b.width / 2 : e.clientX
    cy = id === 'move' ? b.top + b.height / 2 : e.clientY
    dragged = false
    drag(e)
  }
  pad.onpointermove = (e) => {
    if (pointer === e.pointerId) drag(e)
  }
  pad.onpointerup = (e) => {
    if (pointer !== e.pointerId) return
    drag(e)
    if (
      id === 'fire' &&
      active() &&
      match &&
      me &&
      !me.wait &&
      (!dragged || aiming)
    ) {
      if (!dragged) {
        aim = heading
        quickAim(match, me)
      }
      tap = true
    }
    reset()
  }
  pad.onpointercancel = pad.onlostpointercapture = (e) => {
    if (pointer === e.pointerId) reset()
  }
}
const pressed = (...codes: string[]) => Number(codes.some((k) => keys.has(k)))
function movement() {
  const dx = x || pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
  const dy = y || pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp')
  if (dx || dy) heading = Math.atan2(dx, dy)
  return { dx, dy }
}
setInterval(() => {
  if (!active()) return
  const { dx, dy } = movement()
  const fire = firing || tap || keys.has('Space')
  const angle = fire && (mouse || tap || firing) ? aim : heading
  if (local) {
    local.step({ dx, dy, angle, fire })
    tap = false
    displayRace(local.view())
    return
  }
  if (!conn.isActive) return
  conn.reducers
    .rushDrive({
      code,
      dx,
      dy,
      angle,
      fire,
    })
    .catch(error)
  tap = false
}, 1000 / c.hz)
function frame() {
  const { dx, dy } = movement()
  const origin = render(match ?? demo, me, aim, dx, dy, aiming, heading)
  if (mouse && origin)
    aim = Math.atan2(mouse.x - origin.x, (mouse.y - origin.y) / 0.8)
  requestAnimationFrame(frame)
}
if (!invite && params.has('bots')) playSolo()
frame()
