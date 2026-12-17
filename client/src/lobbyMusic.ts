import track from './audio/lobby-pull-the-plug.m4a'

// Musique des lobbys : boucle tant que #lobby est visible, sauf pendant l'intro
// ou si l'onglet est caché. Les navigateurs bloquent le son avant un premier
// geste : on réessaie au premier clic ou à la première touche.
const VOLUME = 0.35
const STEP = 0.025

export function lobbyMusic(music?: HTMLInputElement) {
  const lobby = document.getElementById('lobby')
  if (!lobby) return
  const audio = new Audio(track)
  audio.loop = true
  audio.volume = 0
  let fade = 0
  let queued = false
  let locked = false

  const wanted = () =>
    (!music || (music.checked && localStorage.rushSound !== 'off')) &&
    !document.hidden &&
    !document.querySelector('.intro') &&
    lobby.getClientRects().length > 0

  function ramp(to: number, done?: () => void) {
    clearInterval(fade)
    fade = window.setInterval(() => {
      const gap = to - audio.volume
      if (Math.abs(gap) <= STEP) {
        audio.volume = to
        clearInterval(fade)
        done?.()
      } else audio.volume += Math.sign(gap) * STEP
    }, 40)
  }

  function update() {
    queued = false
    if (wanted()) {
      if (!audio.paused && !locked) return ramp(VOLUME)
      audio.play().then(
        () => {
          unlock(false)
          ramp(VOLUME)
        },
        () => unlock(true),
      )
    } else if (!audio.paused) ramp(0, () => audio.pause())
  }

  function unlock(wait: boolean) {
    if (locked === wait) return
    locked = wait
    for (const type of ['pointerdown', 'keydown'] as const)
      if (wait) document.addEventListener(type, update, true)
      else document.removeEventListener(type, update, true)
  }

  // Plusieurs écrans basculent `hidden` sur #lobby ou ses parents : une seule
  // vérification par lot de mutations suffit.
  const schedule = () => {
    if (queued) return
    queued = true
    queueMicrotask(update)
  }
  new MutationObserver(schedule).observe(document.body, {
    subtree: true,
    attributeFilter: ['hidden'],
  })
  new MutationObserver(schedule).observe(document.body, { childList: true })
  music?.addEventListener('change', schedule)
  document.addEventListener('visibilitychange', schedule)
  schedule()
}
