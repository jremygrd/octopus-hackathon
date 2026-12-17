import * as T from 'three'
import { group, bake, box, beam, drum, piece } from './models'

const night = 0x172037,
  plate = 0x394563,
  white = 0xfff3d9,
  light = 0x89faff,
  amber = 0xffb539
function oval(
  g: T.Group,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const o = piece(g, new T.SphereGeometry(1, 10, 7), color, x, y, z)
  o.scale.set(w, h, d)
  return o
}

export function mascot(g: T.Group, side: number, color: number) {
  const torso = group(g, 0, 4.7)
  const trim = side === 1 ? 0x9e246e : 0x1870bb
  const feet: T.Group[] = []
  oval(torso, color, 0, 3, -0.6, 4.7, 5.1, 4.35)
  // Eight curled arms with pale suction cups.
  for (let i = 0; i < 8; i++) {
    const arm = group(g)
    arm.rotation.y = ((i + 0.5) * Math.PI) / 4
    beam(arm, color, [0, 5, 2], [0, 1.6, 3.8], 1.26)
    beam(arm, color, [0, 1.6, 3.8], [0, 1.34, 5.55], 1.06)
    oval(arm, color, 0, 1.65, 5.8, 1, 1.35, 1.12)
    oval(arm, white, 0, 1.28, 6.69, 0.55, 0.49, 0.32)
    bake(arm)
    feet.push(arm)
  }
  drum(torso, night, 0, 5.15, -0.6, 4.49, 0.95)
  for (const s of [-1, 1]) {
    box(torso, amber, s * 4.25, 4.85, -0.6, 1.1, 1.65, 2.4)
    oval(torso, white, s * 2.7, 6.52, 0.62, 0.47, 0.42, 0.49)
  }
  // Crested copper diving helmet with a small navigation light.
  oval(torso, trim, 0, 5.8, -1, 3.97, 2.72, 3.88)
  box(torso, amber, 0, 7.77, -1, 1.15, 1.66, 4.8)
  oval(torso, light, 0, 6.5, 2.8, 1, 1, 0.65)
  for (const s of [-1, 1]) {
    oval(torso, night, s * 1.86, 3.02, 3.25, 1.32, 1.63, 1.15)
    oval(torso, white, s * 1.86, 3.12, 3.58, 1.16, 1.4, 1.02)
    oval(torso, night, s * 1.67, 3.05, 4.31, 0.61, 0.92, 0.6)
    oval(torso, white, s * 1.67 - 0.22, 3.44, 4.8, 0.2, 0.24, 0.14)
    beam(torso, trim, [s * 3.86, 0.32, 1.1], [s * 1.57, 1.6, 4.78], 1.05)
    oval(torso, color, s * 1.35, 1.9, 4.91, 1.04, 1.11, 1.07)
  }
  box(torso, night, 0, 2.62, 5.35, 2.5, 2.23, 3.52)
  box(torso, amber, 0, 3.83, 5.55, 1.77, 0.44, 2.96)
  beam(torso, plate, [0, 2.85, 6.1], [0, 2.85, 8.35], 1.12)
  beam(torso, white, [0, 2.85, 7.1], [0, 2.85, 8.08], 1.24)
  beam(torso, light, [0, 2.85, 8.08], [0, 2.85, 8.43], 0.86)
  bake(torso)
  let phase = 0
  function animate(distance: number, recoil: number) {
    phase += distance * 0.41
    const stride = Math.min(1, distance * 6)
    const bounce = Math.abs(Math.sin(phase)) * stride
    torso.position.y = 4.7 + bounce * 0.55
    torso.rotation.x = -recoil * 0.1
    torso.scale.y = 1 + bounce * 0.03
    feet.forEach((f, i) => {
      f.rotation.x = -0.19 * Math.max(0, Math.sin(phase + i * 2.35)) * stride
    })
  }
  return { torso, animate }
}
