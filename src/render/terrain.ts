import * as THREE from "three";
import { PALETTE } from "../palette";
import { GRID_SIZE, type WorldXZ } from "../sim/grid";

const N = GRID_SIZE;
/** Depth (world units) of the visible earth layers under the map. */
const STRATA_DEPTHS = [0, -0.5, -1.0, -1.5];

function hash(ix: number, iy: number): number {
  const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export interface Terrain {
  group: THREE.Group;
  /** Top surface only (use for raycasting). */
  top: THREE.Mesh;
  /** Ground height at a world (x, z) position. */
  heightAt(x: number, z: number): number;
}

/** Faceted, flat-shaded diorama slab: dune-like top, grid lines, and layered earth walls. */
export function createTerrain(flatAreas: WorldXZ[] = []): Terrain {
  // Vertex heights, (N+1) x (N+1), indexed [iz][ix].
  const H: number[][] = [];
  for (let iz = 0; iz <= N; iz++) {
    const row: number[] = [];
    for (let ix = 0; ix <= N; ix++) {
      const x = ix - N / 2;
      const z = iz - N / 2;
      let h = 0.06 + 0.42 * valueNoise(x * 0.22, z * 0.22) + 0.1 * valueNoise(x * 0.65 + 9, z * 0.65 + 4);
      for (const f of flatAreas) {
        const d = Math.hypot(x - f.x, z - f.z);
        const keep = smooth(Math.min(1, Math.max(0, (d - 1.4) / 2.4)));
        h = 0.12 + (h - 0.12) * keep;
      }
      row.push(h);
    }
    H.push(row);
  }

  const vx = (ix: number) => ix - N / 2;
  const vz = (iz: number) => iz - N / 2;

  const heightAt = (x: number, z: number): number => {
    const fx = Math.min(Math.max(x + N / 2, 0), N - 1e-6);
    const fz = Math.min(Math.max(z + N / 2, 0), N - 1e-6);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = H[iz][ix];
    const h10 = H[iz][ix + 1];
    const h01 = H[iz + 1][ix];
    const h11 = H[iz + 1][ix + 1];
    return h00 * (1 - tx) * (1 - tz) + h10 * tx * (1 - tz) + h01 * (1 - tx) * tz + h11 * tx * tz;
  };

  // ---- top surface ----
  const topPos: number[] = [];
  const topCol: number[] = [];
  const tmp = new THREE.Color();
  const pushTri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, ci: number, jitter: number) => {
    const avgH = (a.y + b.y + c.y) / 3;
    tmp.setHex(PALETTE.sand[ci]).multiplyScalar(0.94 + avgH * 0.2 + (jitter - 0.5) * 0.05);
    for (const p of [a, b, c]) {
      topPos.push(p.x, p.y, p.z);
      topCol.push(tmp.r, tmp.g, tmp.b);
    }
  };
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const p00 = new THREE.Vector3(vx(ix), H[iz][ix], vz(iz));
      const p10 = new THREE.Vector3(vx(ix + 1), H[iz][ix + 1], vz(iz));
      const p01 = new THREE.Vector3(vx(ix), H[iz + 1][ix], vz(iz + 1));
      const p11 = new THREE.Vector3(vx(ix + 1), H[iz + 1][ix + 1], vz(iz + 1));
      const r1 = hash(ix * 3 + 1, iz * 5 + 2);
      const r2 = hash(ix * 7 + 3, iz * 11 + 5);
      const c1 = Math.floor(r1 * PALETTE.sand.length);
      const c2 = Math.floor(r2 * PALETTE.sand.length);
      if ((ix + iz) % 2 === 0) {
        pushTri(p00, p01, p11, c1, r1);
        pushTri(p00, p11, p10, c2, r2);
      } else {
        pushTri(p00, p01, p10, c1, r1);
        pushTri(p10, p01, p11, c2, r2);
      }
    }
  }
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute("position", new THREE.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute("color", new THREE.Float32BufferAttribute(topCol, 3));
  topGeo.computeVertexNormals(); // non-indexed => flat normals
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
  const top = new THREE.Mesh(topGeo, material);
  top.receiveShadow = true;
  top.name = "terrain_top";

  // ---- grid lines ----
  const linePos: number[] = [];
  const lift = 0.015;
  for (let iz = 0; iz <= N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      linePos.push(vx(ix), H[iz][ix] + lift, vz(iz), vx(ix + 1), H[iz][ix + 1] + lift, vz(iz));
    }
  }
  for (let ix = 0; ix <= N; ix++) {
    for (let iz = 0; iz < N; iz++) {
      linePos.push(vx(ix), H[iz][ix] + lift, vz(iz), vx(ix), H[iz + 1][ix] + lift, vz(iz + 1));
    }
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
  const grid = new THREE.LineSegments(
    lineGeo,
    new THREE.LineBasicMaterial({ color: PALETTE.grid, transparent: true, opacity: 0.22 }),
  );
  grid.name = "terrain_grid";

  // ---- layered side walls ----
  const wallPos: number[] = [];
  const wallCol: number[] = [];
  const pushQuad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hex: number, shade: number) => {
    tmp.setHex(hex).multiplyScalar(shade);
    for (const p of [a, b, c, a, c, d]) {
      wallPos.push(p.x, p.y, p.z);
      wallCol.push(tmp.r, tmp.g, tmp.b);
    }
  };
  const wall = (pt: (k: number) => { x: number; z: number; h: number }) => {
    for (let k = 0; k < N; k++) {
      const a = pt(k);
      const b = pt(k + 1);
      const jitter = 0.94 + hash(k * 13 + 7, a.x * 3 + a.z * 5) * 0.1;
      // band 0: from the terrain surface down to y=0, sand coloured
      pushQuad(
        new THREE.Vector3(a.x, a.h, a.z),
        new THREE.Vector3(b.x, b.h, b.z),
        new THREE.Vector3(b.x, STRATA_DEPTHS[0], b.z),
        new THREE.Vector3(a.x, STRATA_DEPTHS[0], a.z),
        PALETTE.sand[1],
        jitter,
      );
      for (let s = 0; s < 3; s++) {
        pushQuad(
          new THREE.Vector3(a.x, STRATA_DEPTHS[s], a.z),
          new THREE.Vector3(b.x, STRATA_DEPTHS[s], b.z),
          new THREE.Vector3(b.x, STRATA_DEPTHS[s + 1], b.z),
          new THREE.Vector3(a.x, STRATA_DEPTHS[s + 1], a.z),
          PALETTE.strata[s],
          jitter,
        );
      }
    }
  };
  wall((k) => ({ x: vx(k), z: vz(0), h: H[0][k] }));
  wall((k) => ({ x: vx(k), z: vz(N), h: H[N][k] }));
  wall((k) => ({ x: vx(0), z: vz(k), h: H[k][0] }));
  wall((k) => ({ x: vx(N), z: vz(k), h: H[k][N] }));
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute("color", new THREE.Float32BufferAttribute(wallCol, 3));
  wallGeo.computeVertexNormals();
  const walls = new THREE.Mesh(
    wallGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
  );
  walls.receiveShadow = true;
  walls.name = "terrain_walls";

  const group = new THREE.Group();
  group.name = "terrain";
  group.add(top, grid, walls);
  return { group, top, heightAt };
}
