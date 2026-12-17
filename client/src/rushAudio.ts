import { t } from './i18n/index.ts'
import { c, type Race, type Pilot } from '../../server/src/rush'

type Cue =
  | 'dash'
  | 'tick'
  | 'go'
  | 'shot'
  | 'ultimate'
  | 'hurt'
  | 'down'
  | 'spawn'
  | 'collect'
  | 'deposit'
  | 'heal'
  | 'shield'
  | 'kill'
  | 'win'
  | 'lose'
const pulses: Partial<Record<Cue, number | number[]>> = {
  dash: 24,
  go: 22,
  shot: 9,
  ultimate: [22, 78, 22, 78, 35],
  hurt: 38,
  down: [65, 40, 90],
  spawn: 18,
  collect: 12,
  deposit: [14, 30, 18],
  kill: [20, 30, 35],
  win: [30, 55, 50],
}
const notes: Partial<Record<Cue, number[]>> = {
  tick: [550],
  go: [660, 990, 1320],
  collect: [880, 1320],
  deposit: [440, 660, 880, 1320],
  heal: [523, 659, 784],
  shield: [784, 1175],
  spawn: [330, 494, 660, 988],
  kill: [784, 1047, 1568],
  win: [523, 659, 784, 1047, 1319],
  lose: [392, 330, 262, 196],
}
export function rushAudio(
  button: HTMLElement,
  music: HTMLInputElement,
  vibration: HTMLInputElement,
) {
  let enabled = localStorage.rushSound !== 'off',
    live = false,
    paused = false
  let ctx: AudioContext | undefined, volume: GainNode | undefined
  const track = new Audio()
  track.loop = true
  track.preload = 'none'
  music.checked = localStorage.rushMusic !== 'off'
  vibration.checked = localStorage.rushVibrate !== 'off'
  vibration.parentElement!.hidden = typeof navigator.vibrate !== 'function'
  const active = () => live && enabled && !paused && !document.hidden
  function sync() {
    if (!active() || !music.checked || !ctx) {
      track.pause()
      return
    }
    if (!track.src) track.src = '/audio/neon-runaway.mp3'
    // Browsers may wait for a local gesture after a reload or a remote start.
    if (track.paused) void track.play().catch(() => {})
  }
  function unlock() {
    if (!enabled || !window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      volume = ctx.createGain()
      volume.gain.value = 0.29
      ctx
        .createMediaElementSource(track)
        .connect(volume)
        .connect(ctx.destination)
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    if (live && track.paused) sync()
  }
  for (const name of ['pointerup', 'keydown', 'click'])
    document.addEventListener(name, unlock, true)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('pagehide', () => track.pause())
  window.addEventListener('pageshow', sync)
  function label() {
    const key = enabled ? 'hud.soundOff' : 'hud.soundOn'
    button.setAttribute('aria-pressed', String(enabled))
    button.dataset.i18nTitle = key
    button.title = t(key)
    button.textContent = enabled ? '♫' : '♩×'
  }
  label()
  button.onclick = () => {
    enabled = !enabled
    localStorage.rushSound = enabled ? 'on' : 'off'
    label()
    if (enabled) unlock()
    else void ctx?.suspend()
    sync()
  }
  music.onchange = () => {
    localStorage.rushMusic = music.checked ? 'on' : 'off'
    sync()
  }
  vibration.onchange = () => {
    localStorage.rushVibrate = vibration.checked ? 'on' : 'off'
    navigator.vibrate?.(vibration.checked ? 20 : 0)
  }
  function play(kind: Cue) {
    if (document.hidden || paused) return
    const pattern = pulses[kind]
    if (pattern && vibration.checked) navigator.vibrate?.(pattern)
    if (!enabled || !ctx || ctx.state !== 'running') return
    const audio = ctx,
      now = audio.currentTime
    function tone(
      wave: OscillatorType,
      from: number,
      to: number,
      peak: number,
      length: number,
      delay = 0,
    ) {
      const start = now + delay,
        osc = audio.createOscillator(),
        gain = audio.createGain()
      osc.type = wave
      osc.frequency.setValueAtTime(from, start)
      osc.frequency.exponentialRampToValueAtTime(to, start + length)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
      osc.connect(gain).connect(audio.destination)
      osc.start(start)
      osc.stop(start + length + 0.01)
    }
    if (kind === 'ultimate' || kind === 'down' || kind === 'kill') {
      const gain = volume!.gain
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(0.12, now, 0.02)
      gain.setTargetAtTime(0.29, now + 0.29, 0.15)
    }
    if (kind === 'dash') {
      tone('triangle', 150, 1140, 0.1, 0.25)
      tone('sine', 300, 50, 0.12, 0.32)
    } else if (kind === 'shot' || kind === 'ultimate') {
      const burst = kind === 'ultimate'
      for (let i = 0; i < (burst ? 3 : 1); i++) {
        const delay = (i * c.burstTicks) / c.hz
        tone('triangle', burst ? 1300 + i * 190 : 820, 85, 0.12, 0.23, delay)
        tone('sine', burst ? 240 : 170, 42, burst ? 0.2 : 0.13, 0.27, delay)
        tone('sine', 2100, 480, 0.045, 0.07, delay)
      }
    } else if (kind === 'hurt' || kind === 'down') {
      tone('sawtooth', 190, 32, 0.065, 0.24)
      tone('sine', 125, 28, 0.21, kind === 'down' ? 0.86 : 0.33)
      if (kind === 'down') tone('triangle', 520, 36, 0.12, 0.67, 0.06)
    } else {
      const finale = kind === 'win' || kind === 'lose'
      notes[kind]?.forEach((hz, i) => {
        const delay = i * (finale ? 0.12 : 0.065)
        tone('sine', hz * 0.96, hz, 0.085, finale ? 0.53 : 0.23, delay)
        tone('triangle', hz * 2, hz * 2, 0.021, 0.15, delay)
      })
    }
  }
  function update(m: Race, p: Pilot, previous?: Race, old?: Pilot) {
    const playing = m.phase === 'live'
    if (playing !== live || (playing && !old)) {
      live = playing
      paused = false
      if (track.src) track.currentTime = 0
      sync()
    }
    if (!old || previous?.phase !== 'live') return
    if (m.phase === 'done') {
      play((m.siege ? m.cores[p.side].hp > 0 : !p.wait) ? 'win' : 'lose')
      return
    }
    if (!playing) return
    const remaining = Math.ceil((m.countdown ?? 0) / c.hz)
    if (
      remaining !== Math.ceil((previous.countdown ?? 0) / c.hz) &&
      remaining <= 5
    )
      play(remaining ? 'tick' : 'go')
    if (p.wait && !old.wait) return play('down')
    if (!p.wait && old.wait) return play('spawn')
    if ((p.dash ?? 0) > (old.dash ?? 0)) play('dash')
    if (p.kills > old.kills) play('kill')
    if (p.wait) return
    if (p.hp < old.hp || p.solar < old.solar || p.armor < old.armor)
      play('hurt')
    if (p.ammo < old.ammo)
      play(old.ammo - p.ammo === c.magazine ? 'ultimate' : 'shot')
    if (p.load < old.load) play('deposit')
    else if (p.load > old.load || p.duration > old.duration) play('collect')
    if (p.hp > old.hp) play('heal')
    if (p.solar > old.solar) play('shield')
  }
  return {
    update,
    pause(value: boolean) {
      paused = value
      sync()
    },
  }
}
