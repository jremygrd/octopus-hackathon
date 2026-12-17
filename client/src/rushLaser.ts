// Draw in screen space after camera projection. The leading edge follows the actual shot.
export function laser(
  ink: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  color: string,
  scale: number,
  flash = false,
) {
  ink.save()
  ink.translate(x, y)
  ink.scale(1, 0.8)
  ink.rotate(-angle)
  const r = Math.max(2, 1.05 * scale)
  const glow = ink.createRadialGradient(0, 0, 0, 0, 0, r * 4.5)
  glow.addColorStop(0, '#ffffff')
  glow.addColorStop(0.24, color + 'ef')
  glow.addColorStop(1, color + '00')
  ink.fillStyle = glow
  ink.fillRect(-r * 5, -r * 5, r * 10, r * 10)
  if (flash) {
    ink.fillStyle = '#fffee6'
    for (let i = 0; i < 6; i++) {
      ink.rotate(Math.PI / 3)
      ink.beginPath()
      ink.moveTo(-r * 0.45, 0)
      ink.lineTo(0, r * (i % 2 ? 2 : 4))
      ink.lineTo(r * 0.45, 0)
      ink.fill()
    }
  } else {
    const trail = ink.createLinearGradient(0, -length, 0, 0)
    trail.addColorStop(0, color + '00')
    trail.addColorStop(0.65, color + 'df')
    trail.addColorStop(1, color)
    ink.lineCap = 'round'
    ink.beginPath()
    ink.moveTo(0, -length)
    ink.lineTo(0, 0)
    ink.strokeStyle = trail
    ink.lineWidth = 5 * r
    ink.globalAlpha = 0.36
    ink.stroke()
    ink.lineWidth = 3 * r
    ink.globalAlpha = 1
    ink.stroke()
    ink.fillStyle = '#ffffff'
    ink.beginPath()
    ink.moveTo(0, -length * 0.88)
    ink.lineTo(r * 0.84, 0)
    ink.arc(0, 0, r * 0.84, 0, Math.PI)
    ink.fill()
  }
  ink.restore()
}
