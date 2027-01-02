/** Земля, дороги, вода и трава. Земля разбита на участки по 128 м: за кадром они не рисуются, вдали сетка вдвое реже. */
import { ARENAS } from '../sim/arenas';
import * as THREE from 'three';
import { airify } from './air';
import { LANDS } from '../sim/lands';
import type { Ledge } from '../sim/ledge';
import { Builder } from './build';
import { S, cliffs, ground, paving } from './surface';
import { CELL, type P2, type Terrain } from '../sim/terrain';
import { clamp, dist2, smooth } from '../sim/math';
import { TOWNS, POIS, type TownId } from '../sim/data';
import { Meadow } from './meadow';

const hex = (h: number) => new THREE.Color(h);
const COAST = hex(0x7d8f78), COAST2 = hex(0x91a084), PLAIN = hex(0xb89d55), PLAIN2 = hex(0xc9ad62), SAND = hex(0xcfc09a), MUD = hex(0x6a5238), ROCK = hex(0x7f8589), SNOW = hex(0xc9d2d4), DEEP = hex(0x4c6a69), BURNT = hex(0x5b4b40), BANK = hex(0x7f9150), SOIL = hex(0x7a5c3e);
/** Нагорье: на севере красная глина и охра, на юге тёмная хвоя. */
const CLAY = hex(0xa5583a), CLAY2 = hex(0xb96b43), OCHRE = hex(0xc08a50), DRY = hex(0xc0a058), DRY2 = hex(0xab8d48), CLIFF = hex(0x8a5040);

/** Земля в городах: брусчатка порта, пыль и нефть промысла, серый щебень форта, красная глина, стриженый газон. */
const STREET: Record<TownId, [THREE.Color, THREE.Color]> = { port: [hex(0x8d8b84), hex(0x7d7c78)], wells: [hex(0xa88a5c), hex(0x6f5a42)], crown: [hex(0xaaa796), hex(0x9a988a)], copper: [hex(0xa64f32), hex(0x7c4334)], evergreen: [hex(0x6f9c52), hex(0x7aa85a)], dora: [hex(0x6b6058), hex(0x574d46)] };
/** Пыль и известь мёртвого города. */
const ASH = hex(0x8f7a62), ASH2 = hex(0x7a6653), YARD = hex(0xa09480), YARD2 = hex(0x8d8370);
/** Мощение улиц: два цвета плит и край. */
const PAVE: Record<TownId, [number, number, number]> = { port: [0x9a948a, 0x86827b, 0xc9c0ac], wells: [0x9c7a50, 0x8c6b44, 0x8c6b44], crown: [0xc9c0a4, 0xbbb196, 0x8f8f88], copper: [0xd08a60, 0xc07a54, 0x8a4a34], evergreen: [0xf0e8d6, 0xe0d6c0, 0xb8ad96], dora: [0x8a7a68, 0x7c6d5d, 0x5a4f46] };
/** Чем вымощены улицы. */
const BED: Record<TownId, number> = { port: S.cobble, wells: S.wood, crown: S.gravel, copper: S.soil, evergreen: S.stone, dora: S.gravel };
/** Выжженный круг у дерева на нагорье. */
const OLD = { x: LANDS.high.x + LANDS.high.scenery.tree!.x, z: LANDS.high.z + LANDS.high.scenery.tree!.z };
/** Новое побережье: трава взморья, золотая долина, красные холмы, чайная зелень, сухие склоны каньона, уголь и белые обрывы над морем. */
const TUSSOCK = hex(0xb09a62), TUSSOCK2 = hex(0x9f8c5a), TEA = hex(0x7c9a52), TEA2 = hex(0x8aa65c), DUST = hex(0x5c554e), COAL = hex(0x35322f), SEAM = hex(0x26241f), EARTH = hex(0x7d6a55), CHALK = hex(0xd3cbb6), CHALK2 = hex(0xbfb59c), CRAG = hex(0x8c8272), CRAG2 = hex(0xa2937c), FARM = hex(0xa9a055);
const t1 = new THREE.Color(), t2 = new THREE.Color();
function newCoast(t: Terrain, x: number, z: number, slope: number, h: number, d: number, n: number, m: number, out: THREE.Color) {
  const R = t.relief!, red = R.red(x, z), tea = R.tea(x, z), east = R.east(x, z), coal = R.coal(x, z), band = t.noise(x / 130 + 7, h / 13 + z / 400), vein = t.noise(x / 70 + 3, z / 70);
  out.copy(n > 0 ? COAST : COAST2).lerp(n > 0.1 ? FARM : PLAIN2, smooth(160, 900, d + m * 220) * 0.8).lerp(n > 0 ? TUSSOCK : TUSSOCK2, east * 0.85).lerp(n > 0 ? TEA : TEA2, tea * 0.85).lerp(t1.copy(n > 0 ? CLAY : CLAY2).lerp(OCHRE, smooth(-0.1, 0.8, m) * 0.6), red).lerp(n > 0.1 ? DUST : EARTH, coal * 0.9);
  const cliff = R.cliff(x, z) * (1 - smooth(110, 190, d)), bare = smooth(0.46 - coal * 0.2, 0.8 + coal * 0.25, slope);
  if (bare > 0) { const k = smooth(-0.3, 0.35, band); t1.copy(CRAG2).lerp(CRAG, k).lerp(CLIFF, red).lerp(t2.copy(CHALK2).lerp(CHALK, k), cliff); if (coal > 0.3) t1.lerp(t2.copy(EARTH).lerp(COAL, smooth(-0.5, 0.1, vein)).lerp(SEAM, smooth(0.1, 0.6, vein)), smooth(0.3, 0.6, coal) * 0.9); out.lerp(t1, bare); }
  if (h > 190) out.lerp(CRAG, smooth(190, 260, h) * 0.7); if (h > 250) out.lerp(SNOW, smooth(250, 310, h + m * 20) * (1 - smooth(0.9, 1.5, slope)));
}
export function groundColor(t: Terrain, x: number, z: number, slope: number, out: THREE.Color): THREE.Color {
  const h = t.height(x, z), d = t.inland(x, z), n = t.noise(x / 17, z / 17), m = t.noise(x / 70, z / 70);
  const high = t.land === 'high', fresh = !!t.relief;
  if (fresh) newCoast(t, x, z, slope, h, d, n, m, out); else if (high) out.copy(n > 0 ? CLAY : CLAY2).lerp(OCHRE, smooth(-0.1, 0.8, m) * 0.6).lerp(n > 0.1 ? DRY : DRY2, smooth(-310, 600, z + m * 360)); else out.copy(n > 0 ? COAST : COAST2).lerp(n > 0.1 ? PLAIN : PLAIN2, smooth(180, 1100, d + m * 160));
  out.multiplyScalar(0.95 + m * 0.09);
  if (d < 52) out.lerp(SAND, smooth(52, 26, d) * (fresh ? 1 - smooth(0.35, 0.6, slope) : 1));
  if (h < 0) out.lerp(DEEP, smooth(0, -3, h));
  if (t.mud(x, z) && d > 42) out.lerp(MUD, 0.8);
  if (!fresh && (slope > 0.42 || h > 52)) out.lerp(high ? CLIFF : ROCK, Math.max(smooth(0.42, 0.72, slope), smooth(52, 72, h)));
  if (!fresh && h > 88) out.lerp(SNOW, smooth(88, 108, h));
  const rv = t.riverDist(x, z); if (rv < 34) out.lerp(BANK, smooth(34, 12, rv) * 0.75); if (rv < 9) out.lerp(MUD, smooth(9, 5, rv) * 0.7);
  for (const f of t.fields) { const a = Math.cos(f.rot), b = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * a - dz * b) < f.w / 2 && Math.abs(dx * b + dz * a) < f.d / 2 && !t.verge(x, z, 2.4)) out.lerp(SOIL, 0.75); }
  for (const id of t.towns) { const q = Math.hypot(TOWNS[id].x - x, TOWNS[id].z - z); if (q < 84) out.lerp(n > 0.25 ? STREET[id][1] : STREET[id][0], id === 'evergreen' ? smooth(108, 96, q) * 0.9 : smooth(92, 62, q) * 0.9); }
  if (t.waste) { const q = Math.hypot(t.waste.x - x, t.waste.z - z); if (q < 100) out.lerp(n > 0.2 ? ASH2 : ASH, smooth(100, 60, q) * 0.75); }
  for (const a of ARENAS) if (a.land === t.land) { const q = Math.hypot(a.x - x, a.z - z); if (q < a.r + 8) out.lerp(n > 0.15 ? YARD : YARD2, smooth(a.r + 6, a.r - 22, q) * 0.8); }
  if (fresh) return out; const O = high ? OLD : POIS.grove, g = Math.hypot(O.x - x, O.z - z); if (g < 34) out.lerp(high ? BURNT : BANK, smooth(34, 24, g));
  return out;
}

/** Из чего земля в точке: трава, почва, песок, скала. Чего не хватает до единицы, то гравий. */
function groundKind(t: Terrain, x: number, z: number, slope: number, out: number[]): void {
  const h = t.height(x, z), d = t.inland(x, z), high = t.land === 'high', m = t.noise(x / 26, z / 26), F = t.relief, dry = F ? Math.max(smooth(0.25, 0.6, m) * 0.7, F.red(x, z), F.coal(x, z), F.east(x, z) * 0.35) : high ? smooth(-0.35, 0.35, m + smooth(200, -500, z) * 0.7 - 0.2) : smooth(0.25, 0.6, m) * 0.7;
  let grass = 1 - dry, soil = dry, sand = 0, rock = 0; const to = (k: number, g: number, s: number, a: number, r: number) => { grass += (g - grass) * k; soil += (s - soil) * k; sand += (a - sand) * k; rock += (r - rock) * k; };
  const rv = t.riverDist(x, z); if (rv < 9) to(smooth(9, 5, rv), 0, 1, 0, 0); if (t.mud(x, z) && d > 42) to(0.9, 0, 1, 0, 0); if (d < 52) to(smooth(52, 30, d) * (F ? 1 - smooth(0.35, 0.6, slope) : 1), 0, 0, 1, 0);
  for (const f of t.fields) { const a = Math.cos(f.rot), b = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * a - dz * b) < f.w / 2 && Math.abs(dx * b + dz * a) < f.d / 2 && !t.verge(x, z, 2.4)) to(0.9, 0, 1, 0, 0); }
  for (const id of t.towns) { const q = Math.hypot(TOWNS[id].x - x, TOWNS[id].z - z); if (q < 92 && id !== 'evergreen') to(smooth(92, 62, q) * 0.9, 0, id === 'copper' ? 1 : 0, 0, 0); }
  if (t.waste) { const q = Math.hypot(t.waste.x - x, t.waste.z - z); if (q < 100) to(smooth(100, 60, q) * 0.8, 0, 0.5, 0, 0); }
  for (const a of ARENAS) if (a.land === t.land) { const q = Math.hypot(a.x - x, a.z - z); if (q < a.r + 8) to(smooth(a.r + 6, a.r - 22, q) * 0.8, 0, 0.3, 0, 0); }
  if (F) { const k = Math.max(smooth(0.46, 0.8, slope), smooth(200, 260, h)); if (k > 0) to(k, 0, 0, 0, 1); } else if (slope > 0.42 || h > 52) to(Math.max(smooth(0.42, 0.72, slope), smooth(52, 72, h)), 0, 0, 0, 1);
  out[0] = grass; out[1] = soil; out[2] = sand; out[3] = rock;
}

export interface Ground { root: THREE.Group; grass: Meadow; step: (x: number, z: number, sight: number) => void }
export function buildGround(t: Terrain): Ground {
  const root = new THREE.Group(), N = t.n, chunk = 20, n = t.cells / chunk, wide = chunk * CELL, c = new THREE.Color(), tiles: { ci: number; cj: number; x: number; z: number; swap: number; fine: THREE.Mesh | null; rough: THREE.Mesh | null }[] = [];
  /** Глубина юбки: на новом побережье склоны круче, мелкая юбка оставляет просветы. */ const deep = t.relief ? 15 : 5;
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
    const skirt = (at: (k: number) => number) => { const from = pos.length / 3; for (let k = 0; k < w; k++) { const v = at(k); pos.push(pos[v * 3]!, pos[v * 3 + 1]! - deep, pos[v * 3 + 2]!); for (const [a, n] of [[col, 3], [nor, 3], [kind, 4]] as const) for (let q = 0; q < n; q++) a.push(a[v * n + q]!); } for (let k = 0; k < w - 1; k++) { idx.push(at(k), at(k + 1), from + k + 1, at(k), from + k + 1, from + k); if (t.relief) idx.push(at(k), from + k + 1, at(k + 1), at(k), from + k, from + k + 1); } };
    skirt((k) => w - 1 - k); skirt((k) => (w - 1) * w + k); skirt((k) => k * w); skirt((k) => (w - 1 - k) * w + w - 1);
    const g = new THREE.BufferGeometry(); for (const [name, v, n] of [['position', pos, 3], ['color', col, 3], ['normal', nor, 3], ['kind', kind, 4]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); g.setIndex(idx);
    const m = new THREE.Mesh(g, ground); m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); return m;
  };
  for (let cj = 0; cj < n; cj++) for (let ci = 0; ci < n; ci++) {
    const x = (ci + 0.5) * wide + t.x0, z = (cj + 0.5) * wide + t.z0; let road = false; for (let a = -2; a <= 2 && !road; a++) for (let b = -2; b <= 2 && !road; b++) road = !!t.nearestRoad(x + a * 30, z + b * 30);
    // Под дорогой подробная сетка нужна дальше: иначе склон протыкает полотно.
    tiles.push({ ci, cj, x, z, swap: t.relief?.inPit(x, z) ? 620 : road ? 330 : 170, fine: null, rough: null });
  }
  const roads = buildRoads(t), grass = meadow(t, root); root.add(...roads, riverMesh(t)); if (t.ledge) root.add(...buildLedge(t, t.ledge));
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

/** Что уже замощено. Там, где полотна сходятся, верхним остаётся одно, а нижнее под ним обрывается: два полотна на одной высоте мерцали бы. */
class Paved {
  private cells = new Map<number, number[][]>();
  add(a: P2, b: P2, w: number) { const r = w * 0.6, s = [a.x, a.z, b.x, b.z, w]; for (let i = Math.floor((Math.min(a.x, b.x) - r) / 16); i <= (Math.max(a.x, b.x) + r) / 16; i++) for (let j = Math.floor((Math.min(a.z, b.z) - r) / 16); j <= (Math.max(a.z, b.z) + r) / 16; j++) { const k = i * 8192 + j, l = this.cells.get(k); if (l) l.push(s); else this.cells.set(k, [s]); } }
  lane(l: P2[], w: number) { for (let i = 1; i < l.length; i++) this.add(l[i - 1]!, l[i]!, w); }
  /** Как далеко точка от середины чужого полотна в долях его ширины: 0 на середине, 0,5 на краю. */
  at(x: number, z: number): number { let best = 9; for (const [ax, az, bx, bz, w] of (this.cells.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16)) ?? []) as [number, number, number, number, number][]) { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * k, z - az - dz * k) / w; if (d < best) best = d; } return best; }
}
/** Ближе этой доли ширины нижнее полотно не рисуют вовсе, а до края опускают. */
const UNDER = 0.4, RIM = 0.62;
/** Кто лежит сверху: уступ, большая дорога, прочие, просёлки. */
const LAYER = (id: string) => (id === 'ledge' ? 0 : id === 'main' ? 1 : id === 'dirt' ? 3 : 2);
function buildRoads(t: Terrain): THREE.Mesh[] {
  const paved = new Paved(); for (const id of t.towns) paved.add(TOWNS[id], TOWNS[id], 31);
  let pos: number[] = [], col: number[] = [], bed: number[] = [], idx: number[] = []; const c = new THREE.Color(), out: THREE.Mesh[] = [];
  // Дорога порезана на куски: за кадром они не рисуются.
  const flush = () => { if (!pos.length) return; const g = new THREE.BufferGeometry(); for (const [name, v, n] of [['position', pos, 3], ['color', col, 3], ['bed', bed, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(v, n)); if (idx.length) g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, paving); m.receiveShadow = true; m.matrixAutoUpdate = false; out.push(m); pos = []; col = []; bed = []; idx = []; };
  for (const r of [...t.roads].sort((a, b) => LAYER(a.id) - LAYER(b.id))) {
    let under: number[] = [];
    // Поперёк полотна: край, обочина, колея с двух сторон и середина. Полотно чуть шире, чтобы осыпающийся край не съел проезд.
    // Точку между соседними тоже кладём на землю, иначе на перегибе склон протыкает полотно.
    const L = r.pts.flatMap((p, i) => { const n = r.pts[i + 1]; return n ? [p, { x: (p.x + n.x) / 2, z: (p.z + n.z) / 2 }] : [p]; }), dirt = r.id === 'dirt', ledge = r.id === 'ledge', base = r.id === 'main' ? 0x978669 : dirt ? 0x9a8a5a : 0x927a53, rut = r.id === 'main' ? 0x7c6c57 : dirt ? 0x6d5738 : 0x7a6244, across = [[-0.58, 0, 1], [-0.46, 0, 0], [-0.36, 0.2, 0], [-0.29, 1, 0], [-0.2, 1, 0], [-0.12, 0.15, 0], [0, 0, 0], [0.12, 0.15, 0], [0.2, 1, 0], [0.29, 1, 0], [0.36, 0.2, 0], [0.46, 0, 0], [0.58, 0, 1]] as const, d = new THREE.Color(rut), w = across.length;
    const row = (i: number) => {
      const a = L[Math.max(0, i - 1)]!, b = L[Math.min(L.length - 1, i + 1)]!, p = L[i]!, len = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / len, nz = -(b.x - a.x) / len;
      for (const [u, k, rim] of across) { const e = u * r.width * (ledge ? 0.86 : 1), x = p.x + nx * e, z = p.z + nz * e; c.setHex(base).lerp(d, k * 0.85).multiplyScalar(0.96 + t.noise(i * 0.85 + u * 6, u * 18) * 0.05); const near = ledge ? 9 : paved.at(x, z); under.push(near); pos.push(x, t.height(x, z) + (near < RIM ? 0.04 : 0.09), z); col.push(c.r, c.g, c.b); bed.push(dirt ? S.soil : S.gravel, ledge ? 0 : rim); }
    };
    row(0);
    for (let i = 1; i < L.length; i++) {
      row(i); const o = pos.length / 3 - w * 2; for (let k = 0; k < w - 1; k++) for (const tri of [[o + k, o + w + k + 1, o + k + 1], [o + k, o + w + k, o + w + k + 1]]) if (tri.some((v) => under[v]! > UNDER)) idx.push(...tri);
      if (i % 80 === 0 && i < L.length - 1) { flush(); under = []; row(i); }
    }
    flush(); paved.lane(r.pts, r.width * (ledge ? 0.86 : 1));
  }
  // Улицы и дорожки городов: брусчатка порта, доски промысла, щебень форта, битая глина, белая плитка. Лежат чуть ниже дорог.
  for (const [n, way] of t.ways.entries()) {
    const [c0, c1, edge] = PAVE[way.town], L: P2[] = []; for (let i = 1; i < way.pts.length; i++) { const a = way.pts[i - 1]!, b = way.pts[i]!, k = Math.max(1, Math.round(dist2(a, b) / (way.town === 'wells' ? 0.55 : 1.6))); for (let j = i > 1 ? 1 : 0; j <= k; j++) L.push({ x: a.x + ((b.x - a.x) * j) / k, z: a.z + ((b.z - a.z) * j) / k }); }
    const m = way.walk ? 1 : Math.max(2, Math.round((way.w - 0.7) / 1.1)), lift = 0.06, off = way.walk ? [-way.w / 2, way.w / 2] : [-way.w / 2, ...Array.from({ length: m + 1 }, (_, k) => (k / m - 0.5) * (way.w - 0.7)), way.w / 2];
    const row = (i: number) => { const a = L[Math.max(0, i - 1)]!, b = L[Math.min(L.length - 1, i + 1)]!, p = L[i]!, l = dist2(a, b) || 1; return off.map((e) => { const x = p.x + ((b.z - a.z) / l) * e, z = p.z - ((b.x - a.x) / l) * e; const near = paved.at(x, z); return [x, t.height(x, z) + (near < RIM ? 0.02 : lift), z, near] as const; }); };
    let prev = row(0);
    for (let i = 1; i < L.length; i++) {
      const cur = row(i);
      for (let k = 0; k < off.length - 1; k++) {
        const plank = way.town === 'wells', rim = !plank && !way.walk && (k === 0 || k === off.length - 2); c.setHex(rim ? edge : (plank ? i : i + k) % 2 ? c0 : c1).multiplyScalar(0.95 + t.noise(i * 2.3 + n, k * 3.7) * 0.07);
        for (const tri of [[prev[k]!, cur[k + 1]!, prev[k + 1]!], [prev[k]!, cur[k]!, cur[k + 1]!]]) if (tri.some((p) => p[3] > UNDER)) for (const [x, y, z] of tri) { pos.push(x, y, z); col.push(c.r, c.g, c.b); bed.push(BED[way.town], 0); }
      }
      prev = cur;
    }
    paved.lane(way.pts, way.w); if (pos.length > 60000) flush();
  }
  // Площадь в центре города сводит дороги вместе.
  for (const id of t.towns) for (const [r0, r1, base] of [[0, 6, 0xa08d6f], [6, 11, 0x978669], [11, 15.5, 0x8a7960]] as const) for (let k = 0; k < 20; k++) {
    const P = (r: number, a: number) => { const q = (a / 20) * Math.PI * 2, x = TOWNS[id].x + Math.cos(q) * r, z = TOWNS[id].z + Math.sin(q) * r; return [x, t.height(x, z) + 0.13, z] as const; };
    for (const tri of [[P(r0, k), P(r1, k + 1), P(r1, k)], [P(r0, k), P(r0, k + 1), P(r1, k + 1)]]) { c.setHex(base).multiplyScalar(0.95 + ((k * 7) % 5) * 0.02); for (const p of tri) { pos.push(...p); col.push(c.r, c.g, c.b); bed.push(id === 'port' || id === 'crown' ? S.cobble : S.gravel, 0); } }
  }
  flush(); return out;
}

function riverMesh(t: Terrain): THREE.Mesh {
  const pos: number[] = [], bank: number[] = [], P = t.river, edge = (i: number, s: number) => { const a = P[Math.max(0, i - 1)]!, b = P[Math.min(P.length - 1, i + 1)]!, l = Math.hypot(b.x - a.x, b.z - a.z), p = P[i]!; return [p.x + ((b.z - a.z) / l) * s * 9, p.y, p.z - ((b.x - a.x) / l) * s * 9]; };
  for (let i = 1; i < P.length; i++) { const a = edge(i - 1, -1), b = edge(i - 1, 1), c = edge(i, -1), d = edge(i, 1); pos.push(...a, ...b, ...d, ...a, ...d, ...c); const u = i * 3; bank.push(-1, u - 3, 1, u - 3, 1, u, -1, u - 3, 1, u, -1, u); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ color: 0x4f979c, flatShading: true, transparent: true, opacity: 0.88, side: THREE.DoubleSide }); g.setAttribute('bank', new THREE.Float32BufferAttribute(bank, 2));
  // Пена вдоль берегов и редкие блики по течению.
  m.onBeforeCompile = (s) => { airify(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 bank; varying vec2 vBank;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = bank;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBank;').replace('#include <color_fragment>', `#include <color_fragment>
{ float t = airTime, rag = sin(vBank.y * .9 - t * .8) * .5 + sin(vBank.y * 2.3 + t * .5) * .3, side = abs(vBank.x), foam = smoothstep(.8 + rag * .05, .88 + rag * .05, side), run = smoothstep(.965, .99, sin(vBank.x * 17. + sin(vBank.y * .4 - t * .5) * 2.) * .5 + sin(vBank.y * .7 - t * 1.6 + vBank.x * 9.) * .5) * smoothstep(.62, .4, side); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .9, .84), max(foam * .55, run * .5)); }`); }; return new THREE.Mesh(g, m);
}

/** Луг: цвет травы берём у земли под ней, густота зависит от того, сколько там травы. На сухом нагорье её меньше. */
function meadow(t: Terrain, root: THREE.Group): Meadow {
  const k = [0, 0, 0, 0], high = t.land === 'high', tone = new THREE.Color(0.84, 0.92, 0.7); return new Meadow(t, root, (x, z, c) => { const h = t.height(x, z), slope = Math.hypot(t.height(x + 3, z) - h, t.height(x, z + 3) - h) / 3; groundColor(t, x, z, slope, c); groundKind(t, x, z, slope, k); if (c.g > c.r) c.multiply(tone); return k[0]! * (high ? 0.75 : 1) + k[1]! * (high ? 0.1 : 0.22); });
}

/** Пена у берега: полосы накатывают к суше и рвутся, на отмели вода светлее. */
const FOAM = `#include <color_fragment>
{ vec2 at = (vSea.xz - bedded.xy) * bedded.zw; if (at.x > 0. && at.x < 1. && at.y > 0. && at.y < 1.) { float deep = vSea.y - (texture2D(bed, at).r * 6. - 5.), rag = sin(vSea.z * .31 + sin(vSea.x * .23) * 2.) * .5 + sin(vSea.z * .83 + clock * .4) * .3 + sin(vSea.x * 1.1 + vSea.z * 1.7) * .2;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.26, .62, .58), smoothstep(3.2, .3, deep) * .55); float roll = fract(deep * .42 + clock * .16 + rag * .1), wave = smoothstep(.8, .9, roll) * smoothstep(1., .96, roll) * smoothstep(3., .7, deep) * smoothstep(-.45, .1, rag), edge = smoothstep(.55 + rag * .16, .32 + rag * .16, deep); float foam = max(wave * .8, edge); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .84), foam); diffuseColor.a = mix(diffuseColor.a, .95, foam); } }`;
export class Water {
  mesh: THREE.Mesh; private clock = { value: 0 }; private bed: { value: THREE.DataTexture | null } = { value: null };
  /** Новое побережье омывает море с трёх сторон: там плоскость широкая и едет за игроком. */ private wide: THREE.BufferGeometry | null = null; private strip: THREE.BufferGeometry; private land: Terrain | null = null;
  constructor() {
    const g = this.strip = new THREE.PlaneGeometry(700, 2000, 32, 80); g.rotateX(-Math.PI / 2);
    // Волну считает видеокарта, процессор только передаёт время.
    const mat = new THREE.MeshLambertMaterial({ color: 0x3f7f86, flatShading: true, transparent: true, opacity: 0.86 });
    mat.onBeforeCompile = (s) => { airify(s); s.uniforms.clock = this.clock; s.uniforms.bed = this.bed; s.uniforms.bedded = this.bedded; s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSea; uniform float clock; uniform sampler2D bed; uniform vec4 bedded;`).replace('#include <color_fragment>', FOAM); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float clock; varying vec3 vSea;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += sin(position.x * 0.12 + clock * 0.9) * 0.22 + sin(position.z * 0.09 - clock * 0.7 + position.x * 0.05) * 0.2 - 0.1;\nvSea = (modelMatrix * vec4(transformed, 1.)).xyz;'); };
    this.mesh = new THREE.Mesh(g, mat); this.mesh.position.set(-1356, 0, 0); this.mesh.frustumCulled = false;
  }
  private bedded = { value: new THREE.Vector4(-1420, 1, 1 / 480, 1) };
  /** Глубина у берега: по ней ложатся пена и светлая вода отмели. Нужна только на побережье. */
  survey(t: Terrain) {
    this.land = t; if (t.relief && !this.wide) { this.wide = new THREE.PlaneGeometry(2400, 2400, 96, 96); this.wide.rotateX(-Math.PI / 2); } this.mesh.geometry = t.relief ? this.wide! : this.strip; if (!t.relief) this.mesh.position.x = -1356;
    this.bed.value?.dispose(); this.bed.value = null; if (t.land !== 'home') return;
    if (t.relief) { const n = t.n, d = new Uint8Array(n * n); for (let i = 0; i < d.length; i++) d[i] = clamp((t.heights[i]! + 5) / 6, 0, 1) * 255; const x = new THREE.DataTexture(d, n, n, THREE.RedFormat); x.magFilter = x.minFilter = THREE.LinearFilter; x.unpackAlignment = 1; x.needsUpdate = true; this.bed.value = x; const S = n * CELL; this.bedded.value.set(t.x0 - CELL / 2, t.z0 - CELL / 2, 1 / S, 1 / S); return; }
     const X0 = -1420, W = 160, STEP = 3, Z0 = -t.half, H = Math.ceil((t.half * 2) / STEP), d = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) d[j * W + i] = clamp((t.height(X0 + (i + 0.5) * STEP, Z0 + (j + 0.5) * STEP) + 5) / 6, 0, 1) * 255;
    const x = new THREE.DataTexture(d, W, H, THREE.RedFormat); x.magFilter = x.minFilter = THREE.LinearFilter; x.unpackAlignment = 1; x.needsUpdate = true; this.bed.value = x; this.bedded.value.set(X0, Z0, 1 / (W * STEP), 1 / (H * STEP));
  }
  /** Плоскость моря едет вдоль берега вслед за игроком. Вдали от берега её не рисуем. */
  step(t: number, x: number, z: number, sight: number) { this.clock.value = t; if (this.land?.relief) { this.mesh.visible = this.land.inland(x, z) < sight; this.mesh.position.set(Math.round(x / 50) * 50, 0, Math.round(z / 50) * 50); return; } this.mesh.visible = x + 1006 < sight; this.mesh.position.z = Math.round(z / 40) * 40; this.clock.value = t; }
}
