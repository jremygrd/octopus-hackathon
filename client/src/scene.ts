// Rendering only: isometric camera, terrain and unit meshes. No game rules here.
// Grid coordinates (x, y) map to world (x, 0, y).
import * as THREE from 'three';
import content from '../../content/units.json';

const MAP_SIZE = content.map.size;
const VIEW = 14; // half-height of the visible area, in tiles

export interface UnitView {
  id: bigint;
  kind: string;
  color: number;
  mine: boolean;
  x: number;
  y: number;
}

export class IsoScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.OrthographicCamera;
  private readonly scene = new THREE.Scene();
  private readonly ground: THREE.Mesh;
  private readonly units = new Map<bigint, { mesh: THREE.Mesh; ring: THREE.Mesh; target: THREE.Vector3 }>();
  private readonly bases = new Map<bigint, { group: THREE.Group; site: THREE.Mesh; plug: THREE.Mesh }>();
  private readonly focusPoint: THREE.Vector3;
  private readonly offset = new THREE.Vector3(20, 20, 20); // classic isometric angle
  private readonly keys = new Set<string>();
  private zoom = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.scene.background = new THREE.Color(0x1d2a1f);

    this.camera = new THREE.OrthographicCamera();
    this.focusPoint = new THREE.Vector3(MAP_SIZE / 2, 0, MAP_SIZE / 2);
    this.placeCamera();
    window.addEventListener('keydown', e => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));

    this.scene.add(new THREE.HemisphereLight(0xfff6e0, 0x2a3a20, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(10, 20, 5);
    this.scene.add(sun);

    this.ground = this.buildGround();
    this.scene.add(this.ground);

    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('wheel', e => {
      this.zoom = Math.min(2.5, Math.max(0.5, this.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
      this.resize();
    });
    this.resize();
  }

  private buildGround(): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, MAP_SIZE, MAP_SIZE).toNonIndexed();
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(MAP_SIZE / 2, 0, MAP_SIZE / 2);
    const colors: number[] = [];
    const a = new THREE.Color(0x5d8a3a);
    const b = new THREE.Color(0x52803a);
    for (let tri = 0; tri < geometry.attributes.position.count / 3; tri++) {
      const tile = Math.floor(tri / 2);
      const c = (Math.floor(tile / MAP_SIZE) + tile) % 2 === 0 ? a : b;
      for (let v = 0; v < 3; v++) colors.push(c.r, c.g, c.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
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
  }

  /** Centres the camera on a grid position. */
  focus(x: number, y: number): void {
    this.focusPoint.set(x, 0, y);
    this.placeCamera();
  }

  /** Arrow keys / WASD pan along the screen axes. */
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

  /** Base (plug): grey construction site until built, then a faction-coloured plug with two pins. */
  upsertBase(b: { id: bigint; x: number; y: number; color: number; built: boolean }): void {
    let entry = this.bases.get(b.id);
    if (!entry) {
      const group = new THREE.Group();
      const site = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 2), new THREE.MeshLambertMaterial({ color: 0x8a8070 }));
      site.position.y = 0.15;
      const plug = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 1.2, 12), new THREE.MeshLambertMaterial({ color: b.color }));
      plug.position.y = 0.6;
      for (const side of [-0.35, 0.35]) {
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.8, 8), new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }));
        pin.position.set(side, 0.9, 0);
        plug.add(pin);
      }
      group.add(site, plug);
      this.scene.add(group);
      entry = { group, site, plug };
      this.bases.set(b.id, entry);
    }
    entry.group.position.set(b.x, 0, b.y);
    entry.plug.visible = b.built;
    (entry.plug.material as THREE.MeshLambertMaterial).color.setHex(b.color);
  }

  removeBase(id: bigint): void {
    const entry = this.bases.get(id);
    if (!entry) return;
    this.scene.remove(entry.group);
    this.bases.delete(id);
  }

  /** Screen pixel → grid coordinates on the ground, or null if off the map. */
  pickGround(clientX: number, clientY: number): { x: number; y: number } | null {
    const ndc = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const hit = ray.intersectObject(this.ground)[0];
    return hit ? { x: hit.point.x, y: hit.point.z } : null;
  }

  /** Grid coordinates → screen pixels. */
  toScreen(x: number, y: number): { x: number; y: number } {
    const p = new THREE.Vector3(x, 0, y).project(this.camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  upsertUnit(u: UnitView): void {
    const existing = this.units.get(u.id);
    if (existing) {
      existing.target.set(u.x, existing.target.y, u.y);
      return;
    }
    const size = content.units[u.kind as keyof typeof content.units]?.size ?? 0.4;
    const geometry = u.kind === 'soldier' ? new THREE.ConeGeometry(size, size * 3, 6) : new THREE.CylinderGeometry(size * 0.7, size, size * 2.2, 10);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: u.color }));
    const height = u.kind === 'soldier' ? size * 1.5 : size * 1.1;
    mesh.position.set(u.x, height, u.y);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(size * 1.3, size * 1.6, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    ring.position.y = -height + 0.02;
    ring.visible = false;
    mesh.add(ring);
    this.scene.add(mesh);
    this.units.set(u.id, { mesh, ring, target: new THREE.Vector3(u.x, height, u.y) });
  }

  removeUnit(id: bigint): void {
    const entry = this.units.get(id);
    if (!entry) return;
    this.scene.remove(entry.mesh);
    entry.mesh.geometry.dispose();
    this.units.delete(id);
  }

  setSelected(ids: ReadonlySet<bigint>): void {
    for (const [id, entry] of this.units) entry.ring.visible = ids.has(id);
  }

  /** Smoothly moves meshes toward the latest server position (server ticks at 10 Hz). */
  render(dt: number): void {
    this.pan(dt);
    const t = 1 - Math.exp(-dt * 12);
    for (const { mesh, target } of this.units.values()) mesh.position.lerp(target, t);
    this.renderer.render(this.scene, this.camera);
  }
}
