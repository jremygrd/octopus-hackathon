export function gameScreen(button: HTMLElement, tip: HTMLElement) {
  const touch = matchMedia('(pointer: coarse)')
  const landscape = matchMedia('(orientation: landscape)')
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (value: string) => Promise<void>
  }
  function sync() {
    button.hidden = !document.fullscreenEnabled
    button.textContent = document.fullscreenElement ? '⤢' : '⛶'
    button.setAttribute(
      'aria-label',
      document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran',
    )
    tip.hidden = !touch.matches || landscape.matches
  }
  async function enter() {
    try {
      if (!document.fullscreenElement && document.fullscreenEnabled)
        await document.documentElement.requestFullscreen({
          navigationUI: 'hide',
        })
      await orientation?.lock?.('landscape')
    } catch {
      // Rotation by hand remains available when the browser denies a lock.
    }
    sync()
  }
  button.onclick = () =>
    document.fullscreenElement ? document.exitFullscreen().catch(sync) : enter()
  landscape.addEventListener('change', sync)
  document.addEventListener('fullscreenchange', sync)
  sync()
  return () => {
    if (touch.matches) void enter()
  }
}
