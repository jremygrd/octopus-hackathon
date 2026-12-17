// Bande-son de l'intro, synthétisée en Web Audio : aucun fichier à licencier.
// Tout est programmé d'avance, en secondes sur l'horloge de la cinématique.

export class IntroAudio {
  private readonly ctx = new AudioContext()
  private readonly master = this.ctx.createGain()
  private readonly t0 = this.ctx.currentTime + 0.05
  private readonly noiseBuffer: AudioBuffer

  constructor() {
    const limiter = this.ctx.createDynamicsCompressor()
    this.master.gain.value = 0.7
    this.master.connect(limiter).connect(this.ctx.destination)
    this.noiseBuffer = this.ctx.createBuffer(
      1,
      this.ctx.sampleRate * 2,
      this.ctx.sampleRate,
    )
    const data = this.noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }

  /** Gain qui monte à `peak` en `attack`, tient `hold`, puis s'éteint en `release`. */
  private env(
    at: number,
    peak: number,
    attack: number,
    release: number,
    hold = 0,
  ): GainNode {
    const g = this.ctx.createGain()
    const t = this.t0 + at
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.setValueAtTime(peak, t + attack + hold)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release)
    g.connect(this.master)
    return g
  }

  private osc(
    type: OscillatorType,
    freq: number,
    at: number,
    dur: number,
    endFreq = freq,
  ): OscillatorNode {
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, this.t0 + at)
    o.frequency.exponentialRampToValueAtTime(endFreq, this.t0 + at + dur)
    o.start(this.t0 + at)
    o.stop(this.t0 + at + dur + 0.1)
    return o
  }

  private noise(
    at: number,
    dur: number,
    type: BiquadFilterType,
    freq: number,
    endFreq = freq,
  ): BiquadFilterNode {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.loop = true
    const filter = this.ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.setValueAtTime(freq, this.t0 + at)
    filter.frequency.exponentialRampToValueAtTime(endFreq, this.t0 + at + dur)
    src.connect(filter)
    src.start(this.t0 + at)
    src.stop(this.t0 + at + dur + 0.1)
    return filter
  }

  /** Bourdon secteur à 50 Hz sous tout le film. */
  drone(from: number, to: number): void {
    const dur = to - from
    const lowpass = this.ctx.createBiquadFilter()
    lowpass.frequency.value = 170
    lowpass.connect(this.env(from, 0.32, 2.5, 0.4, dur - 2.9))
    for (const f of [50, 50.6, 100.3])
      this.osc('sawtooth', f, from, dur).connect(lowpass)
  }

  /** Quelque chose d'énorme bouge sous le sable. */
  rumble(at: number, dur: number): void {
    this.noise(at, dur, 'lowpass', 70, 140).connect(
      this.env(at, 0.9, dur * 0.8, dur * 0.3),
    )
  }

  boom(at: number, gain = 1): void {
    this.osc('sine', 150, at, 0.8, 26).connect(this.env(at, gain, 0.01, 1.4))
    this.noise(at, 0.6, 'lowpass', 900, 80).connect(
      this.env(at, gain * 0.5, 0.005, 0.5),
    )
  }

  /** Crépitement électrique : bruit filtré, haché au hasard. */
  zap(at: number, dur: number, gain = 0.3): void {
    const g = this.ctx.createGain()
    for (let t = 0; t < dur; t += 0.03)
      g.gain.setValueAtTime(
        Math.random() ** 3 * gain * (1 + t / dur),
        this.t0 + at + t,
      )
    g.gain.setValueAtTime(0, this.t0 + at + dur)
    this.noise(at, dur, 'bandpass', 2400, 5200).connect(g).connect(this.master)
  }

  riser(from: number, to: number): void {
    const dur = to - from
    const lowpass = this.ctx.createBiquadFilter()
    lowpass.frequency.setValueAtTime(200, this.t0 + from)
    lowpass.frequency.exponentialRampToValueAtTime(6000, this.t0 + to)
    lowpass.connect(this.env(from, 0.3, dur, 0.05))
    for (const f of [55, 55.5, 82.6])
      this.osc('sawtooth', f, from, dur, f * 12).connect(lowpass)
    this.noise(from, dur, 'highpass', 400, 6000).connect(
      this.env(from, 0.25, dur, 0.05),
    )
  }

  /** Impact du titre : gros accord désaccordé qui se referme lentement. */
  chord(at: number): void {
    const lowpass = this.ctx.createBiquadFilter()
    lowpass.frequency.setValueAtTime(2600, this.t0 + at)
    lowpass.frequency.exponentialRampToValueAtTime(160, this.t0 + at + 3.5)
    lowpass.connect(this.env(at, 0.3, 0.02, 3.8))
    for (const f of [55, 82.41, 110, 164.81])
      for (const d of [0.995, 1.005])
        this.osc('sawtooth', f * d, at, 4).connect(lowpass)
  }

  stop(): void {
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12)
    setTimeout(() => void this.ctx.close(), 700)
  }
}
