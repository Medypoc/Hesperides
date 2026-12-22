/** Земля, дороги, вода и трава. Сетка земли разбита на участки по 256 м: камера отсекает далёкие. */
import * as THREE from 'three';
import { flat, Builder } from './build';
import { CELL, CELLS, HALF, N, type Terrain } from '../sim/terrain';
import { smooth } from '../sim/math';
import { TOWNS, POIS, keys } from '../sim/data';
import { Rng } from '../sim/rng';

const hex = (h: number) => new THREE.Color(h);
const COAST = hex(0x7d8f78), COAST2 = hex(0x91a084), PLAIN = hex(0xb89d55), PLAIN2 = hex(0xc9ad62), SAND = hex(0xcfc09a), MUD = hex(0x6a5238), ROCK = hex(0x7f8589), SNOW = hex(0xc9d2d4), DEEP = hex(0x4c6a69), YARD = hex(0xa08c6b), BURNT = hex(0x5b4b40), BANK = hex(0x7f9150), SOIL = hex(0x7a5c3e);

export function groundColor(t: Terrain, x: number, z: number, slope: number, out: THREE.Color): THREE.Color {
  const h = t.height(x, z), d = x - t.shore(z), n = t.noise(x / 17, z / 17), m = t.noise(x / 70, z / 70);
  const k = smooth(180, 1100, d + m * 160);
  out.copy(n > 0 ? COAST : COAST2).lerp(n > 0.1 ? PLAIN : PLAIN2, k);
  out.multiplyScalar(0.95 + m * 0.09);
  if (d < 52) out.lerp(SAND, smooth(52, 26, d));
  if (h < 0) out.lerp(DEEP, smooth(0, -3, h));
  if (t.mud(x, z) && d > 42) out.lerp(MUD, 0.8);
  if (slope > 0.42 || h > 52) out.lerp(ROCK, Math.max(smooth(0.42, 0.72, slope), smooth(52, 72, h)));
  if (h > 88) out.lerp(SNOW, smooth(88, 108, h));
  const rv = t.riverDist(x, z); if (rv < 34) out.lerp(BANK, smooth(34, 12, rv) * 0.75); if (rv < 9) out.lerp(MUD, smooth(9, 5, rv) * 0.7);
  for (const f of t.fields) { const a = Math.cos(f.rot), b = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * a - dz * b) < f.w / 2 && Math.abs(dx * b + dz * a) < f.d / 2) out.lerp(SOIL, 0.75); }
  for (const id of keys(TOWNS)) { const q = Math.hypot(TOWNS[id].x - x, TOWNS[id].z - z); if (q < 84) out.lerp(YARD, smooth(84, 52, q) * 0.85); }
  const g = Math.hypot(POIS.grove.x - x, POIS.grove.z - z); if (g < 34) out.lerp(BURNT, smooth(34, 24, g));
  return out;
}

export function buildGround(t: Terrain): THREE.Group {
  const root = new THREE.Group(), n = 12, chunk = CELLS / n, c = new THREE.Color();
  for (let cj = 0; cj < n; cj++) for (let ci = 0; ci < n; ci++) {
    const pos = new Float32Array(chunk * chunk * 18), col = new Float32Array(chunk * chunk * 18); let o = 0;
    for (let j = cj * chunk; j < (cj + 1) * chunk; j++) for (let i = ci * chunk; i < (ci + 1) * chunk; i++) {
      const P = (a: number, b: number) => [a * CELL - HALF, t.heights[b * N + a]!, b * CELL - HALF] as const;
      const A = P(i, j), B = P(i + 1, j), D = P(i, j + 1), E = P(i + 1, j + 1);
      for (const tri of [[A, D, E], [A, E, B]]) {
        const cx = (tri[0]![0] + tri[1]![0] + tri[2]![0]) / 3, cz = (tri[0]![2] + tri[1]![2] + tri[2]![2]) / 3;
        const ys = tri.map((p) => p[1]), slope = (Math.max(...ys) - Math.min(...ys)) / CELL;
        groundColor(t, cx, cz, slope, c).multiplyScalar(0.955 + t.noise(cx * 3.7, cz * 3.7) * 0.055);
        for (const p of tri) { pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2]; col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; o += 3; }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, flat); m.receiveShadow = true; root.add(m);
  }
  root.add(buildRoads(t), tufts(t), riverMesh(t));
  return root;
}

function buildRoads(t: Terrain): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color();
  for (const r of t.roads) {
    const L = r.pts, across = 6, row = (i: number) => {
      const a = L[Math.max(0, i - 1)]!, b = L[Math.min(L.length - 1, i + 1)]!, p = L[i]!, len = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
      return Array.from({ length: across + 1 }, (_, k) => { const e = (k / across - 0.5) * (r.width + (k === 0 || k === across ? t.noise(i * 0.7, k) * 0.9 : 0)), x = p.x + nx * e, z = p.z + nz * e; return [x, t.height(x, z) + 0.09, z] as const; });
    };
    let prev = row(0);
    for (let i = 1; i < L.length; i++) {
      const cur = row(i);
      for (let k = 0; k < across; k++) {
        const rut = k === 1 || k === across - 2, base = r.id === 'main' ? (rut ? 0x7c6c57 : 0x978669) : rut ? 0x7a6244 : 0x927a53;
        for (const tri of [[prev[k]!, cur[k + 1]!, prev[k + 1]!], [prev[k]!, cur[k]!, cur[k + 1]!]]) {
          c.setHex(base).multiplyScalar(0.96 + t.noise(i * 1.7 + k, k * 3.1) * 0.05);
          for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); }
        }
      }
      prev = cur;
    }
  }
  // Площадь в центре города сводит дороги вместе.
  for (const id of keys(TOWNS)) for (const [r0, r1, base] of [[0, 6, 0xa08d6f], [6, 11, 0x978669], [11, 15.5, 0x8a7960]] as const) for (let k = 0; k < 20; k++) {
    const P = (r: number, a: number) => { const q = (a / 20) * Math.PI * 2, x = TOWNS[id].x + Math.cos(q) * r, z = TOWNS[id].z + Math.sin(q) * r; return [x, t.height(x, z) + 0.13, z] as const; };
    for (const tri of [[P(r0, k), P(r1, k + 1), P(r1, k)], [P(r0, k), P(r0, k + 1), P(r1, k + 1)]]) { c.setHex(base).multiplyScalar(0.95 + ((k * 7) % 5) * 0.02); for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true;
  return m;
}

function riverMesh(t: Terrain): THREE.Mesh {
  const pos: number[] = [], P = t.river, edge = (i: number, s: number) => { const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z), p = P[i]!; return [p.x + ((b.z - a.z) / l) * s * 9, p.y, p.z - ((b.x - a.x) / l) * s * 9]; };
  for (let i = 1; i < P.length; i++) { const a = edge(i - 1, -1), b = edge(i - 1, 1), c = edge(i, -1), d = edge(i, 1); pos.push(...a, ...b, ...d, ...a, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x4f979c, flatShading: true, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
}

/** Мелкая трава: без неё на ровном поле не чувствуется скорость. */
function tufts(t: Terrain): THREE.Group {
  const root = new THREE.Group(), rng = new Rng(77), g = new Builder().cone(0.16, 0.7, 0, 0.3, 0, 0xffffff, 3, 0.2).cone(0.13, 0.5, 0.25, 0.2, 0.1, 0xe8e8e8, 3, -0.2, 0, -0.3).geo();
  const cells = new Map<number, [number, number][]>();
  for (let i = 0; i < 64000; i++) { const x = rng.range(-1080, 1440), z = rng.range(-1420, 1420), s = t.surface(x, z); if (s !== 'grass' && s !== 'mud') continue; const k = Math.floor((x + HALF) / 384) * 10 + Math.floor((z + HALF) / 384); const l = cells.get(k); if (l) l.push([x, z]); else cells.set(k, [[x, z]]); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  for (const l of cells.values()) {
    const im = new THREE.InstancedMesh(g, flat, l.length);
    l.forEach(([x, z], i) => { const s = rng.range(0.7, 1.7); m.compose(new THREE.Vector3(x, t.height(x, z), z), q.setFromAxisAngle(up, rng.range(0, 6)), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m); im.setColorAt(i, groundColor(t, x, z, 0, c).multiplyScalar(rng.range(0.72, 1.18))); });
    im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
  }
  return root;
}

export class Water {
  mesh: THREE.Mesh; private base: Float32Array;
  constructor() {
    const g = new THREE.PlaneGeometry(700, 2000, 40, 110); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x3f7f86, flatShading: true, transparent: true, opacity: 0.86 }));
    this.mesh.position.set(-HALF + 180, 0, 0); this.base = (g.getAttribute('position').array as Float32Array).slice();
  }
  /** Плоскость моря едет вдоль берега вслед за игроком. */
  step(t: number, z0: number) {
    this.mesh.position.z = Math.round(z0 / 40) * 40;
    const p = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = this.base[i * 3]!, z = this.base[i * 3 + 2]!; p.setY(i, Math.sin(x * 0.12 + t * 0.9) * 0.22 + Math.sin(z * 0.09 - t * 0.7 + x * 0.05) * 0.2 - 0.1); }
    p.needsUpdate = true;
  }
}
