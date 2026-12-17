import {
  costTime,
  ticks,
  queueLimit,
  type Entity,
} from '../../server/src/game.ts'
import { number, t } from './i18n/index.ts'

// Seuls les ouvriers qui ont réellement contribué au dernier pas accélèrent le chantier.
export function construction(site: Entity, entities: Entity[]) {
  const builders = entities.filter(
    (e) => e.mode === 'build' && e.target === site.id,
  )
  const active = builders.filter((e) => e.work > 0).length
  const total = costTime(site.kind)
  return {
    active,
    progress: site.work / total,
    label: active
      ? '×' +
        active +
        ' · ' +
        t('order.seconds', {
          n: Math.ceil((total - site.work) / (ticks * active)),
        })
      : t(builders.length ? 'site.onTheWay' : 'site.waiting'),
  }
}

// Le serveur garde l'unité en tête de file tant qu'il ne trouve pas de sortie.
export function schedule({ queue, work }: Pick<Entity, 'queue' | 'work'>) {
  if (!queue.length) return
  const duration = costTime(queue[0])
  const blocked = work >= duration
  let remaining = -work
  const jobs = queue.map((kind) => {
    remaining += costTime(kind)
    return { kind, seconds: blocked ? null : Math.ceil(remaining / ticks) }
  })
  return {
    jobs,
    blocked,
    perMinute: blocked ? 0 : (60 * ticks) / duration,
    progress: Math.min(1, work / duration),
    total: jobs[jobs.length - 1].seconds,
  }
}

export function productionPanel(locate: (id: number) => void) {
  const panel = document.getElementById('production')!
  const toggle = document.getElementById('productionToggle')!
  const count = document.getElementById('productionCount')!
  const list = document.getElementById('productionList')!
  const detail = document.getElementById('queueDetail')!
  const title = document.getElementById('queueTitle')!
  const total = document.getElementById('queueTotal')!
  const slots = document.getElementById('queueSlots')!
  const cycle = document.querySelector<HTMLElement>('#cycle i')!
  const rate = document.querySelector<HTMLElement>('#throughput span')!
  const percent = document.querySelector<HTMLElement>('#throughput b')!
  const rows = new Map<number, HTMLButtonElement>()
  toggle.onclick = () => {
    list.hidden = !list.hidden
    toggle.setAttribute('aria-expanded', String(!list.hidden))
  }
  const cells = Array.from({ length: queueLimit }, () => {
    const cell = document.createElement('li')
    cell.innerHTML = '<img alt=""><span></span><b></b>'
    slots.append(cell)
    return cell
  })
  function row(id: number) {
    const el = document.createElement('button')
    el.className = 'productionRow'
    el.dataset.id = String(id)
    el.innerHTML =
      '<img alt=""><span class="source"></span><small></small><strong></strong><b></b><span class="track"><i></i></span><span class="cadence"></span>'
    el.onclick = () => locate(id)
    rows.set(id, el)
    list.append(el)
    return el
  }
  return function update(
    own: Entity[],
    selected: Entity | undefined,
    names: Record<string, string>,
    paint: (img: HTMLImageElement, kind: string) => void,
  ) {
    const active = own.filter((e) => e.queue.length)
    panel.hidden = !active.length
    detail.hidden = !selected?.queue.length
    document.getElementById('goal')!.hidden = !detail.hidden
    for (const [id, el] of rows)
      if (!active.some((e) => e.id === id)) {
        el.remove()
        rows.delete(id)
      }
    if (!active.length) {
      list.hidden = false
      toggle.setAttribute('aria-expanded', 'true')
      return
    }
    count.textContent = String(
      active.reduce((sum, e) => sum + e.queue.length, 0),
    )
    const factories = own.filter((e) => e.kind === 'factory')
    for (const producer of active) {
      const {
        jobs,
        progress,
        blocked,
        perMinute,
        total: seconds,
      } = schedule(producer)!
      const job = jobs[0]
      const source =
        producer.kind === 'hq'
          ? t('unit.hq')
          : t('queue.factory', { n: factories.indexOf(producer) + 1 })
      const el = rows.get(producer.id) ?? row(producer.id)
      el.setAttribute('aria-pressed', String(selected === producer))
      el.classList.toggle('blocked', blocked)
      el.title = t('queue.focus', { source })
      paint(el.querySelector('img')!, job.kind)
      const cadence = t('queue.rate', { n: number(perMinute, 1) })
      const pct = t('hud.percent', { n: Math.floor(progress * 100) })
      el.querySelector('.cadence')!.textContent = pct + '　·　' + cadence
      el.querySelector('.source')!.textContent = source
      el.querySelector('small')!.textContent =
        jobs.length === queueLimit
          ? t('queue.full')
          : t('queue.count', { n: jobs.length, max: queueLimit })
      el.querySelector('strong')!.textContent = names[job.kind]
      el.querySelector('b')!.textContent = blocked
        ? t('queue.blocked')
        : t('order.seconds', { n: job.seconds! })
      const fill = el.querySelector('i')!
      fill.style.transitionProperty = progress === 0 ? 'none' : 'transform'
      fill.style.transform = 'scaleX(' + progress + ')'
      if (producer !== selected) continue
      cycle.style.transform = fill.style.transform
      cycle.style.transitionProperty = fill.style.transitionProperty
      percent.textContent = pct
      rate.textContent = t('queue.cadence', { rate: cadence })
      title.textContent = blocked
        ? t('queue.unblock')
        : t('queue.count', { n: jobs.length, max: queueLimit })
      total.textContent = blocked
        ? t('queue.waiting')
        : t('queue.endsIn', { n: seconds! })
      cells.forEach((cell, i) => {
        const item = jobs[i]
        cell.classList.toggle('empty', !item)
        cell.setAttribute('aria-hidden', String(!item))
        if (!item) {
          cell.title = ''
          return
        }
        paint(cell.querySelector('img')!, item.kind)
        cell.querySelector('span')!.textContent = names[item.kind]
        cell.querySelector('b')!.textContent =
          item.seconds === null ? '—' : t('order.seconds', { n: item.seconds })
        cell.title =
          item.seconds === null
            ? t('queue.itemWaiting', { name: names[item.kind] })
            : t('queue.itemIn', { name: names[item.kind], n: item.seconds })
      })
    }
  }
}

// Les dépenses n'affectent pas le débit. Seules les cargaisons effectivement
// déchargées sont comptées, y compris si plusieurs ouvriers arrivent ensemble.
export function incomeMeter() {
  let since = 0
  let history: { step: number; metal: number; energy: number }[] = []
  return function record(
    step: number,
    delivered: number,
    energy: number,
    reset = false,
  ) {
    if (reset || !history.length || step < since) {
      history = []
      since = step
    }
    const last = history.at(-1)
    if (last?.step === step) {
      last.metal += delivered
      last.energy = energy
    } else history.push({ step, metal: delivered, energy })
    const start = Math.max(since, step - 10 * ticks)
    history = history.filter(
      (sample) => sample.step > start || sample.step === step,
    )
    const metal = Array<number>(10).fill(0),
      power = Array<number>(10).fill(0)
    for (const sample of history) {
      const index = 9 - Math.floor((step - sample.step) / ticks)
      metal[index] += sample.metal
      power[index] = sample.energy
    }
    return {
      metal:
        (metal.reduce((sum, n) => sum + n, 0) * ticks) /
        Math.max(ticks, step - start),
      energy,
      metalHistory: metal,
      energyHistory: power,
    }
  }
}
