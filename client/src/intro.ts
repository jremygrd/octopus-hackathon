// Cinématique d'ouverture. Calque autonome avec son propre rendu, détruit à la fin :
// il ne lit aucun état de partie et le jeu continue de charger dessous.
import * as T from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { equipment } from '../../server/src/equipment'
import { names, products } from '../../server/src/game'
import { IntroAudio } from './intro-audio'
import { colors, model } from './models'
import './intro.css'

const lines = [
  'An 2187. La Terre est à plat.',
  'Secteur 101. Du sable, du métal, de l’énergie.',
  'Trois compagnies. Une seule concession.',
]

// Déroulé en secondes : planète en orbite, un plan par QG, surcharge, titre.
const SPACE = 6,
  SHOT = 2.2,
  IGNITE = 0.9, // dans un plan de compagnie : le QG est sorti du sable et s'allume
  WIDE = SPACE + SHOT * names.length,
  TITLE = WIDE + 3.4,
  END = TITLE + 3.8
const RING = 46, // distance des QG au centre
  HQ_TOP = 18,
  PYLON_TOP = 30,
  SEGMENTS = 28,
  SEEN = 'surge-intro-seen'

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const smooth = (v: number) => v * v * (3 - 2 * v)
// Monte à `amp` (quadratique) pendant `rise` avant `at`, puis retombe en `fall`.
const bump = (t: number, at: number, rise: number, fall: number, amp = 1) =>
  amp * (t < at ? span(t, at - rise, at) ** 2 : 1 - span(t, at, at + fall))
const spots = names.map((_, i) => {
  const a = Math.PI / 2 + (i * Math.PI * 2) / names.length
  return new T.Vector3(Math.cos(a) * RING, 0, Math.sin(a) * RING)
})
// Dunes, aplanies sous les QG et le pylône.
function ground(x: number, z: number) {
  const near = Math.min(
    Math.hypot(x, z),
    ...spots.map((p) => Math.hypot(x - p.x, z - p.z)),
  )
  return (
    (Math.sin(x * 0.07 + Math.sin(z * 0.04) * 2) * 2.2 +
      Math.sin(z * 0.1 + x * 0.03) * 1.5) *
    smooth(span(near, 16, 34))
  )
}

function el<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  cls: string,
  text = '',
) {
  const node = document.createElement(tag)
  node.className = cls
  node.textContent = text
  parent.append(node)
  return node
}

function orbit() {
  const g = new T.Group()
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = '#b8743c'
  c.fillRect(0, 0, 512, 256)
  for (let i = 0; i < 300; i++) {
    c.fillStyle = `hsl(${14 + Math.random() * 22} ${40 + Math.random() * 30}% ${22 + Math.random() * 42}% / 0.25)`
    c.beginPath()
    c.ellipse(
      Math.random() * 512,
      Math.random() * 256,
      10 + Math.random() * 70,
      2 + Math.random() * 11,
      0,
      0,
      Math.PI * 2,
    )
    c.fill()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const planet = new T.Mesh(
    new T.SphereGeometry(10, 64, 48),
    new T.MeshStandardMaterial({ map, roughness: 1 }),
  )
  // Atmosphère : un dégradé radial au centre de la planète, dont seul le bord dépasse.
  const glow = document.createElement('canvas')
  glow.width = glow.height = 128
  const h = glow.getContext('2d')!
  const fade = h.createRadialGradient(64, 64, 36, 64, 64, 64)
  fade.addColorStop(0, '#ff8a4a')
  fade.addColorStop(1, 'transparent')
  h.fillStyle = fade
  h.fillRect(0, 0, 128, 128)
  const halo = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(glow),
      blending: T.AdditiveBlending,
      opacity: 0.55,
    }),
  )
  halo.scale.setScalar(31)
  const sun = new T.DirectionalLight(0xfff0dd, 3.2)
  sun.position.set(-10, 2, -2)
  g.add(planet, halo, sun, new T.AmbientLight(0x331a33, 0.6))
  return { g, planet }
}

function stars() {
  const at: number[] = []
  for (let i = 0; i < 1800; i++)
    at.push(...new T.Vector3().randomDirection().multiplyScalar(900).toArray())
  return new T.Points(
    new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute(at, 3),
    ),
    new T.PointsMaterial({ size: 1.6, sizeAttenuation: false, fog: false }),
  )
}

// Le vrai QG de la compagnie, avec son anneau au sol, son faisceau et ses éclairs.
function site(i: number) {
  const color = new T.Color(colors[i]),
    p = spots[i],
    g = new T.Group(),
    hq = new T.Group()
  g.position.copy(p)
  g.rotation.y = Math.atan2(p.x, p.z) // façade vers l'extérieur, face à la caméra
  g.add(hq)
  const fans = model(hq, i, 'hq', true)
  const glow = new T.MeshBasicMaterial({ color: 0 })
  const ring = new T.Mesh(
    new T.TorusGeometry(15, 0.3, 8, 48).rotateX(Math.PI / 2),
    glow,
  )
  ring.position.y = 0.3
  const beam = new T.Mesh(
    new T.CylinderGeometry(1.3, 1.3, 700, 12, 1, true),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      fog: false,
    }),
  )
  beam.position.y = 350
  const light = new T.PointLight(color, 0, 0, 2)
  light.position.set(0, 26, 14)
  g.add(ring, beam, light)
  const bolt = new T.LineBasicMaterial({
    color: color.clone().multiplyScalar(6),
    blending: T.AdditiveBlending,
    fog: false,
  })
  const arcs = [0, 1, 2, 3].map(() => {
    const line = new T.Line(
      new T.BufferGeometry().setAttribute(
        'position',
        new T.Float32BufferAttribute(new Float32Array((SEGMENTS + 1) * 3), 3),
      ),
      bolt,
    )
    line.frustumCulled = false
    line.visible = false
    return line
  })
  return { g, hq, fans, color, glow, beam, light, arcs, p }
}

function desert(sites: ReturnType<typeof site>[]) {
  const g = new T.Group()
  const sand = new T.PlaneGeometry(2400, 2400, 240, 240).rotateX(-Math.PI / 2)
  const at = sand.attributes.position
  for (let i = 0; i < at.count; i++) at.setY(i, ground(at.getX(i), at.getZ(i)))
  sand.computeVertexNormals()
  const moon = new T.DirectionalLight(0x8fa0ff, 0.8)
  moon.position.set(-30, 40, -20)
  const steel = new T.MeshStandardMaterial({
    color: 0x1c1c22,
    roughness: 0.5,
    metalness: 0.7,
    flatShading: true,
  })
  const pylon = new T.Mesh(
    new T.CylinderGeometry(0.4, 2.4, PYLON_TOP + 3, 4),
    steel,
  )
  pylon.position.y = (PYLON_TOP - 3) / 2
  const orb = new T.Mesh(
    new T.SphereGeometry(1.2, 24, 16),
    new T.MeshBasicMaterial({ color: 0, fog: false }),
  )
  orb.position.y = PYLON_TOP
  g.add(
    new T.Mesh(
      sand,
      new T.MeshStandardMaterial({
        color: 0xc08a58,
        roughness: 1,
        flatShading: true,
      }),
    ),
    moon,
    new T.HemisphereLight(0x5a4a8a, 0x2a1408, 0.6),
    pylon,
    orb,
  )
  for (const s of sites) g.add(s.g, ...s.arcs)
  return { g, orb }
}

export const introOn = () => !!document.querySelector('.intro')

/**
 * Joue l'intro une fois par onglet. `?intro` la rejoue, Échap la passe.
 * `replay` : relance demandée par un clic, qui démarre aussitôt avec le son.
 */
export function playIntro(replay = false) {
  if (introOn()) return
  const forced = replay || new URLSearchParams(location.search).has('intro')
  // Ni sous automate (tests Playwright), ni si l'utilisateur limite les animations.
  if (
    !forced &&
    (navigator.webdriver ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      sessionStorage.getItem(SEEN))
  )
    return

  const root = el(document.body, 'div', 'intro')
  colors.forEach((c, i) =>
    root.style.setProperty('--c' + i, '#' + c.toString(16).padStart(6, '0')),
  )
  const canvas = el(root, 'canvas', '')
  const flashEl = el(root, 'div', 'flash')
  const caption = el(root, 'p', 'caption')
  const card = el(root, 'div', 'card')
  const cardName = el(card, 'h2', '')
  const cardRole = el(card, 'p', '')
  const title = el(root, 'div', 'title')
  el(title, 'h1', '', 'Surge')
  el(title, 'p', '', 'La guerre des concessions')
  const gate = el(root, 'button', 'gate', 'Mettre sous tension')
  el(root, 'p', 'hint', 'Son recommandé · Échap pour passer')
  const skip = el(root, 'button', 'skip', 'Passer')

  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 3000)
  const space = orbit()
  const sites = names.map((_, i) => site(i))
  const surface = desert(sites)
  surface.g.visible = false
  scene.add(stars(), space.g, surface.g)
  const composer = new EffectComposer(renderer)
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.9, 0.7, 0.75)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight, false)
    composer.setSize(innerWidth, innerHeight)
  }
  resize()
  addEventListener('resize', resize)

  // Déclencheurs uniques (textes et changements de plan), triés par date.
  type Cue = [number, () => void]
  const cues: Cue[] = [
    ...lines.flatMap((line, i): Cue[] => [
      [
        0.4 + i * 1.9,
        () => {
          caption.textContent = line
          caption.classList.add('on')
        },
      ],
      [1.95 + i * 1.9, () => caption.classList.remove('on')],
    ]),
    [
      SPACE,
      () => {
        space.g.visible = false
        surface.g.visible = true
        scene.background = new T.Color(0x140a1c)
        scene.fog = new T.FogExp2(0x140a1c, 0.0035)
      },
    ],
    ...names.flatMap((name, i): Cue[] => [
      [
        SPACE + i * SHOT + IGNITE,
        () => {
          cardName.textContent = name
          cardRole.textContent = products[i] + ' · ' + equipment[i].role
          card.style.setProperty('--c', 'var(--c' + i + ')')
          card.classList.add('on')
        },
      ],
      [SPACE + (i + 1) * SHOT - 0.12, () => card.classList.remove('on')],
    ]),
    [
      TITLE,
      () => {
        // Le dernier plan reste en fond, assombri, sous le titre (pas de noir sec).
        canvas.classList.add('dim')
        title.classList.add('on')
      },
    ],
    [END, finish],
  ]
  cues.sort((a, b) => a[0] - b[0])
  let next = 0

  const target = new T.Vector3()
  function animate(t: number, wall: number) {
    let shake = 0,
      flash = bump(t, SPACE, 0.4, 0.5) + bump(t, TITLE, 0.35, 0.6)
    const overload = span(t, WIDE + 1.3, TITLE),
      reach = span(t, WIDE + 0.2, WIDE + 1.3)
    sites.forEach((s, i) => {
      const local = t - (SPACE + i * SHOT),
        on = span(local, IGNITE, IGNITE + 0.12)
      s.hq.position.y = -24 * (1 - span(local, 0, IGNITE)) ** 3
      for (const fan of s.fans) fan.rotation.z = wall * 3
      s.glow.color
        .copy(s.color)
        .multiplyScalar(
          on * (2.2 + 0.5 * Math.sin(wall * 40 + i) + overload * 4),
        )
      s.beam.material.opacity = on * 0.75
      s.beam.scale.x = s.beam.scale.z =
        1 + 4 * (1 - span(local, IGNITE, IGNITE + 0.5)) + overload * 2
      s.light.intensity = on * 1800
      if (local > 0 && local < IGNITE) shake += 0.25
      shake += bump(local, IGNITE, 0.01, 0.45, 0.8)
      flash += bump(local, IGNITE, 0.01, 0.3, 0.3)
      for (const arc of s.arcs) {
        arc.visible = reach > 0
        const at = arc.geometry.attributes.position
        for (let j = 0; j <= SEGMENTS; j++) {
          const f = j / SEGMENTS,
            bow = Math.sin(Math.PI * f),
            jitter = () => (Math.random() - 0.5) * 4 * bow * (1 + overload)
          at.setXYZ(
            j,
            s.p.x * (1 - f) + jitter(),
            HQ_TOP + (PYLON_TOP - HQ_TOP) * f + bow * 10 + jitter(),
            s.p.z * (1 - f) + jitter(),
          )
        }
        at.needsUpdate = true
        arc.geometry.setDrawRange(0, Math.floor(reach * SEGMENTS) + 1)
      }
    })
    if (t < SPACE) {
      space.planet.rotation.y = wall * 0.05
      camera.position.set(
        0,
        2.5,
        60 -
          36 * smooth(span(t, 0, SPACE - 0.6)) -
          12.5 * span(t, SPACE - 0.6, SPACE) ** 2,
      )
      target.set(-4 * (1 - smooth(span(t, 0, SPACE))), 0, 0)
    } else if (t < WIDE) {
      const i = Math.floor((t - SPACE) / SHOT),
        u = (t - SPACE) / SHOT - i,
        p = spots[i],
        out = p.clone().normalize(),
        far = 42 - 6 * u,
        side = 18 - 13 * u
      camera.position.set(
        p.x + out.x * far - out.z * side,
        0,
        p.z + out.z * far + out.x * side,
      )
      camera.position.y = ground(camera.position.x, camera.position.z) + 2.4
      target.set(p.x, 8 + 3 * u, p.z)
    } else {
      const u = span(t, WIDE, TITLE),
        a = 0.5 + u * 0.9,
        r = 128 - 32 * u
      camera.position.set(Math.cos(a) * r, 62 - 24 * u, Math.sin(a) * r)
      target.set(0, 13, 0)
      surface.orb.scale.setScalar(1 + overload * 5 + Math.random() * overload)
      surface.orb.material.color.setScalar(
        span(t, WIDE + 1, WIDE + 1.3) * (2 + overload * 6),
      )
      bloom.strength = 0.9 + overload * 1.4
      shake += overload * 1.4
    }
    camera.lookAt(target)
    camera.position.x += (Math.random() - 0.5) * shake
    camera.position.y += (Math.random() - 0.5) * shake
    camera.rotation.z += (Math.random() - 0.5) * shake * 0.02
    flashEl.style.opacity = String(clamp(flash))
  }

  let audio: IntroAudio | undefined,
    started = -1, // négatif tant qu'on attend le clic : la planète tourne
    raf = 0,
    over = false
  function frame(now: number) {
    raf = requestAnimationFrame(frame)
    const t = started < 0 ? 0 : (now - started) / 1000
    while (next < cues.length && t >= cues[next][0]) cues[next++][1]()
    if (over || t >= TITLE) {
      // La 3D est finie : seul l'éclair blanc s'estompe encore.
      flashEl.style.opacity = String(bump(t, TITLE, 0.35, 0.6))
      return
    }
    animate(t, now / 1000)
    composer.render()
  }
  function start() {
    if (started >= 0) return
    started = performance.now()
    root.classList.add('playing')
    const a = (audio = new IntroAudio())
    a.drone(0, TITLE)
    a.riser(SPACE - 1.2, SPACE)
    names.forEach((_, i) => {
      const at = SPACE + i * SHOT
      a.rumble(at, IGNITE)
      a.boom(at + IGNITE, 0.9)
      a.zap(at + IGNITE, 0.7)
    })
    a.zap(WIDE + 0.2, TITLE - WIDE - 0.2, 0.35)
    a.riser(WIDE + 0.6, TITLE)
    a.boom(TITLE, 1.3)
    a.chord(TITLE)
  }
  function finish() {
    if (over) return
    over = true
    sessionStorage.setItem(SEEN, '1')
    audio?.stop()
    removeEventListener('keydown', keys, true)
    removeEventListener('resize', resize)
    root.classList.add('out')
    // Le salon apparaît en fondu pendant que l'intro s'efface.
    document.body.classList.add('after-intro')
    setTimeout(() => document.body.classList.remove('after-intro'), 1800)
    setTimeout(() => {
      cancelAnimationFrame(raf)
      composer.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      root.remove()
    }, 1500)
  }
  // En capture : aucun raccourci n'atteint le jeu tant que l'intro est affichée.
  function keys(e: KeyboardEvent) {
    e.stopImmediatePropagation()
    if (e.key === 'Escape') finish()
    else if (e.key === 'Enter' || e.key === ' ') start()
  }
  addEventListener('keydown', keys, true)
  gate.onclick = start
  skip.onclick = finish
  raf = requestAnimationFrame(frame)
  if (replay) start()
}
