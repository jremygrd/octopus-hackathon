import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import './hud.css'
import './panels.css'
import './menuMotion.css'
import { leaderboard } from './leaderboard'
import { settings } from './settings'
import { pilotSession } from './pilot'
import { display } from './portraits'
import { DbConnection, tables, type SubscriptionHandle } from './module_bindings'
import {
  initial,
  order,
  step,
  plantOutput,
  stats,
  names,
  plants,
  products,
  ticks,
  cap,
  queueLimit,
  priceOk,
  maxHp,
  mobile,
  combatUnit,
  costTime,
  type Entity,
  type Order,
  type Board,
  type Match,
} from '../../server/src/game'
import { gear, showKit, titles } from './loadout'
import { construction, productionPanel, incomeMeter } from './production'
import { knockout, perspective } from '../../server/src/vision'
import { trainingMatch, lessonStep, type LessonStep } from './tutorial'
import { objective, shortcuts, shortage } from './guidance'
import { world } from './world'
import { introOn, playIntro } from './intro'
import { lobbyMusic } from './lobbyMusic'
import {
  applyTranslations,
  faction,
  fromServer,
  number,
  onLocaleChange,
  t,
} from './i18n/index.ts'

declare const __DEMO_BOARD__: Board
applyTranslations()
playIntro()
lobbyMusic()
const $ = (id: string) => document.getElementById(id)!
const input = (id: string) => $(id) as HTMLInputElement
const button = (id: string) => $(id) as HTMLButtonElement
const format = (n: number) => number(Math.floor(n))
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
  notify(fromServer(e instanceof Error ? e.message : String(e)))
const uri =
  import.meta.env.VITE_SPACETIME_URI || location.origin.replace(/^http/, 'ws')
const database = import.meta.env.VITE_DATABASE || 'surge-frontier'
const key = uri + '/' + database
const pilot = await pilotSession(key)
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
const production = productionPanel(view.locate)
const record = incomeMeter()
const help = $('guide') as HTMLDialogElement
const abandon = $('abandon') as HTMLDialogElement
let practice: Match | undefined,
  practiceTimer = 0,
  lesson = 0
const options = settings((code, level) =>
  conn.reducers.setDifficulty({ code, level }),
)
let instruction: LessonStep | undefined

function renderPractice() {
  if (!practice) return
  match = {
    ...structuredClone(perspective(practice, local)),
    board: practice.board,
  }
  render(match)
}
function startLesson(n: number) {
  if (code || rolling) return
  clearInterval(practiceTimer)
  $('message').hidden = true
  if (n === 1) local = selected === 3 ? 2 : selected
  lesson = n
  options.update(undefined, true)
  practice = trainingMatch(demo, local, n)
  renderPractice()
  practiceTimer = window.setInterval(() => {
    if (
      !practice ||
      !instruction?.run ||
      abandon.open ||
      options.dialog.open ||
      help.open ||
      introOn()
    )
      return
    step(practice)
    renderPractice()
    if (practice.phase === 'done') clearInterval(practiceTimer)
  }, 1000 / ticks)
}
$('sector').textContent = t('page.sector', { n: 101 })
// Changer de langue réécrit les textes du HTML ; le reste est recalculé ici.
onLocaleChange(() => {
  state()
  choose(selected)
  if (match) render(match)
  else $('sector').textContent = t('page.sector', { n: 101 })
})
$('learn').onclick = () => startLesson(1)
$('nextLesson').onclick = () => startLesson(2)
$('help').onclick = () => {
  $('helpTime').textContent = practice
    ? t('hud.trainingPaused')
    : t('hud.multiplayerRuns')
  help.showModal()
  $('help').setAttribute('aria-expanded', 'true')
}
help.onclose = () => $('help').setAttribute('aria-expanded', 'false')
function clearGuidance() {
  help.close()
  abandon.close()
  instruction = undefined
  delete $('app').dataset.tip
  delete $('app').dataset.lesson
  hideReason()
}

function paint(image: HTMLImageElement, kind: string) {
  display(image, view.portrait(local, kind))
}
function resource(
  id: string,
  name: string,
  value: number,
  rate: number,
  history: number[],
) {
  const el = $(id)
  paint(el.querySelector('img')!, id === 'metal' ? 'mine' : 'plant')
  el.querySelector('label')!.textContent = name
  el.querySelector('b')!.textContent = format(value)
  el.querySelector('output')!.textContent = t('hud.rate', {
    n: number(rate, 1),
  })
  const chart = el.querySelector('canvas')!,
    ctx = chart.getContext('2d')!
  ctx.clearRect(0, 0, chart.width, chart.height)
  ctx.fillStyle = id === 'metal' ? '#ffcd70' : '#70efec'
  const peak = Math.max(1, ...history)
  history.forEach((v, i) => {
    const h = 2 + Math.round((v / peak) * 25)
    ctx.globalAlpha = v ? 0.95 : 0.33
    ctx.fillRect(i * 11, 28 - h, 8, h)
  })
}
function preview() {
  view.update(initial('', 101, demo), -1)
}
preview()
input('nick').value =
  localStorage.getItem('surge-name') ||
  t('lobby.defaultNick', { n: Math.floor(100 + Math.random() * 900) })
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
  child('wheel', 'b', '').textContent = name
  const b = child('choices', 'button', 'c' + i)
  b.textContent = name
  b.onclick = () => choose(i)
  return b
})
function choose(i: number) {
  selected = i
  showKit(i, view.portrait)
  choices.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)))
  $('spin').setAttribute('aria-pressed', String(i === 3))
  $('spin').textContent = t(i === 3 ? 'lobby.spinOnEntry' : 'lobby.spin')
  if (i !== 3)
    $('wheel').style.transform = 'rotate(' + (turns * 360 - i * 120) + 'deg)'
}
choose(input('code').value ? 3 : selected)
$('spin').onclick = () => choose(3)
function state() {
  $('connection').classList.toggle('ok', online)
  $('connection').querySelector('span')!.textContent = t(
    online ? 'net.online' : 'net.offline',
  )
  button('create').disabled = button('join').disabled = !online || rolling
  button('learn').disabled = !!code || rolling
  button('start').disabled = !online
  $('setup').inert = rolling
  button('lobbySettings').disabled = rolling
  updateRanks(
    online,
    match?.phase === 'done' && !practice,
    match?.phase === 'playing',
  )
}
async function resumeRoom(room: string) {
  try {
    await conn.reducers.resume({ code: room })
    if (code === room) watch(room)
  } catch (error) {
    if (code !== room || !online) return
    reset()
    report(error)
  }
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
    .onError(() => notify(t('notify.syncLost')))
    .subscribe([
      tables.arena.where((r) => r.code.eq(room)),
      tables.board.where((r) => r.code.eq(room)),
    ])
}
function reset() {
  clearInterval(practiceTimer)
  practice = undefined
  options.update()
  clearGuidance()
  $('message').hidden = true
  ready = false
  sub?.unsubscribe()
  sub = undefined
  match = undefined
  local = -1
  code = ''
  sessionStorage.removeItem(key + '/room')
  $('sector').textContent = t('page.sector', { n: 101 })
  $('app').classList.remove('playing', 'practice')
  $('hud').hidden = $('waiting').hidden = $('result').hidden = true
  $('lobby').hidden = $('setup').hidden = false
  preview()
  choose(selected)
  state()
}
const conn = DbConnection.builder()
  .withUri(uri)
  .withDatabaseName(database)
  .withToken(pilot.token)
  .withAutomaticReconnect()
  .onConnect((_, identity, token) => {
    owner = identity.toHexString()
    pilot.remember(token)
    online = true
    state()
    if (code) resumeRoom(code)
  })
  .onAutomaticReconnect((_, identity, token) => {
    owner = identity.toHexString()
    pilot.remember(token)
    online = true
    state()
    if (code) resumeRoom(code)
  })
  .onConnectError(() => {
    online = false
    state()
    notify(t('notify.connectError'))
  })
  .onDisconnect(() => {
    online = false
    ready = false
    state()
    notify(t('notify.connectionLost'))
  })
  .build()
const updateRanks = leaderboard(conn)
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
  if (match?.phase === 'done') return
  options.update(row)
  match = { ...row, board }
  if (rolling) return
  render(match)
}
async function enter(create: boolean) {
  const name = input('nick').value.trim()
  if (!name) return notify(t('notify.needNick'))
  const room = create
    ? crypto
        .getRandomValues(new Uint32Array(1))[0]
        .toString(36)
        .toUpperCase()
        .padStart(5, '0')
        .slice(-5)
    : input('code').value
  if (!/^[A-Z0-9]{5}$/.test(room)) return notify(t('notify.needCode'))
  const choice = selected
  rolling = true
  state()
  try {
    await conn.reducers.join({
      code: room,
      name,
      choice,
      create,
      level: options.level(),
    })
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
    notify(t('notify.linkCopied'))
  } catch {
    notify(url.href)
  }
}
async function leave() {
  if (practice || !online) return reset()
  button('leave').disabled = true
  try {
    await conn.reducers.leave({ code })
    reset()
  } catch (e) {
    abandon.close()
    report(e)
  } finally {
    button('leave').disabled = false
  }
}
$('stay').onclick = () => abandon.close()
$('leave').onclick = leave
document.querySelectorAll<HTMLButtonElement>('.exit').forEach(
  (b) =>
    (b.onclick = () => {
      if (match?.phase !== 'playing') return leave()
      $('exitInfo').textContent = t(
        practice ? 'exit.practice' : 'exit.multiplayer',
      )
      abandon.showModal()
    }),
)
function send(o: Order) {
  if (practice) {
    if (
      !instruction ||
      instruction.order !== o.kind ||
      (instruction.product && instruction.product !== o.value)
    ) {
      return
    }
    const error = order(practice, local, o)
    if (error) $('detail').textContent = fromServer(error)
    else renderPractice()
    return
  }
  if (!online || !ready || match?.phase !== 'playing') return
  conn.reducers.command({ code, ...o }).catch(report)
}
const orders = Array.from({ length: 5 }, () => {
  const b = child('orders', 'button', 'order') as HTMLButtonElement
  b.innerHTML =
    '<kbd></kbd><span class="duration"></span><img alt=""><i aria-hidden="true"></i><b></b><small></small>'
  return b
})
function isIdleWorker(e: Entity) {
  return e.kind === 'worker' && (e.mode === 'idle' || e.mode === 'hold')
}
function selectWorkers(action: 'allIdle' | 'builder') {
  const workers =
    match?.entities.filter((e) => e.team === local && e.kind === 'worker') ?? []
  const idle = workers.filter(isIdleWorker)
  if (action === 'allIdle' && idle.length > 1) {
    view.select(idle.map((e) => e.id))
    return
  }
  const worker = idle[0] ?? (action === 'builder' ? workers[0] : undefined)
  if (worker) view.locate(worker.id)
  else
    notify(t(workers.length ? 'notify.noIdleWorker' : 'notify.recruitWorker'))
}
$('idle').onclick = () => selectWorkers('allIdle')
$('army').onclick = () => army()
let reasonTimer = 0
let reasonSource: HTMLButtonElement | undefined
const reason = $('reason')
function hideReason() {
  clearTimeout(reasonTimer)
  reason.hidden = true
  reasonSource = undefined
}
function delayHide() {
  clearTimeout(reasonTimer)
  reasonTimer = window.setTimeout(hideReason, 260)
}
function showReason(b: HTMLButtonElement) {
  if (!b.dataset.reason) return hideReason()
  clearTimeout(reasonTimer)
  reasonSource = b
  reason.querySelector('span')!.textContent = b.dataset.reason
  $('chooseBuilder').hidden = !b.dataset.builder
  reason.hidden = false
  const rect = b.getBoundingClientRect()
  reason.style.bottom = innerHeight - rect.top + 3 + 'px'
  reason.style.left =
    Math.max(
      6,
      Math.min(
        innerWidth - reason.offsetWidth - 6,
        rect.x + rect.width / 2 - reason.offsetWidth / 2,
      ),
    ) + 'px'
}
reason.onpointerenter = () => clearTimeout(reasonTimer)
reason.onpointerleave = delayHide
$('chooseBuilder').onclick = () => {
  hideReason()
  selectWorkers('builder')
}
orders.forEach((b) => {
  b.onpointerenter = b.onfocus = () => showReason(b)
  b.onpointerleave = b.onblur = delayHide
})
window.addEventListener('keydown', (e) => {
  if (
    options.dialog.open ||
    match?.phase !== 'playing' ||
    help.open ||
    abandon.open ||
    e.repeat ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return
  const k = e.key.toLowerCase()
  const shortcut = e.code.startsWith('Digit')
    ? e.code.slice(-1)
    : k.toUpperCase()
  if (/^[1-5R]$/.test(shortcut))
    orders.find((b) => !b.hidden && b.dataset.key === shortcut)?.click()
  if (k === 'o') selectWorkers('allIdle')
  if (k === ' ') {
    e.preventDefault()
    view.home()
  }
  if (k === 'escape') {
    if (view.mode) view.setMode('')
    else if (!reason.hidden) hideReason()
    else if (view.current().length) view.select([])
    else {
      e.preventDefault()
      document.querySelector<HTMLButtonElement>('#timebar .exit')!.click()
    }
  }
  if (k === 'a' && view.current().some(combatUnit)) view.setMode('advance')
  if (k === 's' && view.current().some(mobile)) view.command('stop')
  if (k === 'p' && view.current().some(combatUnit)) view.command('patrol')
  if (k === 'f2') {
    e.preventDefault()
    army()
  }
})
function army() {
  if (match)
    view.select(
      match.entities
        .filter((e) => e.team === local && combatUnit(e))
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
  if (!play) {
    clearGuidance()
    $('message').hidden = true
  }
  if (practice && play) $('app').dataset.lesson = String(lesson)
  $('nextLesson').hidden = !(
    practice &&
    lesson === 1 &&
    m.phase === 'done' &&
    m.winner === local
  )
  $('app').classList.toggle('playing', play)
  $('app').classList.toggle('practice', !!practice)
  if ($('lobby').hidden !== play || !play)
    updateRanks(online, m.phase === 'done' && !practice, play)
  $('lobby').hidden = play
  $('setup').hidden = true
  $('hud').hidden = !play
  $('waiting').hidden = m.phase !== 'lobby'
  $('result').hidden = m.phase !== 'done'
  $('sector').textContent = t('page.sector', { n: m.seed })
  const delivered = view.update(m, local, !!practice)
  const energy =
    m.entities.filter(
      (e) => e.team === local && e.kind === 'plant' && e.mode !== 'site',
    ).length * plantOutput
  const rates = record(
    m.step,
    delivered,
    energy,
    !play || m.code !== $('hud').dataset.room,
  )
  $('hud').dataset.room = m.code
  if (!play) {
    showKit(local, view.portrait)
    $('room').textContent = m.code
    seats.forEach(
      (s, i) =>
        (s.lastElementChild!.textContent =
          i === local
            ? t('lobby.seatYou', { name: m.players[i].name })
            : m.players[i].name || t('lobby.seatFree')),
    )
    $('win').textContent =
      m.winner < 0
        ? t('result.draw')
        : m.winner === local
          ? t('result.victory')
          : t('result.defeat', { winner: names[m.winner] })
    $('scores').textContent =
      m.winner < 0
        ? t('result.allDestroyed')
        : t('result.lastStanding', { n: Math.floor(m.step / ticks) })
    if (m.winner === knockout) {
      $('win').textContent = t('result.ko')
      $('scores').textContent = t('goal.hqDestroyed')
    }
    if (practice && m.phase === 'done' && m.winner === local) {
      $('win').textContent = t('result.victory')
      $('scores').textContent = t(
        lesson === 1 ? 'result.lesson1' : 'result.lesson2',
      )
    }
    return
  }
  const seconds = Math.floor(m.step / ticks)
  $('clock').textContent = [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  $('hud').className = 'c' + local
  resource('metal', t('hud.metal'), p.metal, rates.metal, rates.metalHistory)
  resource(
    'energy',
    faction(local, 'product'),
    p.energy,
    rates.energy,
    rates.energyHistory,
  )
  headers.forEach((el, i) => {
    const h = m.entities.find((e) => e.kind === 'hq' && e.team === i)
    el.hidden = !!practice && !m.players[i].alive
    el.textContent =
      names[i] +
      ' ' +
      (h
        ? t('hud.percent', { n: Math.floor((100 * h.hp) / maxHp(h)) })
        : m.players[i].alive
          ? '?'
          : '×')
    el.style.setProperty(
      '--remaining',
      h ? (100 * h.hp) / maxHp(h) + '%' : '0%',
    )
    el.classList.toggle('unknown', !h && m.players[i].alive)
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
    selected = view.current(),
    group =
      !practice && !selected.length
        ? own.filter((e) => e.kind === 'hq')
        : selected,
    u = group[0],
    mode = view.mode
  const items = gear(local)
  const title = titles(local)
  production(own, u, title, paint)
  const idle = units.filter(isIdleWorker)
  $('idle').hidden = !!practice || !idle.length
  if (!$('idle').hidden) {
    paint($('idle').querySelector('img')!, 'worker')
    $('idle').querySelector('b')!.textContent = String(idle.length)
    $('idle').setAttribute('aria-label', t('idle.aria', { n: idle.length }))
  }
  // Sans clavier, F2 n'existe pas : un bouton tactile sélectionne l'armée.
  const troops = units.filter(combatUnit).length
  $('army').hidden = !!practice || !troops
  if (troops) {
    paint($('army').querySelector('img')!, 'army')
    $('army').querySelector('b')!.textContent = String(troops)
    $('army').setAttribute('aria-label', t('army.aria', { n: troops }))
  }
  if (practice) {
    instruction = lessonStep(m, local, lesson, group, mode)
    $('app').dataset.tip = instruction.focus
    $('queueDetail').hidden = true
  }
  const portrait = $('portrait') as HTMLImageElement
  portrait.hidden = !u
  if (u)
    paint(
      portrait,
      group.length === 1
        ? u.kind
        : group.every((e) => e.kind === 'worker')
          ? 'worker'
          : 'army',
    )
  const hp = group.reduce((n, e) => n + e.hp, 0),
    max = group.reduce((n, e) => n + maxHp(e), 0)
  $('integrity').hidden = !max
  $('integrity').style.setProperty('--hp', (max ? (100 * hp) / max : 0) + '%')
  const reserved = own.reduce((n, e) => n + e.queue.length, 0)
  const full = units.length + reserved >= cap
  const states: Record<string, string> = {
    idle: t('state.idle'),
    hold: t('state.hold'),
    move: t('state.move'),
    attack: t('state.attack'),
    defend: t('state.defend'),
    advance: t('state.advance'),
    patrol: t('state.patrol'),
    mine: t(u?.cargo ? 'state.mineReturn' : 'state.mine'),
    build: t(u?.work ? 'state.build' : 'state.buildGo'),
    site: t('state.site'),
  }
  $('company').textContent = t('hud.company', {
    company: names[local],
    count: units.length + (reserved ? ' + ' + reserved : ''),
    cap,
  })
  $('action').textContent = !own.length
    ? t('hud.hqDestroyed')
    : !u
      ? t('hud.noSelection')
      : group.length > 1
        ? t('hud.units', { n: group.length })
        : title[u.kind] +
          ' · ' +
          (u.queue.length ? t('state.producing') : states[u.mode])
  $('health').textContent = !u
    ? practice
      ? ''
      : t('hud.selectHint')
    : u.mode === 'site'
      ? t('hud.siteProgress', {
          n: Math.floor((100 * u.work) / costTime(u.kind)),
          label: construction(u, own).label,
        })
      : t('hud.hp', { hp, max }) +
        (group.length === 1 && u.kind === 'worker'
          ? ' · ' + t('hud.cargo', { n: u.cargo })
          : '')
  let count = 0
  function add(
    icon: string,
    label: string,
    sub: string,
    tip: string,
    fn: () => void,
    blocked = '',
    active = false,
    canSelectWorker = false,
  ) {
    const b = orders[count++]
    const key = shortcuts[icon]
    const message = !online && !practice ? t('order.offline') : blocked
    b.hidden = false
    b.dataset.icon = icon
    b.dataset.key = key
    b.dataset.reason = message
    b.dataset.builder = canSelectWorker ? 'yes' : ''
    b.setAttribute('aria-disabled', String(!!message))
    b.setAttribute('aria-label', [label, sub, message || tip, key].join(' · '))
    b.classList.toggle('active', active)
    b.title = message ? '' : tip
    b.onclick = message
      ? () => showReason(b)
      : () => {
          hideReason()
          fn()
        }
    b.querySelector('kbd')!.textContent = key
    b.querySelector('.duration')!.textContent = stats[icon]
      ? t('order.seconds', { n: stats[icon].time })
      : ''
    const img = b.querySelector('img')!
    img.hidden = icon === 'stop'
    if (!img.hidden) paint(img, icon === 'patrol' ? 'hq' : icon)
    b.querySelector('b')!.textContent = label
    b.querySelector('small')!.textContent = sub
  }
  function product(kind: string, tip: string) {
    if (instruction && instruction.product !== kind) return
    const s = stats[kind],
      train = !!s.speed
    const price = s.energy
      ? t('order.priceBoth', {
          metal: s.metal,
          energy: s.energy,
          product: faction(local, 'product'),
        })
      : t('order.priceMetal', { metal: s.metal })
    const missing = shortage(kind, p, local, own)
    const limit =
      !train && !units.some((e) => e.kind === 'worker')
        ? t('goal.recruit')
        : train && full
          ? t('order.populationLimit')
          : train && u.queue.length >= queueLimit
            ? t('order.queueFull')
            : !train && own.length - units.length >= 16
              ? t('order.buildingLimit')
              : ''
    add(
      kind,
      title[kind],
      price,
      t(train ? 'order.trainTip' : 'order.buildTip', {
        name: title[kind],
        tip,
        time: s.time,
        price,
      }),
      () =>
        train
          ? view.command('train', kind, undefined, 0, [u.id])
          : view.setMode(kind),
      mode === kind ? '' : limit || missing,
      mode === kind,
      !limit && !!missing && units.some((e) => e.kind === 'worker'),
    )
  }
  if (u && u.mode !== 'site') {
    if (u.kind === 'factory') {
      product('scout', t('order.scoutTip'))
      product('tank', items[2].info)
    }
    if (
      (!practice && u.kind === 'hq') ||
      group.some((e) => e.kind === 'worker')
    ) {
      product('factory', t('order.factoryTip'))
      product(
        'plant',
        t('order.plantTip', {
          n: plantOutput,
          product: faction(local, 'product'),
        }),
      )
      product('tower', items[1].info)
    }
    if (u.kind === 'hq') product('worker', items[0].info)
    const soldiers = group.filter(combatUnit)
    if (soldiers.length && !practice) {
      add(
        'patrol',
        t('order.patrol'),
        t('order.patrolSub'),
        t('order.patrolTip'),
        () => view.command('patrol'),
        '',
        soldiers.every((e) => e.mode === 'patrol'),
      )
      add('stop', t('order.stop'), t('order.stopSub'), t('order.stopTip'), () =>
        view.command('stop'),
      )
    }
  }
  for (const b of orders.slice(count)) {
    b.hidden = true
    b.onclick = null
    b.classList.remove('active')
  }
  if (reasonSource && (reasonSource.hidden || !reasonSource.dataset.reason))
    hideReason()
  else if (reasonSource)
    reason.querySelector('span')!.textContent = reasonSource.dataset.reason!
  const [hint, detail] = instruction
    ? [instruction.title, instruction.detail]
    : objective(m, local, own, u, mode, title)
  const label = instruction
    ? t('goal.mission', {
        n: lesson,
        state: t(instruction.run ? 'goal.running' : 'goal.paused'),
      })
    : t('goal.label')
  if ($('goalLabel').textContent !== label) $('goalLabel').textContent = label
  if ($('hint').textContent !== hint) $('hint').textContent = hint
  if ($('detail').textContent !== detail) $('detail').textContent = detail
}
