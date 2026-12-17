// Rendering only: GLB models (built in Blender, see docs/assets.md) with idle animations by naming convention.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

export interface ModelView {
  object: THREE.Group;
  /** Recolours the `faction` material. */
  setColor(color: number): void;
  update(dt: number, time: number, moving?: boolean): void;
}

/** Unit kind (content/units.json) → model. */
export const UNIT_MODELS: Record<string, string> = {
  tadmorv: 'models/units/tadmor_snot.glb',
  chernob: 'models/units/chernob_mutant.glb',
  constantine: 'models/units/okpus_octo.glb',
};

/** Faction (content/factions.json) → landmark next to its plug. */
export const FACTION_LANDMARKS: Record<string, string> = {
  total: 'models/refinery.glb',
  edf: 'models/nuclear_plant.glb',
  octopus: 'models/wind_turbine.glb',
};

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

/**
 * Loads a GLB once, returns a fresh instance per call. Conventions:
 * `faction` material = team colour · `rotor` spins · `steam_*` rise · `glow`/`eye` pulse ·
 * `mutant_<n>` wobble · `snot_pile*` breathe · `body*` hop (faster when moving) · `tentacle_*` wiggle.
 */
export async function loadModel(path: string): Promise<ModelView> {
  const url = `${import.meta.env.BASE_URL}${path}`;
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  const scene = (await cache.get(url)!).scene.clone(true);

  const faction: THREE.MeshStandardMaterial[] = [];
  const glow: { mat: THREE.MeshStandardMaterial; base: number }[] = [];
  scene.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mat = (child.material as THREE.MeshStandardMaterial).clone();
    mat.flatShading = true;
    child.material = mat;
    if (mat.name === 'faction') faction.push(mat);
    if (mat.name === 'glow' || mat.name === 'eye') glow.push({ mat, base: mat.emissiveIntensity });
    if (mat.name === 'steam') child.castShadow = false;
  });

  type Anim = { node: THREE.Object3D; pos: THREE.Vector3; scale: THREE.Vector3; rot: THREE.Euler; phase: number };
  const collect = (test: (name: string) => boolean): Anim[] => {
    const out: Anim[] = [];
    scene.traverse(n => {
      if (test(n.name))
        out.push({ node: n, pos: n.position.clone(), scale: n.scale.clone(), rot: n.rotation.clone(), phase: out.length * 1.7 + Math.random() * 6 });
    });
    return out;
  };
  const rotor = scene.getObjectByName('rotor');
  const steam = collect(n => n.startsWith('steam_'));
  const mutants = collect(n => /^mutant_\d+$/.test(n));
  const snot = collect(n => n.startsWith('snot_pile'));
  const bodies = collect(n => /^body(\.\d+)?$/.test(n));
  const tentacles = collect(n => /^tentacle_\d+$/.test(n));

  const object = new THREE.Group();
  object.add(scene);
  return {
    object,
    setColor(color) {
      for (const m of faction) m.color.setHex(color);
    },
    update(dt, t, moving = false) {
      if (rotor) rotor.rotation.z += dt * 1.4;
      for (const s of steam) {
        const k = (t * 0.25 + s.phase * 0.13) % 1;
        s.node.position.set(s.pos.x, s.pos.y + k * 0.35, s.pos.z);
        s.node.scale.copy(s.scale).multiplyScalar(0.85 + 0.3 * Math.sin(k * Math.PI));
      }
      for (const g of glow) g.mat.emissiveIntensity = g.base * (0.75 + 0.25 * Math.sin(t * 3));
      for (const m of mutants) {
        m.node.rotation.set(m.rot.x, m.rot.y, m.rot.z + 0.25 * Math.sin(t * 2.2 + m.phase));
        m.node.position.set(m.pos.x, m.pos.y + Math.abs(Math.sin(t * 4 + m.phase)) * 0.02, m.pos.z);
      }
      for (const s of snot) {
        const b = 1 + 0.04 * Math.sin(t * 1.5 + s.phase);
        s.node.scale.set(s.scale.x * b, s.scale.y / b, s.scale.z * b);
      }
      const speed = moving ? 9 : 3;
      for (const b of bodies) {
        const w = Math.sin(t * speed + b.phase);
        const squash = 1 + (moving ? 0.1 : 0.04) * w;
        b.node.scale.set(b.scale.x / Math.sqrt(squash), b.scale.y * squash, b.scale.z / Math.sqrt(squash));
        b.node.position.set(b.pos.x, b.pos.y + (moving ? Math.abs(w) * 0.04 : 0), b.pos.z);
      }
      for (const tt of tentacles) tt.node.rotation.set(tt.rot.x, tt.rot.y + 0.25 * Math.sin(t * (moving ? 8 : 2.5) + tt.phase), tt.rot.z);
    },
  };
}
