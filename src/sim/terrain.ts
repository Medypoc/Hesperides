/** Рельеф, дороги и расстановка предметов. Не знает ни о физике, ни о графике. */
import { Rng } from './rng';
import { clamp, dist2, lerp, smooth, wrap } from './math';
import { TOWNS, POIS, WILDS, keys, type PoiId, type TownId } from './data';

export const SIZE = 3072, HALF = SIZE / 2, CELLS = 480, N = CELLS + 1, CELL = SIZE / CELLS;
export type Surface = 'road' | 'track' | 'grass' | 'sand' | 'mud' | 'water';
export interface P2 { x: number; z: number }
export interface RoadPoint extends P2 { y: number }
/** dirt: просёлок к лагерю бандитов, от его двора к большой дороге. */
export interface Road { id: 'main' | 'track' | 'spur' | 'dirt'; width: number; pts: RoadPoint[]; step: number }
export type PropKind = 'pine' | 'tree' | 'bush' | 'rock' | 'house' | 'shed' | 'tank' | 'derrick' | 'crane' | 'lighthouse' | 'airship' | 'barn' | 'goldtree' | 'tent' | 'pier' | 'ship' | 'warehouse' | 'fence'
  | 'tower' | 'church' | 'saloon' | 'fountain' | 'stall' | 'crates' | 'barrels' | 'lamp' | 'pole' | 'hay' | 'windpump' | 'ruin' | 'cow' | 'sign' | 'billboard' | 'cart' | 'mill' | 'chapel' | 'sandbags' | 'hulk' | 'minehead'
  | 'face' | 'wreckship' | 'station' | 'circus' | 'wagon' | 'cabin' | 'mast' | 'steamtank' | 'stone' | 'crop' | 'person' | 'scarecrow' | 'bridge' | 'milestone' | 'reeds' | 'flag' | 'pipe' | 'cross' | 'flowers' | 'spring' | 'bones' | 'shell' | 'lair' | 'palisade' | 'lookout';
export interface Field { x: number; z: number; w: number; d: number; rot: number; color: number }
export interface Prop { kind: PropKind; x: number; z: number; y: number; rot: number; s: number; r: number; tint: number }

const MAIN: number[][] = [[-860, 660], [-690, 850], [-550, 925], [-380, 956], [-200, 890], [-40, 840], [90, 730], [190, 600], [215, 440], [180, 280], [165, 160], [140, 60], [220, -50], [340, -110], [500, -95], [660, -140], [800, -210], [910, -320], [985, -440], [970, -580], [860, -760]];
const TRACK: number[][] = [[-860, 660], [-880, 540], [-850, 430], [-740, 300], [-640, 160], [-510, 90], [-380, 0], [-270, -110], [-190, -260], [-130, -420], [-40, -540], [90, -620], [240, -680], [400, -700], [540, -670], [700, -720], [860, -760]];
/** Просёлки к местам с историей. Первая точка лежит на одной из больших дорог. */
const SPURS: number[][][] = [
  [[-640, 160], [-745, 30], [-800, -80], [-870, -260], [-945, -440], [-990, -600]],
  [[-380, 956], [-425, 860], [-440, 760], [-490, 655]],
  [[190, 600], [320, 725], [430, 830], [560, 890], [650, 910]],
  [[180, 280], [300, 330], [430, 335], [565, 365], [680, 420], [800, 400], [935, 445], [1040, 530], [1110, 600], [1170, 648]],
  [[910, -320], [1020, -230], [1085, -90], [1115, 75]],
  [[240, -680], [290, -590], [360, -485]],
];
/** Дороги к Форт-Виктории: от дирижабля, от рощи и через шахту на север. */
const CROWN: number[][][] = [
  [[960, 1010], [850, 1040], [720, 1030], [600, 985], [560, 890]],
  [[960, 1010], [1040, 985], [1105, 900], [1140, 800], [1125, 700], [1110, 600]],
  [[1110, 600], [1190, 520], [1230, 420], [1222, 300], [1205, 180], [1165, 90], [1115, 75]],
];
const RIVER: number[][] = [[1330, 330], [1180, 290], [1040, 260], [920, 205], [800, 190], [660, 150], [520, 124], [370, 50], [230, -40], [80, -124], [-40, -165], [-140, -156], [-300, -112], [-430, -150], [-560, -144], [-700, -90], [-800, -64], [-920, -105], [-1000, -90], [-1200, -100]];
const FARMS: [number, number, number][] = [[20, 1040, 0.2], [-600, 1050, 0.5], [640, -330, -0.3], [-630, 410, 0.8], [380, 520, 0.1], [-40, 560, -0.5], [1120, -420, 0.4], [-320, -800, 0.3], [-240, 470, 1.1], [-420, 760, 0.6], [760, 640, 0.9], [420, 40, -0.2], [620, -900, 0.2], [-60, 160, 0.7], [-700, -380, 0.2]];
/** Лагерь бандитов: развалины, самодельная база или крепость далеко от дороги. */
export interface Base { x: number; z: number; yaw: number; kind: 'ruins' | 'den' | 'fort'; /** Номер укреплённой базы, от ближней к порту до самой дальней. */ fort?: number; /** Просёлок: первая точка во дворе, последняя на большой дороге. */ lane?: Road }
const FORTS = 5;
export const CAMP = { x: 0, z: -390 };
/** Радиус частокола крепости. */
export const FORT_R = 34;
/** Радиус двора любого лагеря. */
export const yard = (b: { kind: Base['kind'] }) => (b.kind === 'fort' ? FORT_R : 27);
/** Просто пейзаж: без отметок на карте и без наград. */
const SCENERY = { farm: { x: -220, z: 610 }, chapel: { x: -500, z: -670 }, trench: { x: 470, z: 690 }, stones: { x: 90, z: -980 }, wreckship: { x: -985, z: 190 }, weather: { x: -660, z: -1120 }, wagon: { x: 700, z: -1120 }, cabin: { x: -780, z: 1120 }, radio: { x: 1220, z: -1120 }, duel: { x: 370, z: 1170 }, tank: { x: -430, z: -380 }, spring: { x: -80, z: 1200 } };
const SPOTS = { ...POIS, ...SCENERY } as Record<PoiId | keyof typeof SCENERY, P2>;
type SpotId = keyof typeof SPOTS;

function spline(ctrl: number[][], step: number): P2[] {
  const raw: P2[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)]!, p1 = ctrl[i]!, p2 = ctrl[i + 1]!, p3 = ctrl[Math.min(ctrl.length - 1, i + 2)]!;
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      const f = (a: number) => 0.5 * (2 * p1[a]! + (p2[a]! - p0[a]!) * t + (2 * p0[a]! - 5 * p1[a]! + 4 * p2[a]! - p3[a]!) * t2 + (3 * p1[a]! - p0[a]! - 3 * p2[a]! + p3[a]!) * t3);
      raw.push({ x: f(0), z: f(1) });
    }
  }
  const last = ctrl[ctrl.length - 1]!;
  raw.push({ x: last[0]!, z: last[1]! });
  const out: P2[] = [raw[0]!];
  let need = step;
  for (let i = 1; i < raw.length; i++) {
    let a = raw[i - 1]!; const b = raw[i]!;
    let d = dist2(a, b);
    while (d >= need) {
      const t = need / d;
      a = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) };
      out.push(a); d -= need; need = step;
    }
    need -= d;
  }
  return out;
}

export class Terrain {
  heights = new Float32Array(N * N); /** Насколько земля мокрая, от 0 до 1. */ damp = 0;
  roads: Road[] = [];
  props: Prop[] = []; fields: Field[] = []; river: RoadPoint[] = []; bridges: { x: number; z: number; y: number; yaw: number; width: number }[] = []; wires: number[][] = []; bases: Base[] = [];
  private seed: number;
  private buckets = new Map<number, { road: Road; i: number }[]>(); private wet = new Map<number, RoadPoint[]>();
  /** Простор вокруг дорог, реки и жилья: хребты растут только вдали от них. */
  private open = new Float32Array(N * N).fill(400);

  constructor(seed = 1921) {
    this.seed = seed;
    const lines = [MAIN, TRACK, ...SPURS, ...CROWN].map((l) => spline(l, 32)).flat(), dots = [...lines.map((p) => [p, 0] as const), ...spline(RIVER, 40).map((p) => [p, -20] as const), ...keys(TOWNS).map((t) => [TOWNS[t], -110] as const), ...keys(SPOTS).map((t) => [SPOTS[t], -10] as const), ...FARMS.map((f) => [{ x: f[0], z: f[1] }, -40] as const)];
    for (const [p, near] of dots) this.eachNear(p.x, p.z, 300, (k, d) => { if (d + near < this.open[k]!) this.open[k] = d + near; });
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
      this.heights[j * N + i] = this.base(i * CELL - HALF, j * CELL - HALF, this.open[j * N + i]!);
    this.flattenTowns();
    this.makeRoad('main', 10, MAIN);
    this.makeRoad('track', 6.5, TRACK);
    for (const l of SPURS) this.makeRoad('spur', 5.5, l);
    for (const l of CROWN) this.makeRoad('track', 7, l);
    // Русло нужно лагерям раньше, чем его прорежут: просёлки не должны упираться в воду.
    for (const p of spline(RIVER, 5)) this.soak({ ...p, y: 0 });
    this.settle(new Rng(seed + 19)); this.wet.clear();
    this.carveRoads();
    this.carveRiver();
    this.placeProps(new Rng(seed + 7));
  }

  private hash(x: number, z: number): number {
    let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(this.seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** Плавный шум в диапазоне −1…1. */
  noise(x: number, z: number): number {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    return lerp(lerp(this.hash(ix, iz), this.hash(ix + 1, iz), u), lerp(this.hash(ix, iz + 1), this.hash(ix + 1, iz + 1), u), v) * 2 - 1;
  }
  /** Берег. У Порт-Мёрси море подходит вплотную к складам. */
  shore(z: number): number { return -1085 + 92 * Math.exp(-(((z - 660) / 230) ** 2)) + (34 * Math.sin(z / 150 + 1) + 16 * Math.sin(z / 57)) * (1 - 0.7 * Math.exp(-(((z - 660) / 200) ** 2))); }

  private base(x: number, z: number, open: number): number {
    const d = x - this.shore(z);
    if (d < 0) return Math.max(-7, d * 0.11);
    const inland = smooth(20, 420, d);
    let h = Math.min(d * 0.05, 3);
    h += inland * (this.noise(x / 190, z / 190) * 10 + this.noise(x / 520 + 7, z / 520) * 14 + 13) + smooth(10, 120, d) * this.noise(x / 62, z / 62) * 3.2 + this.noise(x / 22, z / 22) * 0.45;
    // Хребты: тянутся гребнями, разрываются перевалами и не подходят к дорогам.
    const far = smooth(48, 185, open) * smooth(140, 420, d);
    if (far > 0) {
      // Координаты повёрнуты и изогнуты, иначе гребни ложатся по сетке шума.
      const wx = x + this.noise(x / 210 + 3, z / 210) * 110 + this.noise(x / 70, z / 70 + 9) * 22, wz = z + this.noise(x / 210 - 17, z / 210 + 5) * 110, u = wx * 0.82 + wz * 0.57, v = wz * 0.82 - wx * 0.57;
      const a = 1 - Math.abs(this.noise(u / 300 + 21, v / 430 - 8)), c = 1 - Math.abs(this.noise(u / 150 - 5, v / 190 + 31)), pass = smooth(-0.5, 0.2, this.noise(x / 390 - 13, z / 390 + 3));
      h += far * (Math.pow(a, 3.4) * 78 * (0.6 + 0.4 * c) * pass + Math.pow(c, 3.5) * 18);
    }
    const rim = Math.max(0, x - (HALF - 130), Math.abs(z) - (HALF - 130));
    if (rim > 0) h += Math.pow(rim / 130, 1.6) * 80 * smooth(-20, 80, d) * (0.8 + 0.35 * this.noise(x / 40, z / 40));
    return Math.max(h, 0.5 * smooth(0, 14, d));
  }

  private flattenTowns() {
    for (const id of keys(TOWNS)) {
      const t = TOWNS[id];
      const y = Math.max(3, this.height(t.x, t.z));
      this.eachNear(t.x, t.z, 130, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(68, 128, d)); });
    }
    for (const id of keys(SPOTS)) {
      const t = SPOTS[id];
      const y = this.height(t.x, t.z);
      this.eachNear(t.x, t.z, 64, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(24, 62, d)); });
    }
  }
  private eachNear(x: number, z: number, r: number, f: (k: number, d: number) => void) {
    const i0 = Math.max(0, Math.floor((x - r + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((x + r + HALF) / CELL));
    const j0 = Math.max(0, Math.floor((z - r + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((z + r + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i * CELL - HALF - x, j * CELL - HALF - z);
      if (d <= r) f(j * N + i, d);
    }
  }

  private makeRoad(id: Road['id'], width: number, ctrl: number[][]): Road {
    const step = 4;
    const flat = spline(ctrl, step);
    let ys = flat.map((p) => this.height(p.x, p.z)); if (id === 'dirt') ys[ys.length - 1] = this.nearestRoad(flat.at(-1)!.x, flat.at(-1)!.z)?.y ?? ys.at(-1)!;
    for (let pass = 0; pass < 130; pass++) ys = ys.map((y, i) => (i === 0 || i === ys.length - 1 ? y : (ys[i - 1]! + y + ys[i + 1]!) / 3));
    const road: Road = { id, width, step, pts: flat.map((p, i) => ({ ...p, y: ys[i]! })) };
    this.roads.push(road);
    road.pts.forEach((p, i) => {
      const key = this.bucket(p.x, p.z);
      let list = this.buckets.get(key);
      if (!list) this.buckets.set(key, (list = []));
      list.push({ road, i });
    });
    return road;
  }
  private bucket(x: number, z: number) { return Math.floor((x + HALF) / 32) * 1000 + Math.floor((z + HALF) / 32); }

  private carveRoads() {
    const best = new Float32Array(N * N).fill(1e9), target = new Float32Array(N * N), W = 58;
    for (const road of this.roads) for (const p of road.pts) this.eachNear(p.x, p.z, W + 6, (k, d) => {
      const rel = d - road.width / 2;
      if (rel < best[k]!) { best[k] = rel; target[k] = p.y; }
    });
    for (let k = 0; k < best.length; k++) if (best[k]! < W) { const h = this.heights[k]!, t = target[k]!; this.heights[k] = lerp(t, h, smooth(5, Math.min(W, 26 + Math.abs(h - t) * 2.4), best[k]!)); }
  }

  /** Река режет карту пополам. У дорог остаётся насыпь, там стоят мосты. */
  private carveRiver() {
    const pts = spline(RIVER, 5); let bed = 1e9;
    this.river = pts.map((p) => { bed = Math.min(bed, this.height(p.x, p.z) - 3); return { ...p, y: Math.max(bed + 0.9, 0.02) }; });
    for (const p of this.river) this.soak(p);
    const src = this.heights.slice(), out = this.heights;
    for (const p of this.river) this.eachNear(p.x, p.z, 48, (k, d) => {
      const x = (k % N) * CELL - HALF, z = Math.floor(k / N) * CELL - HALF, h = src[k]!, floor = Math.min(p.y - 0.95, h); if (h - floor < 0.05) return;
      const r = this.nearestRoad(x, z), hold = r ? smooth(r.road.width / 2 + 1, r.road.width / 2 + 24, r.d) : 1, want = lerp(floor, h, smooth(5, Math.min(46, 9 + (h - floor) * 2.6), d));
      out[k] = Math.min(out[k]!, lerp(h, want, hold));
    });
    // Мост нужен только там, где дорога и правда пересекает реку.
    for (const road of this.roads) {
      let best = 1e9, at = 0; road.pts.forEach((q, i) => { const d = this.riverDist(q.x, q.z); if (d < best) { best = d; at = i; } }); if (best > 7) continue;
      const p = road.pts[at]!, a = road.pts[at - 1]!, b = road.pts[at + 1]!; this.bridges.push({ x: p.x, z: p.z, y: p.y, yaw: Math.atan2(b.x - a.x, b.z - a.z), width: road.width });
    }
  }
  private soak(p: RoadPoint) { const k = this.bucket(p.x, p.z), l = this.wet.get(k); if (l) l.push(p); else this.wet.set(k, [p]); }
  /** Расстояние до русла, не точнее пяти метров. Дальше сорока метров ответ всегда «далеко». */
  riverDist(x: number, z: number): number { let b = 1e9; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const l = this.wet.get(this.bucket(x + i * 32, z + j * 32)); if (l) for (const p of l) { const d = Math.hypot(p.x - x, p.z - z); if (d < b) b = d; } } return b; }

  /** Ближайшая точка дороги в радиусе около 30 м, иначе null. С big просёлки к лагерям не считаются: по ним мирные не ездят. */
  nearestRoad(x: number, z: number, big = false): { road: Road; i: number; d: number; y: number } | null {
    let out: { road: Road; i: number; d: number; y: number } | null = null, rel = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.buckets.get(this.bucket(x + a * 32, z + b * 32));
      if (list) for (const e of list) {
        if (big && e.road.id === 'dirt') continue; const p = e.road.pts[e.i]!, d = Math.hypot(p.x - x, p.z - z), r = d - e.road.width / 2;
        if (r < rel) { rel = r; out = { road: e.road, i: e.i, d, y: p.y }; }
      }
    }
    return out;
  }

  /** Высота той же треугольной сетки, которую видит игрок и по которой едут колёса. */
  height(x: number, z: number): number {
    const gx = clamp((x + HALF) / CELL, 0, CELLS - 1e-4), gz = clamp((z + HALF) / CELL, 0, CELLS - 1e-4);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * N + i;
    const a = this.heights[k]!, b = this.heights[k + 1]!, c = this.heights[k + N]!, d = this.heights[k + N + 1]!;
    return fz > fx ? a + (c - a) * fz + (d - c) * fx : a + (b - a) * fx + (d - b) * fz;
  }

  mud(x: number, z: number): boolean { return x > -660 && this.noise(x / 46 + 40, z / 46 - 17) > 0.6; }

  surface(x: number, z: number): Surface {
    if (this.height(x, z) < -0.25) return 'water';
    const r = this.nearestRoad(x, z);
    if (r && r.d < r.road.width / 2 + 0.6) return r.road.id === 'main' ? 'road' : 'track';
    for (const id of keys(TOWNS)) if (dist2(TOWNS[id], { x, z }) < 46) return 'track';
    if (this.riverDist(x, z) < 6.5) return 'water';
    if (x - this.shore(z) < 42) return 'sand';
    return this.mud(x, z) ? 'mud' : 'grass';
  }

  /** Пересечение луча курсора с землёй. */
  raycast(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max = 500) {
    let prev = 0;
    for (let t = 0; t < max; t += 3) {
      const y = o.y + d.y * t;
      if (y < Math.max(0, this.height(o.x + d.x * t, o.z + d.z * t))) {
        let a = prev, b = t;
        for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m < Math.max(0, this.height(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; }
        return { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b };
      }
      prev = t;
    }
    return { x: o.x + d.x * max, y: o.y + d.y * max, z: o.z + d.z * max };
  }

  private add(kind: PropKind, x: number, z: number, rot = 0, s = 1, r = 0, tint = 0.5) {
    this.props.push({ kind, x, z, y: this.height(x, z), rot, s, r, tint });
  }

  /** Свободно ли место: дороги, река, города, находки и поля не застраиваются. */
  private clear(x: number, z: number, road: number, poi = 30, town = 100): boolean {
    const r = this.nearestRoad(x, z);
    if (r && r.d < r.road.width / 2 + road) return false;
    if (Math.abs(x) > HALF - 25 || Math.abs(z) > HALF - 25 || this.height(x, z) < 0.3 || this.riverDist(x, z) < 15) return false;
    for (const id of keys(TOWNS)) if (dist2(TOWNS[id], { x, z }) < town) return false;
    if (poi) for (const id of keys(SPOTS)) if (dist2(SPOTS[id], { x, z }) < poi) return false;
    for (const f of this.fields) { const c = Math.cos(f.rot), q = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * c - dz * q) < f.w / 2 + 3 && Math.abs(dx * q + dz * c) < f.d / 2 + 3) return false; }
    return !WILDS.digs.some((d) => dist2(d, { x, z }) < 17) && !this.bases.some((b) => dist2(b, { x, z }) < yard(b) + 16);
  }

  private placeProps(rng: Rng) {
    this.farms(rng); this.dens(new Rng(this.seed + 19)); this.roadside(rng); this.landmarks(rng); for (const t of keys(TOWNS)) this.buildTown(t, rng);
    for (const b of this.bridges) this.props.push({ kind: 'bridge', x: b.x, z: b.z, y: b.y + 0.12, rot: b.yaw, s: b.width / 10, r: 0, tint: 0.6 });
    for (let i = 4; i < this.river.length - 4; i += 1) for (const s of [-1, 1]) if (rng.chance(0.5)) { const p = this.river[i]!, q = this.river[i + 1]!, l = dist2(p, q) || 1, o = s * rng.range(6, 9), x = p.x + ((q.z - p.z) / l) * o, z = p.z - ((q.x - p.x) / l) * o; const r = this.nearestRoad(x, z); if (!r || r.d > r.road.width / 2 + 3) this.add('reeds', x, z, rng.range(0, 6), rng.range(0.8, 1.5), 0, rng.next()); }
    // Рощи: лес держится шумовых пятен, между ними остаётся простор для манёвра.
    const solid = new Set<number>(), tile = (x: number, z: number) => Math.round((x + HALF) / 9) * 1000 + Math.round((z + HALF) / 9); for (const p of this.props) if (p.r > 1) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) solid.add(tile(p.x + a * 9, p.z + b * 9));
    for (let n = 0; n < 30000; n++) {
      const x = rng.range(-HALF + 20, HALF - 20), z = rng.range(-HALF + 20, HALF - 20), d = x - this.shore(z);
      if (d < 45) continue;
      const g = this.noise(x / 85 + 9, z / 85 + 3), coast = 1 - smooth(150, 420, d), wet = this.riverDist(x, z) < 42 ? 0.18 : 0;
      if (solid.has(tile(x, z))) continue;
      // Голые гребни: на крутом склоне остаются только камни.
      const y = this.height(x, z), steep = Math.max(Math.abs(this.height(x + 6, z) - y), Math.abs(this.height(x, z + 6) - y)) / 6; if (steep > 0.55 || y > 52) { if (rng.chance(0.12) && this.clear(x, z, 8)) this.add('rock', x, z, rng.range(0, 6.28), rng.range(0.8, 2.6), 1, rng.next()); continue; }
      if (g > 0.27 - coast * 0.2 - wet && this.clear(x, z, 9) && rng.chance(0.7)) this.add(rng.chance(0.25 + coast * 0.6) ? 'pine' : 'tree', x, z, rng.range(0, 6.28), rng.range(0.75, 1.4), 0.5, rng.next());
      else if (g < -0.25 && rng.chance(0.1) && this.clear(x, z, 8)) this.add('rock', x, z, rng.range(0, 6.28), rng.range(0.6, 2.1), 1, rng.next());
      else if (rng.chance(0.22) && this.clear(x, z, 2)) this.add(rng.chance(0.3) ? 'flowers' : 'bush', x, z, rng.range(0, 6.28), rng.range(0.6, 1.3), 0, rng.next());
    }
  }

  private farms(rng: Rng) {
    const crops = [0xb9a03e, 0x8b8f3a, 0xa8743a];
    FARMS.forEach(([fx, fz, rot], n) => {
      const at = (a: number, b: number) => [fx + a * Math.cos(rot) + b * Math.sin(rot), fz - a * Math.sin(rot) + b * Math.cos(rot)] as const;
      const put = (k: PropKind, a: number, b: number, r = 0, s = 1, rad = 2) => { const [x, z] = at(a, b); if (this.clear(x, z, rad + 2, 20)) this.add(k, x, z, rot + r, s, rad, rng.next()); };
      put('barn', -14, -4, 0, 1, 6); put('house', 6, -8, 0.2, 0.95, 5); put('windpump', 17, -2, 0, 1, 1.4); put('cart', -2, 5, 1.1, 1, 1.6); put('hay', -22, 7, 0, 1, 1.4); put('hay', -25, 3, 1, 0.8, 1.2); put('barrels', 11, -1, 0, 1, 1); put('person', 3, 0, rng.range(0, 6), 1, 0);
      for (const [k, side] of [[0, -1], [1, 1]] as const) {
        const [x, z] = at(side * 21, 32), w = 34, d = 30;
        if ([[0, 0], [-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].some(([a, b]) => { const c = at(side * 21 + a!, 32 + b!); return !this.clear(c[0], c[1], 3, 22); })) continue;
        const color = crops[(n + k) % 3]!; this.fields.push({ x, z, w, d, rot, color });
        for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const c = at(side * 21 + (i - 4) * 3.6, 32 + (j - 4) * 3.2); this.props.push({ kind: 'crop', x: c[0], z: c[1], y: this.height(c[0], c[1]), rot, s: rng.range(0.85, 1.2), r: 0, tint: (n + k) % 3 === 1 ? 0.15 : 0.7 }); }
        this.add('scarecrow', x, z, rot + 0.3); for (let i = -2; i <= 2; i++) { const c = at(side * 21 + i * 6.2, 32 + d / 2 + 2); this.add('fence', c[0], c[1], rot); }
      }
      for (let i = 0; i < 3; i++) put('cow', rng.range(20, 34), rng.range(2, 12), rng.range(0, 6), 1, 0.9);
    });
  }

  /** Лагеря выбираются до прокладки дорог: каждому выравниваем площадку и ведём к нему свой просёлок. */
  private settle(rng: Rng) {
    const big = this.roads.slice(), way = (b: Base): number[][] | null => {
      // Просёлок уходит от ворот к ближайшей дороге с лёгким изгибом, в обход воды и чужих дворов.
      let near = 1e9, at: RoadPoint | null = null; for (const r of big) for (let i = 14; i < r.pts.length - 14; i++) { const p = r.pts[i]!, d = dist2(p, b); if (d < near) { near = d; at = p; } } if (!at || near < 108 || near > 215) return null;
      b.yaw = Math.atan2(at.x - b.x, at.z - b.z); const s = Math.sin(b.yaw), c = Math.cos(b.yaw), bow = rng.range(10, 22) * (rng.chance(0.5) ? 1 : -1), to = (f: number, a: number) => [b.x + s * f + c * a, b.z + c * f - s * a], R = yard(b);
      const l = [to(R * 0.3, 0), to(R + 16, 0), to((R + 16 + near) / 2, bow), [at.x, at.z]], y0 = this.height(b.x, b.z);
      for (const p of spline(l, 10)) { const k = dist2(p, b) / near; if (this.riverDist(p.x, p.z) < 26 || Math.abs(this.height(p.x, p.z) - lerp(y0, at.y, k)) > 9 || FARMS.some((f) => Math.hypot(f[0] - p.x, f[1] - p.z) < 62) || keys(SPOTS).some((t) => dist2(SPOTS[t], p) < 45)) return null; }
      return l;
    };
    const rough = (x: number, z: number) => { let lo = 1e9, hi = -1e9; for (let k = 0; k < 25; k++) { const r = k ? [12, 24, 36][k % 3]! : 0, y = this.height(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
    const ways = new Map<Base, number[][]>(), first: Base = { ...CAMP, yaw: 0, kind: 'den' }; const mid = big[1]!.pts[(big[1]!.pts.length * 0.55) | 0]!; ways.set(first, way(first) ?? [[CAMP.x, CAMP.z + 8], [mid.x, mid.z]]); this.bases.push(first);
    for (const r of big) for (let i = 45; i < r.pts.length - 45; i += 16) {
      let best = 11, spot: Base | null = null, lane: number[][] | null = null; const p = r.pts[i]!, q = r.pts[i + 1]!, yaw = Math.atan2(q.x - p.x, q.z - p.z);
      for (let n = 0; n < 16; n++) {
        const off = (n % 2 ? 1 : -1) * rng.range(125, 205), x = p.x + Math.cos(yaw) * off, z = p.z - Math.sin(yaw) * off;
        if (Math.abs(x) > HALF - 170 || Math.abs(z) > HALF - 170 || !this.clear(x, z, 60, 105, 310) || this.riverDist(x, z) < 38 || x - this.shore(z) < 90 || FARMS.some((f) => Math.hypot(f[0] - x, f[1] - z) < 105) || this.bases.some((b) => dist2(b, { x, z }) < 300)) continue;
        const e = rough(x, z); if (e >= best) continue; const b: Base = { x, z, yaw: 0, kind: 'fort' }, w = way(b); if (w) { best = e; spot = b; lane = w; }
      }
      if (spot) { spot.kind = this.bases.length % 2 ? 'ruins' : 'den'; this.bases.push(spot); ways.set(spot, lane!); }
    }
    this.pickForts();
    for (const b of this.bases) {
      let y = 0; const R = yard(b); for (let k = 0; k < 16; k++) y += this.height(b.x + Math.cos(k * 0.393) * (k % 2 ? 10 : R * 0.8), b.z + Math.sin(k * 0.393) * (k % 2 ? 10 : R * 0.8)) / 16;
      this.eachNear(b.x, b.z, R + 32, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(R + 6, R + 31, d)); }); b.lane = this.makeRoad('dirt', 4.6, ways.get(b)!);
    }
  }
  /** Обстановка лагерей. Середина двора и круг для объезда всегда свободны. */
  private dens(rng: Rng) {
    for (const b of this.bases) {
      // Местные оси: вперёд это к воротам, откуда уходит просёлок.
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), R = yard(b), put = (k: PropKind, a: number, f: number, rot: number, r: number, size = 1) => this.add(k, b.x + a * c + f * s, b.z - a * s + f * c, b.yaw + rot, size, r, rng.next());
      // Забор кольцом: gap это половина проезда в радианах, holes пропускает звенья, чтобы стена не была сплошной.
      const wall = (gap: number, holes: number) => { const n = Math.floor((R * 6.283) / 7.1); for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; if (Math.abs(wrap(a)) < gap || rng.chance(holes)) continue; put('palisade', Math.sin(a) * R, Math.cos(a) * R, a, 3.4); } };
      if (b.kind === 'fort') {
        // Сплошной частокол и ворота. Внутри дом вожака, мастерская, склад, палатки и вышки по углам.
        wall(0.17, 0); put('lair', -14, -20, 0.45, 5); put('lair', 15, -20, -0.5, 5); put('shed', 27, -5, -1.4, 3.4); put('tank', -26, -5, 0, 4); put('tent', 26, 5, -1.3, 1.8); put('tent', 25, 13, -1, 1.8); put('tent', -27, 5, 1.3, 1.8); put('tent', -25, 13, 1, 1.8); put('hulk', -4, -28, 1.4, 2); put('hulk', 5, -29, 1.8, 2); put('crates', 23, -13, 0.4, 1.4); put('barrels', -23, -13, 0.6, 1); put('crates', -27, -13, 0.8, 1.4); put('barrels', 28, -13, 0.2, 1);
        for (const e of [-1, 1]) { put('lookout', e * 15, 26, 0, 2); put('flag', e * 5.6, FORT_R + 1.5, 0, 0.3); put('sandbags', e * 13, FORT_R + 9, e * 0.3, 3); put('sandbags', e * 22, FORT_R + 4, e * 0.6, 3); } put('flag', 0, -24, 0, 0.3);
      } else if (b.kind === 'ruins') {
        // Брошенный посёлок: каркасы домов вокруг площади.
        put('shell', 0, -20, 0, 4.4); put('shell', -20, -5, 1.5, 4.4); put('shell', 20, -3, -1.5, 4.4); put('ruin', -17, 13, 0.8, 3); put('ruin', 18, 13, -0.8, 3); put('ruin', -13, -19, 0.4, 3); put('ruin', 13, -20, 1.7, 2.6, 0.9); put('ruin', -26, 6, 1.5, 3); put('ruin', 27, 8, 1.4, 3); put('hulk', -10, 22, 0.8, 2); put('hulk', 24, -14, 2.1, 2); put('tent', 13, 20, -2.5, 1.8); put('tent', -23, -15, 1, 1.8); put('barrels', 7, -13, 0, 1); put('crates', -13, -11, 0.4, 1.4); put('bones', 8, 24, 0.4, 0); put('flag', -6, 24, 0, 0.3); put('cross', 9, 28, 0.2, 0.4);
      } else {
        // Самодельная база: забор с дырами, хибары, палатки и вышка у въезда.
        wall(0.3, 0.3); put('lair', -8, -18, 0.3, 5); put('lair', 10, -18, -0.4, 5); put('tent', 20, -8, -1.2, 1.8); put('tent', 21, 0, -1.5, 1.8); put('tent', 19, 8, -1.8, 1.8); put('shed', -20, -3, 1.4, 3.4); put('tent', -19, 7, 1.7, 1.8); put('lookout', -13, 18, 0, 2); put('hulk', 14, 17, 2, 2); put('hulk', -18, -13, 0.6, 2); put('barrels', 1, -16, 0.6, 1); put('crates', 16, -13, 0.3, 1.4); put('flag', 7.5, R + 1, 0, 0.3); put('flag', -7.5, R + 1, 0, 0.3);
      }
      // Там, где просёлок сворачивает с дороги, стоит примета: шест с тряпкой и кости.
      const p = b.lane!.pts, k = p.length - 7, q = p[k]!, o = p[k + 1]!, w = Math.atan2(o.x - q.x, o.z - q.z); this.add('flag', q.x + Math.cos(w) * 4.6, q.z - Math.sin(w) * 4.6, w, 0.8, 0.3, 0.1); this.add('bones', q.x - Math.cos(w) * 4.4, q.z + Math.sin(w) * 4.4, w + 1);
    }
  }

  /** Пять лагерей становятся крепостями: далеко друг от друга и от городов. */
  private pickForts() {
    const port = TOWNS.port, far = (b: Base) => dist2(b, port), pool = this.bases.slice(1).filter((b) => keys(TOWNS).every((t) => dist2(TOWNS[t], b) > 330) && far(b) > 420), out: Base[] = [];
    // Каждая следующая встаёт как можно дальше от уже выбранных.
    while (out.length < FORTS && pool.length) { pool.sort((a, b) => (out.length ? Math.min(...out.map((o) => dist2(o, b))) - Math.min(...out.map((o) => dist2(o, a))) : far(a) - far(b))); out.push(pool.shift()!); }
    out.sort((a, b) => far(a) - far(b)).forEach((b, i) => { b.kind = 'fort'; b.fort = i; });
  }

  /** Столбы, вешки, щиты и брошенные вещи: по ним видно скорость и расстояние. */
  private roadside(rng: Rng) {
    const [main, track, ...spurs] = this.roads.filter((r) => r.id !== 'dirt') as [Road, Road, ...Road[]];
    const side = (r: Road, i: number, off: number) => { const p = r.pts[i]!, q = r.pts[Math.min(r.pts.length - 1, i + 1)]!, yaw = Math.atan2(q.x - p.x, q.z - p.z); return { x: p.x + Math.cos(yaw) * off, z: p.z - Math.sin(yaw) * off, yaw }; };
    let line: number[] = [];
    for (let i = 16; i < main.pts.length - 14; i += 9) {
      const p = side(main, i, -(main.width / 2 + 3.4)); const cut = this.nearestRoad(p.x, p.z); if (this.riverDist(p.x, p.z) < 8 || (cut?.road.id === 'dirt' && cut.d < 4)) continue;
      this.add('pole', p.x, p.z, p.yaw, 1, 0.4); line.push(p.x, this.height(p.x, p.z) + 6.6, p.z);
      if (i % 27 === 7) this.add('milestone', side(main, i, main.width / 2 + 1.8).x, side(main, i, main.width / 2 + 1.8).z, p.yaw);
    }
    this.wires.push(line); line = [];
    const extras: PropKind[] = ['billboard', 'ruin', 'cart', 'crates', 'hulk', 'ruin', 'billboard', 'barrels', 'cross', 'bones'];
    for (const r of [main, track, ...spurs]) for (let i = r.id === 'spur' ? 15 : 30; i < r.pts.length - 15; i += 15) {
      const k = extras[(i / 15 + (r === track ? 4 : 0)) % extras.length | 0]!, off = (rng.chance(0.5) ? 1 : -1) * (r.width / 2 + (k === 'billboard' || k === 'ruin' ? 6.5 : 4.5)), p = side(r, i, off);
      if (this.riverDist(p.x, p.z) < 16 || !this.clear(p.x, p.z, 2, 24)) continue;
      this.add(k, p.x, p.z, k === 'billboard' ? p.yaw + (off > 0 ? -0.5 : 0.5) + (rng.chance(0.5) ? Math.PI : 0) : rng.range(0, 6), 1, 2.4, rng.next());
      if (k === 'ruin') this.add('ruin', p.x + Math.sin(p.yaw) * 5, p.z + Math.cos(p.yaw) * 5, p.yaw + 1.2, 0.8, 2, rng.next());
    }
    for (const r of spurs) { const p = side(r, 5, r.width / 2 + 2); this.add('sign', p.x, p.z, p.yaw, 1, 0.4); }
    for (const [r, i] of [[main, 13], [main, main.pts.length - 14], [track, 13], [track, track.pts.length - 14]] as const) { const p = side(r, i, r.width / 2 + 2); this.add('sign', p.x, p.z, p.yaw, 1, 0.4); }
  }

  private landmarks(rng: Rng) {
    const p = SPOTS, ring = (id: SpotId, k: PropKind, n: number, R: number, s = 1, r = 1, face = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.2; this.add(k, p[id].x + Math.cos(a) * R, p[id].z + Math.sin(a) * R, -a + face, s, r, rng.next()); } };
    const at = (id: SpotId, k: PropKind, dx: number, dz: number, rot = 0, r = 2, s = 1) => this.add(k, p[id].x + dx, p[id].z + dz, rot, s, r, rng.next());
    at('lighthouse', 'lighthouse', -15, 0, 0, 4); at('lighthouse', 'cabin', -8, -15, 0.3, 3); at('lighthouse', 'person', -6, -4, 1.2, 0); at('lighthouse', 'crates', 4, -9, 0.4, 1.4);
    at('airship', 'airship', 8, 15, 0.7, 6); at('airship', 'person', 9, -6, 0.4, 0); at('airship', 'crates', -10, 4, 0.4, 1.4); at('airship', 'cross', -9, -7, 0.2, 0.4);
    at('farm', 'barn', -14, -8, 0.5, 6); at('farm', 'house', 13, -12, -0.4, 5); at('farm', 'windpump', 17, 6, 0, 1.4); at('farm', 'hay', -18, 8, 0, 1.4); for (let a = 0; a < 6; a++) at('farm', 'fence', -18 + a * 6.2, 18, 0, 0);
    at('field', 'derrick', 0, -13, 0.4, 4); at('field', 'person', 5, -8, 0.4, 0); at('field', 'shed', 14, 2, 0.4, 3.4); at('field', 'tank', -14, -6, 0, 4); at('field', 'pipe', -7, -10, 0, 0); at('field', 'barrels', 8, 9, 1, 1);
    at('grove', 'goldtree', 2, -9, 0, 1); at('grove', 'tent', 13, -6, 1, 1.8); at('grove', 'person', 6, -5, 0.5, 0); ring('grove', 'stone', 16, 21, 1.2, 0.5);
    at('windmill', 'mill', -8, -10, 0.4, 3.5); at('windmill', 'person', 1, -9, 2.9, 0); at('windmill', 'cart', 9, -4, 1, 1.6); at('windmill', 'hay', 6, 9, 0, 1.4);
    at('chapel', 'chapel', 0, -13, 0, 4.5); ring('chapel', 'cross', 7, 19, 1, 0.4, 1.57);
    // Осыпь за спиной у жилы: камни скатились с горы.
    for (const d of WILDS.digs) for (let i = -2; i <= 2; i++) { const a = d.up + i * 0.34, R = 15 + Math.abs(i) * 1.5; this.add('rock', d.x + Math.sin(a) * R, d.z + Math.cos(a) * R, i * 1.7 + 1, 2.3 - Math.abs(i) * 0.35, 1, rng.next()); }
    for (let i = 0; i < 5; i++) at('trench', 'sandbags', -14 + i * 7, -9 - (i % 2) * 2, (i % 2) * 0.3, 3); at('trench', 'flag', 0, -14, 0, 0.3); at('trench', 'crates', 9, 6, 1, 1.4); at('trench', 'cross', -11, 7, 0.1, 0.4);
    for (let i = 0; i < 15; i++) at('graveyard', 'hulk', -16 + (i % 5) * 8, 14 + Math.floor(i / 5) * 9, 1.57, 2); at('graveyard', 'person', 3, 8, 2.8, 0);
    at('mine', 'minehead', 0, 14, 0, 4); at('mine', 'person', 6, 7, 3, 0); at('mine', 'shed', 14, -6, -0.4, 3.4); at('mine', 'crates', -9, -4, 0.7, 1.4); at('mine', 'rock', -14, 12, 0, 2, 2.2); at('mine', 'rock', 9, 19, 1, 2, 2.6);
    ring('stones', 'face', 12, 17, 1, 1.2, -1.57); at('stones', 'flowers', 0, 0, 0, 0, 1.6);
    at('wreckship', 'wreckship', -16, 8, 0.5, 9); at('wreckship', 'crates', 6, -6, 0.3, 1.4); at('wreckship', 'barrels', 9, 3, 0.3, 1); at('wreckship', 'bones', 2, 10, 0.3, 0);
    at('weather', 'station', 0, -10, 0, 3); at('weather', 'mast', 8, -9, 0, 1, 0.5); at('weather', 'fence', 0, -16, 0, 0);
    at('circus', 'circus', 0, -18, 0, 8); at('circus', 'person', 4, -8, 0.2, 0); at('circus', 'wagon', 17, -4, 0.8, 5, 0.6); at('circus', 'stall', -13, -4, 0.5, 1.6); at('circus', 'flag', -8, 2, 0, 0.3);
    at('wagon', 'wagon', 0, -9, 1.4, 6); at('wagon', 'sign', 9, -5, 0.4, 0.4); at('wagon', 'bones', -7, 4, 0, 0);
    at('cabin', 'cabin', 0, -10, 0.2, 3); at('cabin', 'crates', 7, -7, 0, 1.4); at('cabin', 'fence', -8, -4, 0.7, 0);
    at('radio', 'mast', 0, -11, 0, 1.4); at('radio', 'shed', 9, -10, 0.2, 3.4);
    for (const z of [-14, 14]) { at('duel', 'stone', -2, z, 0, 0.4, 1.4); at('duel', 'stone', 2, z, 0, 0.4, 1.4); } at('duel', 'flowers', 0, -17, 0, 0); at('duel', 'cross', 0, 17, 0, 0.4);
    at('tank', 'steamtank', 0, -9, 0.6, 3.4); at('tank', 'crates', 8, -5, 0.3, 1.4); at('tank', 'ruin', -9, -9, 0.4, 3);
    at('spring', 'spring', 0, -9, 0, 0); ring('spring', 'rock', 7, 15, 0.8, 1); at('spring', 'flowers', 5, 3, 0, 0);
  }

  private buildTown(id: TownId, rng: Rng) {
    const t = TOWNS[id], port = id === 'port', crown = id === 'crown', free: [number, number, number][] = [];
    const put = (k: PropKind, x: number, z: number, rot: number, s: number, r: number) => {
      const q = this.nearestRoad(x, z); if ((q && q.d < q.road.width / 2 + r + 2.2) || x - this.shore(z) < 30 || free.some((f) => Math.hypot(f[0] - x, f[1] - z) < f[2] + r + 0.6)) return false;
      this.add(k, x, z, rot, s, r, rng.next()); free.push([x, z, r]); return true;
    };
    // Памятник стоит на площади в стороне от обеих дорог.
    let mx = 0, mz = 0; for (const r of this.roads) { const e = [r.pts[6]!, r.pts[r.pts.length - 7]!].find((p) => dist2(p, t) < 40); if (!e) continue; const d = dist2(e, t); mx -= (e.x - t.x) / d; mz -= (e.z - t.z) / d; } const ml = Math.hypot(mx, mz) || 1; put('fountain', t.x + (mx / ml) * 17, t.z + (mz / ml) * 17, 0, 1, 2.8);
    const landmarks: [PropKind, number, number, number][] = port ? [['saloon', 0.95, 33, 7], ['church', 4.3, 38, 7], ['tower', 2.3, 36, 3]] : crown ? [['church', 1.4, 38, 7], ['saloon', 2.7, 33, 7], ['tower', 0.4, 34, 3], ['tower', 4.4, 34, 3]] : [['saloon', 2.6, 33, 7], ['church', 5.4, 40, 7], ['tower', 1.2, 36, 3]];
    for (const [k, a0, R, r] of landmarks) for (let n = 0; n < 14; n++) { const a = a0 + n * 0.22; if (put(k, t.x + Math.cos(a) * R, t.z + Math.sin(a) * R, -a - Math.PI / 2, 1, r)) break; }
    for (let n = 0; n < 9; n++) { const a = n * 0.7 + 0.3; put('stall', t.x + Math.cos(a) * 24, t.z + Math.sin(a) * 24, -a - Math.PI / 2, 1, 1.8); }
    // Районы: у порта склады к морю, у нефтяного города промысел с дальней стороны.
    const work = port ? Math.PI : crown ? 1.2 : -0.6;
    for (let ring = 0; ring < 4; ring++) { const R = 37 + ring * 15, count = 11 + ring * 5; for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + ring * 0.23 + rng.range(-0.04, 0.04), far = R + rng.range(-1.5, 1.5), x = t.x + Math.cos(a) * far, z = t.z + Math.sin(a) * far, near = Math.cos(a - work) > 0.45;
      const kind: PropKind = near ? (port || crown ? rng.pick(crown ? (['shed', 'tent', 'tent', 'crates'] as const) : (['warehouse', 'shed', 'warehouse', 'crates'] as const)) : rng.pick(['derrick', 'tank', 'shed', 'derrick'] as const)) : rng.chance(0.16) ? 'shed' : ring > 2 && rng.chance(0.4) ? 'tent' : 'house';
      put(kind, x, z, -a - Math.PI / 2, rng.range(0.85, 1.1), { warehouse: 6.6, shed: 3.3, crates: 1.6, derrick: 3.4, tank: 3.8, tent: 2, house: 5 }[kind as 'house']);
    } }
    for (let n = 0; n < 70; n++) { const a = rng.range(0, 6.283), R = rng.range(21, 92), k = rng.pick(['barrels', 'crates', 'lamp', 'cart', 'lamp', 'fence', 'barrels'] as const); put(k, t.x + Math.cos(a) * R, t.z + Math.sin(a) * R, rng.range(0, 6), 1, k === 'cart' ? 1.8 : 1.1); }
    for (let n = 0; n < 34; n++) { const a = rng.range(0, 6.283), R = rng.range(18, 66), x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R; put('person', x, z, rng.range(0, 6), rng.range(0.9, 1.1), 0.5); }
    if (port) {
      const sx = this.shore(t.z); this.add('pier', sx - 22, t.z + 6, 0, 1, 0); this.add('crane', sx - 4, t.z - 9, 0.3, 1, 2.5); this.add('ship', sx - 52, t.z + 26, 0.12, 1, 0);
      for (const dz of [-52, 58]) { const s2 = this.shore(t.z + dz); this.add('pier', s2 - 26, t.z + dz, 0, 0.8, 0); this.add('crane', s2 - 2, t.z + dz + 12, -0.2, 1, 2.5); }
      for (let n = 0; n < 12; n++) { const z = t.z - 60 + n * 11; this.add(n % 3 ? 'crates' : 'barrels', this.shore(z) + rng.range(8, 22), z, rng.range(0, 3), 1, 1.4, rng.next()); }
    } else if (crown) {
      // Гарнизон: мешки с песком и флаги у въездов.
      for (let n = 0; n < 26; n++) { const a = (n / 26) * 6.283; put(n % 5 ? 'sandbags' : 'flag', t.x + Math.cos(a) * 97, t.z + Math.sin(a) * 97, -a - Math.PI / 2, 1, n % 5 ? 3 : 0.4); }
    } else for (let n = 0; n < 6; n++) { const a = work + (n - 2.5) * 0.28; this.add('pipe', t.x + Math.cos(a) * 58, t.z + Math.sin(a) * 58, -a, 1, 0); }
  }
}
