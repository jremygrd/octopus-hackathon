import { t } from './i18n/index.ts'
import { tables, type DbConnection, type SubscriptionHandle } from './module_bindings'
import { ranking } from './ranking'

function table(scores: ReturnType<typeof ranking>, compact: boolean) {
  const el = document.createElement('table')
  el.className = 'standings'
  const head = el.createTHead().insertRow()
  for (const label of [t('ranking.rank'), t('ranking.pilot'), t('ranking.wins'), t('ranking.played'), t('ranking.rate')].slice(
    0,
    compact ? 4 : 5,
  )) {
    const th = document.createElement('th')
    th.scope = 'col'
    th.textContent = label
    head.append(th)
  }
  const body = el.createTBody()
  for (const [i, score] of scores.entries()) {
    if (compact && i >= 3 && !score.mine) continue
    const row = body.insertRow()
    row.classList.toggle('mine', score.mine)
    row.insertCell().textContent = '#' + score.rank
    const name = row.insertCell()
    name.textContent = score.name
    if (score.mine) {
      const me = document.createElement('small')
      me.textContent = t('ranking.me')
      name.append(me)
    }
    row.insertCell().textContent = String(score.wins)
    row.insertCell().textContent = String(score.played)
    if (!compact)
      row.insertCell().textContent =
        Math.round((100 * score.wins) / score.played) + ' %'
  }
  return el
}

export function leaderboard(conn: DbConnection) {
  const dialog = document.querySelector<HTMLDialogElement>('#leaderboard')!
  const list = document.getElementById('rankingList')!
  const summary = document.getElementById('rankingSummary')!
  const podium = document.getElementById('podium')!
  let sub: SubscriptionHandle | undefined
  let online = false,
    ready = false,
    failed = false
  function paint() {
    const scores = ranking(Array.from(conn.db.standings.iter()))
    const status =
      !online || failed
        ? t('ranking.unavailable')
        : !ready
          ? t('ranking.loading')
          : !scores.length
            ? t('ranking.empty')
            : ''
    if (dialog.open) list.replaceChildren(status || table(scores, false))
    if (!podium.hidden) summary.replaceChildren(status || table(scores, true))
  }
  let frame = 0
  function refresh() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        paint()
      })
  }
  conn.db.standings.onInsert(refresh)
  conn.db.standings.onUpdate(refresh)
  conn.db.standings.onDelete(refresh)
  function sync() {
    if (!dialog.open && podium.hidden) {
      sub?.unsubscribe()
      sub = undefined
      ready = failed = false
      return
    }
    if (online && !sub) {
      failed = false
      sub = conn
        .subscriptionBuilder()
        .onApplied(() => {
          ready = true
          refresh()
        })
        .onError(() => {
          failed = true
          sub = undefined
          refresh()
        })
        .subscribe([tables.standings])
    }
    paint()
  }
  document.getElementById('openRanks')!.onclick = document.getElementById(
    'allRanks',
  )!.onclick = () => {
    dialog.showModal()
    sync()
    list.scrollTop = 0
  }
  dialog.onclose = sync
  return (connected: boolean, result: boolean, playing: boolean) => {
    online = connected
    if (playing) dialog.close()
    podium.hidden = !result
    sync()
  }
}
