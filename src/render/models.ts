import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { PALETTE } from "../palette";
import type { TeamId } from "../sim/teams";

export interface ModelView {
  object: THREE.Group;
  setTeam(team: TeamId): void;
  /** Idle animations driven by node/material naming conventions. `moving` is for units. */
  update(dt: number, time: number, moving?: boolean): void;
}

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

/**
 * Loads a GLB once and returns a fresh instance each call. Naming conventions (see docs/assets.md):
 * - material `faction`: team colour
 * - node `rotor`: spins around its local Z axis
 * - nodes `steam_*`: rise and breathe
 * - materials `glow`, `eye`: pulsing emissive
 * - nodes `mutant_<n>`: wobble on the spot
 * - nodes `snot_pile*`: slowly breathe
 * - node `body*` (units): hop/squash, faster while moving
 * - nodes `tentacle_*` (units): wiggle
 */
export async function loadModel(url: string): Promise<ModelView> {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url));
  const scene = (await cache.get(url)!).scene.clone(true);

  const factionMaterials: THREE.MeshStandardMaterial[] = [];
  const glowMaterials: { mat: THREE.MeshStandardMaterial; base: number }[] = [];
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mat = (child.material as THREE.MeshStandardMaterial).clone(); // own materials per instance
    mat.flatShading = true;
    child.material = mat;
    if (mat.name === "faction") factionMaterials.push(mat);
    if (mat.name === "glow" || mat.name === "eye") glowMaterials.push({ mat, base: mat.emissiveIntensity });
    if (mat.name === "steam") child.castShadow = false;
  });

  const rotor = scene.getObjectByName("rotor");
  const collect = (test: (name: string) => boolean) => {
    const nodes: { node: THREE.Object3D; pos: THREE.Vector3; scale: THREE.Vector3; rot: THREE.Euler; phase: number }[] = [];
    scene.traverse((n) => {
      if (test(n.name)) nodes.push({ node: n, pos: n.position.clone(), scale: n.scale.clone(), rot: n.rotation.clone(), phase: nodes.length * 1.7 + Math.random() * 6 });
    });
    return nodes;
  };
  const steam = collect((n) => n.startsWith("steam_"));
  const mutants = collect((n) => /^mutant_\d+$/.test(n));
  const snot = collect((n) => n.startsWith("snot_pile"));
  const bodies = collect((n) => /^body(\.\d+)?$/.test(n));
  const tentacles = collect((n) => /^tentacle_\d+$/.test(n));

  const object = new THREE.Group();
  object.add(scene);

  return {
    object,
    setTeam(team) {
      for (const m of factionMaterials) m.color.setHex(PALETTE.teams[team]);
    },
    update(dt, t, moving = false) {
      if (rotor) rotor.rotation.z += dt * 1.4;
      for (const s of steam) {
        const k = (t * 0.25 + s.phase * 0.13) % 1;
        s.node.position.set(s.pos.x, s.pos.y + k * 0.35, s.pos.z);
        s.node.scale.copy(s.scale).multiplyScalar(0.85 + 0.3 * Math.sin(k * Math.PI));
      }
      for (const g of glowMaterials) g.mat.emissiveIntensity = g.base * (0.75 + 0.25 * Math.sin(t * 3));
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
        b.node.rotation.set(b.rot.x, b.rot.y, b.rot.z + (moving ? 0.08 * w : 0));
      }
      for (const tt of tentacles) {
        tt.node.rotation.set(tt.rot.x, tt.rot.y + 0.25 * Math.sin(t * (moving ? 8 : 2.5) + tt.phase), tt.rot.z);
      }
    },
  };
}
