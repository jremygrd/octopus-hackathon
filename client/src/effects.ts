import * as T from 'three'
import { type Point } from '../../server/src/game'

type Spark = {
  born: number
  life: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  r: number
  color: T.Color
}
type Wave = {
  mesh: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>
  born: number
  r: number
  life: number
}
type Caption = { el: HTMLElement; born: number; point: Point; height: number }

export function effects(scene: T.Scene, overlay: HTMLElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const limit = 750
  const halo = document.createElement('canvas')
  halo.width = halo.height = 64
  const paint = halo.getContext('2d')!
  const radial = paint.createRadialGradient(32, 32, 0, 32, 32, 32)
  radial.addColorStop(0, 'white')
  radial.addColorStop(0.21, '#ffffffaa')
  radial.addColorStop(0.55, '#ffffff38')
  radial.addColorStop(1, '#ffffff00')
  paint.fillStyle = radial
  paint.fillRect(0, 0, 64, 64)
  const glow = new T.CanvasTexture(halo)
  const lights: { sprite: T.Sprite; born: number; life: number }[] = []
  function flash(
    p: Point,
    h: number,
    color: number,
    size: number,
    life: number,
  ) {
    if (reduced.matches || lights.length >= 90) return
    const sprite = new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        color,
        depthWrite: false,
        depthTest: false,
        blending: T.AdditiveBlending,
      }),
    )
    sprite.position.set(p.x, h, p.y)
    sprite.scale.setScalar(size)
    sprite.renderOrder = 3
    scene.add(sprite)
    lights.push({ sprite, born: performance.now(), life })
  }
  const sparks: Spark[] = [],
    waves: Wave[] = [],
    labels: Caption[] = []
  const debris = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial(),
    limit,
  )
  debris.count = 0
  debris.frustumCulled = false
  scene.add(debris)
  const temp = new T.Object3D()
  const ring = new T.RingGeometry(0.87, 1, 32)
  function burst(
    p: Point,
    h: number,
    color: number,
    force: number,
    count: number,
  ) {
    if (reduced.matches) return
    const now = performance.now()
    for (let j = 0; j < count && sparks.length < limit; j++) {
      const a = Math.random() * Math.PI * 2,
        speed = force * (0.3 + Math.random())
      sparks.push({
        x: p.x,
        y: h,
        z: p.y,
        born: now,
        life: 0.2 + force * 0.012 + Math.random() * 0.18,
        vx: Math.cos(a) * speed,
        vz: Math.sin(a) * speed,
        vy: force * (0.25 + Math.random() * 1.25),
        r: (0.22 + force * 0.025) * (0.6 + Math.random()),
        color: new T.Color(
          j % 4 === 0 ? 0xfff7ce : j % 4 === 1 ? 0xff9f28 : color,
        ),
      })
    }
  }
  function pulse(p: Point, color: number, r: number, life = 340) {
    if (reduced.matches || waves.length >= 40) return
    const mesh = new T.Mesh(
      ring,
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(p.x, 0.32, p.y)
    scene.add(mesh)
    waves.push({ mesh, born: performance.now(), r, life })
  }
  function caption(point: Point, height: number, text: string, cls: string) {
    if (labels.length >= 30) return
    const el = document.createElement('span')
    el.className = 'float ' + cls
    el.textContent = text
    overlay.append(el)
    labels.push({ el, born: performance.now(), point, height })
  }
  function clear() {
    for (const l of lights) {
      scene.remove(l.sprite)
      l.sprite.material.dispose()
    }
    lights.length = 0
    for (const w of waves) {
      scene.remove(w.mesh)
      w.mesh.material.dispose()
    }
    for (const c of labels) c.el.remove()
    labels.length = waves.length = sparks.length = debris.count = 0
  }
  function animate(now: number, screen: (p: Point, h: number) => Point) {
    for (let i = lights.length - 1; i >= 0; i--) {
      const l = lights[i],
        t = Math.max(0, (now - l.born) / l.life)
      if (t >= 1) {
        scene.remove(l.sprite)
        l.sprite.material.dispose()
        lights.splice(i, 1)
      } else l.sprite.material.opacity = (1 - t) ** 1.5
    }
    let n = 0
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i],
        t = Math.max(0, (now - s.born) / 1000)
      const height = s.y + s.vy * t - 23 * t * t
      if (t >= s.life || height <= 0) {
        sparks.splice(i, 1)
        continue
      }
      temp.position.set(s.x + s.vx * t, height, s.z + s.vz * t)
      temp.scale.setScalar(s.r * (1 - t / s.life))
      temp.scale.y *= 1.6
      temp.rotation.set(s.vx * t, s.vy * t, s.vz * t)
      temp.updateMatrix()
      debris.setMatrixAt(n, temp.matrix)
      debris.setColorAt(n++, s.color)
    }
    debris.count = n
    if (n) {
      debris.instanceMatrix.needsUpdate = true
      debris.instanceColor!.needsUpdate = true
    }
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i],
        t = Math.max(0, (now - w.born) / w.life)
      if (t >= 1) {
        scene.remove(w.mesh)
        w.mesh.material.dispose()
        waves.splice(i, 1)
        continue
      }
      w.mesh.material.opacity = (1 - t) * 0.9
      w.mesh.scale.setScalar(w.r * (0.25 + 0.75 * (1 - (1 - t) ** 3)))
    }
    for (let i = labels.length - 1; i >= 0; i--) {
      const { el, born, point, height } = labels[i],
        t = Math.max(0, (now - born) / 960)
      if (t >= 1) {
        el.remove()
        labels.splice(i, 1)
        continue
      }
      const pos = screen(point, height)
      el.style.left = pos.x + 'px'
      el.style.top = pos.y - 14 - (reduced.matches ? 0 : 32 * t) + 'px'
      el.style.opacity = String(Math.min(1, (1 - t) * 3))
    }
  }
  return { flash, burst, pulse, caption, clear, animate }
}
