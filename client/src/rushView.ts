import { paint, tint } from './rushColors'
import * as T from 'three'
import { group, planet, base, truck } from './models'
import {
  c,
  move,
  perks,
  armed,
  concealed,
  inBush,
  readyCells,
  powered,
  type Race,
  type Pilot,
} from '../../server/src/rush'
import { dist, type Point } from '../../server/src/navigation'

export const relayIcons = ['»', '◆', '✹']
export const relayColors = ['#beff65', '#80eaff', '#ff9cdf']
export const relayEffects = ['+20 % vitesse', '+1 PV', '−25 % recharge']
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
  const bursts: { x: number; y: number; at: number; ko: boolean }[] = []
  const feedback = new Map<
    string,
    {
      hp: number
      armor: number
      load: number
      hit: number
      trail: number
      pickup: number
    }
  >()
  let fog = 0
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const pilots = new Map<
    string,
    { hq: T.Group; tank: T.Group; fans: T.Group[] }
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
  const perksColor = ['#96ff72', '#8abaff', '#ff92ef']
  const pickups = perksColor.map((color) => {
    const g = new T.Group()
    ring(g, 7, Number('0x' + color.slice(1)))
    const jewel = mesh(
      new T.OctahedronGeometry(4),
      Number('0x' + color.slice(1)),
    )
    jewel.position.y = 5
    g.add(jewel)
    return g
  })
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
  const shot = mesh(new T.SphereGeometry(1.65, 8, 6), 0xff5c19)
  const tail = mesh(new T.BoxGeometry(1.3, 1.3, 6), 0xffffb1)
  tail.position.z = -3
  shot.add(tail)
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
          o.children[3 + 2 * k].visible =
            Number(p.energy) >= (c.relayCost * (k + 1)) / 3
        o.children.at(-1)!.visible = Number(p.energy) >= c.relayCost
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
      ink.fillText(n.energy >= c.relayCost ? '✓' : relayIcons[n.kind], x, y + 3)
    })
    m.packs.forEach((n) => dot(n, '#ffb545', 3))
    for (const p of m.pilots) {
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
  return (
    m: Race,
    me: Pilot | undefined,
    aim: number,
    dx: number,
    dy: number,
    aiming: boolean,
  ) => {
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const now = performance.now(),
      dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (m.tick !== tick) {
      tick = m.tick
      sample = now
    }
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
    for (const [id, v] of pilots)
      if (!m.pilots.some((p) => p.id === id)) {
        scene.remove(v.hq, v.tank)
        pilots.delete(id)
      }
    for (const p of m.pilots) {
      const state = feedback.get(p.id) ?? {
        hp: p.hp,
        armor: p.armor,
        load: p.load,
        hit: -1000,
        trail: p.hp,
        pickup: -1000,
      }
      if (
        !p.hidden &&
        (state.hp > p.hp ||
          (state.armor > p.armor && p.armor === state.armor - 1))
      ) {
        state.hit = now
        bursts.push({ x: p.x, y: p.y, at: now, ko: p.hp === 0 })
      }
      if (p.load > state.load) state.pickup = now
      state.hp = p.hp
      state.armor = p.armor
      state.load = p.load
      state.trail = Math.max(p.hp, state.trail - dt * 3)
      feedback.set(p.id, state)
      let v = pilots.get(p.id)
      if (!v) {
        const hq = group(scene, p.home.x, 0, p.home.y),
          tank = group(scene, p.x, 0, p.y)
        const body = group(hq, 0, 0, -10)
        const color = paint[m.siege ? p.side : p === me ? 0 : 1]
        const fans = base(body, 2, 2, true, color)
        body.scale.setScalar(0.53)
        ring(hq, c.range, !m.siege && p === me ? 0xffef79 : color)
        const vehicle = group(tank)
        truck(vehicle, 2, true, color)
        vehicle.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.material = o.material.clone()
            o.material.transparent = true
          }
        })
        if (m.siege) ring(tank, 9, color)
        if (p === me) ring(tank, 8, 0xffffff)
        pilots.set(p.id, (v = { hq, tank, fans }))
      }
      v.fans.forEach((f) => (f.rotation.z = performance.now() / 450))
      v.hq.visible = !m.siege || m.pilots.find((q) => q.side === p.side) === p
      v.hq.position.set(p.home.x, 0, p.home.y)
      const snap = !v.tank.visible || !live
      v.tank.visible = !p.wait && !p.hidden
      const pos =
        live === p && m.phase === 'live' && !p.wait
          ? move(m, p, dx, dy, Math.min(1 / c.hz, (now - sample) / 1000))
          : p
      v.tank.position.lerp(
        new T.Vector3(pos.x, 0, pos.y),
        snap ? 1 : 1 - Math.exp(-dt * (p === me ? 60 : 19)),
      )
      const flash = Math.max(0, 1 - (now - state.hit) / 240)
      const model = v.tank.children[0]
      model.rotation.z = reduce
        ? 0
        : flash * Math.sin((now - state.hit) * 0.05) * 0.19
      model.position.y = reduce ? 0 : flash * 1.3
      model.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.material.emissive.setRGB(flash, flash * 0.23, flash * 0.08)
          o.material.opacity = p === live && concealed(m, p) ? 0.55 : 1
        }
      })
      v.tank.rotation.y = p === me && live ? aim : p.angle
      v.hq.children[0].visible =
        !live || dist(live, { x: p.home.x, y: p.home.y - 10 }) > 7
    }
    pickups.forEach((g, i) =>
      drawPool(
        g,
        m.bonuses.filter((b) => b.kind === i),
        1 + Math.sin(now / 300),
      ),
    )
    pads.forEach((g, i) =>
      drawPool(
        g,
        m.relays.filter((r) => r.kind === i),
        0,
      ),
    )
    drawPool(beacon, m.nodes, 0)
    drawPool(shot, m.shots, 6)
    drawPool(pack, readyCells(m), 1)
    drawPool(dropped, m.packs, 1)
    // Ease toward the direction of travel, independently of the turret.
    if (live) {
      const target = pilots.get(live.id)!.tank.position.clone()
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
      focus.set(0, 0, 0)
    }
    const span = live
      ? Math.max(m.siege ? 156 : 124, ((w < 600 ? 145 : 190) * h) / w)
      : m.scale * Math.max(420, (540 * h) / w)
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
    gl.render(scene, camera)
    if (!live) return
    const center = pilots.get(live.id)!.tank.position.clone().project(camera)
    m.bonuses.forEach((b) => tag(b, 13, perks[b.kind], perksColor[b.kind]))
    for (const r of m.relays) {
      const v = new T.Vector3(r.x, 12, r.y).project(camera)
      const x = ((1 + v.x) * w) / 2,
        y = ((1 - v.y) * h) / 2
      const color = relayColors[r.kind],
        done = r.energy >= c.relayCost
      const width = w < 600 ? 102 : 132
      ink.save()
      ink.translate(x, y)
      ink.fillStyle = '#102737f5'
      ink.fillRect(-width / 2, -27, width, 41)
      ink.fillStyle = color
      ink.textAlign = 'center'
      ink.font = '700 15px "Barlow Condensed",sans-serif'
      ink.fillText(
        relayIcons[r.kind] +
          ' ' +
          perks[r.kind].toUpperCase() +
          ' ' +
          (done ? '✓' : r.energy + '/' + c.relayCost),
        0,
        -11,
      )
      ink.font = '700 13px "Barlow Condensed",sans-serif'
      ink.fillStyle = '#fff3db'
      ink.fillText(relayEffects[r.kind], 0, 5)
      ink.fillStyle = '#496475'
      ink.fillRect(-width / 2, 11, width, 4)
      ink.fillStyle = color
      ink.fillRect(-width / 2, 11, (width * r.energy) / c.relayCost, 4)
      ink.restore()
    }
    m.cores.forEach((b, i) =>
      tag(
        b,
        32,
        (i === live.side ? 'NOTRE QG' : 'QG ENNEMI') +
          ' · ' +
          b.hp +
          ' PV ' +
          (armed(m, 1 - i) ? '' : '🔒'),
        tint[i],
      ),
    )
    m.nodes.forEach((n, i) => {
      const left = (m.readyAt?.[i] ?? 0) - m.tick
      if (left > 0) tag(n, 5, Math.ceil(left / c.hz) + ' s', '#b1c9ce')
    })
    m.packs.forEach((b) => tag(b, 15, '+' + b.amount + ' BAT.', '#ffcd57'))
    const cx = ((1 + center.x) * w) / 2,
      cy = ((1 - center.y) * h) / 2
    if (aiming && !live.wait) {
      ink.save()
      ink.translate(cx, cy)
      ink.scale(1, 0.8)
      ink.rotate(-aim)
      ink.strokeStyle = '#ffffffdf'
      ink.lineWidth = 4
      ink.setLineDash([10, 5])
      ink.beginPath()
      ink.moveTo(0, (12 * h) / span)
      ink.lineTo(0, (c.bulletSpeed * c.bulletLife * h) / span)
      ink.stroke()
      ink.restore()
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
      if (!m.siege)
        tag(
          p.home,
          dist(p.home, live) < 25
            ? -Math.max(26, (span * 72) / h)
            : w < 600
              ? 38
              : 33,
          (p === me ? 'MON QG' : p.name) + ' · ' + Math.floor(p.bank),
          p === me ? '#ffda79' : tint[1],
        )
      if (p.wait || p.hidden) continue
      // Use the interpolated world transform and this frame's camera for every HUD element.
      const pos = pilots.get(p.id)!.tank.position.clone().project(camera)
      const x = ((1 + pos.x) * w) / 2,
        y = ((1 - pos.y) * h) / 2
      const mine = p === me,
        teamColor = tint[m.siege ? p.side : mine ? 0 : 1]
      const state = feedback.get(p.id)!
      const max = c.hp + Number(powered(m, p.side, 1))
      const width = mine ? 92 : 72
      const bar = width - 8
      const left = -bar / 2
      ink.save()
      const labelY = y - Math.max(25, (11 * h) / span) - 19
      // Ease nearby nameplates out of the way of the local vehicle.
      const proximity = mine
        ? 0
        : Math.max(0, 1 - Math.hypot((x - cx) / 102, (labelY - cy) / 104))
      ink.translate(x + proximity * 108, labelY)
      if (!mine) ink.scale(0.82, 0.82)
      ink.fillStyle = '#102838ee'
      ink.fillRect(-width / 2, -22, width, 41)
      ink.textAlign = 'center'
      ink.font = '700 14px "Barlow Condensed",sans-serif'
      ink.fillStyle = p.shield ? '#ffffff' : teamColor
      const name = mine
        ? concealed(m, p)
          ? 'CAMOUFLÉ'
          : inBush(m, p)
            ? 'REPÉRÉ'
            : 'MOI'
        : p.name
      ink.fillText(name, 0, -8, width - 6)
      ink.fillStyle = '#8c5246'
      ink.fillRect(left, -4, bar, 8)
      ink.fillStyle = '#fff0c8'
      ink.fillRect(left, -4, (bar * state.trail) / max, 8)
      ink.fillStyle = teamColor
      ink.fillRect(left, -4, (bar * p.hp) / max, 8)
      for (let j = 1; j < max; j++) {
        ink.fillStyle = '#142333'
        ink.fillRect(left + (bar * j) / max, -4, 1.5, 8)
      }
      for (let j = 0; j < c.magazine; j++) {
        const step = bar / c.magazine
        ink.fillStyle = '#49576a'
        ink.fillRect(left + step * j, 7, step - 2, 7)
        ink.fillStyle = '#ffcb59'
        ink.fillRect(
          left + step * j,
          7,
          (step - 2) * (j < p.ammo ? 1 : j === p.ammo ? p.refill : 0),
          7,
        )
      }
      if (p.load || mine) {
        const bx = width / 2 + 2
        ink.fillStyle = '#102838'
        ink.fillRect(bx, -22, 27, 41)
        ink.fillStyle = p.load ? '#54ffca' : '#839497'
        ink.fillRect(bx + 7, -15, 13, 9)
        ink.fillRect(bx + 20, -13, 2, 5)
        ink.font = '700 20px "Barlow Condensed",sans-serif'
        ink.fillText(String(p.load), bx + 13, 13)
      }
      if (p.armor) {
        ink.fillStyle = '#7ed6ff'
        ink.fillText('◆'.repeat(p.armor), 0, -26)
      }
      const age = (now - state.pickup) / 600
      if (age < 1) {
        ink.globalAlpha = 1 - age
        ink.lineWidth = 3
        ink.strokeStyle = '#102838'
        ink.strokeText('+1 BAT.', 0, -28 - age * 18)
        ink.fillStyle = '#65ffda'
        ink.fillText('+1 BAT.', 0, -28 - age * 18)
      }
      ink.restore()
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i],
        t = (performance.now() - b.at) / (b.ko ? 650 : 260)
      if (t >= 1) {
        bursts.splice(i, 1)
        continue
      }
      const pos = new T.Vector3(b.x, 5, b.y).project(camera)
      ink.save()
      ink.translate(((1 + pos.x) * w) / 2, ((1 - pos.y) * h) / 2)
      ink.globalAlpha = 1 - t
      for (let j = 0; j < 12; j++) {
        ink.rotate(Math.PI / 6)
        ink.fillStyle = ['#fffbe2', '#ff6329', '#ffcb50'][j % 3]
        ink.fillRect(
          (b.ko ? 90 : 38) * t * (1 + (j % 3) * 0.2),
          0,
          14 * (1 - t),
          5,
        )
      }
      ink.restore()
    }
    radar(m, live)
    return { x: ((1 + center.x) * w) / 2, y: ((1 - center.y) * h) / 2 }
  }
}
