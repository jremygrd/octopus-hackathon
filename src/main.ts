import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PALETTE, type FactionId } from "./palette";
import { GRID_SIZE, tileToWorld, worldToTile } from "./sim/grid";
import { createTerrain } from "./render/terrain";
import { loadTurbine } from "./render/models";

const TURBINE_TILE = { i: 8, j: 8 };
const TURBINE_SCALE = 1.0; // GLB is ~4 tiles tall: a landmark building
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
const turbineWorld = tileToWorld(TURBINE_TILE.i, TURBINE_TILE.j);
const terrain = createTerrain([turbineWorld]);
scene.add(terrain.group);

const highlight = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: PALETTE.highlight, transparent: true, opacity: 0.35, depthWrite: false }),
);
highlight.visible = false;
scene.add(highlight);

let faction: FactionId = "octopus";
let turbine: Awaited<ReturnType<typeof loadTurbine>> | null = null;

loadTurbine(`${import.meta.env.BASE_URL}models/wind_turbine.glb`)
  .then((t) => {
    t.object.scale.setScalar(TURBINE_SCALE);
    t.object.position.set(turbineWorld.x, terrain.heightAt(turbineWorld.x, turbineWorld.z), turbineWorld.z);
    t.object.rotation.y = Math.PI / 4; // rotor faces the camera
    t.setFaction(faction);
    scene.add(t.object);
    turbine = t;
  })
  .catch((err) => {
    console.error(err);
    tileLabel.textContent = "Failed to load wind_turbine.glb";
  });

// ---- factions ----
const buttons = document.querySelectorAll<HTMLButtonElement>("#factions button");
function setFaction(f: FactionId) {
  faction = f;
  turbine?.setFaction(f);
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
  const isTurbine = tile.i === TURBINE_TILE.i && tile.j === TURBINE_TILE.j;
  tileLabel.textContent = `TILE ${tile.i},${tile.j}${isTurbine ? " · WIND TURBINE" : ""}`;
});

// ---- loop ----
let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (turbine) turbine.rotor.rotation.z += dt * 1.4;
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

console.info(`Octopus RTS — ${GRID_SIZE}x${GRID_SIZE} map`);
