import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PALETTE, type FactionId } from "./palette";
import { GRID_SIZE, tileToWorld, worldToTile } from "./sim/grid";
import { createTerrain } from "./render/terrain";
import { loadBuilding, type BuildingView } from "./render/models";
import { BUILDING_DEFS, buildingAt, footprintCenter, type BuildingType, type Placement } from "./sim/buildings";

/** Starting map layout (sim data). */
const PLACEMENTS: Placement[] = [
  { type: "wind_turbine", i: 8, j: 8 },
  { type: "refinery", i: 3, j: 10 },
  { type: "nuclear_plant", i: 11, j: 3 },
];
/** Render-only tweaks per model (models face the camera by default). */
const MODEL_TWEAKS: Partial<Record<BuildingType, { scale?: number; rotationY?: number }>> = {
  wind_turbine: { rotationY: Math.PI / 4 }, // rotor faces the camera
};
const VIEW_HEIGHT = 16; // world units visible vertically at zoom 1

const app = document.getElementById("app")!;
const tileLabel = document.getElementById("tile")!;

// ---- renderer / scene ----
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.background);

// ---- true isometric camera: orthographic, looking down the (1,1,1) diagonal ----
const target = new THREE.Vector3(0, 0.4, 0);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
camera.position.copy(target).add(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(60));
camera.zoom = 0.85;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  camera.left = (-VIEW_HEIGHT * aspect) / 2;
  camera.right = (VIEW_HEIGHT * aspect) / 2;
  camera.top = VIEW_HEIGHT / 2;
  camera.bottom = -VIEW_HEIGHT / 2;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener("resize", resize);
resize();

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(target);
controls.enableRotate = false; // keep the isometric angle fixed
controls.screenSpacePanning = true;
controls.enableDamping = true;
controls.minZoom = 0.5;
controls.maxZoom = 4;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
controls.update();

// ---- lights (soft key from screen top-left, warm sky / sand bounce) ----
scene.add(new THREE.HemisphereLight(0xfff3dd, 0xb08a5a, 1.0));
const sun = new THREE.DirectionalLight(0xfff0d0, 2.4);
sun.position.set(-8, 16, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.near = 1; sc.far = 60;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);

// ---- world ----
const terrain = createTerrain(PLACEMENTS.map((p) => footprintCenter(p)));
scene.add(terrain.group);

const highlight = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: PALETTE.highlight, transparent: true, opacity: 0.35, depthWrite: false }),
);
highlight.visible = false;
scene.add(highlight);

let faction: FactionId = "octopus";
const views: BuildingView[] = [];

for (const p of PLACEMENTS) {
  const def = BUILDING_DEFS[p.type];
  loadBuilding(`${import.meta.env.BASE_URL}${def.model}`)
    .then((v) => {
      const c = footprintCenter(p);
      const tweak = MODEL_TWEAKS[p.type] ?? {};
      v.object.scale.setScalar(tweak.scale ?? 1);
      v.object.rotation.y = tweak.rotationY ?? 0;
      v.object.position.set(c.x, terrain.heightAt(c.x, c.z), c.z);
      v.setFaction(faction);
      scene.add(v.object);
      views.push(v);
    })
    .catch((err) => {
      console.error(err);
      tileLabel.textContent = `Failed to load ${def.model}`;
    });
}

// ---- factions ----
const buttons = document.querySelectorAll<HTMLButtonElement>("#factions button");
function setFaction(f: FactionId) {
  faction = f;
  views.forEach((v) => v.setFaction(f));
  buttons.forEach((b) => b.classList.toggle("active", b.dataset.faction === f));
}
buttons.forEach((b) => b.addEventListener("click", () => setFaction(b.dataset.faction as FactionId)));
window.addEventListener("keydown", (e) => {
  if (e.key === "1") setFaction("octopus");
  if (e.key === "2") setFaction("kraken");
});

// ---- hover tile ----
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener("pointermove", (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(terrain.top)[0];
  const tile = hit ? worldToTile(hit.point.x, hit.point.z) : null;
  if (!tile) {
    highlight.visible = false;
    tileLabel.textContent = "TILE —";
    return;
  }
  const c = tileToWorld(tile.i, tile.j);
  highlight.position.set(c.x, terrain.heightAt(c.x, c.z) + 0.04, c.z);
  highlight.visible = true;
  const b = buildingAt(PLACEMENTS, tile.i, tile.j);
  tileLabel.textContent = `TILE ${tile.i},${tile.j}${b ? " · " + BUILDING_DEFS[b.type].name.toUpperCase() : ""}`;
});

// ---- loop ----
let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  for (const v of views) v.update(dt, now / 1000);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

console.info(`Octopus RTS — ${GRID_SIZE}x${GRID_SIZE} map`);
