// Rendering only: isometric camera, desert terrain, bases (plugs) and unit models. No game rules here.
// Grid coordinates (x, y) map to world (x, height, y).
import * as THREE from 'three';
import content from '../../content/units.json';
import factions from '../../content/factions.json';
import { createTerrain, type Terrain } from './terrain';
import { FACTION_LANDMARKS, UNIT_MODELS, loadModel, type ModelView } from './models';

const MAP_SIZE = content.map.size;
const VIEW = 14; // half-height of the visible area, in tiles
const UNIT_SCALE = 2;
const BACKGROUND = 0xf2eedd;

/** Mirror of server/src/rules/factions.ts spawnPoint (the client image can't import server code). */
function spawnPoints(): { x: number; y: number }[] {
  const { slots, spawnRadius } = factions.match;
  return Array.from({ length: slots }, (_, s) => {
    const a = Math.PI / 2 + (s * 2 * Math.PI) / slots;
    return { x: MAP_SIZE / 2 + Math.cos(a) * spawnRadius, y: MAP_SIZE / 2 + Math.sin(a) * spawnRadius };
  });
}

export interface UnitView {
  id: bigint;
  kind: string;
  color: number;
  mine: boolean;
  x: number;
  y: number;
}

export interface BaseView {
  id: bigint;
  faction: string;
  x: number;
  y: number;
  color: number;
  built: boolean;
}

interface UnitEntry {
  group: THREE.Group;
  ring: THREE.Mesh;
  target: THREE.Vector3;
  model: ModelView | null;
  moving: boolean;
  color: number;
}

interface BaseEntry {
  group: THREE.Group;
  site: THREE.Group;
  plug: THREE.Group;
  plugMaterial: THREE.MeshStandardMaterial;
  landmark: ModelView | null;
}

/** The base: a giant power plug (prise) — square body, two holes, earth pin, faction ring. */
function buildPlug(color: number): { group: THREE.Group; material: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.6, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.8, flatShading: true });
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.5, flatShading: true });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 1.1, 4, 1).rotateY(Math.PI / 4), shell);
  body.position.y = 0.55;
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.5, 0.18, 4, 1).rotateY(Math.PI / 4), material);
  ring.position.y = 0.12;
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.12, 16), shell);
  face.position.y = 1.16;
  const recess = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.05, 16), material);
  recess.position.y = 1.2;
  group.add(body, ring, face, recess);
  for (const side of [-0.38, 0.38]) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 10), dark);
    hole.position.set(side, 1.23, 0);
    group.add(hole);
  }
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0xc9cdd3, metalness: 0.6, roughness: 0.3 }));
  pin.position.set(0, 1.42, -0.45);
  group.add(pin);
  group.traverse(o => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, material };
}

/** Construction site shown while the base is being built (EDF waits for its administrative validation). */
function buildSite(): THREE.Group {
  const group = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.15, 2.6), new THREE.MeshStandardMaterial({ color: 0x8a8070, flatShading: true }));
  pad.position.y = 0.08;
  group.add(pad);
  const pole = new THREE.MeshStandardMaterial({ color: 0xf2b134, flatShading: true });
  for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), pole);
    p.position.set(x, 0.7, z);
    p.castShadow = true;
    group.add(p);
  }
  const ghost = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 1.45, 1.1, 4, 1).rotateY(Math.PI / 4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 })
  );
  ghost.position.y = 0.55;
  group.add(ghost);
  return group;
}

export class IsoScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.OrthographicCamera;
  private readonly scene = new THREE.Scene();
  private readonly terrain: Terrain;
  private readonly sun: THREE.DirectionalLight;
  private readonly units = new Map<bigint, UnitEntry>();
  private readonly bases = new Map<bigint, BaseEntry>();
  private readonly focusPoint: THREE.Vector3;
  private readonly offset = new THREE.Vector3(20, 20, 20); // classic isometric angle
  private readonly keys = new Set<string>();
  private zoom = 1;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.background = new THREE.Color(BACKGROUND);

    this.camera = new THREE.OrthographicCamera();
    this.focusPoint = new THREE.Vector3(MAP_SIZE / 2, 0, MAP_SIZE / 2);

    // Soft key light from screen top-left, warm sky / sand bounce. The shadow box follows the camera focus.
    this.scene.add(new THREE.HemisphereLight(0xfff3dd, 0xb08a5a, 1.0));
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.terrain = createTerrain(MAP_SIZE, spawnPoints());
    this.scene.add(this.terrain.group);

    this.placeCamera();
    window.addEventListener('keydown', e => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('wheel', e => {
      this.zoom = Math.min(3, Math.max(0.4, this.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
      this.resize();
    });
    this.resize();
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const half = VIEW / this.zoom;
    Object.assign(this.camera, { left: (-half * w) / h, right: (half * w) / h, top: half, bottom: -half });
    this.camera.near = -100;
    this.camera.far = 200;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private placeCamera(): void {
    this.camera.position.copy(this.focusPoint).add(this.offset);
    this.camera.lookAt(this.focusPoint);
    this.sun.position.copy(this.focusPoint).add(new THREE.Vector3(-12, 24, 15));
    this.sun.target.position.copy(this.focusPoint);
  }

  /** Centres the camera on a grid position. */
  focus(x: number, y: number): void {
    this.focusPoint.set(x, this.terrain.heightAt(x, y), y);
    this.placeCamera();
  }

  /** Arrow keys / ZQSD / WASD pan along the screen axes. */
  private pan(dt: number): void {
    const k = this.keys;
    const right = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('q') || k.has('a') ? 1 : 0);
    const up = (k.has('arrowup') || k.has('z') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0);
    if (!right && !up) return;
    const speed = (18 / this.zoom) * dt;
    // Screen right = world (+1, 0, -1), screen up = world (-1, 0, -1) for this camera.
    const dx = (right - up) * speed * Math.SQRT1_2;
    const dz = (-right - up) * speed * Math.SQRT1_2;
    const clamp = (v: number) => Math.min(MAP_SIZE, Math.max(0, v));
    this.focus(clamp(this.focusPoint.x + dx), clamp(this.focusPoint.z + dz));
  }

  /** Screen pixel → grid coordinates on the ground, or null if off the map. */
  pickGround(clientX: number, clientY: number): { x: number; y: number } | null {
    const ndc = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObject(this.terrain.top)[0];
    return hit ? { x: hit.point.x, y: hit.point.z } : null;
  }

  /** Grid coordinates → screen pixels. */
  toScreen(x: number, y: number): { x: number; y: number } {
    const p = new THREE.Vector3(x, this.terrain.heightAt(x, y), y).project(this.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  upsertBase(b: BaseView): void {
    let entry = this.bases.get(b.id);
    if (!entry) {
      const group = new THREE.Group();
      const site = buildSite();
      const { group: plug, material } = buildPlug(b.color);
      group.add(site, plug);
      this.scene.add(group);
      entry = { group, site, plug, plugMaterial: material, landmark: null };
      this.bases.set(b.id, entry);
      // Faction landmark behind the plug (away from the map centre).
      const path = FACTION_LANDMARKS[b.faction];
      if (path) {
        const created = entry;
        loadModel(path).then(m => {
          if (this.bases.get(b.id) !== created) return;
          const away = new THREE.Vector2(b.x - MAP_SIZE / 2, b.y - MAP_SIZE / 2).normalize().multiplyScalar(3.2);
          const side = new THREE.Vector2(-away.y, away.x).normalize().multiplyScalar(1.5);
          const lx = b.x + away.x + side.x;
          const ly = b.y + away.y + side.y;
          m.object.position.set(lx - b.x, this.terrain.heightAt(lx, ly) - this.terrain.heightAt(b.x, b.y), ly - b.y);
          if (b.faction === 'octopus') m.object.rotation.y = Math.PI / 4;
          m.setColor(b.color);
          created.group.add(m.object);
          created.landmark = m;
        });
      }
    }
    entry.group.position.set(b.x, this.terrain.heightAt(b.x, b.y), b.y);
    entry.site.visible = !b.built;
    entry.plug.visible = b.built;
    entry.plugMaterial.color.setHex(b.color);
    entry.landmark?.setColor(b.color);
  }

  removeBase(id: bigint): void {
    const entry = this.bases.get(id);
    if (!entry) return;
    this.scene.remove(entry.group);
    this.bases.delete(id);
  }

  upsertUnit(u: UnitView): void {
    const existing = this.units.get(u.id);
    if (existing) {
      existing.target.set(u.x, 0, u.y);
      if (existing.color !== u.color) {
        existing.color = u.color;
        existing.model?.setColor(u.color);
      }
      return;
    }
    const size = content.units[u.kind as keyof typeof content.units]?.size ?? 0.4;
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(size * 1.3, size * 1.6, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    ring.position.y = 0.05;
    ring.visible = false;
    group.add(ring);
    group.position.set(u.x, this.terrain.heightAt(u.x, u.y), u.y);
    this.scene.add(group);
    const entry: UnitEntry = { group, ring, target: new THREE.Vector3(u.x, 0, u.y), model: null, moving: false, color: u.color };
    this.units.set(u.id, entry);

    const path = UNIT_MODELS[u.kind];
    const placeholder = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.7, size, size * 2.2, 10), new THREE.MeshStandardMaterial({ color: u.color }));
    placeholder.position.y = size * 1.1;
    group.add(placeholder);
    if (!path) return;
    loadModel(path).then(m => {
      if (this.units.get(u.id) !== entry) return;
      group.remove(placeholder);
      m.object.scale.setScalar(UNIT_SCALE);
      m.setColor(entry.color);
      group.add(m.object);
      entry.model = m;
    });
  }

  removeUnit(id: bigint): void {
    const entry = this.units.get(id);
    if (!entry) return;
    this.scene.remove(entry.group);
    this.units.delete(id);
  }

  setSelected(ids: ReadonlySet<bigint>): void {
    for (const [id, entry] of this.units) entry.ring.visible = ids.has(id);
  }

  /** Smoothly moves units toward the latest server position (server ticks at 10 Hz) and animates models. */
  render(dt: number): void {
    this.time += dt;
    this.pan(dt);
    const t = 1 - Math.exp(-dt * 12);
    for (const e of this.units.values()) {
      const pos = e.group.position;
      const dx = e.target.x - pos.x;
      const dz = e.target.z - pos.z;
      e.moving = Math.hypot(dx, dz) > 0.02;
      if (e.moving) {
        const want = Math.atan2(dx, dz); // models face +Z
        const diff = Math.atan2(Math.sin(want - e.group.rotation.y), Math.cos(want - e.group.rotation.y));
        e.group.rotation.y += diff * Math.min(1, dt * 10);
      }
      pos.x += dx * t;
      pos.z += dz * t;
      pos.y = this.terrain.heightAt(pos.x, pos.z);
      e.model?.update(dt, this.time, e.moving);
    }
    for (const b of this.bases.values()) b.landmark?.update(dt, this.time);
    this.renderer.render(this.scene, this.camera);
  }
}
