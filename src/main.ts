import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PALETTE } from "./palette";
import { GRID_SIZE, tileToWorld, worldToTile, type WorldXZ } from "./sim/grid";
import { BUILDING_DEFS, buildingAt, footprintCenter, type BuildingType, type Placement } from "./sim/buildings";
import { TEAMS, TEAM_IDS } from "./sim/teams";
import { pickTarget, stepUnits, UNIT_DEFS, type Unit } from "./sim/units";
import { createTerrain } from "./render/terrain";
import { loadModel, type ModelView } from "./render/models";

/** Starting map layout (sim data): one HQ per team, 1v1v1. */
const PLACEMENTS: Placement[] = [
  { type: "wind_turbine", team: "okpus", i: 8, j: 8 },
  { type: "refinery", team: "tadmor", i: 3, j: 10 },
  { type: "nuclear_plant", team: "chernob", i: 11, j: 3 },
];
const UNITS_PER_TEAM = 4;
/** Render-only tweaks per model (models face the camera by default). */
const MODEL_TWEAKS: Partial<Record<BuildingType, { scale?: number; rotationY?: number }>> = {
  wind_turbine: { rotationY: Math.PI / 4 }, // rotor faces the camera
};
const UNIT_SCALE = 1.3;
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
controls.maxZoom = 5;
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

// ---- terrain ----
const terrain = createTerrain(PLACEMENTS.map((p) => footprintCenter(p)));
scene.add(terrain.group);

const highlight = new THREE.Mesh(
  new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: PALETTE.highlight, transparent: true, opacity: 0.35, depthWrite: false }),
);
highlight.visible = false;
scene.add(highlight);

// ---- buildings ----
const buildingViews: ModelView[] = [];
for (const p of PLACEMENTS) {
  const def = BUILDING_DEFS[p.type];
  loadModel(`${import.meta.env.BASE_URL}${def.model}`)
    .then((v) => {
      const c = footprintCenter(p);
      const tweak = MODEL_TWEAKS[p.type] ?? {};
      v.object.scale.setScalar(tweak.scale ?? 1);
      v.object.rotation.y = tweak.rotationY ?? 0;
      v.object.position.set(c.x, terrain.heightAt(c.x, c.z), c.z);
      v.setTeam(p.team);
      scene.add(v.object);
      buildingViews.push(v);
    })
    .catch((err) => {
      console.error(err);
      tileLabel.textContent = `Failed to load ${def.model}`;
    });
}

// ---- units (sim state + views) ----
const rng = Math.random;
const walkable = (p: WorldXZ) => {
  const t = worldToTile(p.x, p.z);
  return t !== null && buildingAt(PLACEMENTS, t.i, t.j) === null;
};
const units: Unit[] = [];
for (const team of TEAM_IDS) {
  const hq = PLACEMENTS.find((p) => p.team === team)!;
  const home = footprintCenter(hq);
  for (let k = 0; k < UNITS_PER_TEAM; k++) {
    const start = pickTarget(home, rng, walkable);
    units.push({ id: units.length, type: TEAMS[team].unit, team, pos: start, home, target: start, wait: rng() * 2 });
  }
}
const unitViews = new Map<number, ModelView>();
for (const u of units) {
  loadModel(`${import.meta.env.BASE_URL}${UNIT_DEFS[u.type].model}`)
    .then((v) => {
      v.object.scale.setScalar(UNIT_SCALE);
      v.setTeam(u.team);
      scene.add(v.object);
      unitViews.set(u.id, v);
    })
    .catch((err) => console.error(err));
}

// ---- team legend ----
const legend = document.getElementById("teams")!;
legend.innerHTML = TEAM_IDS.map(
  (id) => `<span class="team"><i style="background:#${PALETTE.teams[id].toString(16).padStart(6, "0")}"></i>${TEAMS[id].name.toUpperCase()}</span>`,
).join("");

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
  tileLabel.textContent = `TILE ${tile.i},${tile.j}${b ? ` · ${TEAMS[b.team].name.toUpperCase()} ${BUILDING_DEFS[b.type].name.toUpperCase()}` : ""}`;
});

// ---- loop ----
let last = performance.now();
function frame(now: number) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;

  stepUnits(units, dt, rng, walkable);
  for (const u of units) {
    const v = unitViews.get(u.id);
    if (!v) continue;
    const moving = u.wait <= 0;
    const dx = u.target.x - u.pos.x;
    const dz = u.target.z - u.pos.z;
    if (moving && Math.hypot(dx, dz) > 1e-3) {
      const want = Math.atan2(dx, dz); // models face +Z
      let diff = want - v.object.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      v.object.rotation.y += diff * Math.min(1, dt * 8);
    }
    v.object.position.set(u.pos.x, terrain.heightAt(u.pos.x, u.pos.z), u.pos.z);
    v.update(dt, t, moving);
  }
  for (const v of buildingViews) v.update(dt, t);

  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

console.info(`Octopus RTS — ${GRID_SIZE}x${GRID_SIZE} map, teams: ${TEAM_IDS.join(" / ")}`);
