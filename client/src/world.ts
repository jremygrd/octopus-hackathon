import * as T from 'three'
import { mapScale, extent, inside, dist } from '../../server/src/navigation'
import { visible } from '../../server/src/vision'
import { titles, roles } from './loadout'
import { motion } from './motion'
import { construction, schedule } from './production'
import { sounds } from './sound'
import { effects } from './effects'
import { buildersFor, intent, radarHit, type Hit } from './commands'
import { radar } from './radar'
import { setCursor, type GameCursor } from './cursors'
import { colors, group, planet, model, steam, mineLampHeight } from './models'
import { portraits } from './portraits'
import { t } from './i18n/index.ts'
import {
  names,
  maxHp,
  mobile,
  stats,
  placement,
  patrolRadius,
  priceOk,
  costTime,
  type Point,
  type Entity,
  type Match,
  type Order,
} from '../../server/src/game'

export function world(
  canvas: HTMLCanvasElement,
  overlay: HTMLElement,
  send: (o: Order) => void,
  changed: () => void,
  notify: (message: string) => void,
) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  gl.shadowMap.autoUpdate = false
  let shadowTime = -Infinity
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1350)
  camera.position.set(0, 400, 600)
  camera.lookAt(0, 0, 0)
  const sun = new T.DirectionalLight(0xffefd7, 2.38)
  sun.position.set(180, 320, 100)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -155 * mapScale,
    right: 155 * mapScale,
    top: 155 * mapScale,
    bottom: -155 * mapScale,
    near: 1,
    far: 900,
  })
  sun.shadow.normalBias = 0.09
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xffd0b1, 1.82))
  const ground = new T.Mesh(
    new T.PlaneGeometry(800, 800),
    new T.ShadowMaterial({ opacity: 0.16 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -12.1
  ground.receiveShadow = true
  scene.add(ground)
  const land = group(scene)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const fx = effects(scene, overlay)
  const playSound = sounds()
  function clear(g: T.Group) {
    g.traverse((o) => {
      if (o instanceof T.Mesh) o.geometry.dispose()
    })
    g.clear()
  }
  let training = false
  let m: Match,
    local = -1,
    playing = false,
    ids: number[] = [],
    mode = '',
    zoom = 1
  const pan = { x: 0, y: 0 }
  let viewportWidth = 0,
    viewportHeight = 0
  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const width = (Math.max(266, (170 * w) / h) * mapScale) / zoom
    camera.left = -width / 2
    camera.right = width / 2
    camera.top = ((width / 2) * h) / w
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    if (w !== viewportWidth || h !== viewportHeight) {
      viewportWidth = w
      viewportHeight = h
      if (playing) measureHud()
      gl.setDrawingBufferSize(
        w,
        h,
        Math.min(
          window.devicePixelRatio,
          2,
          Math.max(1, Math.sqrt(2500000 / (w * h))),
        ),
      )
    }
  }
  function focus(p: Point) {
    pan.x = p.x
    pan.y = p.y
    clampPan()
  }
  function locate(id: number) {
    const building = m.entities.find((e) => e.team === local && e.id === id)
    if (!building) return
    if (zoom < 2) {
      zoom = 3.25
      fit()
    }
    if (training) home()
    else focus(building)
    select([id])
  }
  function home() {
    const base = m.entities.find((e) => e.kind === 'hq' && e.team === local)
    if (!base) return
    zoom = training ? Math.min(4, Math.max(2, viewportHeight / 160)) : 3.05
    fit()
    if (training) return focus({ x: 0, y: 0 })
    focus({ x: base.x * 0.84, y: base.y * 0.84 })
  }
  document.getElementById('home')!.onclick = home
  const chart = radar(
    focus,
    (p, tolerance) => {
      if (mode && mode !== 'advance') return setMode('')
      const hit = radarHit(m, local, p, tolerance)
      issueAt(hit, hit.base ?? p)
    },
    (p, tolerance) => {
      if (mode && mode !== 'advance') return 'default'
      const hit = radarHit(m, local, p, tolerance)
      return orderCursor(intent(current(), hit, mode === 'advance'), hit)
    },
  )
  function orderCursor(
    action: ReturnType<typeof intent>,
    hit: Hit,
  ): GameCursor {
    switch (action?.kind) {
      case 'advance':
      case 'attack':
        return 'attack'
      case 'resume':
        return 'build'
      case 'mine':
        return m.mines[hit.mine] ? 'mine' : 'blocked'
      case 'rally':
      case 'move':
        return action.kind
      default:
        return 'default'
    }
  }
  function issueAt(hit: Hit, p: Point) {
    const action = intent(current(), hit, mode === 'advance')
    if (!action) return
    command(action.kind, '', p, action.target)
    if (training) return
    if (action.kind === 'attack')
      notify(
        t('notify.attack', {
          unit: titles(hit.unit!.team)[hit.unit!.kind],
          company: names[hit.unit!.team],
        }),
      )
    else if (action.kind === 'advance') notify(t('notify.assault'))
  }
  new ResizeObserver(fit).observe(canvas)
  function tag(cls: string) {
    const el = document.createElement('span')
    el.className = cls
    overlay.append(el)
    return el
  }
  const marquee = tag('marquee'),
    ping = tag('ping'),
    flag = tag('flag')
  marquee.hidden = ping.hidden = flag.hidden = true
  const deposits: {
    label: HTMLElement
    light: ReturnType<typeof fx.mineLight>
  }[] = []
  // Repères au bord de l’écran vers les secteurs de départ adverses, publics comme sur la mini-carte.
  const beacons = names.map((name, i) => {
    const b = document.createElement('button')
    b.className = 'beacon c' + i
    b.hidden = true
    b.innerHTML = '<i aria-hidden="true">➤</i><b></b>'
    b.onclick = () => focus(m.board.nodes[i])
    overlay.append(b)
    return b
  })
  // Zone utile entre la barre du haut et le panneau du bas, mesurée hors de la boucle d’animation.
  const safe = {
    top: 0,
    bottom: 0,
    goalLeft: 0,
    goalBottom: 0,
    radarLeft: 0,
    radarTop: 0,
  }
  const goal = document.getElementById('goal')!
  const radarPanel = document.getElementById('radar')!
  const hudObserver = new ResizeObserver(measureHud)
  hudObserver.observe(radarPanel)
  hudObserver.observe(goal)
  hudObserver.observe(document.getElementById('army')!)
  function measureHud() {
    const top = document.getElementById('top')?.getBoundingClientRect()
    const low = document.getElementById('controls')?.getBoundingClientRect()
    const box = canvas.getBoundingClientRect()
    const panel = goal.getBoundingClientRect()
    const map = radarPanel.getBoundingClientRect()
    safe.radarLeft = map.width ? map.left - box.left : Infinity
    safe.radarTop = map.top - box.top
    safe.goalLeft = panel.left - box.left
    safe.goalBottom = panel.bottom - box.top
    safe.top = top?.height ? top.bottom - box.top : 0
    safe.bottom = low?.height ? box.bottom - low.top : 0
  }
  function placeBeacons() {
    const left = 80,
      right = viewportWidth - 80,
      top = safe.top + 26,
      bottom = viewportHeight - safe.bottom - 26
    const c = { x: (left + right) / 2, y: (top + bottom) / 2 }
    beacons.forEach((b, i) => {
      const base = m.board.nodes[i]
      const s = screen(base, 6)
      const show =
        playing &&
        i !== local &&
        m.players[i].alive &&
        right > left &&
        bottom > top &&
        (s.x < left || s.x > right || s.y < top || s.y > bottom)
      b.hidden = !show
      if (!show) return
      const dx = s.x - c.x,
        dy = s.y - c.y
      const reach = Math.min(
        dx ? (dx > 0 ? right - c.x : left - c.x) / dx : Infinity,
        dy ? (dy > 0 ? bottom - c.y : top - c.y) / dy : Infinity,
      )
      const edge = { x: c.x + dx * reach, y: c.y + dy * reach }
      // Garder les repères cliquables hors du panneau de mission.
      if (edge.x + 68 > safe.goalLeft && edge.y < safe.goalBottom + 26) {
        if (edge.y <= top + 1 && safe.goalLeft > viewportWidth / 2 + 68)
          edge.x = safe.goalLeft - 68
        else edge.y = Math.min(bottom, safe.goalBottom + 26)
      }
      if (edge.x + 68 > safe.radarLeft && edge.y + 26 > safe.radarTop)
        edge.x = Math.max(left, safe.radarLeft - 68)
      position(b, edge)
      b.style.setProperty('--angle', Math.atan2(dy, dx) + 'rad')
      b.title = t('map.beaconTip', { company: names[i] })
      const label = names[i] + ' · ' + Math.round(dist(pan, base)) + ' m'
      const text = b.querySelector('b')!
      if (text.textContent !== label) text.textContent = label
    })
  }
  const tooltip = tag('contact')
  tooltip.setAttribute('role', 'tooltip')
  tooltip.hidden = true
  const heading = document.createElement('b'),
    detail = document.createElement('small')
  const instruction = document.createElement('em')
  tooltip.append(heading, detail, instruction)
  let contact = ''
  function showContact(p?: Point, unit?: Entity, mine = -1, hint = '') {
    if (!p || (!unit && mine < 0)) {
      if (!tooltip.hidden) tooltip.hidden = true
      contact = ''
      return
    }
    instruction.hidden = !hint
    if (instruction.textContent !== hint) instruction.textContent = hint
    const key = unit
      ? [unit.id, unit.hp, unit.mode].join()
      : 'mine' + m.mines[mine]
    if (key !== contact) {
      contact = key
      tooltip.hidden = false
      tooltip.className = 'contact'
      if (unit) {
        tooltip.classList.add('c' + unit.team)
        heading.textContent =
          titles(unit.team)[unit.kind] +
          ' · ' +
          names[unit.team] +
          (unit.team === local ? '' : ' · ' + t('map.enemy'))
        detail.textContent =
          (unit.mode === 'site'
            ? t('map.siteInProgress')
            : roles(unit.team)[unit.kind]) +
          ' · ' +
          t('map.hp', { hp: unit.hp, max: maxHp(unit) })
      } else {
        heading.textContent = t('map.mineTitle', {
          amount: m.mines[mine] || t('map.mineDepleted'),
        })
        detail.textContent = t(
          m.mines[mine] ? 'map.mineShared' : 'map.mineFindAnother',
        )
      }
    }
    position(tooltip, {
      x: Math.max(4, Math.min(viewportWidth - 244, p.x + 16)),
      y: p.y > 112 ? p.y - 105 : p.y + 16,
    })
  }
  function ring(parent: T.Object3D, r: number, color: number, fill = false) {
    const obj = new T.Mesh(
      new T.RingGeometry(fill ? 0 : r - 0.55, r, 48),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: fill ? 0.55 : 1,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    obj.position.y = 0.2
    obj.rotation.x = -Math.PI / 2
    parent.add(obj)
    return obj
  }
  const perimeter = new T.Line(
    new T.BufferGeometry().setFromPoints(
      Array.from({ length: 97 }, (_, i) => {
        const angle = (i * Math.PI) / 48
        return new T.Vector3(
          Math.cos(angle) * patrolRadius,
          0.35,
          Math.sin(angle) * patrolRadius,
        )
      }),
    ),
    new T.LineDashedMaterial({
      color: 0x48ffe7,
      dashSize: 2,
      gapSize: 1.5,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  )
  perimeter.computeLineDistances()
  perimeter.visible = false
  scene.add(perimeter)
  const ghost = ring(scene, 1, 0x52ffa4, true)
  ghost.visible = false
  const footprint = tag('footprint')
  footprint.hidden = true
  const blueprint = group(scene)
  const tint = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    depthTest: false,
  })
  let previewKind = ''
  // Dire pourquoi la silhouette est rouge : un clic refusé sans explication passe pour un bug.
  function placeIssue(p: Point) {
    const r = stats[mode].r
    if (!priceOk(m.players[local], mode)) return t('place.noResources')
    if (training && !(p.x < -5 && p.x > -78 && Math.abs(p.y) < 55))
      return t('place.tooFar')
    if (!inside(p, r + 1)) return t('place.offMap')
    if (m.entities.some((e) => mobile(e) && dist(p, e) <= r + 1.6))
      return t('place.unitInWay')
    if (!placement(m, mode, p)) return t('place.tooClose')
    return ''
  }
  function previewBuilding(p: Point) {
    const kind = local + mode
    if (previewKind !== kind) {
      clear(blueprint)
      const shell = group(blueprint)
      model(shell, local, mode)
      shell.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.material = tint
          o.castShadow = false
          o.renderOrder = 5
        }
      })
      previewKind = kind
    }
    const radius = stats[mode].r
    const issue = placeIssue(p)
    const valid = !issue
    ghost.position.set(p.x, 0.3, p.y)
    ghost.scale.setScalar(radius)
    blueprint.position.set(p.x, 0.4, p.y)
    tint.color.setHex(valid ? 0x36ff99 : 0xff392a)
    ghost.material.color.copy(tint.color)
    const width = Math.max(42, scale() * radius * 2.35)
    footprint.style.width = width + 'px'
    footprint.style.height = width * tilt + 'px'
    position(footprint, screen(p))
    footprint.classList.toggle('blocked', !valid)
    footprint.dataset.label =
      issue || t('map.place', { name: titles(local)[mode] })
    return valid
  }
  function make(e: Entity) {
    const root = group(scene, e.x, 0, e.y),
      body = group(root),
      i = e.team
    const parts = model(body, i, e.kind, !playing)
    const size = body.scale.y
    const height = mobile(e) ? 0 : new T.Box3().setFromObject(body).max.y
    // Le panache ne fait pas partie de la zone cliquable du QG.
    const vapor = i === 0 && e.kind === 'hq' ? steam() : undefined
    if (vapor) {
      body.add(vapor.node)
      parts.push(vapor)
    }
    const halo = ring(root, stats[e.kind].r + 1.25, 0x26ffba)
    const label = tag('entity c' + i)
    label.classList.toggle('enemy', playing && i !== local)
    label.dataset.id = String(e.id)
    label.dataset.team = String(i)
    label.dataset.kind = e.kind
    const bar = document.createElement('i')
    const training = document.createElement('span')
    training.className = 'training'
    label.append(bar, training)
    const beam = new T.Mesh(
      new T.CylinderGeometry(0.31, 0.31, 1, 5),
      new T.MeshBasicMaterial({ color: colors[i] }),
    )
    const ore = new T.Mesh(
      new T.OctahedronGeometry(1.05),
      new T.MeshBasicMaterial({ color: 0xffbd36 }),
    )
    ore.visible = false
    root.add(ore)
    const core = new T.Mesh(
      new T.CylinderGeometry(0.13, 0.13, 1, 5),
      new T.MeshBasicMaterial({ color: 0xfff9d1 }),
    )
    beam.material.transparent = true
    beam.material.depthWrite = false
    core.material.transparent = true
    core.material.depthWrite = false
    core.renderOrder = 1
    beam.add(core)
    beam.visible = false
    scene.add(beam)
    return {
      root,
      height,
      vapor,
      motion: motion(e),
      body,
      halo,
      label,
      bar,
      training,
      size,
      parts,
      beam,
      e,
      screen: { x: 0, y: 0 },
      until: 0,
      ore,
      core,
      flash: 0,
      fired: -1,
      nextSpray: 0,
    }
  }
  const actors = new Map<number, ReturnType<typeof make>>()
  function remove(id: number) {
    const a = actors.get(id)!
    clear(a.root)
    a.vapor?.node.material.dispose()
    a.vapor?.node.dispose()
    a.halo.material.dispose()
    a.label.remove()
    scene.remove(a.root, a.beam)
    a.ore.material.dispose()
    a.core.material.dispose()
    a.core.geometry.dispose()
    a.beam.geometry.dispose()
    a.beam.material.dispose()
    actors.delete(id)
  }
  function update(next: Match, team: number, practice = false) {
    training = practice
    const fresh = m?.board !== next.board || m.phase !== next.phase
    m = next
    local = team
    playing = m.phase === 'playing'
    if (fresh) {
      shadowTime = -Infinity
      cursor = down = panStart = undefined
      fx.clear()
      for (const id of actors.keys()) remove(id)
      deposits.splice(0).forEach(({ label }) => label.remove())
      clear(land)
      planet(land, m.board, m.seed)
      if (playing) (land.children[0] as T.Mesh).material = chart.surface
      m.mines.forEach((_, i) => {
        const label = tag('deposit')
        label.dataset.mine = String(i)
        const light = fx.mineLight()
        const p = m.board.nodes[i + 3]
        light.position.set(p.x, mineLampHeight, p.y)
        land.add(light)
        deposits.push({ label, light })
      })
      zoom = 1
      pan.x = pan.y = 0
      measureHud()
      mode = ''
      ids = []
      ghost.visible = false
      marquee.hidden = true
      fit()
      if (playing) home()
    }
    if (playing) chart.refresh(m, local)
    for (const [id, a] of actors) {
      if (m.entities.some((e) => e.id === id)) continue
      if (
        playing &&
        (a.e.team === local || m.entities.some((e) => e.shot === id))
      ) {
        fx.flash(a.e, 5, 0xff9635, mobile(a.e) ? 21 : 40, 390)
        playSound('boom')
        fx.burst(a.e, 4, 0xff6829, 22, 42)
        fx.pulse(a.e, 0xffcb71, mobile(a.e) ? 8 : 17, 510)
      }
      remove(id)
    }
    ids = ids.filter((id) => actors.has(id) || fresh)
    if (
      mode === 'advance'
        ? !ids.length
        : mode &&
          !m.entities.some((e) => e.team === local && e.kind === 'worker')
    )
      mode = ''
    deposits.forEach(({ label, light }, i) => {
      label.hidden =
        !playing || !visible(m.entities, local, m.board.nodes[i + 3])
      light.visible =
        !label.hidden &&
        m.mines[i] > 0 &&
        m.entities.some(
          (e) => e.mode === 'mine' && e.target === i && e.work > 0,
        )
      label.textContent = m.mines[i]
        ? t('map.mineMarker', { amount: m.mines[i] })
        : t('map.mineDepleted')
    })
    let delivered = 0
    const now = performance.now()
    for (const e of m.entities) {
      if (
        playing &&
        !fresh &&
        e.team === local &&
        mobile(e) &&
        !actors.has(e.id)
      ) {
        fx.pulse(e, 0x68ffd2, 5, 510)
        fx.caption(e, 6, t('map.unitReady'), 'ready')
      }
      const a = actors.get(e.id) ?? make(e)
      actors.set(e.id, a)
      const last = a.e
      if (playing && last.hp > e.hp) {
        a.flash = now + 145
        fx.flash(e, mobile(e) ? 2.7 : 6, 0xff8745, mobile(e) ? 12 : 22, 260)
        fx.burst(e, mobile(e) ? 2.7 : 6, 0xff5523, 12, 15)
        fx.pulse(e, 0xff8244, stats[e.kind].r + 2)
        fx.caption(
          e,
          mobile(e) ? 5 : 14,
          '−' + (last.hp - e.hp),
          e.queue.length ? 'damage raised' : 'damage',
        )
      }
      if (e.team === local && e.kind === 'worker' && playing) {
        if (last.cargo && !e.cargo) delivered += last.cargo
        if (e.mode === 'mine' && e.work !== last.work && (e.work || e.cargo)) {
          const mine = m.board.nodes[3 + e.target]
          const contact = {
            x: mine.x * 0.6 + e.x * 0.4,
            y: mine.y * 0.6 + e.y * 0.4,
          }
          fx.flash(contact, 5, 0xffdc5c, 10, 300)
          fx.burst(contact, 5, 0xffda4a, 9, 7)
          if (e.work) playSound('drill')
          if (e.cargo) fx.pulse(mine, 0xffe98a, 7)
        }
      }
      if (
        playing &&
        e.team === local &&
        last.mode === 'site' &&
        e.mode !== 'site'
      ) {
        fx.pulse(e, 0x68ffd2, stats[e.kind].r + 6, 560)
        fx.burst(e, 5, colors[local], 12, 18)
        fx.caption(e, 14, t('map.siteDone'), 'ready')
        playSound('ore')
      }
      const production = schedule(e)
      const site = e.mode === 'site' && e.team === local
      a.training.hidden = !production && !site
      if (site) {
        const job = construction(e, m.entities)
        a.training.textContent = job.label
        a.training.style.setProperty('--done', 100 * job.progress + '%')
      } else if (production) {
        a.training.textContent = production.blocked
          ? t('map.blocked')
          : t('order.seconds', { n: production.jobs[0].seconds! })
        a.training.style.setProperty('--done', 100 * production.progress + '%')
      }
      if (
        mobile(e) &&
        (e.x !== last.x ||
          e.y !== last.y ||
          (last.path.length && !e.path.length))
      ) {
        a.motion.receive(last, e, a.root.position, now)
      }
      a.e = e
      a.label.hidden = !playing
      a.label.dataset.mode = e.mode
      a.label.dataset.hp = String(e.hp)
      a.label.classList.toggle(
        'underFire',
        e.team !== local &&
          m.entities.some((u) => u.team === local && u.shot === e.id),
      )
      a.bar.className = e.mode === 'site' ? 'construction' : ''
      const fraction =
        e.mode === 'site' ? e.work / costTime(e.kind) : e.hp / maxHp(e)
      a.bar.style.setProperty('--health', 100 * fraction + '%')
      a.body.scale.y = a.size * (e.mode === 'site' ? 0.2 + 0.8 * fraction : 1)
      const hit = m.entities.find((u) => u.id === e.shot)
      if (hit && a.fired !== m.step) {
        a.fired = m.step
        const start = new T.Vector3(e.x, e.kind === 'tower' ? 8 : 3, e.y),
          end = new T.Vector3(hit.x, mobile(hit) ? 2 : 4, hit.y)
        const delta = end.clone().sub(start)
        a.beam.position.lerpVectors(start, end, 0.5)
        a.beam.scale.y = delta.length()
        a.beam.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          delta.normalize(),
        )
        a.beam.material.color.setHex(colors[e.team])
        a.until = now + 190
        playSound('shot')
        fx.flash(e, start.y, colors[e.team], 11, 180)
        fx.burst(e, start.y, colors[e.team], 7, 7)
        if (mobile(e) || e.kind === 'tower')
          a.body.rotation.y = Math.atan2(delta.x, delta.z)
      }
    }
    if (delivered) {
      const h = m.entities.find((e) => e.kind === 'hq' && e.team === local)
      if (h) {
        playSound('ore')
        fx.caption(
          h,
          15,
          '+' + delivered + ' ◆',
          h.queue.length ? 'delivery raised' : 'delivery',
        )
        fx.pulse(h, 0xffdb66, 14, 500)
      }
    }
    return delivered
  }
  function current() {
    return m.entities.filter((u) => ids.includes(u.id))
  }
  function select(list: number[]) {
    ids = [...new Set(list)]
    mode = ''
    changed()
  }
  function command(
    kind: string,
    value = '',
    p: Point = { x: 0, y: 0 },
    target = 0,
    list = ids,
  ) {
    if (list.length) send({ kind, value, x: p.x, y: p.y, target, ids: list })
    if (kind !== 'build' || training) mode = ''
    changed()
  }
  function setMode(s: string) {
    mode = mode === s ? '' : s
    changed()
  }
  const scale = () => viewportWidth / (camera.right - camera.left)
  const tilt = 2 / Math.sqrt(13)
  const screen = (p: Point, height = 0) => ({
    x: viewportWidth / 2 + (p.x - pan.x) * scale(),
    y:
      viewportHeight / 2 +
      ((p.y - pan.y) * tilt - (height * 3) / Math.sqrt(13)) * scale(),
  })
  const groundAt = (p: Point) => ({
    x: (p.x - viewportWidth / 2) / scale() + pan.x,
    y: (p.y - viewportHeight / 2) / scale() / tilt + pan.y,
  })
  function position(el: HTMLElement, p: Point) {
    el.style.left = p.x + 'px'
    el.style.top = p.y + 'px'
  }
  function mineLabel(i: number) {
    const p = screen(m.board.nodes[i + 3], mineLampHeight + 1.8)
    p.y -= 12
    return p
  }
  function hitTest(p: Point) {
    let best = Infinity,
      unit: Entity | undefined,
      mine = -1
    for (const { e, screen: s, height, body, size } of actors.values()) {
      const r =
        e.kind === 'worker'
          ? Math.max(17, scale() * 4.1)
          : Math.max(10, scale() * (stats[e.kind].r + 0.8))
      // Inclure les superstructures hautes, notamment les pales des éoliennes.
      const rise =
        Math.max(
          0,
          (height * body.scale.y) / size - (e.kind === 'hq' ? 6 : 4),
        ) *
        0.83 *
        scale()
      const d = Math.hypot(
        s.x - p.x,
        s.y - p.y - Math.max(0, Math.min(s.y - p.y, rise - r * 0.6)),
      )
      const score = e.kind === 'worker' ? d * 0.65 : d
      if (d < r && score < best) {
        unit = e
        best = score
      }
    }
    for (let i = 0; i < m.mines.length; i++) {
      if (deposits[i].label.hidden) continue
      const s = screen(m.board.nodes[i + 3], 4),
        dx = Math.abs(s.x - p.x),
        dy = Math.max(
          0,
          p.y - s.y,
          screen(m.board.nodes[i + 3], mineLampHeight).y - p.y,
        )
      const d = Math.hypot(dx, dy)
      if (dx < 42 && Math.abs(mineLabel(i).y - p.y) < 10 && (!unit || best > 8))
        return { mine: i, unit: undefined }
      if (
        d < Math.max(10, scale() * 5.5) &&
        d < best &&
        !(unit?.kind === 'worker' && best < 8)
      ) {
        mine = i
        best = d
        unit = undefined
      }
    }
    return { unit, mine }
  }
  let cursor: Point | undefined,
    down: Point | undefined,
    dragging = false,
    panStart: Point | undefined
  // Tactile : un doigt déplace la caméra, deux doigts zooment, un appui long
  // puis un glissé trace un cadre de sélection.
  const touches = new Map<number, Point>()
  let pinch: { span: number; zoom: number; anchor: Point } | undefined,
    gesture = false,
    lasso = false,
    holdTimer = 0
  function touchCenter() {
    const [a, b] = [...touches.values()]
    return {
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }
  function zoomAround(p: Point, anchor: Point, level: number) {
    zoom = T.MathUtils.clamp(level, 1, 6)
    fit()
    const after = groundAt(p)
    pan.x += anchor.x - after.x
    pan.y += anchor.y - after.y
    clampPan()
  }
  function point(evt: MouseEvent) {
    const r = canvas.getBoundingClientRect()
    return { x: evt.clientX - r.left, y: evt.clientY - r.top }
  }
  canvas.ondblclick = (e) => {
    if (!playing || mode || e.shiftKey) return
    const { unit } = hitTest(point(e))
    if (unit?.team === local && mobile(unit))
      select(
        m.entities
          .filter((u) => u.team === local && u.kind === unit.kind)
          .map((u) => u.id),
      )
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (!playing) return
    canvas.setPointerCapture(e.pointerId)
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, point(e))
      clearTimeout(holdTimer)
      if (touches.size > 1) {
        // Le deuxième doigt annule le geste en cours et passe au zoom.
        gesture = true
        down = panStart = cursor = undefined
        dragging = lasso = false
        marquee.hidden = true
        const { mid, span } = touchCenter()
        pinch = { span, zoom, anchor: groundAt(mid) }
        return
      }
      gesture = lasso = false
      holdTimer = window.setTimeout(() => {
        if (!down || panStart || mode) return
        lasso = true
        navigator.vibrate?.(12)
      }, 420)
    }
    down = cursor = point(e)
    dragging = false
    if (e.button === 1) panStart = { ...pan }
  }
  canvas.onpointermove = (e) => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
      touches.set(e.pointerId, point(e))
      if (pinch && touches.size > 1) {
        const { mid, span } = touchCenter()
        zoomAround(mid, pinch.anchor, (pinch.zoom * span) / pinch.span)
        return
      }
      if (gesture) return
    }
    cursor = point(e)
    if (!down) return
    const dx = cursor.x - down.x,
      dy = cursor.y - down.y
    if (
      e.pointerType === 'touch' &&
      !lasso &&
      !panStart &&
      // En placement, le doigt guide l'aperçu du bâtiment au lieu de la caméra.
      !(mode && mode !== 'advance') &&
      Math.hypot(dx, dy) > 10
    ) {
      clearTimeout(holdTimer)
      panStart = { ...pan }
    }
    if (e.buttons === 2 && !panStart && Math.hypot(dx, dy) > 6)
      panStart = { ...pan }
    if (panStart) {
      pan.x = panStart.x - dx / scale()
      pan.y = panStart.y - dy / scale() / tilt
      clampPan()
      return
    }
    if (
      e.buttons === 1 &&
      !mode &&
      (e.pointerType !== 'touch' || lasso) &&
      Math.hypot(dx, dy) > 5
    ) {
      dragging = true
      marquee.hidden = false
      position(marquee, {
        x: (cursor.x + down.x) / 2,
        y: (cursor.y + down.y) / 2,
      })
      marquee.style.width = Math.abs(dx) + 'px'
      marquee.style.height = Math.abs(dy) + 'px'
    }
  }
  function releaseTouch(e: PointerEvent) {
    if (e.pointerType !== 'touch') return false
    touches.delete(e.pointerId)
    clearTimeout(holdTimer)
    if (touches.size < 2) pinch = undefined
    // Après un pincement, on ignore le doigt restant jusqu'au relâchement complet.
    if (gesture) {
      if (!touches.size) gesture = false
      down = panStart = cursor = undefined
      return true
    }
    return false
  }
  canvas.onpointercancel = (e) => {
    releaseTouch(e)
    down = panStart = undefined
    lasso = false
    marquee.hidden = true
  }
  canvas.onpointerleave = () => {
    cursor = undefined
  }
  canvas.onpointerup = (e) => {
    if (releaseTouch(e)) return
    if (e.pointerType === 'touch') {
      lasso = false
      // Pas de survol au doigt : on efface le curseur pour masquer l'infobulle.
      requestAnimationFrame(() => {
        if (!down) cursor = undefined
      })
    }
    const start = down,
      panning = !!panStart
    down = panStart = undefined
    marquee.hidden = true
    if (!start || !playing || panning || e.button === 1) return
    const p = point(e),
      world = groundAt(p)
    const { unit, mine } = hitTest(p)
    const own = unit?.team === local
    if (dragging) {
      const list = [...actors.values()]
        .filter(
          (a) =>
            a.e.team === local &&
            mobile(a.e) &&
            (a.screen.x - start.x) * (a.screen.x - p.x) <= 0 &&
            (a.screen.y - start.y) * (a.screen.y - p.y) <= 0,
        )
        .map((a) => a.e.id)
      select(
        e.shiftKey
          ? current()
              .filter(mobile)
              .map((e) => e.id)
              .concat(list)
          : list,
      )
      return
    }
    if (e.button === 2 && mode && mode !== 'advance') {
      setMode('')
      return
    }
    const group = current(),
      first = group[0]
    if (mode && mode !== 'advance') {
      const issue = placeIssue(world)
      if (issue) return notify(issue)
      const builders = buildersFor(m, local, group, world)
      if (!builders.length) return notify(t('goal.recruit'))
      command(
        'build',
        mode,
        world,
        0,
        builders.map((u) => u.id),
      )
      return
    }
    if (
      !mode &&
      e.button === 0 &&
      (e.pointerType !== 'touch' || own || !first)
    ) {
      if (own && unit) {
        if (e.shiftKey && mobile(unit))
          select(
            ids.includes(unit.id)
              ? ids.filter((id) => id !== unit.id)
              : group
                  .filter(mobile)
                  .map((e) => e.id)
                  .concat(unit.id),
          )
        else select([unit.id])
      } else select([])
      return
    }
    if (!first) return
    ping.hidden = false
    position(ping, p)
    ping.classList.toggle('hostile', (!!unit && !own) || !!mode)
    ping.getAnimations().forEach((a) => a.cancel())
    ping.animate(
      [
        { opacity: 1, scale: '1.8' },
        { opacity: 0, scale: '.55' },
      ],
      { duration: 540, fill: 'forwards' },
    )
    issueAt({ unit, mine }, world)
  }
  function clampPan() {
    const limit = extent * (1 - 1 / zoom)
    pan.x = T.MathUtils.clamp(pan.x, -limit, limit)
    pan.y = T.MathUtils.clamp(pan.y, -limit, limit)
  }
  const keys = new Set<string>()
  window.addEventListener('keydown', (e) => {
    if (
      !playing ||
      document.querySelector('dialog[open]') ||
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
    )
      return
    e.preventDefault()
    keys.add(e.key)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.key))
  // Défilement aux bords de l'écran : plus la souris s'en approche, plus la caméra va vite.
  const edge = 28
  let mouse: Point | undefined
  window.addEventListener('pointermove', (e) => {
    mouse =
      e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : undefined
  })
  window.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget) mouse = undefined
  })
  window.addEventListener('blur', () => {
    keys.clear()
    mouse = undefined
  })
  function edgePush(p: number, size: number) {
    if (p < edge) return -(1 - p / edge)
    if (p > size - 1 - edge) return 1 - (size - 1 - p) / edge
    return 0
  }
  let prev = 0
  canvas.onwheel = (e) => {
    if (!playing) return
    e.preventDefault()
    const p = point(e)
    zoomAround(p, groundAt(p), zoom * Math.exp(-e.deltaY * 0.0015))
  }
  function frame(now: number) {
    requestAnimationFrame(frame)
    if (!m) return
    const delta = Math.min(60, now - prev) * 0.16
    prev = now
    const edgeMouse =
      playing &&
      !training &&
      !down &&
      mouse &&
      !document.querySelector('dialog[open]')
        ? mouse
        : undefined
    const ex = edgeMouse ? edgePush(edgeMouse.x, innerWidth) : 0,
      ey = edgeMouse ? edgePush(edgeMouse.y, innerHeight) : 0
    if (playing && (keys.size || ex || ey)) {
      pan.x +=
        delta *
        (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')) + ex)
      pan.y +=
        delta *
        (Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')) + ey)
      clampPan()
    }
    if (playing) chart.draw(pan, camera.right * 2, (2 * camera.top) / tilt)
    camera.position.set(pan.x, 400, 600 + pan.y)
    const hit = playing && cursor && !down ? hitTest(cursor) : undefined
    const hovering = hit?.unit
    ghost.visible = playing && !!cursor && !!mode && mode !== 'advance'
    blueprint.visible = ghost.visible
    footprint.hidden = !ghost.visible
    const valid = ghost.visible && previewBuilding(groundAt(cursor!))
    let pointer: GameCursor = 'default'
    let hint = ''
    if (panStart) pointer = 'pan'
    else if (down && dragging) pointer = 'drag'
    else if (ghost.visible) pointer = valid ? 'build' : 'blocked'
    else if (mode === 'advance') pointer = 'attack'
    else if (hit) {
      const action = ids.length ? intent(current(), hit, false) : undefined
      // Le clic gauche sélectionne un allié. Un ouvrier peut aussi aider son chantier.
      if (hovering?.team === local && action?.kind !== 'resume') {
        pointer = 'select'
        hint = t('map.select')
      } else {
        pointer = orderCursor(action, hit)
        if (
          (pointer === 'move' || pointer === 'rally') &&
          !inside(groundAt(cursor!), 0)
        )
          pointer = 'blocked'
        if (action && pointer !== 'blocked' && (hovering || hit.mine >= 0))
          hint = t('map.rightClick', { action: action.label })
      }
    }
    showContact(!mode && hit ? cursor : undefined, hovering, hit?.mine, hint)
    if (!down || panStart || dragging) setCursor(canvas, pointer)
    overlay.classList.toggle('distant', scale() < 3)
    flag.hidden = true
    perimeter.visible = false
    for (const a of actors.values()) {
      const { e, root, body, bar, label } = a,
        selected = ids.includes(e.id)
      const v = root.position
      if (e.team === local && e.kind === 'hq')
        perimeter.position.set(e.x, 0, e.y)
      if (playing && selected && e.mode === 'patrol') perimeter.visible = true
      if (mobile(e)) {
        const p = a.motion.sample(e, e.path[0], now)
        const dx = p.x - v.x,
          dz = p.y - v.z
        if (dx * dx + dz * dz > 0.00001) body.rotation.y = Math.atan2(dx, dz)
        v.x = p.x
        v.z = p.y
      }
      if (e.kind === 'worker')
        body.position.y = 2.4 + Math.sin(now * 0.004 + e.id) * 0.34
      if (e.mode !== 'site' && !reduced.matches)
        for (const part of a.parts) part.animate(now / 4000 + e.id * 0.17)
      a.halo.visible = playing && (selected || hovering === e)
      a.halo.material.color.setHex(
        e.team !== local ? 0xff492b : selected ? 0x00e69c : 0xffffff,
      )
      const site =
        playing && e.mode === 'build' && e.work > 0
          ? actors.get(e.target)?.e
          : undefined
      if (site?.mode === 'site') {
        body.rotation.y = Math.atan2(site.x - v.x, site.y - v.z)
        if (now >= a.nextSpray) {
          fx.spray(
            { x: v.x, y: v.z },
            body.position.y,
            site,
            stats[site.kind].r,
            site.work / costTime(site.kind),
          )
          a.nextSpray = now + 85 + Math.random() * 45
        }
      }
      const mining = playing && e.mode === 'mine' && e.work > 0
      a.ore.visible = playing && !!e.cargo
      if (a.ore.visible) {
        a.ore.position.y = 5 + Math.cos(now * 0.006) * 0.35
        a.ore.rotation.y = now * 0.005
      }
      if (mining) {
        const mine = m.board.nodes[3 + e.target]
        const start = new T.Vector3(v.x, body.position.y, v.z)
        const end = new T.Vector3(
          mine.x * 0.6 + e.x * 0.4 + 0.45 * Math.sin(now * 0.018 + e.id),
          5 + Math.cos(now * 0.014),
          mine.y * 0.6 + e.y * 0.4,
        )
        const delta = end.clone().sub(start)
        a.beam.position.lerpVectors(start, end, 0.5)
        a.beam.scale.y = delta.length()
        a.beam.quaternion.setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          delta.normalize(),
        )
        a.beam.material.color.setHex(0xff9b18)
        body.rotation.y = Math.atan2(delta.x, delta.z)
      }
      a.beam.visible = mining || now < a.until
      a.beam.scale.x = a.beam.scale.z = mining
        ? 1 + 0.22 * Math.sin(now * 0.036)
        : 0.55 + 1.25 * Math.max(0, (a.until - now) / 190)
      if (mobile(e)) {
        const kick = Math.max(0, (a.until - now) / 190)
        const shake = Math.max(0, (a.flash - now) / 145)
        body.position.x =
          -Math.sin(body.rotation.y) * kick +
          Math.sin(now * 0.11) * shake * 0.55
        body.position.z = -Math.cos(body.rotation.y) * kick
      }
      if (!playing) continue
      const h = mobile(e) ? 2.4 : e.kind === 'hq' ? 6 : 4
      a.screen = screen({ x: v.x, y: v.z }, h)
      position(label, a.screen)
      if (training)
        label.style.setProperty(
          '--highlight',
          Math.max(44, scale() * stats[e.kind].r * 2.6) + 'px',
        )
      label.classList.toggle('chosen', selected)
      bar.style.bottom = Math.round((h + 1) * scale() + 4) + 'px'
      if (!a.training.hidden)
        a.training.style.bottom = Math.round((h + 1) * scale() + 16) + 'px'
      bar.hidden =
        mobile(e) &&
        (!selected || !!site) &&
        hovering !== e &&
        e.hp === maxHp(e)
      if (
        selected &&
        !mobile(e) &&
        (e.kind === 'hq' || e.kind === 'factory') &&
        Math.hypot(e.x - e.dest.x, e.y - e.dest.y) > stats[e.kind].r
      ) {
        flag.hidden = false
        position(flag, screen(e.dest))
      }
    }
    if (playing)
      deposits.forEach(({ label }, i) => position(label, mineLabel(i)))
    placeBeacons()
    fx.animate(now, screen)
    // Les ombres des véhicules n’ont pas besoin d’une passe complète à chaque image.
    if (now - shadowTime >= 1000 / 15) {
      shadowTime = now
      gl.shadowMap.needsUpdate = true
    }
    gl.render(scene, camera)
  }
  requestAnimationFrame(frame)
  return {
    portrait: portraits(gl),
    update,
    locate,
    home,
    current,
    select,
    setMode,
    command,
    get mode() {
      return mode
    },
  }
}
