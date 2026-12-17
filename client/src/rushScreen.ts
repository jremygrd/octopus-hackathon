import { t } from './i18n/index.ts'
export function gameScreen(button: HTMLElement) {
  const touch = matchMedia('(pointer: coarse)')
  function sync() {
    button.hidden = !document.fullscreenEnabled
    button.textContent = document.fullscreenElement ? '⤢' : '⛶'
    button.setAttribute(
      'aria-label',
      t(document.fullscreenElement ? 'rush.exitFullscreen' : 'rush.fullscreen'),
    )
  }
  async function enter() {
    try {
      if (!document.fullscreenElement && document.fullscreenEnabled)
        await document.documentElement.requestFullscreen({
          navigationUI: 'hide',
        })
      await screen.orientation?.unlock?.()
    } catch {
      // Rotation by hand remains available when the browser denies a lock.
    }
    sync()
  }
  button.onclick = () =>
    document.fullscreenElement ? document.exitFullscreen().catch(sync) : enter()
  document.addEventListener('fullscreenchange', sync)
  sync()
  return () => {
    if (touch.matches) void enter()
  }
}
