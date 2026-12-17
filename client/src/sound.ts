import { t } from './i18n/index.ts'
// Les pics sont limités par type pour garder les batailles de groupe lisibles.
export function sounds() {
  const button = document.getElementById('sound') as HTMLButtonElement
  let audio: AudioContext | undefined
  let grit: AudioBuffer | undefined
  const cooldown = new Map<string, number>()
  button.hidden = !window.AudioContext
  button.onclick = async () => {
    if (!audio) audio = new AudioContext()
    const enabled = button.getAttribute('aria-pressed') !== 'true'
    if (enabled) await audio.resume()
    else await audio.suspend()
    button.setAttribute('aria-pressed', String(enabled))
    button.setAttribute(
      'data-i18n-title',
      enabled ? 'hud.soundOff' : 'hud.soundOn',
    )
    button.title = t(enabled ? 'hud.soundOff' : 'hud.soundOn')
    if (enabled) play('ore')
  }
  function play(kind: 'shot' | 'boom' | 'ore' | 'drill') {
    if (!audio || audio.state !== 'running' || document.hidden) return
    const ctx = audio,
      now = ctx.currentTime
    if ((cooldown.get(kind) ?? -1) > now) return
    cooldown.set(kind, now + (kind === 'drill' ? 0.38 : 0.095))
    function tone(
      wave: OscillatorType,
      from: number,
      to: number,
      volume: number,
      duration: number,
      delay = 0,
    ) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = now + delay
      osc.type = wave
      osc.frequency.setValueAtTime(from, t)
      osc.frequency.exponentialRampToValueAtTime(to, t + duration)
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + duration + 0.01)
    }
    if (kind === 'ore') {
      tone('sine', 740, 740, 0.032, 0.17)
      tone('sine', 1110, 1110, 0.026, 0.23, 0.065)
    } else if (kind === 'shot') {
      tone('triangle', 720, 68, 0.08, 0.23)
      tone('sine', 160, 35, 0.11, 0.21)
    } else if (kind === 'boom') {
      tone('sawtooth', 120, 26, 0.065, 0.37)
      tone('sine', 99, 32, 0.14, 0.53)
    } else {
      // Choc de la foreuse, résonance du métal et crissement du minerai.
      const pitch = 0.93 + Math.random() * 0.14
      tone('triangle', 230 * pitch, 72, 0.06, 0.19)
      tone('sine', 1260 * pitch, 1150 * pitch, 0.021, 0.16, 0.014)
      if (!grit) {
        grit = ctx.createBuffer(
          1,
          Math.ceil(ctx.sampleRate * 0.32),
          ctx.sampleRate,
        )
        const samples = grit.getChannelData(0)
        for (let i = 0; i < samples.length; i++) {
          const t = i / ctx.sampleRate
          samples[i] =
            (Math.random() * 2 - 1) * (0.65 + 0.35 * Math.cos(t * 152))
        }
      }
      const source = ctx.createBufferSource()
      source.buffer = grit
      source.playbackRate.value = pitch
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(2400 * pitch, now)
      filter.frequency.exponentialRampToValueAtTime(620, now + 0.24)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(0.13, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.29)
      source.connect(filter).connect(gain).connect(ctx.destination)
      source.start(now)
    }
  }
  return play
}
