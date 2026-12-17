import { languagePicker, t, onLocaleChange } from './i18n/index.ts'
import { difficulties } from '../../server/src/difficulty'
import { playIntro } from './intro'

type Room = { code: string; phase: string; level: number; isHost: boolean }
export function settings(
  change: (code: string, level: number) => Promise<void>,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#settings')!
  languagePicker(dialog.querySelector<HTMLSelectElement>('#language')!)
  const access = document.getElementById('levelAccess')!
  const storage = 'surge-difficulty'
  const saved = Number(localStorage.getItem(storage))
  let preference = difficulties[saved] ? saved : 0
  let room: Room | undefined
  let training = false,
    pending = false
  const labels = ['settings.easy', 'settings.normal', 'settings.hard'] as const
  const buttons = difficulties.map((_, level) => {
    const button = document.createElement('button')
    button.dataset.i18n = labels[level]
    button.textContent = t(labels[level])
    button.onclick = async () => {
      if (room && room.phase !== 'done') {
        pending = true
        paint()
        try {
          await change(room.code, level)
        } catch {
          pending = false
          paint()
          access.textContent = t('settings.denied')
          return
        }
        pending = false
      }
      preference = level
      localStorage.setItem(storage, String(level))
      paint()
    }
    document.getElementById('levels')!.append(button)
    return button
  })
  function paint() {
    const live = room && room.phase !== 'done' ? room : undefined
    const level = live?.level ?? preference
    const profile = difficulties[level]
    buttons.forEach((button, i) => {
      button.disabled = pending || !!(live && !live.isHost)
      button.setAttribute('aria-pressed', String(i === level))
    })
    document.getElementById('levelDetails')!.textContent = t('settings.details', {
      first: profile.first,
      wave: profile.wave,
      period: profile.period,
    })
    access.textContent = live
      ? t(live.isHost ? 'settings.host' : 'settings.guest') +
        (live.phase === 'playing' ? ' ' + t('hud.multiplayerRuns') : '')
      : (training ? t('settings.practice') + ' ' : '') + t('settings.next')
  }
  function refresh() {
    if (room)
      document.getElementById('roomLevel')!.textContent = t('settings.current', {
        level: t(labels[room.level]),
      })
    if (dialog.open) paint()
  }
  onLocaleChange(refresh)
  document.getElementById('lobbySettings')!.onclick = document.getElementById(
    'hudSettings',
  )!.onclick = () => {
    paint()
    dialog.showModal()
  }
  document.getElementById('replay')!.onclick = () => {
    dialog.close()
    playIntro(true)
  }
  return {
    dialog,
    level: () => preference,
    update(next?: Room, practice = false) {
      if (room?.phase !== next?.phase || training !== practice) dialog.close()
      const changed =
        room?.level !== next?.level || room?.isHost !== next?.isHost
      room = next
      training = practice
      if (changed) refresh()
    },
  }
}
