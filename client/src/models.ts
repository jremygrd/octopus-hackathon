import * as T from 'three'
import { mapScale } from '../../server/src/navigation'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Board } from '../../server/src/game'

export const colors = [0x287fee, 0xf35628, 0xee338a]
const steel = 0x39435b,
  black = 0x222b3d,
  ivory = 0xfff1d8,
  rust = 0xb4693f,
  gold = 0xfaae41,
  glass = 0x66e8f7
const material = new T.MeshStandardMaterial({
  flatShading: true,
  vertexColors: true,
  roughness: 0.84,
})
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
// Fusion par modèle pour éviter un appel de rendu par vis, pale ou roue.
export function bake(g: T.Group) {
  g.updateWorldMatrix(true, true)
  const inverse = g.matrixWorld.clone().invert()
  const pieces: T.BufferGeometry[] = []
  g.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const geo = o.geometry.index
      ? o.geometry.toNonIndexed()
      : o.geometry.clone()
    o.geometry.dispose()
    geo.deleteAttribute('uv')
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
    const n = geo.attributes.position.count,
      c = new T.Color(o.userData.tint)
    const rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    pieces.push(geo)
  })
  const merged = mergeGeometries(pieces)!
  pieces.forEach((p) => p.dispose())
  const mesh = new T.Mesh(merged, material)
  mesh.castShadow = mesh.receiveShadow = true
  g.clear().add(mesh)
  return g
}
export function piece(
  g: T.Group,
  geom: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new T.Mesh(geom, material)
  mesh.userData.tint = color
  mesh.position.set(x, y, z)
  g.add(mesh)
  return mesh
}
export function box(
  g: T.Group,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return piece(g, new T.BoxGeometry(w, h, d), c, x, y, z)
}
export function drum(
  g: T.Group,
  c: number,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top = r,
  n = 12,
) {
  return piece(g, new T.CylinderGeometry(top, r, h, n), c, x, y, z)
}
export function beam(
  g: T.Group,
  c: number,
  a: number[],
  b: number[],
  r: number,
) {
  const start = new T.Vector3().fromArray(a),
    end = new T.Vector3().fromArray(b)
  const mid = start.clone().lerp(end, 0.5),
    dir = end.sub(start)
  drum(
    g,
    c,
    mid.x,
    mid.y,
    mid.z,
    r,
    dir.length(),
    r,
    7,
  ).quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
}
// Les pièces mobiles sont rattachées après la fusion du bâti.
type Mechanism = {
  node: T.Object3D
  animate: (phase: number) => void
}

function pumpjack(g: T.Group, x: number, z: number): Mechanism {
  const support = group(g, x, 0, z)
  for (const sign of [-1, 1])
    beam(support, steel, [sign * 3, 0, 0], [0, 8, 0], 0.58)
  drum(support, black, 5, 1, 0, 0.95, 2)
  const node = new T.Group()
  node.position.set(x, 8, z)
  const arm = group(node)
  box(arm, colors[1], 0, 0, 0, 11, 1.5, 1.6)
  box(arm, steel, 4.9, -0.5, 0, 1.9, 4.3, 1.9)
  box(arm, steel, -4.7, -0.6, 0, 2.4, 2.4, 2)
  drum(arm, gold, 0, 0, 0, 0.7, 2).rotation.x = Math.PI / 2
  bake(arm)
  const rod = group(node, 5, 0, 0)
  drum(rod, steel, 0, -0.5, 0, 0.26, 1)
  bake(rod)
  function animate(phase: number) {
    const angle = 0.4 * Math.cos(phase * 4 * Math.PI)
    arm.rotation.z = angle
    // La tige verticale coulisse dans le puits, sous la tête du balancier.
    rod.position.y = 5 * Math.tan(angle) - 0.75
    rod.scale.y = 7 + rod.position.y
  }
  animate(0)
  return { node, animate }
}

// Les deux panaches partagent une seule géométrie et un seul appel de rendu.
const reactorAngle = 0.48
export function steam() {
  const count = 18
  const geometry = new T.IcosahedronGeometry(1)
  const tint = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4)
  geometry.setAttribute('color', tint)
  const node = new T.InstancedMesh(
    geometry,
    new T.MeshLambertMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      flatShading: true,
    }),
    count,
  )
  node.frustumCulled = false
  const puff = new T.Object3D()
  function animate(phase: number) {
    for (let j = 0; j < count; j++) {
      const x = j % 2 ? 5 : -5
      const age = (phase + j / count) % 1
      const sway = Math.sin(j * 17 + 5 * age)
      puff.position.set(
        x * Math.cos(reactorAngle) + age * (age * 12 + 2.3 * sway),
        17.8 + age * 23,
        -x * Math.sin(reactorAngle) + age * Math.cos(j * 3) * 2,
      )
      const r = 1.5 + age * (4.8 + sway)
      puff.scale.set(r * 1.15, r, r)
      puff.rotation.set(j, age * 2, j + age)
      puff.updateMatrix()
      node.setMatrixAt(j, puff.matrix)
      tint.setXYZW(j, 0.8, 0.9, 1, 0.74 * (1 - age) ** 1.5)
    }
    node.instanceMatrix.needsUpdate = tint.needsUpdate = true
  }
  return { node, animate }
}

export function rotor(
  g: T.Group,
  x: number,
  z: number,
  s: number,
  paint = colors[2],
) {
  const mast = group(g, x, 0, z)
  mast.scale.setScalar(s)
  drum(mast, steel, 0, 0.7, 0, 2, 1.4)
  drum(mast, ivory, 0, 10, 0, 1, 19, 0.52)
  drum(mast, paint, 0, 6, 0, 1, 2)
  const hub = new T.Group()
  for (let i = 0; i < 3; i++) {
    const a = group(hub)
    a.rotation.z = (Math.PI * 2 * i) / 3 + 0.3
    box(a, ivory, 0, 4.4, 0, 1.2, 8, 0.35).rotation.z = -0.09
    box(a, paint, 0.42, 8.5, 0, 1, 2, 0.36)
  }
  box(hub, steel, 0, 0, -0.8, 2, 2, 3)
  box(hub, paint, 0, 0, 0.4, 1.5, 1.5, 1)
  bake(hub)
  hub.position.set(x, 19 * s, z + s)
  hub.scale.setScalar(s)
  return {
    node: hub,
    animate(phase: number) {
      hub.rotation.z = phase * Math.PI * 2
    },
  }
}
export function base(
  g: T.Group,
  i: number,
  plants: number,
  armed: boolean,
  c = colors[i],
) {
  const body = group(g),
    parts: Mechanism[] = []
  body.rotation.y = i === 1 ? -0.53 : reactorAngle
  drum(body, steel, 0, 0.6, 0, 11, 1.2, 11, 10)
  if (i === 2) {
    drum(body, c, 0, 4, 0, 10, 6, 10)
    drum(body, black, 0, 7, 0, 10.3, 1)
    drum(body, c, 0, 9.5, 0, 10, 4, 8)
    drum(body, c === colors[2] ? 0xfc66b6 : c, 0, 12.5, 0, 8, 2, 4.5)
    drum(body, black, 0, 13.7, 0, 3.8, 0.5)
    drum(body, glass, 0, 14, 0, 2.4, 0.4)
    for (let j = 0; j < 8; j++) {
      const arm = group(body)
      arm.rotation.y = ((j + 0.5) * Math.PI) / 4
      beam(arm, c, [0, 3, 9], [0, 5, 12], 1.2)
      beam(arm, c, [0, 5, 12], [0, 1, 14], 1.1)
      beam(arm, c, [0, 1, 14], [1, 0.65, 16], 0.8)
      box(arm, steel, 0, 9.5, 9.2, 4, 3, 0.5).rotation.x = -0.44
      box(arm, glass, 0, 9.6, 9.45, 3, 0.38, 0.4)
    }
    for (let j = 0; j < plants; j++)
      parts.push(rotor(g, -13 + 10 * j, -10 - j * 2, 1.05 - 0.13 * j, c))
  } else if (i === 0) {
    for (const x of [-5, 5]) {
      drum(body, c, x, 3, 0, 5.4, 6, 4)
      drum(body, ivory, x, 9, 0, 4, 6, 3)
      drum(body, ivory, x, 14, 0, 3, 5, 4.1)
      drum(body, c, x, 16.8, 0, 4.3, 0.85)
      drum(body, black, x, 17.3, 0, 3.6, 0.2)
      drum(body, glass, x, 17.5, 0, 3, 0.3)
    }
    for (let j = 0; j < plants; j++) {
      drum(g, steel, -14 - j * 4, 4, -3, 2, 8)
      for (let k = 0; k < 4; k++)
        drum(g, glass, -14 - j * 4, 2 + k * 1.5, -3, 2.1, 0.65)
    }
  } else {
    for (const x of [-6, 0, 6]) {
      const z = x ? 0 : -5
      drum(body, ivory, x, 6, z, 3.6, 11)
      drum(body, c, x, 8, z, 3.7, 3)
      drum(body, c, x, 12, z, 3.8, 1.3, 2.7)
      drum(body, steel, x, 13, z, 1.5, 1)
      beam(body, steel, [x, 13, z], [x, 15, z], 0.5)
      beam(body, steel, [x, 15, z], [0, 15, -5], 0.5)
    }
    for (let j = 0; j < plants; j++)
      parts.push(pumpjack(g, 14 + j * 4, -6 + j * 5))
  }
  box(body, c, 0, 3, 8, 9, 6, 5)
  box(body, black, 0, 2.4, 10.6, 6, 4.8, 0.5)
  box(body, glass, 0, 5, 10.9, 6, 0.45, 0.5)
  if (armed)
    for (const x of [12, 16]) {
      drum(g, steel, x, 4, 7, 2, 8)
      for (let y = 2; y < 8; y += 1.3) drum(g, c, x, y, 7, 2.1, 0.65)
    }
  bake(g)
  for (const part of parts) g.add(part.node)
  return parts
}
export function drone(g: T.Group, i: number) {
  const c = colors[i]
  if (i === 0) {
    drum(g, ivory, 0, 0, 0, 1.8, 1, 1.3, 8)
    drum(g, c, 0, 0.8, 0, 1.2, 0.8, 0.65)
    // Croix de maintenance sur la coque.
    box(g, glass, 0, 1.3, 0, 2, 0.22, 0.52)
    box(g, glass, 0, 1.3, 0, 0.52, 0.22, 2)
  } else if (i === 1) {
    box(g, c, 0, 0, 0, 2, 1.3, 2.4)
    for (const side of [-1, 1]) {
      box(g, black, side * 1.25, 0, 0.2, 0.7, 0.9, 2.8)
      beam(g, gold, [side * 1.25, 0, 1.5], [side * 1.25, 0, 2.55], 0.26)
    }
  } else {
    box(g, steel, 0, 0, 0, 1.25, 0.78, 3)
    for (const side of [-1, 1]) {
      const wing = box(g, c, side * 1.42, 0.15, 0, 3.3, 0.46, 1.15)
      wing.rotation.y = 0.5 * side
      wing.rotation.z = 0.24 * side
      drum(g, glass, side * 2.7, 0.5, -0.65, 0.45, 0.28)
    }
  }
  bake(g)
}

export function structure(g: T.Group, i: number, kind: string) {
  const c = colors[i],
    parts: Mechanism[] = []
  if (kind === 'factory') {
    box(g, steel, 0, 0.5, 0, 13, 1, 11)
    box(g, c, 0, 3.8, -1, 12, 6, 8)
    box(g, ivory, 0, 7, -1, 12.5, 0.7, 8.5)
    box(g, black, 0, 3, 3.2, 8, 5.6, 1)
    for (const side of [-1, 1]) {
      box(g, steel, side * 4.5, 3.8, 3.5, 1.3, 6, 2)
      box(g, glass, side * 4.5, 5.4, 4.6, 0.6, 1, 0.3)
      drum(g, steel, side * 4.6, 8, -3, 1, 4)
      drum(g, c, side * 4.6, 10, -3, 1.15, 0.85)
      box(g, gold, side * 3, 0.98, 4.5, 0.45, 0.2, 2)
    }
    for (let j = -1; j <= 1; j++) box(g, steel, j * 1.6, 7.5, 0, 0.8, 1, 5)
    box(g, c, 0, 6.4, 3.9, 10, 1.3, 1.7)
    box(g, glass, 0, 6.4, 4.8, 5, 0.42, 0.1)
  } else if (kind === 'tower') {
    drum(g, steel, 0, 1, 0, 4, 2, 3, 8)
    drum(g, c, 0, 4, 0, 2.7, 5, 2, 8)
    drum(g, black, 0, 6.8, 0, 3, 0.8)
    drum(g, c, 0, 7.8, 0, 2.6, 1.5, 2)
    for (const side of [-1, 1]) {
      beam(g, steel, [side, 8, 0], [side, 9, 4], 0.65)
      drum(g, i === 1 ? gold : glass, 0, 9, 0, 1.3, 1)
    }
    if (i === 0) drum(g, glass, 0, 4.5, 0, 3, 0.55)
    if (i === 2) beam(g, c, [0, 9, 0], [0, 13, 0], 0.4)
  } else {
    drum(g, steel, 0, 0.55, 0, 5, 1, 5, 8)
    if (i === 2) parts.push(rotor(g, 0, 0, 0.75))
    else if (i === 0) {
      for (const x of [-2, 2]) {
        drum(g, c, x, 5, 0, 2, 8)
        for (let j = 2; j <= 8; j += 2) drum(g, glass, x, j, 0, 2.1, 0.75)
        drum(g, steel, x, 9, 0, 2.2, 1)
      }
    } else parts.push(pumpjack(g, 0, 0))
  }
  bake(g)
  for (const part of parts) g.add(part.node)
  return parts
}
const rigScale = 0.74
export const mineLampHeight = 15.5 * rigScale
function rig(g: T.Group) {
  drum(g, steel, 0, 0.7, 0, 7, 1.4, 7, 8)
  drum(g, black, 0, 1.6, 0, 5, 0.6, 4, 8)
  for (let i = 0; i < 4; i++) {
    const side = group(g)
    side.rotation.y = (i * Math.PI) / 2
    beam(side, steel, [-3, 1, 3], [-1.9, 12, 1.9], 0.6)
    beam(side, rust, [-3, 2, 3], [2.5, 7, 2.5], 0.42)
    beam(side, rust, [2.5, 7, 2.5], [-2, 11, 2], 0.42)
    box(side, gold, 0, 7, 2.6, 5.7, 0.6, 0.7)
  }
  drum(g, gold, 0, 6, 0, 1.1, 10)
  box(g, gold, 0, 12, 0, 6, 1.6, 6)
  box(g, steel, 0, 13, 0, 4, 1, 4)
  drum(g, black, 0, 14.1, 0, 1.65, 1.2, 1.4, 8)
  drum(g, 0x874223, 0, 15.45, 0, 1.1, 1.5, 0.95, 8)
  box(g, rust, 4, 2, 2, 4, 3, 4)
  for (let i = 0; i < 5; i++)
    piece(
      g,
      new T.DodecahedronGeometry(1.7),
      0x6a8294,
      -5 + i * 1.6,
      1,
      4 + (i % 2),
    )
}
export function truck(g: T.Group, i: number, armor: boolean, c = colors[i]) {
  for (const x of [-2, 2])
    for (const z of [-2.4, 2.4]) {
      drum(g, black, x, 1.1, z, 1.4, 1.35).rotation.z = Math.PI / 2
      drum(g, steel, x * 1.38, 1.1, z, 0.8, 0.2).rotation.z = Math.PI / 2
    }
  box(g, c, 0, 2, 0, 4, 2.3, 7)
  box(g, steel, 0, 3.7, 0.4, 3.5, 1.8, 4)
  box(g, glass, 0, 3.7, 2.43, 3.2, 1.15, 0.2)
  box(g, c, 0, 4.7, 0.4, 3.9, 0.45, 4.6)
  for (const x of [-1.4, 1.4]) box(g, ivory, x, 2, 3.55, 0.8, 0.65, 0.25)
  if (armor && i === 0) {
    // Bastion sur chenilles, blindage composite et bobines jumelles.
    for (const s of [-1, 1]) {
      box(g, black, s * 2.7, 1.5, 0, 2.2, 2.7, 8)
      box(g, c, s * 2.7, 3.2, 0, 2.4, 0.95, 8.4)
      drum(g, ivory, s * 2.6, 4.95, -1.7, 1.05, 2.9)
      for (let h = 4; h <= 6; h++) drum(g, glass, s * 2.6, h, -1.7, 1.13, 0.42)
    }
    drum(g, steel, 0, 5.5, 0, 2.5, 1.5, 2, 8)
    beam(g, ivory, [0, 6, 0], [0, 6, 5.8], 0.85)
    beam(g, c, [0, 6, 5.6], [0, 6, 6.6], 1)
  } else if (armor && i === 1) {
    // Bélier : réservoir arrière, lame frontale et deux canons.
    for (const s of [-1, 1]) {
      beam(g, c, [s * 2.3, 3.6, -4], [s * 2.3, 3.6, 0.6], 1.22)
      beam(g, steel, [s * 2.3, 3.6, -2], [s * 2.3, 3.6, -1.5], 1.3)
      beam(g, black, [s, 5.4, 0], [s, 5.8, 6], 0.58)
      beam(g, gold, [s, 5.8, 5.4], [s, 5.8, 6.4], 0.66)
      box(g, rust, s * 1.7, 1.75, 4, 3.6, 2.7, 0.7).rotation.y = s * 0.3
    }
    box(g, c, 0, 5.45, -1, 4, 1.6, 3)
  } else if (armor) {
    // Mistral : voilure en flèche et propulseurs latéraux.
    for (const s of [-1, 1]) {
      const wing = group(g, s * 3, 3, -0.6)
      wing.rotation.y = s * 0.67
      wing.rotation.z = s * 0.3
      box(wing, c, 0, 0, 0, 6.2, 0.68, 2.2)
      box(wing, ivory, s * 2.1, 0, 0, 0.6, 0.75, 2.3)
      beam(g, steel, [s * 3, 3, -4], [s * 3, 3, 1], 0.97)
      beam(g, glass, [s * 3, 3, -4.6], [s * 3, 3, -4], 0.85)
    }
    beam(g, steel, [0, 5, 0], [0, 5, 6.3], 0.48)
    beam(g, glass, [0, 5, 5], [0, 5, 6.1], 0.55)
  }
  g.scale.setScalar(armor ? 1.38 : 1.04)
  bake(g)
}
export function planet(g: T.Group, m: Board, seed: number, rush = false) {
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const corners = [
    [0, -128],
    [81, -81],
    [125, 0],
    [81, 81],
    [0, 128],
    [-81, 81],
    [-125, 0],
    [-81, -81],
  ]
  for (const p of corners) {
    p[0] *= mapScale
    p[1] *= mapScale
  }
  const shape = new T.Shape()
  corners.forEach(([x, z], i) => {
    const [u, v] = corners[(i + 1) % 8]
    for (let j = 0; j < 6; j++) {
      const f = j / 6,
        k = j ? 1 + rand() * 0.028 : 1
      const a = (x + (u - x) * f) * k,
        b = -(z + (v - z) * f) * k
      if (!i && !j) shape.moveTo(a, b)
      else shape.lineTo(a, b)
    }
  })
  for (const [color, y] of [
    [0xb6764f, -12],
    [0xf0b471, -6],
  ]) {
    piece(
      g,
      new T.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: false }),
      color,
      0,
      y,
      0,
    ).rotation.x = -Math.PI / 2
  }
  piece(g, new T.ShapeGeometry(shape), 0xf7cd90, 0, 0.03, 0).rotation.x =
    -Math.PI / 2
  for (let k = -110 * mapScale; k <= 110 * mapScale; k += 10) {
    const half = Math.min(
      113 * mapScale - Math.abs(k) * 0.29,
      (113 * mapScale - Math.abs(k)) * 3.35,
    )
    for (const sign of [-1, 1]) {
      const row = group(g)
      row.rotation.y = (sign * Math.PI) / 4
      box(row, 0xe1b57c, k, 0.052, 0, 0.115, 0.016, half * 2)
    }
  }
  for (const p of m.rocks) {
    const b = group(g, p.x, 0, p.y)
    const h = p.r * (0.49 + rand() * 0.58)
    const geo = new T.CylinderGeometry(0.56 * p.r, p.r, h, 7)
    const pos = geo.attributes.position
    for (let j = 0; j < pos.count; j++)
      if (pos.getY(j) > 0) pos.setX(j, pos.getX(j) + p.r * 0.22)
    piece(b, geo, 0xe1a16a, 0, h * 0.46, 0).rotation.y = rand() * 6
    if (rush) {
      // Desert outposts share the rock footprint and its collision disk.
      const site = group(b, 0, h * 0.95, 0)
      site.scale.setScalar(Math.min(1.25, p.r / 9))
      site.rotation.y = rand() - 0.5
      if (p.r >= 6 && rand() < 0.52) {
        drum(site, steel, 0, 1.1, 0, 0.65, 3)
        const panel = group(site, 0, 3, 0)
        panel.rotation.x = 0.45
        box(panel, ivory, 0, 0, 0, 8, 0.35, 5)
        for (let x = -3; x <= 3; x += 2)
          for (const z of [-1.15, 1.15])
            box(panel, 0x325582, x, 0.22, z, 1.85, 0.22, 2.1)
      } else {
        drum(site, 0x3e875d, 0, 1.8, 0, 0.85, 4.6, 0.65, 6)
        for (const sign of [-1, 1]) {
          beam(site, 0x4b9865, [0, 1, 0], [sign * 1.7, 1.6, 0], 0.48)
          drum(site, 0x4b9865, sign * 1.7, 2, 0, 0.52, 1.4)
        }
      }
      for (let j = 0; j < 5; j++) {
        const a = j * 2.4
        const tuft = group(
          b,
          Math.cos(a) * p.r * 1.13,
          0.1,
          Math.sin(a) * p.r * 1.13,
        )
        tuft.rotation.y = a
        for (const k of [-1, 0, 1])
          box(
            tuft,
            k ? 0xb08741 : 0x9c9949,
            k * 0.55,
            0.66,
            0,
            0.47,
            1.65,
            0.42,
          ).rotation.z = -k * 0.6
      }
    }
    for (let j = 0; j < 7; j++) {
      const a = (j * 6.28) / 7,
        r = p.r * (0.12 + rand() * 0.3)
      piece(
        b,
        new T.DodecahedronGeometry(r),
        [0xcb8557, 0xe2a870, 0xbb7448][j % 3],
        Math.cos(a) * p.r * 0.75,
        r * 0.35,
        Math.sin(a) * p.r * 0.75,
      ).rotation.y = a
    }
  }
  for (let i = 0; i < 115 * mapScale ** 2; i++) {
    const a = rand() * 6.28,
      r = 20 + rand() * (110 * mapScale - 20)
    piece(
      g,
      new T.IcosahedronGeometry(rand() * 0.94 + 0.3),
      0xc98d5d,
      r * Math.cos(a),
      0.2,
      r * Math.sin(a),
    )
  }
  m.nodes.slice(3).forEach((p) => {
    const site = group(g, p.x, 0, p.y)
    rig(site)
    site.scale.setScalar(rigScale)
  })
  bake(g)
}

// Même géométrie pour la scène et les vignettes du poste de commande.
export function model(
  g: T.Group,
  team: number,
  kind: string,
  preview = false,
): Mechanism[] {
  if (kind === 'hq') {
    const parts = base(g, team, preview ? 1 : 0, false)
    g.scale.setScalar(preview ? 1 : 0.82)
    return parts
  }
  if (kind === 'worker') {
    drone(g, team)
    g.position.y = 2.4
    g.scale.setScalar(team === 2 ? 1 : 1.3)
  } else if (kind === 'scout' || kind === 'tank') {
    truck(g, team, kind === 'tank')
    g.scale.setScalar(kind === 'tank' ? 0.82 : 0.68)
  } else if (kind === 'mine') {
    rig(g)
    bake(g)
  } else if (kind === 'army') {
    model(group(g, -4, 0, -2), team, 'tank')
    model(group(g, 4, 0, 1), team, 'scout')
  } else return structure(g, team, kind)
  return []
}
