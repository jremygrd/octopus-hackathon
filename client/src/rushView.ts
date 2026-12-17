import { spectatorCamera } from './rushCamera'
import {
  pulse,
  zoneMarker,
  windColor,
  solarColor,
  type Pulse,
} from './rushEffects'
import { towerPaths, towerStatus, towerName } from './rushTowers'
import { laser } from './rushLaser'
import { mascot } from './rushPilot'
import { perkColors as perksColor, perkModels } from './rushPerks'
import { paint, tint } from './rushColors'
import { t } from './i18n/index.ts'
import * as T from 'three'
import { group, planet, base, rotor, bake } from './models'
import {
  c,
  polluted,
  safeRadius,
  spawn,
  stationAt,
  move,
  armed,
  concealed,
  inBush,
  readyCells,
  charge,
  type Race,
  type Pilot,
} from '../../server/src/rush'
import { dist, type Point } from '../../server/src/navigation'

// Ground depth is foreshortened by the orthographic camera's 480:360 tilt.
export function gunAngle(cursor: Point, origin: Point) {
  return Math.atan2(cursor.x - origin.x, (cursor.y - origin.y) / 0.8)
}
export const relayIcons = ['⚡', '♥', '➤']
export const relayColors = ['#beff65', '#ff7989', '#ffad47']
export function field(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
  const mobile = matchMedia('(pointer: coarse)').matches
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: !mobile })
  gl.shadowMap.enabled = !mobile
  gl.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1400)
  const sun = new T.DirectionalLight(0xffefd7, 2.38)
  sun.position.set(180, 320, 100)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -410,
    right: 410,
    top: 410,
    bottom: -410,
    near: 1,
    far: 900,
  })
  sun.shadow.normalBias = 0.09
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xffd0b1, 1.82))
  const ink = overlay.getContext('2d')!
  let w = 0,
    h = 0,
    land: T.Group | undefined,
    layout = ''
  const spectator = spectatorCamera(canvas.parentElement!)
  const focus = new T.Vector3()
  let sample = 0,
    tick = -1,
    last = performance.now(),
    following = ''
  // One instanced draw for clustered, faceted foliage across the whole arena.
  const leaves = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ flatShading: true }),
    c.slots * 2 * 31,
  )
  leaves.castShadow = leaves.receiveShadow = true
  leaves.frustumCulled = false
  scene.add(leaves)
  const leaf = new T.Object3D()
  function plant(m: Race) {
    let i = 0
    for (const b of m.bushes)
      for (let j = 0; j < 31; j++) {
        const a = j * 2.4,
          r = Math.sqrt(j / 30) * (c.bushRadius - 2)
        const height = 3 + Math.sin(j * 5) * 1.3
        leaf.position.set(
          b.x + Math.cos(a) * r,
          height * 0.67,
          b.y + Math.sin(a) * r,
        )
        leaf.scale.set(5.8, height * 1.35, 5.8)
        leaf.rotation.y = a
        leaf.updateMatrix()
        leaves.setMatrixAt(i, leaf.matrix)
        leaves.setColorAt(
          i++,
          new T.Color([0x207863, 0x459450, 0x87b841, 0x51a54d][j % 4]),
        )
      }
    leaves.count = i
    leaves.instanceMatrix.needsUpdate = true
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true
  }
  const coreHealth: number[] = []
  const bursts: (Point & { at: number; kind: Pulse; color: string })[] = []
  let viewSpan = 0
  const gray = new T.MeshStandardMaterial({
    color: 0x8795a4,
    side: T.DoubleSide,
  })

  const feedback = new Map<
    string,
    {
      waiting: boolean
      spawned: number
      solar: number
      duration: number
      hp: number
      ammo: number
      ultimate: boolean
      fired: number
      armor: number
      load: number
      hit: number
      trail: number
      amount: number
      pickup: number
    }
  >()
  let fog = 0,
    flightTick = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const pilots = new Map<
    string,
    {
      rig: ReturnType<typeof mascot>
      hq: T.Group
      tank: T.Group
      fans: ReturnType<typeof base>
      trail: Point[]
      fx: T.Group[]
    }
  >()
  function mesh(geo: T.BufferGeometry, color: number) {
    return new T.Mesh(geo, new T.MeshBasicMaterial({ color }))
  }
  function ring(parent: T.Group, r: number, color: number) {
    const o = mesh(new T.RingGeometry(r - 0.85, r, 60), color)
    o.position.y = 0.24
    o.rotation.x = -Math.PI / 2
    parent.add(o)
  }
  const stations = Array.from({ length: c.sitePairs * 2 }, () => {
    const zone = group(scene)
    const wind = group(zone),
      solar = group(zone)
    ring(wind, c.healRadius, 0x52ffb2)
    ring(solar, c.healRadius, 0x69caff)
    const tower = group(wind)
    const hub = rotor(tower, 0, 0, 1.05, 0x15c693)
    bake(tower)
    tower.add(hub.node)
    for (const w of [2, 8]) {
      const cross = mesh(new T.BoxGeometry(w, 0.6, 10 - w), 0x51ffb2)
      cross.position.set(0, 1, 7)
      wind.add(cross)
    }
    const panel = group(solar)
    const post = mesh(new T.CylinderGeometry(0.8, 1.5, 8, 8), 0x344c6b)
    post.position.y = 4
    panel.add(post)
    const face = group(panel, 0, 9, 0)
    face.rotation.x = 0.46
    face.rotation.y = -0.24
    face.add(mesh(new T.BoxGeometry(17, 1.4, 11.5), 0xd7f0ff))
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++) {
        const cell = mesh(
          new T.BoxGeometry(2.94, 0.5, 3.2),
          (i + j) % 2 ? 0x204298 : 0x325ad5,
        )
        cell.position.set((i - 2) * 3.25, 0.78, (j - 1) * 3.55)
        face.add(cell)
      }
    const scaffold = group(zone)
    for (let i = 0; i < 10; i++) {
      const part = mesh(new T.BoxGeometry(3, 0.8, 1), 0xffce56)
      const angle = (i * Math.PI) / 5
      part.position.set(12 * Math.sin(angle), 1, 12 * Math.cos(angle))
      part.rotation.y = angle
      scaffold.add(part)
    }
    const parts: { mesh: T.Mesh; original: T.Material | T.Material[] }[] = []
    zone.traverse((o) => {
      if (o instanceof T.Mesh) parts.push({ mesh: o, original: o.material })
    })
    return { zone, hub, wind, solar, panel, tower, scaffold, parts }
  })
  const beacon = new T.Group()
  ring(beacon, c.pickupRadius, 0x218b84)
  const plate = mesh(new T.CylinderGeometry(5, 6, 0.9, 8), 0x253d4a)
  plate.position.y = 0.48
  beacon.add(plate)
  const pack = new T.Group()
  const battery = new T.Group()
  for (const [y, r, hue, height] of [
    [0.5, 3.3, 0x173349, 1],
    [4, 2.9, 0x36f7bd, 6],
    [7, 3.3, 0x173349, 1],
    [8, 1.5, 0xffcb58, 1.2],
  ]) {
    const part = mesh(new T.CylinderGeometry(r, r, height, 8), hue)
    part.position.y = y
    battery.add(part)
  }
  for (const [w, h] of [
    [3, 0.75],
    [0.75, 3],
  ]) {
    const cross = mesh(new T.BoxGeometry(w, h, 0.45), 0x133846)
    cross.position.set(0, 4, 2.9)
    battery.add(cross)
  }
  pack.add(battery)
  const dropped = pack.clone()
  ring(dropped, 7, 0xffab29)
  const { pickups, effects } = perkModels()
  const cargo = battery.clone()
  cargo.scale.setScalar(0.68)
  const symbols = towerPaths.map((path) => new Path2D(path))
  const pads = relayColors.map((hex) => {
    const color = Number('0x' + hex.slice(1))
    const g = new T.Group()
    ring(g, c.range, color)
    const plate = mesh(new T.CylinderGeometry(8, 9, 1, 6), 0x1d3948)
    plate.position.y = 0.6
    g.add(plate)
    for (let k = 0; k < 3; k++) {
      const rod = mesh(new T.CylinderGeometry(1.6, 2, 6, 6), color)
      rod.position.set(4 * (k - 1), 3, -3)
      g.add(rod)
      const cap = mesh(new T.CylinderGeometry(1.7, 1.7, 0.85, 6), 0x92ffda)
      cap.position.set(4 * (k - 1), 6.4, -3)
      g.add(cap)
    }
    ring(g, c.range - 2, 0x92ffda)
    return g
  })
  // Dashed power cables lead from the headquarters to the protected pads.
  const cables = new T.Group()
  scene.add(cables)
  function wire(m: Race) {
    for (const o of cables.children)
      if (o instanceof T.Line) {
        o.geometry.dispose()
        o.material.dispose()
      }
    cables.clear()
    for (const relay of m.relays) {
      const core = m.cores[relay.side]
      const path = new T.BufferGeometry().setFromPoints([
        new T.Vector3(core.x, 0.18, 0),
        new T.Vector3(relay.x, 0.18, relay.y),
      ])
      const line = new T.Line(
        path,
        new T.LineDashedMaterial({
          color: paint[relay.side],
          dashSize: 3,
          gapSize: 1.6,
        }),
      )
      line.computeLineDistances()
      cables.add(line)
    }
  }
  const pools = new Map<T.Object3D, T.Object3D[]>()
  function drawPool(template: T.Object3D, points: Point[], height: number) {
    const pool = pools.get(template) ?? []
    pools.set(template, pool)
    points.forEach((p, i) => {
      if (!pool[i]) scene.add((pool[i] = template.clone()))
      const o = pool[i]
      o.position.set(p.x, height, p.y)
      if ('energy' in p) {
        for (let k = 0; k < 3; k++)
          o.children[3 + 2 * k].visible = Number(p.energy) >= k + 1
        o.children.at(-1)!.visible = Number(p.energy) > 0
      }
      if ('angle' in p) o.rotation.y = Number(p.angle)
      if (template === pack || template === dropped) {
        o.children[0].position.y = 1.6 + Math.sin(performance.now() / 310 + i)
        o.children[0].rotation.y = 0.38 * Math.sin(performance.now() / 530 + i)
      }
    })
    pool.forEach((o, i) => (o.visible = i < points.length))
  }
  function tag(p: Point, height: number, label: string, color: string) {
    const v = new T.Vector3(p.x, height, p.y).project(camera)
    if (Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return
    const x = ((1 + v.x) * w) / 2,
      y = ((1 - v.y) * h) / 2
    ink.font = '700 14px "Barlow Condensed",sans-serif'
    const l = ink.measureText(label).width + 14
    ink.fillStyle = '#102737ed'
    ink.fillRect(x - l / 2, y - 11, l, 21)
    ink.textAlign = 'center'
    ink.fillStyle = color
    ink.fillText(label, x, y + 5)
  }
  function radar(m: Race, me: Pilot) {
    const r = Math.min(w * 0.135, h * 0.13, 91)
    ink.save()
    ink.translate(w - r - 12, r + (h < 520 ? 54 : 80))
    ink.fillStyle = '#112a3def'
    ink.beginPath()
    ink.arc(0, 0, r, 0, 7)
    ink.fill()
    ink.save()
    ink.clip()
    ink.strokeStyle = '#ffffff21'
    ink.beginPath()
    for (let i = -2; i <= 2; i++) {
      ink.moveTo(-r, (i * r) / 3)
      ink.lineTo(r, (i * r) / 3)
      ink.moveTo((i * r) / 3, -r)
      ink.lineTo((i * r) / 3, r)
    }
    ink.stroke()
    ink.restore()
    ink.strokeStyle = '#fff4d9'
    ink.lineWidth = 2
    ink.beginPath()
    ink.arc(0, 0, r, 0, 7)
    ink.stroke()
    function dot(p: Point, color: string, size: number) {
      ink.fillStyle = color
      ink.beginPath()
      ink.arc(
        (p.x * r) / (260 * m.scale),
        (p.y * r) / (260 * m.scale),
        size,
        0,
        7,
      )
      ink.fill()
    }
    m.bushes.forEach((n) =>
      dot(n, '#538d55', (c.bushRadius * r) / (260 * m.scale)),
    )
    m.rocks.forEach((n) => dot(n, '#927d68', (n.r * r) / (260 * m.scale)))
    if (!m.siege) {
      ink.strokeStyle = '#c398fa'
      ink.beginPath()
      ink.arc(
        0,
        0,
        (Math.max(0, safeRadius(m)) * r) / (260 * m.scale),
        0,
        Math.PI * 2,
      )
      ink.stroke()
      for (const t of m.sites ?? [])
        if (!polluted(m, t)) {
          dot(
            t,
            t.ready > m.tick
              ? '#ae8025'
              : t.kind === 'wind'
                ? '#1f774e'
                : '#336ad5',
            5,
          )
          ink.fillStyle = 'white'
          ink.textAlign = 'center'
          ink.font = 'bold 12px sans-serif'
          ink.fillText(
            t.kind === 'wind' ? '+' : '◆',
            (t.x * r) / (260 * m.scale),
            (t.y * r) / (260 * m.scale) + 4,
          )
        }
    }
    readyCells(m).forEach((n) => dot(n, '#40ffdc', 3))
    m.bonuses.forEach((n) => dot(n, perksColor[n.kind], 3))
    m.relays.forEach((n) => {
      const x = (n.x * r) / (260 * m.scale),
        y = (n.y * r) / (260 * m.scale)
      ink.fillStyle = relayColors[n.kind]
      ink.fillRect(x - 5, y - 5, 10, 10)
      ink.textAlign = 'center'
      ink.font = 'bold 11px sans-serif'
      ink.fillStyle = '#102737'
      ink.fillText(relayIcons[n.kind], x, y + 3)
    })
    m.packs.forEach((n) => dot(n, '#ffb545', 3))
    for (const p of m.pilots) {
      if (m.siege)
        dot(
          p.home,
          m.siege ? tint[p.side] : p === me ? '#ffcd53' : tint[1],
          p === me ? 5 : 3,
        )
      if (!p.wait && !p.hidden)
        dot(
          p,
          p === me ? 'white' : m.siege ? tint[p.side] : tint[1],
          p === me ? 3.5 : 1.6,
        )
    }
    ink.restore()
  }
  const render = (
    m: Race,
    me: Pilot | undefined,
    cursor: Point | undefined,
    dx: number,
    dy: number,
    touchMode: boolean,
    heading: number,
    cinematic = false,
    previewing = false,
  ) => {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const now = performance.now(),
      dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (m.tick !== tick) {
      tick = m.tick
      sample = now
    }
    const spectating = !m.siege && !!me?.wait && m.phase === 'live'
    const view = spectator(spectating, m.scale, viewSpan)
    const camouflaged =
      me &&
      concealed(m, me) &&
      !m.pilots.some(
        (q) =>
          q !== me &&
          !q.hidden &&
          !q.wait &&
          (!m.siege || q.side !== me.side) &&
          dist(q, me) <= c.detectRange,
      )
    const live = m.phase !== 'ready' && me
    fog += ((live && inBush(m, live) ? 1 : 0) - fog) * (1 - Math.exp(-dt * 12))
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) {
      w = canvas.clientWidth
      h = canvas.clientHeight
      const d = Math.min(devicePixelRatio, mobile ? 1.25 : 1.6)
      gl.setPixelRatio(d)
      gl.setSize(w, h, false)
      overlay.width = w * d
      overlay.height = h * d
      ink.setTransform(d, 0, 0, d, 0, 0)
    }
    ink.clearRect(0, 0, w, h)
    const key = JSON.stringify([m.scale, m.siege, m.rocks, m.seed])
    if (layout !== key) {
      for (const v of pilots.values()) scene.remove(v.hq, v.tank)
      pilots.clear()
      feedback.clear()
      coreHealth.length = 0
      bursts.length = 0
      viewSpan = 0
      if (land) {
        scene.remove(land)
        land.traverse((o) => {
          if (o instanceof T.Mesh) o.geometry.dispose()
        })
      }
      land = group(scene)
      planet(
        land,
        {
          nodes: [],
          rocks: m.rocks.map((p) => ({
            x: p.x / m.scale,
            y: p.y / m.scale,
            r: p.r / m.scale,
          })),
        },
        101,
        true,
      )
      land.scale.set(m.scale, 1, m.scale)
      plant(m)
      wire(m)
      layout = key
    }
    const carried: Point[] = []
    for (const [id, v] of pilots)
      if (!m.pilots.some((p) => p.id === id)) {
        scene.remove(v.hq, v.tank)
        pilots.delete(id)
      }
    for (const p of m.pilots) {
      const state = feedback.get(p.id) ?? {
        waiting: !!p.wait,
        spawned: -1000,
        solar: p.solar,
        duration: p.duration,
        hp: p.hp,
        ammo: p.ammo,
        ultimate: false,
        fired: -1000,
        armor: p.armor,
        load: p.load,
        hit: -1000,
        trail: p.hp,
        amount: 0,
        pickup: -1000,
      }
      const color = tint[m.siege ? p.side : p === me ? 0 : 1]
      function emit(kind: Pulse, color: string) {
        if (!p.hidden) bursts.push({ x: p.x, y: p.y, at: now, kind, color })
      }
      if (p.wait && !state.waiting) {
        state.hit = now
        emit('ko', color)
      } else if (!p.wait && state.waiting) {
        state.spawned = now
        emit('spawn', color)
      } else if (!p.wait && !p.hidden) {
        if (
          state.hp > p.hp ||
          state.solar > p.solar ||
          (state.armor > p.armor &&
            state.duration > 1 &&
            p.duration <= state.duration)
        ) {
          state.hit = now
          emit('hit', state.hp > p.hp ? '#ff8b38' : solarColor)
        }
        if (p.load > state.load || p.hp > state.hp) {
          state.amount = p.load - state.load
          state.pickup = now
        }
        if (p.hp > state.hp) emit('heal', windColor)
        if (p.solar > state.solar) emit('shield', solarColor)
        if (p.duration > state.duration || p.load > state.load)
          emit('power', '#ffcf54')
        if (p.load < state.load) emit('deposit', color)
      }
      state.waiting = !!p.wait
      state.solar = p.solar
      state.duration = p.duration
      if (p.ammo < state.ammo && !p.hidden) {
        state.fired = now
        state.ultimate = state.ammo - p.ammo === c.magazine
        if (state.ultimate) emit('deposit', '#ffcb24')
      }
      state.ammo = p.ammo
      state.hp = p.hp
      state.armor = p.armor
      state.load = p.load
      state.trail = Math.max(p.hp, state.trail - dt * 3)
      feedback.set(p.id, state)
      let v = pilots.get(p.id)
      if (!v) {
        const hq = group(scene, p.home.x, 0, p.home.y),
          tank = group(scene, p.x, 0, p.y)
        const body = group(hq, 0, 0, m.siege ? -10 : 0)
        const color = paint[m.siege ? p.side : p === me ? 0 : 1]
        const fans = m.siege ? base(body, 2, 2, true, color) : []
        body.scale.setScalar(0.53)
        if (m.siege) ring(hq, c.range, color)
        const vehicle = group(tank)
        const rig = mascot(vehicle, m.siege ? p.side : p === me ? 0 : 1, color)
        vehicle.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.material = o.material.clone()
            o.material.transparent = true
          }
        })
        if (m.siege) ring(tank, 9, color)
        if (p === me) ring(tank, 8, 0xffffff)
        const fx = effects.map((template) => template.clone())
        tank.add(...fx)
        pilots.set(p.id, (v = { hq, tank, fans, fx, trail: [], rig }))
      }
      v.fans.forEach((f) => f.animate(now / (450 * Math.PI * 2)))
      v.hq.visible = m.siege && m.pilots.find((q) => q.side === p.side) === p
      v.hq.position.set(p.home.x, 0, p.home.y)
      const snap =
        !v.tank.visible ||
        !live ||
        (cinematic &&
          Math.hypot(p.x - v.tank.position.x, p.y - v.tank.position.z) > 18)
      if (snap) v.trail.length = 0
      v.tank.visible = !p.wait && !p.hidden
      const airborne = p.dash
        ? Math.max(
            0,
            1 -
              (c.dashSeconds * c.hz -
                p.dash +
                Math.min(c.publishEvery, ((now - sample) * c.hz) / 1000)) /
                c.dashTicks,
          )
        : 0
      const pos =
        !airborne && live === p && m.phase === 'live' && !p.wait
          ? move(
              m,
              p,
              dx,
              dy,
              Math.min(c.publishEvery / c.hz, (now - sample) / 1000),
            )
          : p
      const oldX = v.tank.position.x,
        oldZ = v.tank.position.z
      v.tank.position.lerp(
        new T.Vector3(pos.x, 0, pos.y),
        snap || cinematic ? 1 : 1 - Math.exp(-dt * (p === me ? 60 : 19)),
      )
      const flash = Math.max(0, 1 - (now - state.hit) / 240)
      const model = v.tank.children[0]
      model.rotation.z = reduce
        ? 0
        : flash * Math.sin((now - state.hit) * 0.05) * 0.19
      const arrival = reduce ? 0 : Math.max(0, 1 - (now - state.spawned) / 420)
      v.tank.scale.setScalar(
        1 - 0.8 * arrival ** 3 + 0.14 * Math.sin(arrival * Math.PI),
      )
      model.position.y = reduce
        ? 0
        : flash * 1.3 + 9 * arrival ** 2 + 17 * Math.sin(Math.PI * airborne)
      model.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.material.emissive.setRGB(flash, flash * 0.23, flash * 0.08)
          o.material.opacity = p === live && camouflaged ? 0.55 : 1
        }
      })
      const facing = p === me && live ? heading : p.angle
      const delta = facing - v.tank.rotation.y
      v.tank.rotation.y +=
        Math.atan2(Math.sin(delta), Math.cos(delta)) *
        (snap || reduce ? 1 : 1 - Math.exp(-dt * 26))
      const stride = Math.hypot(
        v.tank.position.x - oldX,
        v.tank.position.z - oldZ,
      )
      v.rig.animate(
        reduce || (snap && !previewing) ? 0 : stride,
        reduce ? 0 : p.cool / (c.hz * c.reload),
      )
      v.fx.forEach((effect, i) => {
        effect.visible =
          (p.buff === i && p.duration > 0) || (p.solar > 0 && i === 1)
        if (!effect.visible) return
        const wave = reduce ? 0 : Math.sin(now / (i === 2 ? 55 : 110))
        if (i === 0) effect.scale.z = 1 + 0.14 * wave
        else if (i === 1) effect.scale.setScalar(1 + 0.035 * wave)
        else effect.scale.x = effect.scale.y = 1 + 0.28 * wave
      })
      // A chain follows the rendered vehicle, independent of turret rotation.
      if (snap || !v.tank.visible) v.trail.length = 0
      if (v.tank.visible) {
        const { x, z } = v.tank.position
        let lead: Point = { x, y: z }
        let direction = v.tank.rotation.y
        for (let i = 0; i < p.load; i++) {
          const gap = i ? 6.6 : 13
          const link = (v.trail[i] ??= {
            x: lead.x - Math.sin(direction) * gap,
            y: lead.y - Math.cos(direction) * gap,
          })
          const previous = Math.atan2(lead.x - link.x, lead.y - link.y)
          const turn = previous - direction
          direction +=
            Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.exp(-dt * 17)
          link.x = lead.x - Math.sin(direction) * gap
          link.y = lead.y - Math.cos(direction) * gap
          carried.push(link)
          lead = link
        }
        v.trail.length = p.load
      }
      v.hq.children[0].visible =
        !live ||
        dist(live, { x: p.home.x, y: p.home.y - (m.siege ? 10 : 0) }) > 7
    }
    pickups.forEach((g, i) =>
      drawPool(
        g,
        m.bonuses.filter((b) => b.kind === i),
        7 + (reduce ? 0 : Math.sin(now / 300)),
      ),
    )
    pads.forEach((g, i) =>
      drawPool(
        g,
        m.relays
          .filter((r) => r.kind === i)
          .map((r) => ({ ...r, energy: charge(m, r) })),
        0,
      ),
    )
    stations.forEach(
      ({ zone, hub, wind, solar, panel, tower, scaffold, parts }, i) => {
        const site = m.sites?.[i]
        zone.visible = !!site && !polluted(m, site)
        if (!zone.visible) return
        zone.position.set(site.x, 0, site.y)
        wind.visible = site.kind === 'wind'
        solar.visible = !wind.visible
        const remaining = Math.max(0, site.ready - m.tick)
        if (
          scaffold.visible !== remaining > 0 ||
          zone.userData.ready !== site.ready
        ) {
          zone.userData.ready = site.ready
          for (const part of parts)
            part.mesh.material = remaining ? gray : part.original
        }
        scaffold.visible = remaining > 0
        scaffold.rotation.y = reduce ? 0 : now / 1300
        const growth = 1 - (0.62 * remaining) / (c.constructionSeconds * c.hz)
        tower.scale.y = panel.scale.y = growth
        hub.animate(remaining ? 0 : now / (430 * Math.PI * 2))
      },
    )
    drawPool(beacon, m.nodes, 0)
    drawPool(cargo, carried, 3)
    // Keep a continuous render clock between snapshots, which arrive every
    // `publishEvery` ticks. Never extrapolate past the next snapshot or keep a
    // shell after impact.
    const ahead = c.publishEvery
    const expected = m.tick + Math.min(ahead, ((now - sample) * c.hz) / 1000)
    const next = flightTick + dt * c.hz
    flightTick = Math.max(
      m.tick - 1,
      Math.min(
        m.tick + ahead,
        next + (expected - next) * (1 - Math.exp(-dt * 12)),
      ),
    )
    const travel = ((flightTick - m.tick) * c.bulletSpeed) / c.hz
    drawPool(pack, readyCells(m), 1)
    drawPool(dropped, m.packs, 1)
    // Ease toward the direction of travel, independently of the turret.
    if (live && !spectating) {
      const target = pilots.get(live.id)!.tank.position.clone()
      if (m.siege && live.wait) {
        const home = spawn(m, live)
        const f = Math.max(0, 1 - live.wait / (c.hz * 1.6))
        target.lerp(
          new T.Vector3(home.x, 0, home.y),
          reduce ? 1 : f * f * (3 - 2 * f),
        )
      }
      const norm = Math.max(1, Math.hypot(dx, dy))
      if (!live.wait)
        target.add(new T.Vector3(dx, 0, dy).multiplyScalar(11 / norm))
      // Bias inward near the rim, but keep the tank clear of edge controls.
      const distance = target.length()
      const overflow = Math.max(0, distance - (228 * m.scale - 62))
      target.setLength(Math.max(0, distance - Math.min(27, overflow * 0.8)))
      if (following !== live.id || focus.distanceTo(target) > 55)
        focus.copy(target)
      else focus.lerp(target, 1 - Math.exp(-dt * 9))
      following = live.id
    } else {
      following = ''
      focus.lerp(
        new T.Vector3(view.x, 0, view.y),
        spectating && !reduce ? 1 - Math.exp(-dt * 10) : 1,
      )
    }
    const targetSpan =
      live && !spectating
        ? (live.buff === 3 ? 1.32 : 1) *
          Math.max(m.siege ? 156 : 124, ((w < 600 ? 145 : 190) * h) / w)
        : (m.scale * Math.max(420, (540 * h) / w)) / view.zoom
    const framed =
      (cinematic ? Math.max(92, (112 * h) / w) : targetSpan) *
      (1 +
        (reduce ? 0 : (0.22 * (m.countdown ?? 0)) / (c.hz * c.briefingSeconds)))
    viewSpan =
      reduce || !viewSpan
        ? framed
        : viewSpan + (framed - viewSpan) * (1 - Math.exp(-dt * 5))
    const span = viewSpan
    const impact = live
      ? Math.max(0, 1 - (now - feedback.get(live.id)!.hit) / 320)
      : 0
    const shake = reduce ? 0 : impact * impact
    const look = focus
      .clone()
      .add(
        new T.Vector3(
          Math.sin(now * 0.09) * shake,
          0,
          Math.cos(now * 0.068) * shake,
        ),
      )
    camera.position.set(look.x, 480, look.z + 360)
    camera.lookAt(look)
    Object.assign(camera, {
      top: span / 2,
      bottom: -span / 2,
      left: (-span * w) / h / 2,
      right: (span * w) / h / 2,
    })
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const muzzleHeight = 7.55
    const origin = live
      ? pilots
          .get(live.id)!
          .tank.position.clone()
          .setY(muzzleHeight)
          .project(camera)
      : null
    const pivot = origin
      ? { x: ((1 + origin.x) * w) / 2, y: ((1 - origin.y) * h) / 2 }
      : undefined
    const bearing = cursor && pivot ? gunAngle(cursor, pivot) : heading
    if (live) {
      const actor = pilots.get(live.id)!
      actor.rig.torso.rotation.y = bearing - actor.tank.rotation.y
      actor.fx[2].rotation.y = actor.fx[3].rotation.y =
        actor.rig.torso.rotation.y
    }
    gl.render(scene, camera)
    if (previewing && !m.siege) {
      const radius =
        ((Math.hypot(m.pilots[0].x, m.pilots[0].y) + 28) * h) / span
      ink.save()
      ink.translate(w / 2, h / 2)
      ink.scale(1, 0.8)
      const pollution = ink.createRadialGradient(
        0,
        0,
        radius,
        0,
        0,
        radius + 36,
      )
      pollution.addColorStop(0, '#8460ba00')
      pollution.addColorStop(1, '#532c74a0')
      ink.beginPath()
      ink.arc(0, 0, (m.scale * 224 * h) / span, 0, Math.PI * 2)
      ink.fillStyle = pollution
      ink.fill()
      ink.beginPath()
      ink.arc(0, 0, radius, 0, Math.PI * 2)
      ink.strokeStyle = '#e2b2ff'
      ink.lineWidth = 2
      ink.stroke()
      ink.restore()
    }
    if (!live) return
    const center = pilots.get(live.id)!.tank.position.clone().project(camera)

    for (const r of m.relays) {
      const v = new T.Vector3(r.x, 12, r.y).project(camera)
      const x = ((1 + v.x) * w) / 2,
        y = ((1 - v.y) * h) / 2
      const color = relayColors[r.kind]
      const status = towerStatus(m, r)
      const width = w < 600 ? 102 : 124
      ink.save()
      ink.translate(x, y - 23)
      ink.fillStyle = '#102737f5'
      ink.fillRect(-width / 2, -21, width, 42)
      ink.fillStyle = color
      ink.save()
      ink.translate(-width / 2 + 5, -13)
      ink.fill(symbols[r.kind])
      ink.restore()
      ink.textAlign = 'center'
      ink.font = '700 14px "Barlow Condensed",sans-serif'
      ink.fillText(towerName(r.kind) + ' ' + status.badge, 14, -5, width - 36)
      ink.font = '700 12px "Barlow Condensed",sans-serif'
      ink.fillStyle = '#fff3db'
      ink.fillText(status.value + ' · ' + status.effect, 14, 10, width - 34)
      ink.fillStyle = '#496475'
      ink.fillRect(-width / 2, 17, width, 4)
      ink.fillStyle = color
      ink.fillRect(-width / 2, 17, width * status.fraction, 4)
      ink.restore()
    }
    m.cores.forEach((b, i) => {
      if (coreHealth[i] !== undefined && b.hp !== coreHealth[i]) {
        const healed = b.hp > coreHealth[i]
        bursts.push({
          x: b.x,
          y: b.y,
          at: now,
          kind: healed ? 'heal' : b.hp ? 'hit' : 'ko',
          color: healed ? windColor : tint[i],
        })
      }
      coreHealth[i] = b.hp
      tag(
        b,
        32,
        t(i === live.side ? 'rush.ourHq' : 'rush.enemyHq', {
          hp: b.hp,
          lock: armed(m, 1 - i) ? '' : '🔒',
        }),
        tint[i],
      )
    })
    for (const site of m.sites ?? []) {
      if (polluted(m, site)) continue
      const left = Math.max(0, site.ready - m.tick)
      const wind = site.kind === 'wind'
      const pos = new T.Vector3(site.x, 0, site.y).project(camera)
      if (Math.abs(pos.x) > 1.5 || Math.abs(pos.y) > 1.5) continue
      ink.save()
      ink.translate(((1 + pos.x) * w) / 2, ((1 - pos.y) * h) / 2)
      zoneMarker(
        ink,
        (c.healRadius * h) / span,
        wind,
        left / (c.hz * c.constructionSeconds),
        now,
        reduce,
      )
      ink.restore()
      if (left)
        tag(
          site,
          16,
          (wind ? '✚' : '◆') + '  ◷ ' + Math.ceil(left / c.hz) + ' s',
          '#e2ebf5',
        )
    }
    m.nodes.forEach((n, i) => {
      const left = (m.readyAt?.[i] ?? 0) - m.tick
      if (left > 0)
        tag(n, 5, t('rush.seconds', { n: Math.ceil(left / c.hz) }), '#b1c9ce')
    })
    m.packs.forEach((b) =>
      tag(b, 15, t('rush.pack', { n: b.amount }), '#ffcd57'),
    )
    if (!m.siege) {
      // Project the same world-space circle used for damage onto the tilted ground.
      const origin = new T.Vector3(0, 0, 0).project(camera)
      const r = (Math.max(0, safeRadius(m)) * h) / span
      ink.save()
      ink.translate(((1 + origin.x) * w) / 2, ((1 - origin.y) * h) / 2)
      ink.scale(1, 0.8)
      const haze = ink.createRadialGradient(
        0,
        0,
        Math.max(0, r - 12),
        0,
        0,
        r + 100,
      )
      haze.addColorStop(0, '#8460ba00')
      haze.addColorStop(0.11, '#aa74df99')
      haze.addColorStop(0.4, '#532c74d9')
      haze.addColorStop(1, '#291e40ee')
      ink.fillStyle = haze
      ink.fillRect(-w * 4, -h * 6, w * 8, h * 12)
      ink.strokeStyle = '#e2b2ff'
      ink.lineWidth = 2
      ink.beginPath()
      ink.arc(0, 0, r, 0, 2 * Math.PI)
      ink.stroke()
      ink.fillStyle = '#bd91ed40'
      for (let j = 0; j < 90; j++) {
        const a = (j * 2 * Math.PI) / 90
        const d = r + 12 + 6 * Math.cos(j * 7 + now / 850)
        ink.beginPath()
        ink.arc(
          Math.cos(a) * d,
          Math.sin(a) * d,
          13 + 5 * Math.sin(j * 4 + now / 930),
          0,
          Math.PI * 2,
        )
        ink.fill()
      }
      ink.restore()
    }
    const pixels = h / span
    for (const s of m.shots) {
      const offset = travel * (s.sniper ? c.sniperSpeed : 1)
      const head = new T.Vector3(
        s.x + Math.sin(s.angle) * offset,
        muzzleHeight,
        s.y + Math.cos(s.angle) * offset,
      ).project(camera)
      if (Math.abs(head.x) > 1.3 || Math.abs(head.y) > 1.3) continue
      const age = (c.bulletLife * c.hz - s.life) / c.hz
      const length = Math.min(
        s.ultimate ? 34 : 17,
        Math.max(
          1,
          age * c.bulletSpeed * (s.sniper ? c.sniperSpeed : 1) + offset,
        ),
      )
      const color = tint[m.siege ? (s.side ?? 0) : s.owner === live.id ? 0 : 1]
      laser(
        ink,
        ((head.x + 1) * w) / 2,
        ((1 - head.y) * h) / 2,
        s.angle,
        length * pixels,
        s.ultimate ? '#ffcb16' : color,
        pixels * (s.ultimate ? 1.85 : 1),
      )
    }
    if (!reduce)
      for (const p of m.pilots) {
        const shot = feedback.get(p.id)!
        const fade = 1 - (now - shot.fired) / (shot.ultimate ? 210 : 105)
        if (p.wait || p.hidden || fade <= 0) continue
        const muzzle = pilots
          .get(p.id)!
          .rig.torso.localToWorld(new T.Vector3(0, 2.85, 8.43))
          .project(camera)
        laser(
          ink,
          ((muzzle.x + 1) * w) / 2,
          ((1 - muzzle.y) * h) / 2,
          p.angle,
          0,
          shot.ultimate
            ? '#ffbf16'
            : tint[m.siege ? p.side : p === live ? 0 : 1],
          pixels * fade * (shot.ultimate ? 1.9 : 1),
          true,
        )
      }
    const cx = ((1 + center.x) * w) / 2,
      cy = ((1 - center.y) * h) / 2
    if (pivot && (touchMode || cursor) && !live.wait) {
      const scale = h / span
      const length = cursor
        ? Math.min(
            c.bulletSpeed *
              c.bulletLife *
              scale *
              (live.buff === 3 ? c.sniperSpeed : 1),
            Math.hypot(cursor.x - pivot.x, (cursor.y - pivot.y) / 0.8),
          )
        : (live.buff === 3 ? 90 : 30) * scale
      ink.save()
      ink.translate(pivot.x, pivot.y)
      ink.scale(1, 0.8)
      ink.rotate(-bearing)
      ink.beginPath()
      ink.moveTo(0, 8.43 * scale)
      ink.lineTo(0, Math.max(8.43 * scale, length))
      ink.setLineDash([6, 5])
      ink.lineWidth = 4
      ink.strokeStyle = '#132738a0'
      ink.stroke()
      ink.lineWidth = 2
      ink.strokeStyle = live.buff === 3 ? perksColor[3] : '#fff9cd'
      ink.stroke()
      ink.restore()
      if (cursor) {
        ink.save()
        ink.beginPath()
        ink.arc(cursor.x, cursor.y, 10, 0, Math.PI * 2)
        ink.lineWidth = 4
        ink.strokeStyle = '#132738c9'
        ink.stroke()
        ink.lineWidth = 2
        ink.strokeStyle = live.ammo ? '#ffde68' : '#ff7167'
        ink.stroke()
        ink.restore()
      }
    }
    if (fog > 0.01) {
      const radius = (c.bushSight * h) / span
      ink.save()
      ink.translate(cx, cy)
      ink.scale(1, 0.8)
      const mask = ink.createRadialGradient(
        0,
        0,
        radius * 0.48,
        0,
        0,
        radius * 1.15,
      )
      mask.addColorStop(0, '#062b2400')
      mask.addColorStop(1, '#062b24ef')
      ink.globalAlpha = fog
      ink.fillStyle = mask
      ink.fillRect(-w, -2 * h, 2 * w, 4 * h)
      ink.restore()
    }
    if (impact) {
      const glow = ink.createRadialGradient(
        cx,
        cy,
        0,
        cx,
        cy,
        Math.max(w, h) * 0.61,
      )
      glow.addColorStop(0, '#ff432000')
      glow.addColorStop(1, '#ff3826aa')
      ink.save()
      ink.globalAlpha = impact
      ink.fillStyle = glow
      ink.fillRect(0, 0, w, h)
      ink.restore()
    }
    for (const p of [...m.pilots.filter((q) => q !== live), live]) {
      if (p.wait || p.hidden) continue
      // Use the interpolated world transform and this frame's camera for every HUD element.
      const pos = pilots.get(p.id)!.tank.position.clone().project(camera)
      const x = ((1 + pos.x) * w) / 2,
        y = ((1 - pos.y) * h) / 2
      const mine = p === me,
        teamColor = tint[m.siege ? p.side : mine ? 0 : 1]
      const state = feedback.get(p.id)!
      const max = m.siege ? c.hp : c.survivalHp
      const width = mine ? 49 : 37
      const radius = Math.max(18, (9 * h) / span)
      ink.save()
      ink.translate(x, y)
      if (mine) {
        if (p.healing) {
          ink.beginPath()
          ink.strokeStyle =
            stationAt(m, p)?.kind === 'wind' ? windColor : solarColor
          ink.lineWidth = 4
          ink.arc(
            0,
            0,
            radius + 4,
            -Math.PI / 2,
            Math.PI * ((2 * p.healing) / (c.healSeconds * c.hz) - 0.5),
          )
          ink.stroke()
        }
        const step = 2.1 / c.magazine
        ink.lineCap = 'round'
        for (let j = 0; j < c.magazine; j++) {
          const start = Math.PI / 2 + 1.05 - step * j
          const fill = j < p.ammo ? 1 : j === p.ammo ? p.refill : 0
          for (const [fraction, color, line] of [
            [1, '#112838', 5],
            [fill, '#ffd35b', 3],
          ] as const) {
            if (!fraction) continue
            ink.beginPath()
            ink.arc(0, 0, radius, start, start - (step - 0.13) * fraction, true)
            ink.lineWidth = line
            ink.strokeStyle = color
            ink.stroke()
          }
        }
      }
      ink.translate(0, -Math.max(radius, (12 * h) / span) - 6)
      ink.fillStyle = '#102838'
      ink.fillRect(-width / 2 - 1, -1, width + 2, 6)
      ink.fillStyle = '#fff0c8'
      ink.fillRect(-width / 2, 0, (width * state.trail) / max, 4)
      ink.fillStyle = teamColor
      ink.fillRect(-width / 2, 0, (width * p.hp) / max, 4)
      ink.fillStyle = '#102838'
      for (let j = 1; j < max; j++)
        ink.fillRect(-width / 2 + (width * j) / max, 0, 1, 4)
      for (let j = 0; j < p.solar; j++) {
        ink.fillStyle = '#153865'
        const sx = -width / 2 + (j * width) / c.solarCapacity
        ink.fillRect(sx, 5, width / c.solarCapacity, 4)
        ink.fillStyle = '#87eaff'
        ink.fillRect(sx + 1, 6, width / c.solarCapacity - 2, 2)
      }
      ink.textAlign = 'center'
      ink.font = '700 11px "Barlow Condensed",sans-serif'
      const name = mine
        ? camouflaged
          ? t('rush.concealed')
          : inBush(m, p)
            ? t('rush.spotted')
            : ''
        : p.name
      ink.lineWidth = 3
      ink.strokeStyle = '#102838'
      ink.strokeText(name, 0, -4, 58)
      ink.fillStyle = p.shield ? 'white' : teamColor
      ink.fillText(name, 0, -4, 58)
      const age = (now - state.pickup) / 600
      if (age < 1) {
        ink.globalAlpha = 1 - age
        ink.lineWidth = 3
        ink.strokeStyle = '#102838'
        const pickup = m.siege
          ? t('rush.pack', { n: state.amount })
          : t('rush.plusHp')
        ink.strokeText(pickup, 0, -28 - age * 18)
        ink.fillStyle = '#65ffda'
        ink.fillText(pickup, 0, -28 - age * 18)
      }
      ink.restore()
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i],
        t =
          (now - b.at) / (b.kind === 'ko' ? 820 : b.kind === 'hit' ? 270 : 560)
      if (t >= 1) {
        bursts.splice(i, 1)
        continue
      }
      const pos = new T.Vector3(b.x, 5, b.y).project(camera)
      ink.save()
      ink.translate(((1 + pos.x) * w) / 2, ((1 - pos.y) * h) / 2)
      pulse(ink, b.kind, b.color, t, reduce)
      ink.restore()
    }
    if (!cinematic) radar(m, live)
    return pivot
  }
  return render
}
