import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PALETTE, type FactionId } from "../palette";

export interface Turbine {
  object: THREE.Group;
  /** Pivot at the hub; spin it around its local Z axis. */
  rotor: THREE.Object3D;
  setFaction(faction: FactionId): void;
}

const loader = new GLTFLoader();

/**
 * Loads the wind turbine GLB (see docs/assets.md). Conventions from the Blender export:
 * 1 unit = 1 tile, origin at the base centre, node `rotor` pivots at the hub, material `faction` is the team colour.
 */
export async function loadTurbine(url: string): Promise<Turbine> {
  const gltf = await loader.loadAsync(url);
  const object = gltf.scene;
  const factionMaterials: THREE.MeshStandardMaterial[] = [];

  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    const mat = (child.material as THREE.MeshStandardMaterial).clone(); // own materials per instance
    mat.flatShading = true;
    child.material = mat;
    if (mat.name === "faction") factionMaterials.push(mat);
  });

  const rotor = object.getObjectByName("rotor");
  if (!rotor) throw new Error("wind_turbine.glb: node 'rotor' not found");

  const group = new THREE.Group();
  group.add(object);

  return {
    object: group,
    rotor,
    setFaction(faction) {
      for (const m of factionMaterials) m.color.setHex(PALETTE.factions[faction]);
    },
  };
}
