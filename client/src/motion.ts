import { ticks, type Point } from '../../server/src/game.ts'

const interval = 1000 / ticks

// Le serveur donne les positions. Seule leur présentation est décalée d'un tick.
export function motion(start: Point) {
  let x = start.x,
    y = start.y,
    since = 0,
    stride = 0
  return {
    receive(
      last: Point,
      next: Point,
      displayed: { x: number; z: number },
      now: number,
    ) {
      // Après une resynchronisation, éviter de traverser le terrain en un tick.
      if (Math.hypot(next.x - displayed.x, next.y - displayed.z) > 20) {
        x = next.x
        y = next.y
        stride = 0
        since = now
        return
      }
      stride = Math.hypot(next.x - last.x, next.y - last.y)
      x = displayed.x
      y = displayed.z
      since = now
    },
    sample(target: Point, waypoint: Point | undefined, now: number) {
      const t = Math.max(0, (now - since) / interval)
      if (t < 1) return { x: x + (target.x - x) * t, y: y + (target.y - y) * t }
      // Tolérer un demi-tick de retard réseau sur une route déjà validée.
      // Aucun itinéraire n'est disponible pour les contacts ennemis.
      if (!waypoint || !stride) return target
      const dx = waypoint.x - target.x,
        dy = waypoint.y - target.y
      const distance = Math.hypot(dx, dy)
      if (!distance) return target
      const f = Math.min(1, (Math.min(t - 1, 0.5) * stride) / distance)
      return { x: target.x + dx * f, y: target.y + dy * f }
    },
  }
}
