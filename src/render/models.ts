import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PALETTE, type FactionId } from "../palette";

export interface BuildingView {
  object: THREE.Group;
  setFaction(faction: FactionId): void;
  /** Idle animations driven by node/material naming conventions. */
  update(dt: number, time: number): void;
}

const loader = new GLTFLoader();

/**
 * Loads a building GLB. Naming conventions (see docs/assets.md):
 * - material `faction`: team colour
 * - node `rotor`: spins around its local Z axis
 * - nodes `steam_*`: rise and breathe
 * - materials `glow`, `eye`: pulsing emissive
 * - nodes `mutant_*`: wobble on the spot
 * - nodes `snot_pile*`: slowly breathe
 */
export async function loadBuilding(url: string): Promise<BuildingView> {
  const gltf = await loader.loadAsync(url);
  const scene = gltf.scene;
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
  const animated = (prefix: string) => {
    const nodes: { node: THREE.Object3D; pos: THREE.Vector3; scale: THREE.Vector3; rot: THREE.Euler; phase: number }[] = [];
    scene.traverse((n) => {
      if (n.name.startsWith(prefix)) {
        nodes.push({ node: n, pos: n.position.clone(), scale: n.scale.clone(), rot: n.rotation.clone(), phase: nodes.length * 1.7 });
      }
    });
    return nodes;
  };
  const steam = animated("steam_");
  const mutants = animated("mutant_").filter((m) => /^mutant_\d+$/.test(m.node.name));
  const snot = animated("snot_pile");

  const object = new THREE.Group();
  object.add(scene);

  return {
    object,
    setFaction(faction) {
      for (const m of factionMaterials) m.color.setHex(PALETTE.factions[faction]);
    },
    update(dt, t) {
      if (rotor) rotor.rotation.z += dt * 1.4;
      for (const s of steam) {
        const k = (t * 0.25 + s.phase * 0.13) % 1; // 0..1 rising cycle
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
    },
  };
}
