import './objective.css'
import { t } from './i18n/index.ts'

// A non-blocking briefing. Each match owns its timer so a replay can restart it.
export function objective(parent: HTMLElement) {
  const panel = document.createElement('section')
  panel.className = 'briefing'
  panel.hidden = true
  panel.setAttribute('role', 'status')
  const mode = document.createElement('small'),
    title = document.createElement('strong'),
    steps = document.createElement('p')
  panel.append(mode, title, steps)
  parent.append(panel)
  let timer = 0
  function hide() {
    window.clearTimeout(timer)
    panel.hidden = true
    parent.classList.remove('briefing-open')
  }
  function show(label: string, goal: string, detail: string) {
    hide()
    mode.textContent = t('objective.label', { mode: label })
    title.textContent = goal
    steps.textContent = detail
    panel.hidden = false
    parent.classList.add('briefing-open')
    timer = window.setTimeout(hide, 6500)
  }
  return { show, hide }
}
