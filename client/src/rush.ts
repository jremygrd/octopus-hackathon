import { perkColors } from './rushPerks'
import { frameDecoder } from '../../server/src/rushFrame'
import { preview } from './rushPreview'
import { showcase } from './rushDemo'
import { towerPaths, towerStatus, towerName } from './rushTowers'
import { gameScreen } from './rushScreen'
import { sides, perk, tint } from './rushColors'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import './rush.css'
import './menuMotion.css'
import './objective.css'
import QR from 'qrcode'
import { DbConnection, tables } from './module_bindings'
import {
  c,
  race,
  enter,
  ranking,
  safeRadius,
  polluted,
  stationAt,
  readyCells,
  armed,
  activated,
  roomFor,
  layout,
  type Race,
  type Pilot,
} from '../../server/src/rush'
import { dist } from '../../server/src/navigation'
import { gunAngle, field, relayColors, relayIcons } from './rushView'
import {
  applyTranslations,
  fromServer,
  languagePicker,
  t,
  onLocaleChange,
  type MessageKey,
} from './i18n/index.ts'
import { practice, config } from './practice'
import { rushAudio } from './rushAudio'
import { lobbyMusic } from './lobbyMusic'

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
app.innerHTML = `
<section id="field">
<header><h1>SU<span>R</span>GE</h1><div id="brand">Power Rush</div></header>
<div id="arena"><canvas id="ground"></canvas><canvas id="tags"></canvas></div>
<div id="legend"></div>
</section>
<aside id="lobby">
<div id="connection"><i></i><span id="status"></span></div>
<div id="setup">
<div class="trio" id="modes"><button id="solo" data-i18n="rush.modeSolo"></button><button id="siege" data-i18n="rush.modeSiege"></button></div>
<h2 id="title"></h2>
<p id="rules"></p>
<p id="teams"></p>
<button id="watchDemo">▶　<span data-i18n="rush.watchDemo"></span></button><details id="guide"><summary data-i18n="rush.howTo"></summary>
<p id="detail"></p>
<p data-i18n="rush.basics"></p>
<p id="controls"></p></details>
<label for="nick" data-i18n="rush.nick"></label><input id="nick" data-i18n-placeholder="rush.nickPlaceholder" maxlength="18">
<div id="feedbackOptions"><label><input id="music" type="checkbox"><span data-i18n="rush.music"></span></label><label hidden><input id="vibrate" type="checkbox"><span data-i18n="rush.vibration"></span></label></div>
<div id="training"><select id="size" data-i18n-aria-label="rush.size"></select><button id="bots" data-i18n="rush.playBots"></button></div>
<button class="primary" id="create" disabled data-i18n="rush.create"></button>
<div class="join"><input id="code" maxlength="5" data-i18n-placeholder="rush.codePlaceholder" data-i18n-aria-label="rush.code"><button id="join" disabled data-i18n="rush.join"></button></div>
<a class="rush-link" href="./" data-i18n="rush.modes"></a>
</div>
<div id="room" hidden>
<div id="joined" role="status" hidden><span aria-hidden="true">✓</span><strong id="joinedText"></strong><small id="guestRoom"></small></div>
<h2 id="format"></h2><p id="mission"></p>
<p id="wait"></p>
<div id="invites" hidden><label data-i18n="rush.scan"></label><h2 id="pin"></h2>
<canvas id="qr"></canvas><button class="link" id="share" hidden data-i18n="rush.share"></button><button class="link" id="copy" data-i18n="rush.copy"></button></div>
<strong id="count" aria-live="polite"></strong><div id="names"></div>
<button id="start" class="primary"></button>

<section id="roomGuide" hidden>
<strong id="guideGoal"></strong><p id="guidePlan"></p>
<h3 id="pickupTitle"></h3>
<div id="pickupList">${perkColors.map((color, i) => `<div style="--perk:${color}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="${['M4 12l8-6 8 6M4 19l8-6 8 6', 'M12 2l9 4v6q0 6-9 10Q3 18 3 12V6Z', 'M4 20V10l2-4 2 4v10M11 18V7l2-4 2 4v11M18 20V10l2-4 2 4v10', 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 0v8m0 8v8M0 12h8m8 0h8'][i]}"/></svg><b id="bonusName${i}"></b><span id="bonusTip${i}"></span></div>`).join('')}</div>
<p><b>Dash</b> <span id="dashTip"></span></p>
<p><b>Ultimate</b> <span data-i18n="rush.ultimateTip"></span></p>
</section>
<button class="link" id="back" data-i18n="rush.leave"></button>
</div>
</aside>
<section id="cinema" hidden><button id="skipDemo" data-i18n="rush.leave"></button><div><small id="shotIndex"></small><strong id="caption"></strong><i id="timeline"></i></div></section>
<section id="race" hidden>
<div id="bar"><strong id="clock"></strong><div><span id="unit"></span> <b id="score"></b><meter id="bank"></meter></div><div><span id="resource"></span> <b id="charge"></b><meter id="battery"></meter><span id="cells" hidden aria-hidden="true">${'<i></i>'.repeat(c.capacity)}</span></div>
<button id="full" hidden>⛶</button><button id="pause" hidden data-i18n-aria-label="rush.pause">Ⅱ</button><button id="sound" aria-pressed="false" data-i18n-title="hud.soundOn">♫</button><button id="exit" data-i18n-aria-label="rush.leave">×</button></div>
<div id="top"></div><div id="upgrades" hidden><div data-i18n="rush.relays"></div>${towerPaths.map((path, i) => `<span class="tower" style="color:${relayColors[i]}"><svg viewBox="0 0 24 24" fill="currentColor"><path d="${path}"/></svg><span data-i18n="rush.${i === 1 ? 'repair' : 'perk' + i}"></span> <b id="progress${i}"></b><small id="effect${i}"></small><i id="level${i}"></i></span>`).join('')}</div><div id="buff" hidden></div><div id="hint"><div id="goal"></div><span id="action"></span></div>
<div id="keys" data-i18n="rush.keys"></div>
<div id="move" class="stick" data-i18n-aria-label="rush.moveStick">✥</div><button id="fire" class="stick" data-i18n-aria-label="rush.fireStick"><svg width="37" height="37" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3"><circle cx="20" cy="20" r="13"/><path d="M20 0v12m0 16v12M0 20h12m16 0h12"/><circle cx="20" cy="20" r="2" fill="currentColor"/></svg><span data-i18n="rush.fireStick"></span></button>
<button id="dash" type="button" disabled><svg width="26" height="20" viewBox="0 0 26 20" fill="none" stroke="currentColor" stroke-width="4"><path d="M2 2l8 8-8 8M13 2l8 8-8 8"/></svg><small id="dashTime">Dash</small></button>
<button id="ultimate" type="button" disabled><svg viewBox="0 0 32 32" width="27" height="27" fill="currentColor" aria-hidden="true"><path d="M19 1 4 19h10l-2 12 16-19H17z"/></svg>Ultimate<small id="cost"></small></button>
<section id="intro" class="briefing" hidden role="status"><small id="introMode"></small><strong id="introGoal"></strong><p id="steps"></p><p data-i18n="rush.briefPerks"></p></section><div id="countdown" hidden></div><div id="paused" hidden><span data-i18n="rush.pause"></span> · <button id="resume" data-i18n="rush.resume"></button> <button id="restart" data-i18n="rush.restart"></button></div>
<div id="end" hidden><label data-i18n="rush.end"></label><h2 id="winner"></h2><ol id="results"></ol><button id="replay" hidden data-i18n="rush.replay"></button><button id="rematch" class="primary" data-i18n="rush.rematch" hidden></button><button id="again" class="link"></button></div>
</section><output id="message" hidden></output>`
const wideLobby = matchMedia('(min-width: 990px) and (min-height: 660px)')
function placeGuide() {
  if (wideLobby.matches) $('field').append($('roomGuide'))
  else $('back').before($('roomGuide'))
}
placeGuide()
wideLobby.addEventListener('change', placeGuide)
const picker = languagePicker()
picker.style.marginLeft = 'auto'
$('connection').append(picker)
const enterScreen = gameScreen($('full'))
let briefingStart = 0
const goalText = (siege: boolean) =>
  t(siege ? 'rush.goalSiege' : 'rush.goalSolo')
const instructions = (siege: boolean) =>
  t(siege ? 'rush.instructionsSiege' : 'rush.instructionsSolo')
const render = field(
  $('ground') as HTMLCanvasElement,
  $('tags') as HTMLCanvasElement,
)
const sound = rushAudio($('sound'), input('music'), input('vibrate'))
lobbyMusic(input('music'))
const demo = race(Math.random)
for (let i = 0; i < 8; i++) {
  enter(demo, String(i), t('rush.demoPilot'), (i * 7) % 27)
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
// Textes du lobby qui dépendent du mode choisi.
function modeTexts(siege: boolean) {
  const selected = Number(size.value || params.get('bots'))
  size.replaceChildren(
    ...config.sizes.map(
      (n) =>
        new Option(
          siege
            ? t('rush.sizeSiege', { n: n / 2 })
            : t('rush.sizeSolo', { n: n - 1 }),
          String(n),
        ),
    ),
  )
  size.value = String(
    config.sizes.includes(selected) ? selected : config.defaultSize,
  )
  $('solo').setAttribute('aria-pressed', String(!siege))
  $('siege').setAttribute('aria-pressed', String(siege))
  $('title').textContent = t(siege ? 'rush.titleSiege' : 'rush.titleSolo')
  $('teams').hidden = !siege
  $('rules').textContent = t('rush.rules', {
    goal: goalText(siege),
    instructions: instructions(siege),
  })
  $('detail').textContent = siege
    ? t('rush.detailSiege', { hp: c.coreHp })
    : t('rush.detailSolo')
  $('legend').textContent = t(siege ? 'rush.legendSiege' : 'rush.legendSolo')
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let previewStart = 0
function mode(siege: boolean) {
  demo.siege = siege
  layout(demo)
  previewStart = performance.now()
  modeTexts(siege)
  if (!reducedMotion.matches)
    for (const id of ['title', 'rules', 'legend', 'arena'])
      $(id).animate(
        [
          { opacity: 0.35, translate: '0 6px' },
          { opacity: 1, translate: 'none' },
        ],
        { duration: 270, easing: 'ease-out' },
      )
}
$('solo').onclick = () => mode(false)
$('siege').onclick = () => mode(true)
mode(new URLSearchParams(location.search).has('siege'))
let status: MessageKey = 'rush.connecting'
// Le DOM est construit une seule fois : un changement de langue réécrit ses textes en place.
function texts() {
  applyTranslations(app)
  document.title = t('rush.pageTitle')
  $('status').textContent = t(status)
  $('teams').replaceChildren(
    ...sides().flatMap((name, i) => {
      const b = document.createElement('b')
      b.style.color = tint[i]
      b.textContent = '● ' + name
      return i ? ['　/　', b] : [b]
    }),
    ' · ' + t('rush.teamsAuto'),
  )
  $('pickupTitle').textContent = t('rush.pickupTitle', { s: c.bonusSeconds })
  $('dashTip').textContent = t('rush.dashTip', { s: c.dashSeconds })
  const tips = [
    t('rush.speedTip', { n: Math.round((c.boostSpeed - 1) * 100) }),
    t('rush.armorTip', { n: c.bonusArmor }),
    t('rush.fireTip', { n: 1 / c.boostReload }),
    t('rush.rangeTip', { n: Math.round((c.sniperSpeed - 1) * 100) }),
  ]
  tips.forEach((tip, i) => {
    $('bonusName' + i).textContent = perk(i).split(' · ')[0]
    $('bonusTip' + i).textContent = tip
  })
  $('controls').textContent = t(
    matchMedia('(pointer: coarse)').matches
      ? 'rush.controlsTouch'
      : 'rush.controlsKeys',
  )
  $('again').textContent = t(local ? 'rush.changeMode' : 'rush.again')
  for (const p of demo.pilots) p.name = t('rush.demoPilot')
  modeTexts(demo.siege)
  if (match) displayRace(match)
}
texts()
onLocaleChange(texts)
const invite = new URLSearchParams(location.search).get('rush') || ''
input('code').value = invite
input('nick').value = localStorage.rushNick || ''
if (invite) {
  $('setup').classList.add('invited')
  $('modes').hidden = true
}
let timer = 0
function error(e: unknown) {
  $('message').textContent = fromServer(String(e))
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
  status = ok ? 'rush.online' : 'rush.offline'
  $('status').textContent = t(status)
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
    if (!local) error(t('rush.disconnected'))
  })
  .build()
function watchUrl(siege: boolean) {
  history.replaceState(null, '', '?rush=' + code + (siege ? '&siege' : ''))
}
function watch(room: string) {
  code = room
  sessionStorage.setItem(key + '/room', code)
  watchUrl(demo.siege)
  $('pin').textContent = code

  conn
    .subscriptionBuilder()
    .onApplied(sync)
    .onError(() => error(t('rush.roomUnavailable')))
    .subscribe(tables.rushFrame.where((r) => r.code.eq(code)))
}
async function join(create: boolean) {
  if (!create) enterScreen()
  const name =
    input('nick').value.trim() ||
    t('rush.defaultNick', { n: Math.floor(Math.random() * 1000) })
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
      team: 0,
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
        title: t('rush.shareTitle', { code }),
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
    $('copy').textContent = t('rush.copied')
  } catch {
    prompt(t('rush.roomLink'), location.href)
  }
}
$('rematch').onclick = async () => {
  if (local || match?.phase !== 'done') return
  input('rematch').disabled = true
  try {
    await conn.reducers.rushRematch({ code })
  } catch (e) {
    input('rematch').disabled = false
    error(e)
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
const decodeFrame = frameDecoder()
function sync() {
  const row = Array.from(conn.db.rushFrame.iter()).find((r) => r.code === code)
  if (!row) {
    sessionStorage.removeItem(key + '/room')
    if (match) location.href = '?rush'
    return
  }
  displayRace(decodeFrame(row.state, owner))
}
function displayRace(m: Race) {
  const p = m.pilots.find((p) => p.id === owner)
  if (!p) return
  sound.update(m, p, match, me)
  if (m.phase === 'live' && (!me || match?.phase !== 'live')) {
    $('hint').hidden = false
    heading = aim = p.angle
    $('clock').style.color = m.siege ? tint[p.side] : ''
    briefingStart = performance.now()
    $('introMode').textContent = m.siege
      ? t('rush.formatSiege', { side: sides()[p.side] })
      : t('rush.modeSolo')
    $('introGoal').textContent = goalText(m.siege)
    $('steps').textContent = t(m.siege ? 'rush.briefSiege' : 'rush.briefSolo')
  }
  const counting = !!m.countdown && m.phase === 'live'
  $('race').classList.toggle('briefing-open', counting)
  $('intro').hidden = !counting
  const n = Math.ceil((m.countdown ?? 0) / c.hz)
  $('countdown').hidden = !counting || n > 5
  if (counting && n <= 5 && $('countdown').textContent !== String(n)) {
    $('countdown').textContent = String(n)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('countdown').animate(
        [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }],
        240,
      )
  }
  if (m.phase === 'ready' && match?.phase === 'done') {
    resetPads.forEach((reset) => reset())
    keys.clear()
    firing = tap = false
    x = y = 0
    $('end').hidden = true
    $('race').classList.remove('spectating')
  }
  match = m
  me = p
  const ready = m.phase === 'ready'
  $('setup').hidden = true
  $('room').hidden = !ready
  $('roomGuide').hidden = !ready
  $('lobby').hidden = !ready
  $('race').hidden = ready
  app.classList.toggle('racing', !ready)
  if (ready) {
    $('guideGoal').textContent = goalText(m.siege)
    $('guidePlan').textContent = t(m.siege ? 'rush.planSiege' : 'rush.planSolo')
    $('format').style.color = m.siege ? tint[p.side] : ''
    $('mission').textContent = t(
      m.siege ? 'rush.missionSiege' : 'rush.missionSolo',
      { goal: goalText(m.siege) },
    )
    $('count').textContent = t('rush.count', {
      n: m.pilots.length,
      max: c.slots,
    })
    $('format').textContent = m.siege
      ? t('rush.formatSiege', { side: sides()[p.side] })
      : t('rush.modeSolo')
    const host = p === m.pilots[0]
    $('joined').hidden = host
    $('joinedText').textContent = t('rush.joined', { name: p.name })
    $('guestRoom').textContent = t('rush.code') + ' · ' + code
    $('wait').textContent = t('rush.waitHost', { name: m.pilots[0].name })
    $('invites').hidden = !host
    $('names').replaceChildren(
      ...m.pilots.map((q) => {
        const chip = document.createElement('span')
        chip.textContent = (q === p ? '✓ ' : '') + q.name
        if (m.siege) chip.style.color = tint[q.side]
        if (q === p) chip.className = 'self'
        return chip
      }),
    )
    input('start').disabled = m.pilots.length < 2
    $('start').textContent = t(
      input('start').disabled ? 'rush.waitOpponent' : 'rush.start',
    )
    if (demo.siege !== m.siege) {
      demo.siege = m.siege
      watchUrl(m.siege)
    }
    if (host && $('qr').dataset.url !== location.href) {
      $('qr').dataset.url = location.href
      QR.toCanvas($('qr'), location.href, { width: 186, margin: 4 }).catch(
        error,
      )
    }
    $('start').hidden = !host
    $('wait').hidden = !$('start').hidden
    return
  }
  const remaining = p.dash ?? 0
  input('dash').disabled = !!p.wait || remaining > 0
  $('dashTime').textContent = remaining
    ? Math.ceil(remaining / c.hz) + 's'
    : 'Dash'
  $('dash').style.setProperty(
    '--ready',
    (1 - remaining / (c.hz * c.dashSeconds)) * 100 + '%',
  )
  input('ultimate').disabled = !!p.wait || !!p.cool || p.ammo < c.magazine
  $('cost').textContent = p.ammo + '/' + c.magazine
  $('ultimate').style.setProperty(
    '--ready',
    ((p.ammo + p.refill) / c.magazine) * 100 + '%',
  )
  const order = ranking(m)
  $('unit').textContent = t(m.siege ? 'rush.hq' : 'rush.hp')
  $('resource').textContent = t(m.siege ? 'rush.battery' : 'rush.shield')
  $('charge').textContent = m.siege
    ? p.load + ' / ' + c.capacity
    : p.solar + ' / ' + c.solarCapacity
  ;($('battery') as HTMLMeterElement).value = m.siege
    ? p.load / c.capacity
    : p.solar / c.solarCapacity
  $('cells').hidden = !m.siege
  $('battery').hidden = m.siege
  for (const [i, cell] of Array.from($('cells').children).entries())
    cell.classList.toggle('filled', i < p.load)
  $('race').classList.toggle('spectating', !m.siege && !!p.wait)
  $('pause').hidden = !local || (!m.siege && !!p.wait)
  if (!m.siege) {
    const alive = m.pilots.filter((q) => !q.wait).length
    $('clock').textContent = t('rush.alive', { n: alive })
    $('score').textContent = p.hp + ' / ' + c.survivalHp
    ;($('bank') as HTMLMeterElement).value = p.hp / c.survivalHp
    $('top').textContent = t('rush.topSolo', { kills: p.kills, code })
    const margin = safeRadius(m) - Math.hypot(p.x, p.y)
    const stations = (m.sites ?? [])
      .filter((t) => !polluted(m, t))
      .sort((a, b) => dist(p, a) - dist(p, b))
    const nearby = stationAt(m, p)
    const heal =
      nearby ??
      (p.hp < c.survivalHp
        ? stations.find((t) => t.kind === 'wind')
        : undefined) ??
      (p.solar < c.solarCapacity
        ? stations.find((t) => t.kind === 'solar')
        : undefined)
    const label = t(heal?.kind === 'wind' ? 'rush.targetTurbine' : 'rush.panel')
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
    $('goal').textContent = p.wait ? t('rush.spectator') : goalText(false)
    $('action').textContent = p.wait
      ? t('rush.alive', { n: alive })
      : danger
        ? t('rush.pollution', { arrow })
        : nearby
          ? nearby.ready > m.tick
            ? label +
              ' · ' +
              t('rush.seconds', {
                n: Math.ceil((nearby.ready - m.tick) / c.hz),
              })
            : nearby.kind === 'wind'
              ? p.hp < c.survivalHp
                ? t('rush.healing')
                : t('rush.hpFull')
              : p.solar < c.solarCapacity
                ? t('rush.charging')
                : t('rush.shieldFull')
          : heal
            ? t('rush.heading', {
                arrow,
                target: label,
                distance: Math.round(dist(p, heal)),
              })
            : t('rush.stayInside')
  }
  if (m.siege && p.wait)
    $('action').textContent = t('rush.respawn', {
      seconds: Math.ceil(p.wait / c.hz),
    })
  $('buff').hidden = !p.duration
  $('buff').textContent = t(p.armor ? 'rush.buffArmor' : 'rush.buff', {
    perk: perk(p.buff),
    seconds: Math.ceil(p.duration / c.hz),
    hits: p.armor,
  })
  if (m.siege) {
    const available = [...readyCells(m), ...m.packs]
    const nearest = (
      available.length ? available : m.nodes.length ? m.nodes : m.cores
    ).reduce((a, b) => (dist(p, a) < dist(p, b) ? a : b))
    const ally = m.cores[p.side],
      enemy = m.cores[1 - p.side]
    const open = armed(m, p.side)
    const relays = m.relays.filter((r) => r.side === p.side)
    const completed = relays.filter(activated).length
    $('goal').textContent = open
      ? t('rush.goalSiegeOpen', { hp: enemy.hp })
      : t('rush.goalSiegeRelays', { done: completed })
    const next = relays
      .filter((r) => roomFor(m, r) > 0)
      .sort(
        (a, b) =>
          (open ? 0 : Number(activated(a)) - Number(activated(b))) ||
          dist(p, a) - dist(p, b),
      )[0]
    const dest = p.load && next ? next : open ? enemy : nearest
    const direction = '→↘↓↙←↖↑↗'[
      (Math.round((Math.atan2(dest.y - p.y, dest.x - p.x) * 4) / Math.PI) + 8) %
        8
    ]
    $('clock').textContent = sides()[p.side]
    $('score').textContent = ally.hp + ' / ' + c.maxCoreHp
    ;($('bank') as HTMLMeterElement).value = ally.hp / c.maxCoreHp
    $('top').textContent = t('rush.topSiege', {
      hp: enemy.hp,
      lock: open ? '' : '🔒',
      code,
    })
    $('upgrades').hidden = false
    for (const r of relays) {
      const status = towerStatus(m, r)
      $('progress' + r.kind).textContent = status.badge
      $('effect' + r.kind).textContent = status.value + ' · ' + status.effect
      $('level' + r.kind).style.setProperty(
        '--level',
        status.fraction * 100 + '%',
      )
    }
    if (!p.wait)
      $('action').textContent = t('rush.heading', {
        arrow: direction,
        target:
          dest === enemy
            ? t('rush.targetCore')
            : dest === nearest
              ? t(
                  available.length
                    ? 'rush.targetBattery'
                    : 'rush.targetNextBattery',
                )
              : t('rush.targetRelay', {
                  icon: relayIcons[next.kind],
                  perk: towerName(next.kind),
                }),
        distance: Math.round(dist(p, dest)),
      })
  }
  if (m.phase === 'done') {
    $('hint').hidden = true
    $('end').hidden = false
    $('rematch').hidden = !!local
    input('rematch').disabled = false
    $('winner').textContent = m.siege
      ? m.cores.every((b) => !b.hp)
        ? t('rush.draw')
        : t('rush.teamWins', { side: sides()[m.cores[0].hp ? 0 : 1] })
      : order[0].wait
        ? t('rush.draw')
        : t('rush.pilotWins', { name: order[0].name })
    $('results').replaceChildren(
      ...order.map((q) => {
        const li = document.createElement('li')
        li.textContent = m.siege
          ? t('rush.resultSiege', {
              name: q.name,
              side: sides()[q.side],
              kills: q.kills,
            })
          : t(q.wait ? 'rush.resultEliminated' : 'rush.resultSurvivor', {
              name: q.name,
              kills: q.kills,
            })
        return li
      }),
    )
  }
}
conn.db.rushFrame.onUpdate(sync)
conn.db.rushFrame.onInsert(sync)
conn.db.rushFrame.onDelete(sync)
const keys = new Set<string>()
let firing = false,
  tap = false,
  x = 0,
  y = 0
onkeydown = (e) => {
  if (!match?.countdown) keys.add(e.code)
  if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat)
    dashJump()
  if (e.code === 'KeyE' && !e.repeat) ultimate()
}
onkeyup = (e) => keys.delete(e.code)
onblur = () => {
  resetPads.forEach((reset) => reset())
  keys.clear()
  firing = tap = false
  x = y = 0
}
const active = () =>
  !paused && match?.phase === 'live' && !match.countdown && !me?.wait
function dashJump() {
  if (!active() || input('dash').disabled) return
  const { dx, dy } = movement()
  const angle =
    dx || dy ? Math.atan2(dx, dy) : !touchMode && mouse ? aim : heading
  if (local) {
    local.dash(angle)
    displayRace(local.view())
  } else if (conn.isActive) conn.reducers.rushDash({ code, angle }).catch(error)
}
$('dash').onpointerdown = (e) => {
  if (e.button !== 0) return
  e.preventDefault()
  dashJump()
}
$('dash').onclick = (e) => {
  if (e.detail === 0) dashJump()
}
function ultimate() {
  if (!active() || input('ultimate').disabled) return
  const angle = !touchMode && mouse ? aim : heading
  if (local) {
    local.ultimate(angle)
    displayRace(local.view())
  } else if (conn.isActive) {
    conn.reducers.rushUltimate({ code, angle }).catch(error)
  }
}
// Fire on contact, including a second finger while steering. Keyboard clicks
// have detail zero and do not generate a pointerdown.
$('ultimate').onpointerdown = (e) => {
  if (e.button !== 0) return
  e.preventDefault()
  ultimate()
}
$('ultimate').onclick = (e) => {
  if (e.detail === 0) ultimate()
}
function playSolo() {
  owner = 'local'
  code = 'IA'
  const name = input('nick').value.trim()
  if (name) localStorage.rushNick = name
  local = practice(demo.siege, Number(size.value), name)
  $('pause').hidden = $('replay').hidden = false
  $('again').textContent = t('rush.changeMode')
  $('end').hidden = $('paused').hidden = true
  paused = false
  $('pause').textContent = 'Ⅱ'
  me = undefined
  resetPads.forEach((reset) => reset())
  keys.clear()
  firing = tap = false
  history.replaceState(
    null,
    '',
    '?rush&bots=' + size.value + (demo.siege ? '&siege' : ''),
  )
  displayRace(local.view())
}
function pause() {
  if (!local || match?.phase !== 'live') return
  if (match.countdown || (!match.siege && me?.wait)) return
  paused = !paused
  sound.pause(paused)
  $('paused').hidden = !paused
  $('pause').textContent = paused ? '▶' : 'Ⅱ'
  resetPads.forEach((reset) => reset())
  keys.clear()
  firing = tap = false
  x = y = 0
}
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

let pivot: { x: number; y: number } | undefined
let mouse: { x: number; y: number } | undefined
function pointGun(e: PointerEvent) {
  touchMode = false
  mouse = { x: e.clientX, y: e.clientY }
  if (pivot) aim = gunAngle(mouse, pivot)
}
onpointermove = (e) => {
  if (
    active() &&
    e.pointerType === 'mouse' &&
    !$('dash').contains(e.target as Node) &&
    !$('ultimate').contains(e.target as Node) &&
    !$('fire').classList.contains('pressed')
  ) {
    pointGun(e)
  }
}
$('arena').onpointerdown = (e) => {
  if (active() && e.pointerType === 'mouse' && e.button === 0) {
    pointGun(e)
    firing = tap = true
  }
}
onpointerup = (e) => {
  if (e.pointerType === 'mouse' && !$('fire').classList.contains('pressed'))
    firing = false
}
let touchMode = matchMedia('(pointer:coarse)').matches
const resetPads: (() => void)[] = []
for (const id of ['move', 'fire']) {
  const pad = $(id)
  pad.oncontextmenu = (e) => e.preventDefault()
  let pointer: number | undefined
  function drag(e: PointerEvent) {
    if (id === 'fire') return
    const b = pad.getBoundingClientRect()
    const dx = e.clientX - b.left - b.width / 2,
      dy = e.clientY - b.top - b.height / 2
    const radius = b.width * 0.32,
      length = Math.hypot(dx, dy)
    const scale = length < 4 ? 0 : 1 / Math.max(radius, length)
    x = dx * scale
    y = dy * scale
    if (x || y) heading = Math.atan2(x, y)
    pad.style.setProperty('--x', x * radius + 'px')
    pad.style.setProperty('--y', y * radius + 'px')
  }
  function reset() {
    pointer = undefined
    if (id === 'fire') {
      firing = false
      pad.classList.remove('pressed')
    } else {
      x = y = 0
      pad.style.removeProperty('--x')
      pad.style.removeProperty('--y')
    }
  }
  resetPads.push(reset)
  pad.onpointerdown = (e) => {
    if (!active() || pointer !== undefined) return
    mouse = undefined
    touchMode = true
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    if (id === 'fire') {
      firing = tap = true
      pad.classList.add('pressed')
    } else drag(e)
  }
  pad.onpointermove = (e) => {
    if (pointer === e.pointerId) drag(e)
  }
  pad.onpointerup =
    pad.onpointercancel =
    pad.onlostpointercapture =
      (e) => {
        if (pointer === e.pointerId) reset()
      }
}
const pressed = (...codes: string[]) => Number(codes.some((k) => keys.has(k)))
function movement() {
  if (match?.countdown || me?.wait) return { dx: 0, dy: 0 }
  const dx = x || pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
  const dy = y || pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp')
  if (dx || dy) heading = Math.atan2(dx, dy)
  return { dx, dy }
}
let lastDrive:
  | { dx: number; dy: number; angle: number; fire: boolean; at: number }
  | undefined
setInterval(() => {
  if (paused || match?.phase !== 'live') return
  if (match.countdown) {
    if (local) {
      const remaining = Math.max(
        0,
        Math.ceil(
          (c.briefingSeconds - (performance.now() - briefingStart) / 1000) *
            c.hz,
        ),
      )
      for (let i = match.countdown; i > remaining; i--)
        local.step({ dx: 0, dy: 0, angle: heading, fire: false })
      displayRace(local.view())
    }
    return
  }
  if (me?.wait && !local) return
  const { dx, dy } = movement()
  const fire = firing || tap || keys.has('Space')
  const angle = !touchMode && mouse ? aim : heading
  if (local) {
    local.step({ dx, dy, angle, fire })
    tap = false
    displayRace(local.view())
    return
  }
  if (!conn.isActive) return
  // Send every change immediately. Refresh held inputs before the 400 ms server timeout.
  const now = performance.now()
  if (
    lastDrive &&
    lastDrive.dx === dx &&
    lastDrive.dy === dy &&
    lastDrive.angle === angle &&
    lastDrive.fire === fire &&
    !tap &&
    now - lastDrive.at < 150
  )
    return
  lastDrive = { dx, dy, angle, fire, at: now }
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
let movie: ReturnType<typeof showcase> | undefined
let movieStart = 0
function stopDemo() {
  movie = undefined
  $('cinema').hidden = true
  $('lobby').hidden = false
  app.classList.remove('racing')
  $('watchDemo').focus({ preventScroll: true })
}
$('watchDemo').onclick = () => {
  if (match) return
  movie = showcase(demo.siege)
  $('lobby').hidden = true
  app.classList.add('racing')
  $('cinema').hidden = false
  $('skipDemo').focus()
  movieStart = performance.now()
}
$('skipDemo').onclick = stopDemo
document.addEventListener('keydown', (e) => {
  if (movie && e.code === 'Escape') stopDemo()
})
function frame() {
  if (movie) {
    const shot = movie.sample((performance.now() - movieStart) / 1000)
    if (shot && !match) {
      const { m, p, index, count, progress, caption } = shot
      if ($('caption').textContent !== caption) {
        $('shotIndex').textContent =
          t(m.siege ? 'rush.modeSiege' : 'rush.modeSolo') +
          '   ·   ' +
          (index + 1) +
          ' / ' +
          count
        $('caption').textContent = caption
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          $('cinema').animate(
            [
              { backgroundColor: '#10273799' },
              { backgroundColor: 'transparent' },
            ],
            320,
          )
      }
      $('timeline').style.transform = 'scaleX(' + progress + ')'
      render(m, p, undefined, 0, 0, false, p.angle, true)
      requestAnimationFrame(frame)
      return
    }
    stopDemo()
    if (match) displayRace(match)
  }

  const { dx, dy } = movement()
  if (!match)
    preview(
      demo,
      reducedMotion.matches ? 2 : (performance.now() - previewStart) / 1000,
    )
  pivot = render(
    match ?? demo,
    me,
    mouse,
    dx,
    dy,
    touchMode,
    heading,
    false,
    !match,
  )
  if (mouse && pivot) aim = gunAngle(mouse, pivot)
  requestAnimationFrame(frame)
}
if (!invite && params.has('bots')) playSolo()
frame()
