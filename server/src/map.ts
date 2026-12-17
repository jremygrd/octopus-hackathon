import { mapScale, type Disk } from './navigation.ts'
import Terrain from '../../design/terrain.js'
import type { Board, Point } from './game.ts'

export function generate(seed: number): Board {
  const terrain = Terrain.generate(seed)
  const scalePoint = ({ x, y }: Point) => ({ x: x * mapScale, y: y * mapScale })
  const bases = terrain.bases.map(scalePoint),
    mines = terrain.mines.map(scalePoint)
  const rocks = terrain.rocks.map((w: Disk) => ({
    ...scalePoint(w),
    r: w.r * mapScale,
  }))
  // Un petit gisement près de chaque QG et trois grands filons disputés.
  const local = bases.map((p: Point, i: number) => {
    const dx = mines[i].x - p.x,
      dy = mines[i].y - p.y
    const scale = 27 / Math.hypot(dx, dy)
    return { x: p.x + dx * scale, y: p.y + dy * scale }
  })
  return {
    nodes: [...bases, ...local, ...mines].map(({ x, y }) => ({ x, y })),
    rocks: rocks.filter((w: { x: number; y: number; r: number }) =>
      local.every((p: Point) => Math.hypot(w.x - p.x, w.y - p.y) > w.r + 7),
    ),
  }
}
