// Rendering only: faceted low-poly desert slab (dunes, tile grid, layered earth walls).
// Grid coordinates (x, y) map to world (x, height, y); the map spans [0, size] on both axes.
import * as THREE from 'three';

const SAND = [0xe2b878, 0xd9ab68, 0xe9c58a, 0xcf9f5c];
const STRATA = [0xd9ab68, 0xb98450, 0x8a5e3b];
const STRATA_DEPTHS = [0, -0.8, -1.6, -2.4];
const GRID_COLOR = 0x7a5a2c;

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
  /** Top surface only (raycast target). */
  top: THREE.Mesh;
  heightAt(x: number, y: number): number;
}

/** Builds the map. `flatAreas` (grid coords) are levelled so bases sit flat. */
export function createTerrain(size: number, flatAreas: { x: number; y: number }[] = []): Terrain {
  const H: number[][] = [];
  for (let iy = 0; iy <= size; iy++) {
    const row: number[] = [];
    for (let ix = 0; ix <= size; ix++) {
      let h = 0.06 + 0.9 * valueNoise(ix * 0.08, iy * 0.08) + 0.15 * valueNoise(ix * 0.4 + 9, iy * 0.4 + 4);
      for (const f of flatAreas) {
        const d = Math.hypot(ix - f.x, iy - f.y);
        const keep = smooth(Math.min(1, Math.max(0, (d - 4) / 4)));
        h = 0.2 + (h - 0.2) * keep;
      }
      row.push(h);
    }
    H.push(row);
  }

  const heightAt = (x: number, y: number): number => {
    const fx = Math.min(Math.max(x, 0), size - 1e-6);
    const fy = Math.min(Math.max(y, 0), size - 1e-6);
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    return (
      H[iy][ix] * (1 - tx) * (1 - ty) + H[iy][ix + 1] * tx * (1 - ty) + H[iy + 1][ix] * (1 - tx) * ty + H[iy + 1][ix + 1] * tx * ty
    );
  };

  // top surface: two flat-shaded triangles per tile, sand colours jittered per triangle
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const tri = (a: number[], b: number[], d: number[], seed: number) => {
    const avg = (a[1] + b[1] + d[1]) / 3;
    c.setHex(SAND[Math.floor(seed * SAND.length)]).multiplyScalar(0.94 + avg * 0.12 + (seed - 0.5) * 0.05);
    for (const p of [a, b, d]) {
      pos.push(p[0], p[1], p[2]);
      col.push(c.r, c.g, c.b);
    }
  };
  for (let iy = 0; iy < size; iy++) {
    for (let ix = 0; ix < size; ix++) {
      const p00 = [ix, H[iy][ix], iy];
      const p10 = [ix + 1, H[iy][ix + 1], iy];
      const p01 = [ix, H[iy + 1][ix], iy + 1];
      const p11 = [ix + 1, H[iy + 1][ix + 1], iy + 1];
      const r1 = hash(ix * 3 + 1, iy * 5 + 2);
      const r2 = hash(ix * 7 + 3, iy * 11 + 5);
      if ((ix + iy) % 2 === 0) {
        tri(p00, p01, p11, r1);
        tri(p00, p11, p10, r2);
      } else {
        tri(p00, p01, p10, r1);
        tri(p10, p01, p11, r2);
      }
    }
  }
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  topGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  topGeo.computeVertexNormals();
  const top = new THREE.Mesh(
    topGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 })
  );
  top.receiveShadow = true;

  // grid lines following the surface
  const lines: number[] = [];
  const lift = 0.02;
  for (let iy = 0; iy <= size; iy++)
    for (let ix = 0; ix < size; ix++) lines.push(ix, H[iy][ix] + lift, iy, ix + 1, H[iy][ix + 1] + lift, iy);
  for (let ix = 0; ix <= size; ix++)
    for (let iy = 0; iy < size; iy++) lines.push(ix, H[iy][ix] + lift, iy, ix, H[iy + 1][ix] + lift, iy + 1);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const grid = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: GRID_COLOR, transparent: true, opacity: 0.14 }));

  // layered earth walls around the slab
  const wp: number[] = [];
  const wc: number[] = [];
  const quad = (a: number[], b: number[], d: number[], e: number[], hex: number, shade: number) => {
    c.setHex(hex).multiplyScalar(shade);
    for (const p of [a, b, d, a, d, e]) {
      wp.push(p[0], p[1], p[2]);
      wc.push(c.r, c.g, c.b);
    }
  };
  const wall = (pt: (k: number) => [number, number, number]) => {
    for (let k = 0; k < size; k++) {
      const [ax, ah, az] = pt(k);
      const [bx, bh, bz] = pt(k + 1);
      const shade = 0.94 + hash(k * 13 + 7, ax * 3 + az * 5) * 0.1;
      quad([ax, ah, az], [bx, bh, bz], [bx, STRATA_DEPTHS[0], bz], [ax, STRATA_DEPTHS[0], az], SAND[1], shade);
      for (let s = 0; s < 3; s++) {
        quad(
          [ax, STRATA_DEPTHS[s], az],
          [bx, STRATA_DEPTHS[s], bz],
          [bx, STRATA_DEPTHS[s + 1], bz],
          [ax, STRATA_DEPTHS[s + 1], az],
          STRATA[s],
          shade
        );
      }
    }
  };
  wall(k => [k, H[0][k], 0]);
  wall(k => [k, H[size][k], size]);
  wall(k => [0, H[k][0], k]);
  wall(k => [size, H[k][size], k]);
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  wallGeo.computeVertexNormals();
  const walls = new THREE.Mesh(
    wallGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide })
  );

  const group = new THREE.Group();
  group.add(top, grid, walls);
  return { group, top, heightAt };
}
