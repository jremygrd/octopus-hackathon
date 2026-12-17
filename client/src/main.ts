import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import '@fontsource/barlow/latin-500.css'
import './style.css'
import './hud.css'
import { objective } from './objective'
import { display } from './portraits'
import {
  DbConnection,
  tables,
  type SubscriptionHandle,
} from './module_bindings'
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
  type Order,
  type Board,
  type Match,
} from '../../server/src/game'
import { gear, showKit, titles } from './loadout'
import { construction, productionPanel, incomeMeter } from './production'
import { perspective } from '../../server/src/vision'
import { trainingMatch, tutorial } from './tutorial'
import { world } from './world'
import {
  applyTranslations,
  faction,
  fromServer,
  languagePicker,
  number,
  onLocaleChange,
  t,
} from './i18n/index.ts'

declare const __DEMO_BOARD__: Board
applyTranslations()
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
const guide = tutorial()
const briefing = objective($('hud'))
const strategyGoal = child('hud', 'div', 'mission')
strategyGoal.id = 'strategy-goal'
let practice: Match | undefined,
  practiceTimer = 0

function renderPractice() {
  if (!practice) return
  // Le rendu compare deux instantanés pour les effets de combat et de récolte.
  match = {
    ...structuredClone(perspective(practice, local)),
    board: practice.board,
  }
  render(match)
}
$('connection').append(languagePicker())
$('sector').textContent = t('page.sector', { n: 101 })
// Changer de langue réécrit les textes du HTML ; le reste est recalculé ici.
onLocaleChange(() => {
  state()
  choose(selected)
  guide.refresh()
  if (match) render(match)
  else $('sector').textContent = t('page.sector', { n: 101 })
})
$('learn').onclick = () => {
  if (code || rolling || practice) return
  local = selected === 3 ? Math.floor(Math.random() * names.length) : selected
  practice = trainingMatch(demo, local)
  renderPractice()
  guide.open(local, true)
  practiceTimer = window.setInterval(() => {
    if (!practice) return
    step(practice)
    renderPractice()
    if (practice.phase === 'done') clearInterval(practiceTimer)
  }, 1000 / ticks)
}
$('help').onclick = () => {
  if (guide.started) guide.toggle()
  else guide.open(local, !!practice)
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
  guide.reset()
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
      t('notify.connectError'),
    )
  })
  .onDisconnect(() => {
    online = false
    ready = false
    state()
    notify(t('notify.connectionLost'))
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
  if (!name) return notify(t('notify.needNick'))
  const room = create
    ? crypto
        .getRandomValues(new Uint32Array(1))[0]
        .toString(36)
        .toUpperCase()
        .padStart(5, '0')
        .slice(-5)
    : input('code').value
  if (!/^[A-Z0-9]{5}$/.test(room))
    return notify(t('notify.needCode'))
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
    notify(t('notify.linkCopied'))
  } catch {
    notify(url.href)
  }
}
document.querySelectorAll<HTMLButtonElement>('.exit').forEach(
  (b) =>
    (b.onclick = async () => {
      if (practice) return reset()
      if (
        match?.phase === 'playing' &&
        !confirm(t('exit.confirmAi'))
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
  if (practice) {
    const error = order(practice, local, o)
    if (error) notify(error)
    else renderPractice()
    return
  }
  if (!online || !ready || match?.phase !== 'playing') return
  conn.reducers.command({ code, ...o }).catch(report)
}
const orders = Array.from({ length: 6 }, (_, i) => {
  const b = child('orders', 'button', 'order') as HTMLButtonElement
  b.innerHTML =
    '<kbd>' +
    (i + 1) +
    '</kbd><span class="duration"></span><img alt=""><i aria-hidden="true"></i><b></b><small></small>'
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
  if (/^[1-9]$/.test(k)) orders[Number(k) - 1]?.click()
  if (k === ' ') {
    e.preventDefault()
    view.home()
  }
  if (k === 'escape') {
    if (view.mode) view.setMode('')
    else if (guide.visible) guide.hide()
    else view.select([])
  }
  if (k === 'a' && view.current().some(mobile)) view.setMode('advance')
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
  if (!play) guide.reset()
  if (play && $('hud').hidden)
    briefing.show(t('page.brand'), t('briefing.goal'), t('briefing.goalDo'))
  if (!play) briefing.hide()
  strategyGoal.textContent = p?.alive
    ? t('goal.destroyHqs', {
        n: m.players.filter((q, i) => i !== local && !q.alive).length,
      })
    : t('goal.hqDestroyed')
  $('app').classList.toggle('playing', play)
  $('app').classList.toggle('practice', !!practice)
  $('lobby').hidden = play
  $('setup').hidden = true
  $('hud').hidden = !play
  $('waiting').hidden = m.phase !== 'lobby'
  $('result').hidden = m.phase !== 'done'
  $('sector').textContent = t('page.sector', { n: m.seed })
  const delivered = view.update(m, local)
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
          : t('result.winner', { winner: names[m.winner] })
    $('scores').textContent =
      m.winner < 0
        ? t('result.allDestroyed')
        : t('result.lastStanding', { n: Math.floor(m.step / ticks) })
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
    group = view.current(),
    u = group[0],
    mode = view.mode
  const items = gear(local)
  const title = titles(local)
  production(own, u, title, paint)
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
    ? t('hud.selectHint')
    : u.mode === 'site'
      ? t('hud.siteProgress', {
          n: Math.floor((100 * u.work) / costTime(u.kind)),
          label: construction(u, own).label,
        })
      : t('hud.hp', { hp, max }) +
        (group.length === 1 && u.kind === 'worker'
          ? ' · ' + t('hud.cargo', { n: u.cargo })
          : '')
  const hint = (a: string, b: string) => {
    $('hint').textContent = a
    $('detail').textContent = b
  }
  let count = 0
  function add(
    label: string,
    sub: string,
    icon: string,
    fn: () => void,
    disabled = false,
    tip = '',
    active = false,
  ) {
    const b = orders[count++]
    b.hidden = false
    b.disabled = disabled || (!online && !practice)
    b.onclick = fn
    b.title = tip || label
    b.setAttribute('aria-label', label + ' · ' + sub)
    b.classList.toggle('active', active)
    b.querySelector('.duration')!.textContent = ''
    const img = b.querySelector('img')!
    b.dataset.icon = icon
    img.hidden = icon === 'assault' || icon === 'stop'
    if (!img.hidden) paint(img, icon === 'patrol' ? 'hq' : icon)
    b.querySelector('b')!.textContent = label
    b.querySelector('small')!.textContent = sub
  }
  function product(kind: string, tip: string) {
    const s = stats[kind],
      train = !!s.speed,
      afford = priceOk(p, kind)
    const price = s.energy
      ? t('order.priceBoth', {
          metal: s.metal,
          energy: s.energy,
          product: faction(local, 'product'),
        })
      : t('order.priceMetal', { metal: s.metal })
    const action = t(train ? 'order.train' : 'order.build', {
      name: title[kind],
    })
    add(
      title[kind],
      price,
      kind,
      () => (train ? view.command('train', kind) : view.setMode(kind)),
      (!afford && mode !== kind) ||
        (train && (full || u.queue.length >= queueLimit)),
      train && full
        ? t('order.populationLimit')
        : train && u.queue.length >= queueLimit
          ? t('order.queueFull')
          : t('order.fullTip', { action, tip, time: s.time, price }),
      mode === kind,
    )
    const button = orders[count - 1]
    button.setAttribute(
      'aria-label',
      t('order.aria', { action, price, time: s.time }),
    )
    button.querySelector('.duration')!.textContent = t('order.seconds', {
      n: s.time,
    })
  }
  const workers = group.some((u) => u.kind === 'worker')
  const soldiers = group.filter(combatUnit)
  const patrolling =
    soldiers.length > 0 && soldiers.every((e) => e.mode === 'patrol')
  if (!own.length)
    hint(t('hint.inProgress'), t('hint.inProgressDo'))
  else if (!u)
    hint(t('hint.clickMap'), t('hint.clickMapDo'))
  else if (u.mode === 'site')
    hint(t('hint.reinforce'), t('hint.reinforceDo'))
  else if (u.kind === 'hq' || u.kind === 'factory') {
    if (u.kind === 'hq') product('worker', items[0].info)
    else {
      product('scout', t('order.scoutTip'))
      product('tank', items[2].info)
    }
    hint(
      t(u.kind === 'hq' ? 'hint.recruit' : 'hint.produce'),
      t('hint.rallyDo'),
    )
  } else if (mobile(u)) {
    if (workers) {
      product('factory', t('order.factoryTip'))
      product(
        'plant',
        t('order.plantTip', {
          n: plantOutput,
          product: faction(local, 'product'),
        }),
      )
      product('tower', items[1].info)
      if (u.mode === 'build')
        hint(t('goal.building'), t('hint.buildingDo'))
      else if (u.mode === 'hold')
        hint(t('hint.workerHold'), t('hint.workerHoldDo'))
      else if (!own.some((e) => e.kind === 'factory'))
        hint(t('goal.factory'), t('hint.factoryDo'))
      else
        hint(
          t('hint.mine'),
          t('hint.mineDo', { plant: faction(local, 'plant') }),
        )
    } else if (patrolling)
      hint(t('goal.patrolling'), t('hint.patrolDo'))
    else
      hint(t('hint.order'), t('hint.orderDo'))
    add(
      t('order.assault'),
      t('order.assaultSub'),
      'assault',
      () => view.setMode('advance'),
      false,
      t('order.assaultTip'),
      mode === 'advance',
    )
    add(t('order.stop'), t('order.stopKey'), 'stop', () =>
      view.command('stop'),
    )
    if (soldiers.length)
      add(
        t('order.patrol'),
        t('order.patrolKeys'),
        'patrol',
        () => view.command('patrol'),
        false,
        t('order.patrolContinuousTip'),
        patrolling,
      )
  } else if (u.kind === 'plant')
    hint(
      t('order.plantTip', {
        n: plantOutput,
        product: faction(local, 'product'),
      }),
      t('hint.plantDo'),
    )
  else hint(t('hint.defense'), items[1].info)
  if (mode)
    hint(
      mode === 'advance'
        ? t('hint.chooseTarget')
        : t('goal.placing', { name: title[mode] }),
      t(
        mode === 'advance'
          ? 'goal.assaultDo'
          : priceOk(p, mode)
            ? 'hint.placeOk'
            : 'hint.placeNoResources',
      ),
    )
  for (const b of orders.slice(count)) {
    b.hidden = b.disabled = true
    b.onclick = null
  }
}
