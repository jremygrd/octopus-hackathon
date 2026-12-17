// Opening cinematic. Self-contained overlay with its own renderer, torn down when it ends:
// it reads no game state and the game keeps loading underneath. Texts and colours: content/intro.json.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import script from '../../content/intro.json';
import { IntroAudio } from './intro-audio';

// Timeline, in seconds: planet from orbit → one shot per faction plug → overload → title.
const SPACE = 6;
const SHOT = 2.2;
const IGNITE = 0.9; // within a faction shot: the plug is out of the sand and lights up
const WIDE = SPACE + SHOT * script.factions.length;
const TITLE = WIDE + 3.4;
const END = TITLE + 3.8;

const RING = 26; // distance of the plugs from the centre
const PLUG_TOP = 13;
const PYLON_TOP = 18.5;
const ARC_SEGMENTS = 28;
const SEEN_KEY = 'surge-intro-seen';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (v: number) => v * v * (3 - 2 * v);
const easeOut = (v: number) => 1 - (1 - v) ** 3;
/** 0 → amp (quadratic) over `rise` seconds before `at`, then back to 0 over `fall`. */
const bump = (t: number, at: number, rise: number, fall: number, amp = 1) =>
  amp * (t < at ? span(t, at - rise, at) ** 2 : 1 - span(t, at, at + fall));
const dune = (x: number, z: number) => Math.sin(x * 0.09 + Math.sin(z * 0.05) * 2) * 1.6 + Math.sin(z * 0.13 + x * 0.04) * 1.1;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function planetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#b8743c';
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `hsl(${14 + Math.random() * 22} ${40 + Math.random() * 30}% ${22 + Math.random() * 42}% / 0.25)`;
    g.beginPath();
    g.ellipse(Math.random() * 512, Math.random() * 256, 10 + Math.random() * 70, 2 + Math.random() * 11, 0, 0, Math.PI * 2);
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildSpace(): { group: THREE.Group; planet: THREE.Mesh } {
  const group = new THREE.Group();
  const planet = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), new THREE.MeshStandardMaterial({ map: planetTexture(), roughness: 1 }));
  // Soft atmosphere: a radial-gradient sprite at the planet's centre, so only its rim shows past the sphere.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(64, 64, 36, 64, 64, 64);
  gradient.addColorStop(0, '#ff8a4a');
  gradient.addColorStop(1, 'transparent');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, opacity: 0.55 }));
  halo.scale.setScalar(31);
  const sun = new THREE.DirectionalLight(0xfff0dd, 3.2);
  sun.position.set(-10, 2, -2);
  group.add(planet, halo, sun, new THREE.AmbientLight(0x331a33, 0.6));
  return { group, planet };
}

function buildStars(): THREE.Points {
  const positions: number[] = [];
  for (let i = 0; i < 1800; i++) {
    const p = new THREE.Vector3().randomDirection().multiplyScalar(700);
    positions.push(p.x, p.y, p.z);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false }));
}

function buildPlug(color: THREE.Color, angle: number) {
  const group = new THREE.Group();
  group.position.set(Math.cos(angle) * RING, 0, Math.sin(angle) * RING);
  group.rotation.y = -angle;
  const metal = new THREE.MeshStandardMaterial({ color: 0x23232b, roughness: 0.55, metalness: 0.6, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4, 12, 8), metal);
  body.position.y = 3;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.24, 8, 32).rotateX(Math.PI / 2), glow);
  collar.position.y = 5;
  group.add(body, collar);
  for (const side of [-1.3, 1.3]) {
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 4, 10), glow);
    prong.position.set(0, PLUG_TOP - 2, side);
    group.add(prong);
  }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.9, 0.9, 500, 12, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  );
  beam.position.y = PLUG_TOP + 250;
  const light = new THREE.PointLight(color, 0, 0, 2);
  light.position.y = PLUG_TOP + 2;
  group.add(beam, light);

  // Lightning from the prongs to the central pylon: a few strands, re-jittered every frame.
  const arcMaterial = new THREE.LineBasicMaterial({ color: color.clone().multiplyScalar(6), blending: THREE.AdditiveBlending, fog: false });
  const arcs = [0, 1, 2, 3].map(() => {
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((ARC_SEGMENTS + 1) * 3), 3));
    const line = new THREE.Line(geometry, arcMaterial);
    line.frustumCulled = false;
    line.visible = false;
    return line;
  });
  return { group, color, glow, beam, light, arcs, from: new THREE.Vector3(group.position.x, PLUG_TOP, group.position.z) };
}
type Plug = ReturnType<typeof buildPlug>;

function buildSurface(plugs: Plug[]): { group: THREE.Group; orb: THREE.Mesh } {
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(1600, 1600, 200, 200).rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, dune(pos.getX(i), pos.getZ(i)));
  geometry.computeVertexNormals();
  group.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xc08a58, roughness: 1, flatShading: true })));

  const moon = new THREE.DirectionalLight(0x8fa0ff, 0.7);
  moon.position.set(-30, 40, -20);
  group.add(moon, new THREE.HemisphereLight(0x5a4a8a, 0x2a1408, 0.55));

  const pylon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 1.7, 21, 4),
    new THREE.MeshStandardMaterial({ color: 0x1c1c22, roughness: 0.5, metalness: 0.7, flatShading: true })
  );
  pylon.position.y = PYLON_TOP - 10.5;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  orb.position.y = PYLON_TOP;
  group.add(pylon, orb);
  for (const plug of plugs) group.add(plug.group, ...plug.arcs);
  return { group, orb };
}

/** Plays the intro, once per browser tab (add `?intro` to the URL to replay). Resolves when it is gone. */
export function playIntro(): Promise<void> {
  const forced = new URLSearchParams(location.search).has('intro');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!forced && (reducedMotion || sessionStorage.getItem(SEEN_KEY))) return Promise.resolve();

  // --- DOM ---
  const root = el('div', 'intro');
  const canvas = el('canvas', 'intro-canvas');
  const flashEl = el('div', 'intro-flash');
  const caption = el('p', 'intro-caption');
  const card = el('div', 'intro-card');
  const cardName = el('h2', '');
  const cardTagline = el('p', '');
  card.append(cardName, cardTagline);
  const title = el('div', 'intro-title');
  title.append(el('h1', '', script.title), el('p', '', script.tagline));
  const gate = el('button', 'intro-gate', script.gate);
  const hint = el('p', 'intro-hint', script.hint);
  const skip = el('button', 'intro-skip', script.skip);
  root.append(canvas, flashEl, caption, card, title, gate, hint, skip);
  document.body.append(root);

  // --- Scene ---
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
  const space = buildSpace();
  const plugs = script.factions.map((f, i) => buildPlug(new THREE.Color(f.color), Math.PI / 2 + (i * Math.PI * 2) / script.factions.length));
  const surface = buildSurface(plugs);
  surface.group.visible = false;
  scene.add(buildStars(), space.group, surface.group);

  const composer = new EffectComposer(renderer);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.9, 0.7, 0.75);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const resize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    composer.setSize(window.innerWidth, window.innerHeight);
  };
  resize();
  window.addEventListener('resize', resize);

  // --- One-shot cues (DOM and shot changes), sorted by time ---
  const cues: [number, () => void][] = [
    ...script.lines.flatMap((line, i): [number, () => void][] => [
      [0.4 + i * 1.9, () => ((caption.textContent = line), caption.classList.add('on'))],
      [0.4 + i * 1.9 + 1.55, () => caption.classList.remove('on')],
    ]),
    [SPACE, () => {
      space.group.visible = false;
      surface.group.visible = true;
      scene.background = new THREE.Color(0x140a1c);
      scene.fog = new THREE.FogExp2(0x140a1c, 0.006);
    }],
    ...script.factions.flatMap((f, i): [number, () => void][] => [
      [SPACE + i * SHOT + IGNITE, () => {
        cardName.textContent = f.name;
        cardTagline.textContent = f.tagline;
        card.style.setProperty('--c', `#${f.color.toString(16).padStart(6, '0')}`);
        card.classList.add('on');
      }],
      [SPACE + (i + 1) * SHOT - 0.12, () => card.classList.remove('on')],
    ]),
    [TITLE, () => {
      canvas.style.visibility = 'hidden';
      title.classList.add('on');
    }],
    [END, () => finish()],
  ];
  cues.sort((a, b) => a[0] - b[0]);
  let nextCue = 0;

  // --- Per-frame animation ---
  const target = new THREE.Vector3();
  function animate(t: number, wall: number): void {
    let shake = 0;
    let flash = bump(t, SPACE, 0.4, 0.5) + bump(t, TITLE, 0.35, 0.6);
    const overload = span(t, WIDE + 1.3, TITLE);

    plugs.forEach((plug, i) => {
      const local = t - (SPACE + i * SHOT);
      const on = span(local, IGNITE, IGNITE + 0.12);
      plug.group.position.y = -14 * (1 - easeOut(span(local, 0, IGNITE)));
      plug.glow.color.copy(plug.color).multiplyScalar(on * (2.2 + 0.5 * Math.sin(wall * 40 + i) + overload * 4));
      plug.beam.material.opacity = on * 0.75;
      plug.beam.scale.x = plug.beam.scale.z = 1 + 4 * (1 - span(local, IGNITE, IGNITE + 0.5)) + overload * 2;
      plug.light.intensity = on * 900;
      if (local > 0 && local < IGNITE) shake += 0.18;
      shake += bump(local, IGNITE, 0.01, 0.45, 0.6);
      flash += bump(local, IGNITE, 0.01, 0.3, 0.3);

      const reach = span(t, WIDE + 0.2, WIDE + 1.3);
      plug.arcs.forEach(arc => {
        arc.visible = reach > 0;
        const pos = arc.geometry.attributes.position;
        for (let j = 0; j <= ARC_SEGMENTS; j++) {
          const f = j / ARC_SEGMENTS;
          const bow = Math.sin(Math.PI * f);
          const jitter = () => (Math.random() - 0.5) * 3 * bow * (1 + overload);
          pos.setXYZ(j, plug.from.x * (1 - f) + jitter(), PLUG_TOP + (PYLON_TOP - PLUG_TOP) * f + bow * 7 + jitter(), plug.from.z * (1 - f) + jitter());
        }
        pos.needsUpdate = true;
        arc.geometry.setDrawRange(0, Math.floor(reach * ARC_SEGMENTS) + 1);
      });
    });

    if (t < SPACE) {
      space.planet.rotation.y = wall * 0.05;
      camera.position.set(0, 2.5, 60 - 36 * smooth(span(t, 0, SPACE - 0.6)) - 12.5 * span(t, SPACE - 0.6, SPACE) ** 2);
      target.set(-4 * (1 - smooth(span(t, 0, SPACE))), 0, 0);
    } else if (t < WIDE) {
      const i = Math.floor((t - SPACE) / SHOT);
      const u = (t - SPACE) / SHOT - i;
      const p = plugs[i].from;
      const out = new THREE.Vector3(p.x, 0, p.z).normalize();
      camera.position.set(p.x + out.x * (21 - 4 * u) - out.z * (9 - 7 * u), 0, p.z + out.z * (21 - 4 * u) + out.x * (9 - 7 * u));
      camera.position.y = dune(camera.position.x, camera.position.z) + 1.6;
      target.set(p.x, 7 + 3 * u, p.z);
    } else {
      const u = span(t, WIDE, TITLE);
      const angle = 0.5 + u * 0.9;
      camera.position.set(Math.cos(angle) * (82 - 20 * u), 40 - 16 * u, Math.sin(angle) * (82 - 20 * u));
      target.set(0, 9, 0);
      surface.orb.scale.setScalar(1 + overload * 5 + Math.random() * overload);
      (surface.orb.material as THREE.MeshBasicMaterial).color.setScalar(span(t, WIDE + 1, WIDE + 1.3) * (2 + overload * 6));
      bloom.strength = 0.9 + overload * 1.4;
      shake += overload * 0.9;
    }
    camera.lookAt(target);
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.rotation.z += (Math.random() - 0.5) * shake * 0.03;
    flashEl.style.opacity = String(clamp01(flash));
  }

  // --- Run ---
  let audio: IntroAudio | null = null;
  let startedAt: number | null = null; // null while waiting on the gate: the planet just spins
  let raf = 0;
  let finished = false;
  let done!: () => void;

  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    const t = startedAt === null ? 0 : (now - startedAt) / 1000;
    while (nextCue < cues.length && t >= cues[nextCue][0]) cues[nextCue++][1]();
    if (finished || t >= TITLE) {
      flashEl.style.opacity = String(bump(t, TITLE, 0.35, 0.6)); // 3D is over: only the flash still fades
      return;
    }
    animate(t, now / 1000);
    composer.render();
  }

  function start(): void {
    if (startedAt !== null) return;
    startedAt = performance.now();
    root.classList.add('playing');
    audio = new IntroAudio();
    audio.drone(0, TITLE);
    audio.riser(SPACE - 1.2, SPACE);
    script.factions.forEach((_, i) => {
      const at = SPACE + i * SHOT;
      audio!.rumble(at, IGNITE);
      audio!.boom(at + IGNITE, 0.9);
      audio!.zap(at + IGNITE, 0.7);
    });
    audio.zap(WIDE + 0.2, TITLE - WIDE - 0.2, 0.35);
    audio.riser(WIDE + 0.6, TITLE);
    audio.boom(TITLE, 1.3);
    audio.chord(TITLE);
  }

  function finish(): void {
    if (finished) return;
    finished = true;
    sessionStorage.setItem(SEEN_KEY, '1');
    audio?.stop();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', resize);
    root.classList.add('out');
    setTimeout(() => {
      cancelAnimationFrame(raf);
      scene.traverse(obj => {
        if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points)) return;
        obj.geometry.dispose();
        for (const m of [obj.material].flat()) m.dispose();
      });
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      root.remove();
      done();
    }, 800);
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') finish();
    else if ((e.key === 'Enter' || e.key === ' ') && startedAt === null) start();
  }
  window.addEventListener('keydown', onKey);
  gate.addEventListener('click', start);
  skip.addEventListener('click', finish);
  raf = requestAnimationFrame(frame);
  return new Promise(resolve => (done = resolve));
}
