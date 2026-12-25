/** Земля, дороги, вода и трава. Земля разбита на участки по 128 м: за кадром они не рисуются, вдали сетка вдвое реже. */
import { ARENAS } from '../sim/arenas';
import * as THREE from 'three';
import { LANDS } from '../sim/lands';
import type { Ledge } from '../sim/ledge';
import { Builder } from './build';
import { S, cliffs, ground, paving } from './surface';
import { CELL, type P2, type Terrain } from '../sim/terrain';
import { dist2, smooth } from '../sim/math';
import { TOWNS, POIS, type TownId } from '../sim/data';
import { Rng } from '../sim/rng';
import { Scatter } from './scatter';

const hex = (h: number) => new THREE.Color(h);
const COAST = hex(0x7d8f78), COAST2 = hex(0x91a084), PLAIN = hex(0xb89d55), PLAIN2 = hex(0xc9ad62), SAND = hex(0xcfc09a), MUD = hex(0x6a5238), ROCK = hex(0x7f8589), SNOW = hex(0xc9d2d4), DEEP = hex(0x4c6a69), BURNT = hex(0x5b4b40), BANK = hex(0x7f9150), SOIL = hex(0x7a5c3e);
/** Нагорье: на севере красная глина и охра, на юге тёмная хвоя. */
const CLAY = hex(0xa5583a), CLAY2 = hex(0xb96b43), OCHRE = hex(0xc08a50), DRY = hex(0xc0a058), DRY2 = hex(0xab8d48), CLIFF = hex(0x8a5040);

/** Земля в городах: брусчатка порта, пыль и нефть промысла, серый щебень форта, красная глина, стриженый газон. */
const STREET: Record<TownId, [THREE.Color, THREE.Color]> = { port: [hex(0x8d8b84), hex(0x7d7c78)], wells: [hex(0xa88a5c), hex(0x6f5a42)], crown: [hex(0xaaa796), hex(0x9a988a)], copper: [hex(0xa64f32), hex(0x7c4334)], evergreen: [hex(0x6f9c52), hex(0x7aa85a)] };
/** Пыль и известь мёртвого города. */
const ASH = hex(0x8f7a62), ASH2 = hex(0x7a6653), YARD = hex(0xa09480), YARD2 = hex(0x8d8370);
/** Мощение улиц: два цвета плит и край. */
const PAVE: Record<TownId, [number, number, number]> = { port: [0x9a948a, 0x86827b, 0xc9c0ac], wells: [0x9c7a50, 0x8c6b44, 0x8c6b44], crown: [0xc9c0a4, 0xbbb196, 0x8f8f88], copper: [0xd08a60, 0xc07a54, 0x8a4a34], evergreen: [0xf0e8d6, 0xe0d6c0, 0xb8ad96] };
/** Чем вымощены улицы. */
const BED: Record<TownId, number> = { port: S.cobble, wells: S.wood, crown: S.gravel, copper: S.soil, evergreen: S.stone };
/** Выжженный круг у дерева на нагорье. */
const OLD = { x: LANDS.high.x + LANDS.high.scenery.tree!.x, z: LANDS.high.z + LANDS.high.scenery.tree!.z };
export function groundColor(t: Terrain, x: number, z: number, slope: number, out: THREE.Color): THREE.Color {
  const h = t.height(x, z), d = x - t.shore(z), n = t.noise(x / 17, z / 17), m = t.noise(x / 70, z / 70);
  const high = t.land === 'high';
  if (high) out.copy(n > 0 ? CLAY : CLAY2).lerp(OCHRE, smooth(-0.1, 0.8, m) * 0.6).lerp(n > 0.1 ? DRY : DRY2, smooth(-310, 600, z + m * 360)); else out.copy(n > 0 ? COAST : COAST2).lerp(n > 0.1 ? PLAIN : PLAIN2, smooth(180, 1100, d + m * 160));
  out.multiplyScalar(0.95 + m * 0.09);
  if (d < 52) out.lerp(SAND, smooth(52, 26, d));
  if (h < 0) out.lerp(DEEP, smooth(0, -3, h));
  if (t.mud(x, z) && d > 42) out.lerp(MUD, 0.8);
  if (slope > 0.42 || h > 52) out.lerp(high ? CLIFF : ROCK, Math.max(smooth(0.42, 0.72, slope), smooth(52, 72, h)));
  if (h > 88) out.lerp(SNOW, smooth(88, 108, h));
  const rv = t.riverDist(x, z); if (rv < 34) out.lerp(BANK, smooth(34, 12, rv) * 0.75); if (rv < 9) out.lerp(MUD, smooth(9, 5, rv) * 0.7);
  for (const f of t.fields) { const a = Math.cos(f.rot), b = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * a - dz * b) < f.w / 2 && Math.abs(dx * b + dz * a) < f.d / 2) out.lerp(SOIL, 0.75); }
  for (const id of t.towns) { const q = Math.hypot(TOWNS[id].x - x, TOWNS[id].z - z); if (q < 84) out.lerp(n > 0.25 ? STREET[id][1] : STREET[id][0], id === 'evergreen' ? smooth(108, 96, q) * 0.9 : smooth(92, 62, q) * 0.9); }
  if (t.waste) { const q = Math.hypot(t.waste.x - x, t.waste.z - z); if (q < 100) out.lerp(n > 0.2 ? ASH2 : ASH, smooth(100, 60, q) * 0.75); }
  for (const a of ARENAS) if (a.land === t.land) { const q = Math.hypot(a.x - x, a.z - z); if (q < a.r + 8) out.lerp(n > 0.15 ? YARD : YARD2, smooth(a.r + 6, a.r - 22, q) * 0.8); }
  const O = high ? OLD : POIS.grove, g = Math.hypot(O.x - x, O.z - z); if (g < 34) out.lerp(high ? BURNT : BANK, smooth(34, 24, g));
  return out;
}

/** Из чего земля в точке: трава, почва, песок, скала. Чего не хватает до единицы, то гравий. */
function groundKind(t: Terrain, x: number, z: number, slope: number, out: number[]): void {
  const h = t.height(x, z), d = x - t.shore(z), high = t.land === 'high', m = t.noise(x / 26, z / 26), dry = high ? smooth(-0.35, 0.35, m + smooth(200, -500, z) * 0.7 - 0.2) : smooth(0.25, 0.6, m) * 0.7;
  let grass = 1 - dry, soil = dry, sand = 0, rock = 0; const to = (k: number, g: number, s: number, a: number, r: number) => { grass += (g - grass) * k; soil += (s - soil) * k; sand += (a - sand) * k; rock += (r - rock) * k; };
  const rv = t.riverDist(x, z); if (rv < 9) to(smooth(9, 5, rv), 0, 1, 0, 0); if (t.mud(x, z) && d > 42) to(0.9, 0, 1, 0, 0); if (d < 52) to(smooth(52, 30, d), 0, 0, 1, 0);
  for (const f of t.fields) { const a = Math.cos(f.rot), b = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * a - dz * b) < f.w / 2 && Math.abs(dx * b + dz * a) < f.d / 2) to(0.9, 0, 1, 0, 0); }
  for (const id of t.towns) { const q = Math.hypot(TOWNS[id].x - x, TOWNS[id].z - z); if (q < 92 && id !== 'evergreen') to(smooth(92, 62, q) * 0.9, 0, id === 'copper' ? 1 : 0, 0, 0); }
  if (t.waste) { const q = Math.hypot(t.waste.x - x, t.waste.z - z); if (q < 100) to(smooth(100, 60, q) * 0.8, 0, 0.5, 0, 0); }
  for (const a of ARENAS) if (a.land === t.land) { const q = Math.hypot(a.x - x, a.z - z); if (q < a.r + 8) to(smooth(a.r + 6, a.r - 22, q) * 0.8, 0, 0.3, 0, 0); }
  if (slope > 0.42 || h > 52) to(Math.max(smooth(0.42, 0.72, slope), smooth(52, 72, h)), 0, 0, 0, 1);
  out[0] = grass; out[1] = soil; out[2] = sand; out[3] = rock;
}

export interface Ground { root: THREE.Group; grass: Scatter; step: (x: number, z: number, sight: number) => void }
export function buildGround(t: Terrain): Ground {
  const root = new THREE.Group(), N = t.n, chunk = 20, n = t.cells / chunk, wide = chunk * CELL, c = new THREE.Color(), tiles: { ci: number; cj: number; x: number; z: number; swap: number; fine: THREE.Mesh | null; rough: THREE.Mesh | null }[] = [];
  const P = (a: number, b: number) => [a * CELL + t.x0, t.heights[b * N + a]!, b * CELL + t.z0] as const;
  const patch = (ci: number, cj: number, step: number) => {
    // Цвет, наклон и вид земли считаем в узлах сетки: между ними видеокарта смешивает их плавно.
    const pos: number[] = [], col: number[] = [], nor: number[] = [], kind: number[] = [], idx: number[] = [], i0 = ci * chunk, j0 = cj * chunk, w = chunk / step + 1, k4 = [0, 0, 0, 0], y = (a: number, b: number) => t.heights[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))]!;
    const node = (i: number, j: number, drop: number) => {
      const [px, py, pz] = P(i, j), gx = (y(i + 1, j) - y(i - 1, j)) / (2 * CELL), gz = (y(i, j + 1) - y(i, j - 1)) / (2 * CELL), l = 1 / Math.hypot(gx, 1, gz), slope = Math.hypot(gx, gz);
      groundColor(t, px, pz, slope, c).multiplyScalar(0.955 + t.noise(px * 3.7, pz * 3.7) * 0.055); groundKind(t, px, pz, slope, k4); pos.push(px, py - drop, pz); col.push(c.r, c.g, c.b); nor.push(-gx * l, l, -gz * l); kind.push(...k4);
    };
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) node(i0 + i * step, j0 + j * step, 0);
    for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const A = j * w + i, B = A + 1, D = A + w, E = D + 1; idx.push(A, D, E, A, E, B); }
    // Юбка вниз по краю прячет щели между участками с разной сеткой.
    const skirt = (at: (k: number) => number) => { const from = pos.length / 3; for (let k = 0; k < w; k++) { const v = at(k); pos.push(pos[v * 3]!, pos[v * 3 + 1]! - 5, pos[v * 3 + 2]!); for (const [a, n] of [[col, 3], [nor, 3], [kind, 4]] as const) for (let q = 0; q < n; q++) a.push(a[v * n + q]!); } for (let k = 0; k < w - 1; k++) idx.push(at(k), at(k + 1), from + k + 1, at(k), from + k + 1, from + k); };
    skirt((k) => w - 1 - k); skirt((k) => (w - 1) * w + k); skirt((k) => k * w); skirt((k) => (w - 1 - k) * w + w - 1);
    const g = new THREE.BufferGeometry(); for (const [name, v, n] of [['position', pos, 3], ['color', col, 3], ['normal', nor, 3], ['kind', kind, 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); g.setIndex(idx);
    const m = new THREE.Mesh(g, ground); m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); return m;
  };
  for (let cj = 0; cj < n; cj++) for (let ci = 0; ci < n; ci++) {
    const x = (ci + 0.5) * wide + t.x0, z = (cj + 0.5) * wide + t.z0; let road = false; for (let a = -2; a <= 2 && !road; a++) for (let b = -2; b <= 2 && !road; b++) road = !!t.nearestRoad(x + a * 30, z + b * 30);
    // Под дорогой подробная сетка нужна дальше: иначе склон протыкает полотно.
    tiles.push({ ci, cj, x, z, swap: road ? 330 : 170, fine: null, rough: null });
  }
  const roads = buildRoads(t), grass = tufts(t, root); root.add(...roads, riverMesh(t)); if (t.ledge) root.add(...buildLedge(t, t.ledge));
  // Участки собираются по мере подъезда: сначала то, без чего в кадре была бы дыра, и не больше двух заготовок впрок за кадр. Далёкие выбрасываются.
  const drop = (m: THREE.Mesh | null) => { if (m) { root.remove(m); m.geometry.dispose(); } return null; };
  return { root, grass, step: (x, z, sight) => {
    let spare = 2;
    for (const q of tiles) {
      const d = Math.max(0, Math.hypot(q.x - x, q.z - z) - wide * 0.7), on = d < sight, near = d < q.swap;
      if (d > sight + 420) { q.fine = drop(q.fine); q.rough = drop(q.rough); continue; }
      if (on && near && !q.fine) q.fine = patch(q.ci, q.cj, 1); else if (on && !near && !q.rough) q.rough = patch(q.ci, q.cj, 2);
      else if (spare > 0 && !near && d < q.swap + 90 && !q.fine) { q.fine = patch(q.ci, q.cj, 1); spare--; } else if (spare > 0 && d < sight + 130 && !q.rough) { q.rough = patch(q.ci, q.cj, 2); spare--; }
      if (q.fine) q.fine.visible = on && near; if (q.rough) q.rough.visible = on && !near;
    }
  } };
}

/** Уступ: полотно, скала с пластами породы и обрыв. У края белёные камни, чтобы его было видно в темноте. */
function buildLedge(t: Terrain, L: Ledge): THREE.Mesh[] {
  const { rows } = L.strip((x, z) => t.height(x, z)), pos: number[] = [], col: number[] = [], c = new THREE.Color(), d = new THREE.Color(), mid = (a: number[], b: number[], k: number, push = 0) => { const h = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) || 1; return [a[0]! + (b[0]! - a[0]!) * k + ((b[0]! - a[0]!) / h) * push, a[1]! + (b[1]! - a[1]!) * k, a[2]! + (b[2]! - a[2]!) * k + ((b[2]! - a[2]!) / h) * push]; };
  // Скалу и обрыв режем на пласты: ровная стена в десять метров выглядела бы картонной.
  const cut = (r: number[][], i: number) => { const n = (k: number) => t.noise(i * 0.9 + k * 5, k * 3.3) * 0.5; return [r[0]!, mid(r[0]!, r[1]!, 0.4, n(1) - 0.3), mid(r[0]!, r[1]!, 0.75, n(2) - 0.2), r[1]!, r[2]!, mid(r[2]!, r[3]!, 0.3, n(3) * 0.4), mid(r[2]!, r[3]!, 0.65, n(4) * 0.4), r[3]!, r[4]!, r[5]!]; };
  const lay = [0x7a4436, 0x94543f, 0x84493a, 0xa9764c, 0x8a5040, 0xa15c43, 0x7f4738, 0xa5583a, 0xa5583a]; let prev = cut(rows[0]!, 0);
  for (let i = 1; i < rows.length; i++) {
    const cur = cut(rows[i]!, i);
    for (let k = 0; k < lay.length; k++) for (const tri of [[prev[k]!, cur[k]!, cur[k + 1]!], [prev[k]!, cur[k + 1]!, prev[k + 1]!]]) { c.setHex(lay[k]!).multiplyScalar((k > 3 && k < 7 ? 1.4 : 1.05) + (k % 2 ? 0.12 : -0.06) - 0.04 + t.noise(i * 1.9 + k, k * 2.3) * 0.07); if (k > 6) c.lerp(groundColor(t, tri[0]![0]!, tri[0]![2]!, 0.2, d), 0.6); for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); } }
    prev = cur;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  g.setAttribute('mat', new THREE.BufferAttribute(new Float32Array(pos.length / 3).fill(S.rock), 1)); const rock = new THREE.Mesh(g, cliffs); rock.receiveShadow = rock.castShadow = true;
  const b = new Builder(); rows.forEach((r, i) => { if (i % 2) return; const p = mid(r[1]!, r[2]!, 0, 0.35), a = t.noise(i, 5); b.box(0.42, 0.7, 0.42, p[0]!, p[1]! + 0.22, p[2]!, i % 4 ? 0xd9cfb8 : 0xc9bda2, a * 0.2, a * 3, a * 0.15); }); const posts = b.mesh(); posts.castShadow = true;
  return [rock, posts];
}

function buildRoads(t: Terrain): THREE.Mesh[] {
  let pos: number[] = [], col: number[] = [], bed: number[] = [], idx: number[] = []; const c = new THREE.Color(), out: THREE.Mesh[] = [];
  // Дорога порезана на куски: за кадром они не рисуются.
  const flush = () => { if (!pos.length) return; const g = new THREE.BufferGeometry(); for (const [name, v, n] of [['position', pos, 3], ['color', col, 3], ['bed', bed, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); if (idx.length) g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, paving); m.receiveShadow = true; m.matrixAutoUpdate = false; out.push(m); pos = []; col = []; bed = []; idx = []; };
  for (const r of t.roads) {
    // Поперёк полотна: край, обочина, колея с двух сторон и середина. Полотно чуть шире, чтобы осыпающийся край не съел проезд.
    // Точку между соседними тоже кладём на землю, иначе на перегибе склон протыкает полотно.
    const L = r.pts.flatMap((p, i) => { const n = r.pts[i + 1]; return n ? [p, { x: (p.x + n.x) / 2, z: (p.z + n.z) / 2 }] : [p]; }), dirt = r.id === 'dirt', ledge = r.id === 'ledge', base = r.id === 'main' ? 0x978669 : dirt ? 0x9a8a5a : 0x927a53, rut = r.id === 'main' ? 0x7c6c57 : dirt ? 0x6d5738 : 0x7a6244, across = [[-0.58, 0, 1], [-0.46, 0, 0], [-0.36, 0.2, 0], [-0.29, 1, 0], [-0.2, 1, 0], [-0.12, 0.15, 0], [0, 0, 0], [0.12, 0.15, 0], [0.2, 1, 0], [0.29, 1, 0], [0.36, 0.2, 0], [0.46, 0, 0], [0.58, 0, 1]] as const, d = new THREE.Color(rut), w = across.length;
    const row = (i: number) => {
      const a = L[Math.max(0, i - 1)]!, b = L[Math.min(L.length - 1, i + 1)]!, p = L[i]!, len = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
      for (const [u, k, rim] of across) { const e = u * r.width * (ledge ? 0.86 : 1), x = p.x + nx * e, z = p.z + nz * e; c.setHex(base).lerp(d, k * 0.85).multiplyScalar(0.96 + t.noise(i * 0.85 + u * 6, u * 18) * 0.05); pos.push(x, t.height(x, z) + 0.09, z); col.push(c.r, c.g, c.b); bed.push(dirt ? S.soil : S.gravel, ledge ? 0 : rim); }
    };
    row(0);
    for (let i = 1; i < L.length; i++) {
      row(i); const o = pos.length / 3 - w * 2; for (let k = 0; k < w - 1; k++) idx.push(o + k, o + w + k + 1, o + k + 1, o + k, o + w + k, o + w + k + 1);
      if (i % 80 === 0 && i < L.length - 1) { flush(); row(i); }
    }
    flush();
  }
  // Улицы и дорожки городов: брусчатка порта, доски промысла, щебень форта, битая глина, белая плитка. Лежат чуть ниже дорог.
  for (const [n, way] of t.ways.entries()) {
    const [c0, c1, edge] = PAVE[way.town], L: P2[] = []; for (let i = 1; i < way.pts.length; i++) { const a = way.pts[i - 1]!, b = way.pts[i]!, k = Math.max(1, Math.round(dist2(a, b) / (way.town === 'wells' ? 0.55 : 1.6))); for (let j = i > 1 ? 1 : 0; j <= k; j++) L.push({ x: a.x + ((b.x - a.x) * j) / k, z: a.z + ((b.z - a.z) * j) / k }); }
    const m = way.walk ? 1 : Math.max(2, Math.round((way.w - 0.7) / 1.1)), lift = 0.05 + (n % 4) * 0.006, off = way.walk ? [-way.w / 2, way.w / 2] : [-way.w / 2, ...Array.from({ length: m + 1 }, (_, k) => (k / m - 0.5) * (way.w - 0.7)), way.w / 2];
    const row = (i: number) => { const a = L[Math.max(0, i - 1)]!, b = L[Math.min(L.length - 1, i + 1)]!, p = L[i]!, l = dist2(a, b) || 1; return off.map((e) => { const x = p.x + ((b.z - a.z) / l) * e, z = p.z - ((b.x - a.x) / l) * e; return [x, t.height(x, z) + lift, z] as const; }); };
    let prev = row(0);
    for (let i = 1; i < L.length; i++) {
      const cur = row(i);
      for (let k = 0; k < off.length - 1; k++) {
        const plank = way.town === 'wells', rim = !plank && !way.walk && (k === 0 || k === off.length - 2); c.setHex(rim ? edge : (plank ? i : i + k) % 2 ? c0 : c1).multiplyScalar(0.95 + t.noise(i * 2.3 + n, k * 3.7) * 0.07);
        for (const tri of [[prev[k]!, cur[k + 1]!, prev[k + 1]!], [prev[k]!, cur[k]!, cur[k + 1]!]]) for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); bed.push(BED[way.town], 0); }
      }
      prev = cur;
    }
    if (pos.length > 60000) flush();
  }
  // Площадь в центре города сводит дороги вместе.
  for (const id of t.towns) for (const [r0, r1, base] of [[0, 6, 0xa08d6f], [6, 11, 0x978669], [11, 15.5, 0x8a7960]] as const) for (let k = 0; k < 20; k++) {
    const P = (r: number, a: number) => { const q = (a / 20) * Math.PI * 2, x = TOWNS[id].x + Math.cos(q) * r, z = TOWNS[id].z + Math.sin(q) * r; return [x, t.height(x, z) + 0.13, z] as const; };
    for (const tri of [[P(r0, k), P(r1, k + 1), P(r1, k)], [P(r0, k), P(r0, k + 1), P(r1, k + 1)]]) { c.setHex(base).multiplyScalar(0.95 + ((k * 7) % 5) * 0.02); for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); bed.push(id === 'port' || id === 'crown' ? S.cobble : S.gravel, 0); } }
  }
  flush(); return out;
}

function riverMesh(t: Terrain): THREE.Mesh {
  const pos: number[] = [], P = t.river, edge = (i: number, s: number) => { const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z), p = P[i]!; return [p.x + ((b.z - a.z) / l) * s * 9, p.y, p.z - ((b.x - a.x) / l) * s * 9]; };
  for (let i = 1; i < P.length; i++) { const a = edge(i - 1, -1), b = edge(i - 1, 1), c = edge(i, -1), d = edge(i, 1); pos.push(...a, ...b, ...d, ...a, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x4f979c, flatShading: true, transparent: true, opacity: 0.88, side: THREE.DoubleSide }));
}

/** Пучок: семь тонких стеблей, у корня темнее. Нормаль смотрит вверх, поэтому трава светится как земля под ней. */
function blades(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.05 + (i % 3) * 0.08, h = 0.42 + ((i * 5) % 7) * 0.055, w = 0.028, x = Math.sin(a) * r, z = Math.cos(a) * r, c = Math.cos(a), s = Math.sin(a), k = 0.86 + (i % 3) * 0.1; for (const f of [1, -1]) { pos.push(x - c * w * f, -0.05, z + s * w * f, x + c * w * f, -0.05, z - s * w * f, x + s * h * 0.35, h, z + c * h * 0.35); for (const v of [0.6, 0.6, 1.1]) { nor.push(0, 1, 0); col.push(k * v, k * v, k * v); } } }
  const g = new THREE.BufferGeometry(); for (const [n, v] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(v, 3)); return g;
}
const grassy = new THREE.MeshLambertMaterial({ vertexColors: true });
/** Мелкая трава: без неё на ровном поле не чувствуется скорость. */
function tufts(t: Terrain, root: THREE.Group): Scatter {
  const rng = new Rng(77), g = blades(), list: { x: number; z: number }[] = [];
  const sea = t.lay.sea, R = t.half - 116; for (let i = 0; i < (sea ? 64000 : 116000); i++) { const x = sea ? rng.range(-1080, 1440) : t.cx + rng.range(-R, R), z = t.cz + rng.range(-R, R), s = t.surface(x, z); if ((s === 'grass' || s === 'mud') && (sea || z > 90 || i % 3 === 0)) list.push({ x, z }); }
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  return new Scatter(root, g, grassy, list, (i, m, c) => { const { x, z } = list[i]!, s = rng.range(0.7, 1.7); m.compose(new THREE.Vector3(x, t.height(x, z), z), q.setFromAxisAngle(up, rng.range(0, 6)), new THREE.Vector3(s, s, s)); groundColor(t, x, z, 0, c).multiplyScalar(rng.range(0.72, 1.18)); }, { range: 110, swap: 1e4, shadow: false });
}

export class Water {
  mesh: THREE.Mesh; private clock = { value: 0 };
  constructor() {
    const g = new THREE.PlaneGeometry(700, 2000, 32, 80); g.rotateX(-Math.PI / 2);
    // Волну считает видеокарта, процессор только передаёт время.
    const mat = new THREE.MeshLambertMaterial({ color: 0x3f7f86, flatShading: true, transparent: true, opacity: 0.86 });
    mat.onBeforeCompile = (s) => { s.uniforms.clock = this.clock; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float clock;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += sin(position.x * 0.12 + clock * 0.9) * 0.22 + sin(position.z * 0.09 - clock * 0.7 + position.x * 0.05) * 0.2 - 0.1;'); };
    this.mesh = new THREE.Mesh(g, mat); this.mesh.position.set(-1356, 0, 0); this.mesh.frustumCulled = false;
  }
  /** Плоскость моря едет вдоль берега вслед за игроком. Вдали от берега её не рисуем. */
  step(t: number, x: number, z: number, sight: number) { this.mesh.visible = x + 1006 < sight; this.mesh.position.z = Math.round(z / 40) * 40; this.clock.value = t; }
}
