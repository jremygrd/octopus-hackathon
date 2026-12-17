import type { Point } from '../../server/src/navigation'

// Camera units are world coordinates. The tilted view compresses depth by 0.8.
export function spectatorCamera(surface: HTMLElement) {
  const touches = new Map<number, Point>()
  const camera = { x: 0, y: 0, zoom: 1 }
  let active = false,
    radius = 0,
    units = 0
  function move(dx: number, dy: number, factor: number, x: number, y: number) {
    const old = camera.zoom
    camera.zoom = Math.min(6, Math.max(1, old * factor))
    const offset = units * (1 - old / camera.zoom)
    const clamp = (n: number) => Math.max(-radius, Math.min(radius, n))
    camera.x = clamp(
      camera.x - dx * units + (x - surface.clientWidth / 2) * offset,
    )
    camera.y = clamp(
      camera.y + (-dy * units + (y - surface.clientHeight / 2) * offset) / 0.8,
    )
  }
  function gesture() {
    const [a, b = a] = touches.values()
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }
  surface.addEventListener('pointerdown', (e) => {
    if (!active || touches.size >= 2) return
    surface.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  })
  surface.addEventListener('pointermove', (e) => {
    if (!active || !touches.has(e.pointerId)) return
    const before = gesture()
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const after = gesture()
    move(
      after.x - before.x,
      after.y - before.y,
      after.d / before.d,
      after.x,
      after.y,
    )
  })
  for (const name of [
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ] as const)
    surface.addEventListener(name, (e) => touches.delete(e.pointerId))
  surface.addEventListener(
    'wheel',
    (e) => {
      if (!active) return
      e.preventDefault()
      const delta =
        e.deltaY *
        (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? surface.clientHeight : 1)
      move(0, 0, Math.exp(-delta * 0.002), e.clientX, e.clientY)
    },
    { passive: false },
  )
  return (enabled: boolean, scale: number, span: number) => {
    if (active !== enabled) {
      active = enabled
      touches.clear()
      Object.assign(camera, { x: 0, y: 0, zoom: 1 })
      surface.classList.toggle('observing', enabled)
    }
    radius = scale * 228
    units = span / surface.clientHeight
    return camera
  }
}
