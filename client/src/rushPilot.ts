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

// Three independent cosmetic choices encoded in the existing Rush skin byte.
export function pilot(g: T.Group, skin: number, color: number) {
  const face = skin % 3,
    armor = Math.floor(skin / 3) % 3,
    helmet = Math.floor(skin / 9)
  const skinTone = [0xd78a56, 0x814537, 0xf2bc96][face]
  const hair = [0x302334, 0x211c29, 0xa44723][face]
  const torso = group(g, 0, 4.7)
  const legs = [-1, 1].map((s) => {
    const thigh = group(g, s * 1.03, 4.9)
    beam(thigh, plate, [0, 0, 0], [0, -2.05, 0.24], 0.86)
    box(thigh, night, 0, -0.8, 0, 1.77, 0.5, 1.72)
    bake(thigh)
    const shin = group(thigh, 0, -2.05, 0.24)
    beam(shin, night, [0, 0, 0], [0, -2.2, -0.25], 0.78)
    box(shin, plate, 0, -2.18, 0.1, 1.75, 1.32, 2.52)
    box(shin, night, 0, -2.68, 0.15, 1.8, 0.4, 2.55)
    oval(shin, color, 0, -0.23, 0.57, 0.83, 0.88, 0.48)
    bake(shin)
    return { thigh, shin }
  })
  drum(torso, night, 0, 0.4, 0, 1.85, 1.4, 1.95, 8)
  drum(torso, color, 0, 2.46, 0, 1.75, 3.3, 2.55, 8)
  box(torso, plate, 0, 2.4, 1.8, 3.25, 2.35, 0.72)
  box(torso, white, 0, 3.1, 2.2, 2, 0.3, 0.2)
  box(torso, amber, 0, 0.25, 1.95, 1, 0.68, 0.34)
  box(torso, night, 0, 2.5, -2, 3.5, 3.4, 1.5)
  box(torso, color, 0, 2.6, -2.83, 2.9, 2.7, 0.4)
  for (const s of [-1, 1]) {
    const elbow = [s * 2.9, 1.5, 1.42]
    const grip = s === 1 ? [0.72, 2.2, 3] : [0.25, 2.32, 5.25]
    beam(torso, night, [s * 2, 3.8, 0], elbow, 0.91)
    beam(torso, plate, elbow, grip, 0.78)
    oval(torso, night, ...(grip as [number, number, number]), 0.9, 0.9, 0.95)
    oval(
      torso,
      color,
      s * 2.61,
      3.48,
      0.08,
      armor === 1 ? 1.67 : 1.19,
      1.34,
      1.45,
    )
    if (armor === 1) {
      box(torso, white, s * 3.1, 3.9, 0.12, 1.75, 1.94, 3.4).rotation.z =
        -s * 0.18
      box(torso, color, s * 3.35, 4.95, 0.1, 1.54, 0.35, 3.15)
    } else if (armor === 2) {
      drum(torso, plate, s * 1.7, 3.6, -2.34, 0.83, 4.45)
      drum(torso, amber, s * 1.7, 5.9, -2.34, 0.71, 0.45)
      box(torso, color, s * 2.7, 4.62, -1.7, 0.56, 1.8, 4.5).rotation.x = 0.65
    } else box(torso, white, s * 2.74, 4.64, 0.12, 0.48, 0.32, 2)
  }
  // Carbine held at both grips, with a luminous muzzle and a raised sight.
  box(torso, night, 0, 2.82, 4.36, 1.7, 1.62, 4.4)
  box(torso, color, 0, 3.56, 4.35, 1.83, 0.56, 3.67)
  box(torso, plate, 0, 4.05, 3.77, 0.86, 0.54, 1.3)
  beam(torso, night, [0, 2.85, 6], [0, 2.85, 8.35], 0.62)
  beam(torso, white, [0, 2.85, 7], [0, 2.85, 8.23], 0.81)
  beam(torso, light, [0, 2.85, 8.23], [0, 2.85, 8.43], 0.53)
  drum(torso, night, 0, 4.58, 0, 1.52, 1.1)
  const head = group(torso, 0, 6.6, 0.33)
  oval(head, skinTone, 0, 0, 0.05, 2.05, 2.23, 1.95)
  oval(head, hair, 0, 0.66, -0.48, 2.13, 2.04, 1.91)
  for (const s of [-1, 1]) {
    oval(head, night, s * 0.76, 0.04, 1.85, 0.21, 0.33, 0.15)
    box(head, hair, s * 0.77, 0.54, 1.8, 0.72, 0.15, 0.13).rotation.z = s * 0.14
    oval(head, skinTone, s * 1.94, -0.22, 0.19, 0.28, 0.54, 0.45)
  }
  box(head, 0x713534, 0, -0.85, 1.78, 0.74, 0.12, 0.12)
  if (helmet === 0) {
    if (face === 0)
      for (let i = -1; i < 2; i++)
        oval(head, hair, i * 1.04, 2, 0, 0.95, 1, 1.65)
    if (face === 1)
      for (let i = 0; i < 9; i++)
        oval(
          head,
          hair,
          1.44 * Math.sin(i * 0.7),
          1.69,
          1.44 * Math.cos(i * 0.7),
          1,
          1.12,
          1,
        )
    if (face === 2) oval(head, hair, 0, 1.9, -2, 1.53, 1.55, 1.4)
    drum(head, color, 0, 1, 0, 2.21, 0.56)
  } else {
    oval(head, color, 0, 1.36, -0.22, 2.46, 1.69, 2.47)
    box(head, white, 0, 2.81, -0.15, 0.66, 0.42, 2.4)
    for (const s of [-1, 1])
      box(head, night, s * 2.05, 0.25, -0.08, 0.7, 1.77, 1.8)
    if (helmet === 1) box(head, color, 0, 0.95, 1.85, 4.36, 0.41, 2.36)
    else {
      oval(head, night, 0, 0.2, 1.1, 2.24, 1.04, 1.32)
      box(head, light, 0, 0.34, 2.39, 3, 0.36, 0.15)
      box(head, plate, 0, -1.03, 1.55, 2.36, 1.16, 0.85)
    }
  }
  bake(torso)
  let phase = 0
  function animate(distance: number, recoil: number) {
    phase += distance * 0.48
    const stride = Math.min(1, distance * 6)
    legs.forEach(({ thigh, shin }, i) => {
      const cycle = phase + i * Math.PI
      thigh.rotation.x = -Math.sin(cycle) * 0.64 * stride
      shin.rotation.x = 0.1 + Math.max(0, Math.cos(cycle)) * 0.85 * stride
    })
    torso.position.y = 4.7 + Math.abs(Math.sin(phase)) * 0.32 * stride
    torso.rotation.x = 0.09 * stride - 0.09 * recoil
  }
  return { torso, animate }
}

// Siege silhouettes share the same muzzle height and collision radius as human pilots.
export function mascot(g: T.Group, side: number, color: number) {
  const torso = group(g, 0, 4.7)
  const octopus = side === 1
  const trim = octopus ? 0x9e246e : 0x1870bb
  const feet: T.Group[] = []
  if (octopus) {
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
  } else {
    oval(torso, color, 0, 1.25, 0, 5.22, 5.42, 4.7)
    oval(torso, color, -0.9, 5.6, -0.65, 3.48, 2.43, 3.26)
    oval(torso, color, -2.14, 7.2, -1, 1.57, 1.89, 1.54)
    oval(torso, white, -2.81, 7.8, 0.14, 0.53, 0.73, 0.45)
    for (const s of [-1, 1]) {
      oval(torso, trim, s * 3.86, -1, 0.7, 1.66, 2.24, 2.6)
      oval(torso, light, s * 3.61, 4.29, 1.54, 0.6, 0.73, 0.48)
      const foot = group(g, s * 2.3, 1.42, 0.25)
      oval(foot, color, 0, 0, 0, 2.75, 1.47, 3.31)
      bake(foot)
      feet.push(foot)
    }
    oval(torso, white, -2.32, 5.28, 2.16, 0.83, 0.47, 0.53)
    oval(torso, light, 1.1, 6.6, 1.63, 0.37, 0.45, 0.37)
  }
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
    torso.scale.y = 1 + bounce * (octopus ? 0.03 : 0.1)
    feet.forEach((f, i) => {
      if (octopus)
        f.rotation.x = -0.19 * Math.max(0, Math.sin(phase + i * 2.35)) * stride
      else f.position.z = 0.25 + Math.sin(phase + i * Math.PI) * stride * 1.15
    })
  }
  return { torso, animate }
}
