export const mapScale = 2
export const extent = 128 * mapScale
export type Point = { x: number; y: number }
export type Disk = Point & { r: number }
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export function inside(p: Point, r = 1.6) {
  const x = Math.abs(p.x),
    y = Math.abs(p.y)
  return (
    81 * x + 44 * y <= 125 * 81 * mapScale - 93 * r &&
    47 * x + 81 * y <= 128 * 81 * mapScale - 94 * r
  )
}
export function clear(a: Point, b: Point, walls: Disk[]) {
  const x = b.x - a.x,
    y = b.y - a.y,
    d = x * x + y * y
  for (const w of walls) {
    const t = d
      ? Math.min(1, Math.max(0, ((w.x - a.x) * x + (w.y - a.y) * y) / d))
      : 0
    if ((a.x + t * x - w.x) ** 2 + (a.y + t * y - w.y) ** 2 < w.r * w.r)
      return false
  }
  return true
}
export function free(p: Point, walls: Disk[]) {
  if (inside(p) && clear(p, p, walls)) return { x: p.x, y: p.y }
  for (let r = 1; r <= 36; r++)
    for (let j = 0; j < 24; j++) {
      const q = {
        x: p.x + r * Math.cos((j * Math.PI) / 12),
        y: p.y + r * Math.sin((j * Math.PI) / 12),
      }
      if (inside(q) && clear(q, q, walls)) return q
    }
}
// A* sur une grille temporaire. Les extrémités et les raccourcis restent
// en coordonnées réelles, avec un test du segment entier à chaque étape.
export function route(start: Point, end: Point, walls: Disk[]): Point[] {
  const goal = free(end, walls)
  if (!goal) return []
  if (clear(start, goal, walls)) return [goal]
  type Node = Point & { cost: number; score: number; parent?: Node }
  const open: Node[] = [{ x: start.x, y: start.y, cost: 0, score: 0 }]
  const best = new Map<number, number>()
  while (open.length) {
    let k = 0
    for (let i = 1; i < open.length; i++)
      if (open[i].score < open[k].score) k = i
    const p = open[k]
    open[k] = open[open.length - 1]
    open.pop()
    if (clear(p, goal, walls)) {
      const path = [goal]
      for (let q: Node = p; q.parent; q = q.parent)
        if (!clear(q.parent, path[0], walls)) path.unshift({ x: q.x, y: q.y })
      return path
    }
    const cx = Math.round(p.x / 3),
      cy = Math.round(p.y / 3)
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let y = cy - 1; y <= cy + 1; y++) {
        const n = { x: x * 3, y: y * 3 },
          key = x * 256 + y
        const cost = p.cost + dist(p, n)
        if (
          !inside(n) ||
          cost >= (best.get(key) ?? Infinity) ||
          !clear(p, n, walls)
        )
          continue
        best.set(key, cost)
        open.push({ ...n, cost, score: cost + dist(n, goal), parent: p })
      }
  }
  return []
}
