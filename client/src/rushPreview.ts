import { c, type Race } from '../../server/src/rush.ts'

// A silent loop on the lobby's own map. Never advance a real room or start a bot match.
export function preview(m: Race, seconds: number) {
  if (m.siege) {
    const distance = Math.abs(m.relays[0].x)
    m.readyAt.fill(0)
    for (const [side, core] of m.cores.entries()) {
      // The four couriers arrive three seconds apart, offset between teams.
      const deposits = Math.floor((seconds + 0.72 + side * 1.5) / 3)
      core.hp = c.coreHp + ((deposits * 2) % 8)
    }
    for (const [i, p] of m.pilots.entries()) {
      const row = Math.floor(i / 2)
      const phase = (seconds / 12 + row / 4 + p.side / 8) % 1
      const sign = p.side ? 1 : -1
      const returning = phase >= 0.5
      p.x =
        sign *
        (5 + (distance - 5) * (0.5 + 0.5 * Math.cos(phase * Math.PI * 2)))
      p.y = (row - 1.5) * 8
      p.angle = (sign * (returning ? 1 : -1) * Math.PI) / 2
      p.load = returning && phase < 0.94 ? 2 : 0
    }
  } else {
    // Radial lanes stay clear of cover. The ring closes around the remaining pilots.
    const progress = 0.5 - 0.5 * Math.cos((seconds * Math.PI) / 6)
    for (const p of m.pilots) {
      p.x = p.home.x * (1 - 0.82 * progress)
      p.y = p.home.y * (1 - 0.82 * progress)
      p.angle = Math.atan2(-p.x, -p.y) + (seconds % 12 > 6 ? Math.PI : 0)
    }
  }
}
