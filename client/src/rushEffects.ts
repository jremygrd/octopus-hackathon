export type Pulse =
  'hit' | 'ko' | 'spawn' | 'heal' | 'shield' | 'power' | 'deposit'
export const windColor = '#54ffb1'
export const solarColor = '#73dfff'

// Draw in local screen coordinates. One timed event drives all its particles.
export function pulse(
  ctx: CanvasRenderingContext2D,
  kind: Pulse,
  color: string,
  t: number,
  reduce: boolean,
) {
  const incoming = kind === 'spawn' || kind === 'power'
  const ko = kind === 'ko'
  const radius = ko ? 68 : kind === 'hit' ? 25 : 40
  const ease = 1 - (1 - t) ** 3
  ctx.save()
  ctx.globalAlpha = (1 - t) ** 1.4
  ctx.strokeStyle = color
  ctx.lineWidth = reduce ? 2 : 1 + (1 - t) * 4
  ctx.beginPath()
  ctx.arc(
    0,
    0,
    reduce ? 18 : radius * (incoming ? 1 - ease * 0.82 : 0.22 + 0.78 * ease),
    0,
    Math.PI * 2,
  )
  ctx.stroke()
  if (!reduce) {
    ctx.globalCompositeOperation = 'lighter'
    if (ko || kind === 'spawn') {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius)
      glow.addColorStop(0, '#ffffff')
      glow.addColorStop(0.4, color + '99')
      glow.addColorStop(1, color + '00')
      ctx.fillStyle = glow
      ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius)
    }
    for (let j = 0; j < (ko ? 24 : 10); j++) {
      const a = j * 2.4
      const d = radius * (0.54 + (j % 5) * 0.23) * (incoming ? 1 - ease : ease)
      const size = (1 - t) * (ko ? 5 : 3) + 1
      ctx.save()
      ctx.translate(
        Math.cos(a) * d,
        Math.sin(a) * d * 0.78 + (ko ? 65 * t * t : 0),
      )
      ctx.fillStyle = j % 3 ? color : '#ffffff'
      if (kind === 'heal') {
        ctx.fillRect(-size, -1, size * 2, 2)
        ctx.fillRect(-1, -size, 2, size * 2)
      } else {
        ctx.rotate(a + (ko ? t * 6 : 0))
        ctx.fillRect(-size, -size * 0.42, size * (ko ? 1.7 : 2.6), size * 0.84)
      }
      ctx.restore()
    }
  }
  ctx.restore()
}

export function zoneMarker(
  ctx: CanvasRenderingContext2D,
  r: number,
  wind: boolean,
  remaining: number,
  now: number,
  reduce: boolean,
) {
  const color = wind ? windColor : solarColor
  ctx.save()
  ctx.scale(1, 0.8)
  ctx.strokeStyle = remaining ? '#dce4ef' : color
  ctx.fillStyle = remaining ? '#46506455' : color + '24'
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 2
  if (remaining) {
    ctx.beginPath()
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI * (1.5 - 2 * remaining))
    ctx.stroke()
  } else if (!reduce) {
    const f = (now % 1500) / 1500
    ctx.globalAlpha = 1 - f
    ctx.beginPath()
    ctx.arc(0, 0, r * (0.5 + 0.5 * f), 0, Math.PI * 2)
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.font = 'bold 15px sans-serif'
    ctx.fillStyle = color
    for (let j = 0; j < 7; j++) {
      const phase = (f + j / 7) % 1
      ctx.globalAlpha = Math.sin(phase * Math.PI)
      ctx.fillText(
        wind ? '✚' : '◆',
        Math.sin(j * 2.4) * r * 0.79,
        Math.cos(j * 2.4) * r * 0.79 - phase * 25,
      )
    }
  }
  ctx.restore()
}
