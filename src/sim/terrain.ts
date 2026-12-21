/** Рельеф, дороги и расстановка предметов. Не знает ни о физике, ни о графике. */
import { Rng } from './rng';
import { clamp, dist2, lerp, smooth } from './math';
import { TOWNS, POIS, keys, type PoiId } from './data';

export const SIZE = 1536, HALF = SIZE / 2, CELLS = 240, N = CELLS + 1, CELL = SIZE / CELLS;
export type Surface = 'road' | 'track' | 'grass' | 'sand' | 'mud' | 'water';
export interface P2 { x: number; z: number }
export interface RoadPoint extends P2 { y: number }
export interface Road { id: 'main' | 'track'; width: number; pts: RoadPoint[]; step: number }
export type PropKind = 'pine' | 'tree' | 'bush' | 'rock' | 'house' | 'shed' | 'tank' | 'derrick' | 'crane' | 'lighthouse' | 'airship' | 'barn' | 'goldtree' | 'tent' | 'pier' | 'ship' | 'warehouse' | 'fence'
  | 'tower' | 'church' | 'saloon' | 'fountain' | 'stall' | 'crates' | 'barrels' | 'lamp' | 'pole' | 'hay' | 'windpump' | 'ruin' | 'cow' | 'sign' | 'billboard' | 'cart' | 'mill' | 'chapel' | 'sandbags' | 'hulk' | 'minehead'
  | 'face' | 'wreckship' | 'station' | 'circus' | 'wagon' | 'cabin' | 'mast' | 'steamtank' | 'stone' | 'crop' | 'person' | 'scarecrow' | 'bridge' | 'milestone' | 'reeds' | 'flag' | 'pipe' | 'cross' | 'flowers' | 'spring' | 'bones';
export interface Field { x: number; z: number; w: number; d: number; rot: number; color: number }
export interface Prop { kind: PropKind; x: number; z: number; y: number; rot: number; s: number; r: number; tint: number }

const MAIN: number[][] = [[-430, 330], [-345, 425], [-190, 478], [-20, 420], [95, 300], [90, 140], [70, 30], [170, -55], [330, -70], [455, -160], [485, -290], [430, -380]];
const TRACK: number[][] = [[-430, 330], [-425, 215], [-320, 80], [-190, 0], [-95, -130], [-20, -270], [120, -340], [270, -335], [430, -380]];
const RIVER: number[][] = [[650, 150], [520, 130], [400, 95], [260, 62], [185, 28], [115, -20], [40, -62], [-70, -78], [-150, -56], [-280, -72], [-400, -32], [-500, -45], [-600, -50]];
const FARMS: [number, number, number][] = [[10, 520, 0.2], [-300, 525, 0.5], [320, -165, -0.3], [-315, 205, 0.8], [190, 215, 0.1], [-20, 205, -0.5], [560, -210, 0.4], [-160, -400, 0.3]];
export const CAMP = { x: -70, z: -215 };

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
  heights = new Float32Array(N * N);
  roads: Road[] = [];
  props: Prop[] = []; fields: Field[] = []; river: RoadPoint[] = []; bridges: { x: number; z: number; y: number; yaw: number; width: number }[] = []; wires: number[][] = [];
  private seed: number;
  private buckets = new Map<number, { road: Road; i: number }[]>();

  constructor(seed = 1921) {
    this.seed = seed;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
      this.heights[j * N + i] = this.base(i * CELL - HALF, j * CELL - HALF);
    this.flattenTowns();
    this.makeRoad('main', 10, MAIN);
    this.makeRoad('track', 6.5, TRACK);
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
  shore(z: number): number { return -560 + 34 * Math.sin(z / 150 + 1) + 16 * Math.sin(z / 57); }

  private base(x: number, z: number): number {
    const d = x - this.shore(z);
    if (d < 0) return Math.max(-7, d * 0.11);
    const inland = smooth(20, 420, d);
    let h = Math.min(d * 0.05, 3);
    h += inland * (this.noise(x / 190, z / 190) * 11 + 6) + smooth(10, 120, d) * this.noise(x / 62, z / 62) * 3.2 + this.noise(x / 22, z / 22) * 0.5;
    const rim = Math.max(0, x - (HALF - 110), Math.abs(z) - (HALF - 110));
    if (rim > 0) h += Math.pow(rim / 110, 1.6) * 62 * smooth(-20, 80, d) * (0.8 + 0.35 * this.noise(x / 40, z / 40));
    return Math.max(h, 0.5 * smooth(0, 14, d));
  }

  private flattenTowns() {
    for (const id of keys(TOWNS)) {
      const t = TOWNS[id];
      const y = Math.max(3, this.height(t.x, t.z));
      this.eachNear(t.x, t.z, 130, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(68, 128, d)); });
    }
    for (const id of keys(POIS)) {
      const t = POIS[id];
      const y = this.height(t.x, t.z);
      this.eachNear(t.x, t.z, 50, (k, d) => { this.heights[k] = lerp(y, this.heights[k]!, smooth(20, 48, d)); });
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

  private makeRoad(id: Road['id'], width: number, ctrl: number[][]) {
    const step = 4;
    const flat = spline(ctrl, step);
    let ys = flat.map((p) => this.height(p.x, p.z));
    for (let pass = 0; pass < 40; pass++) ys = ys.map((y, i) => (i === 0 || i === ys.length - 1 ? y : (ys[i - 1]! + y + ys[i + 1]!) / 3));
    const road: Road = { id, width, step, pts: flat.map((p, i) => ({ ...p, y: ys[i]! })) };
    this.roads.push(road);
    road.pts.forEach((p, i) => {
      const key = this.bucket(p.x, p.z);
      let list = this.buckets.get(key);
      if (!list) this.buckets.set(key, (list = []));
      list.push({ road, i });
    });
  }
  private bucket(x: number, z: number) { return Math.floor((x + HALF) / 32) * 1000 + Math.floor((z + HALF) / 32); }

  private carveRoads() {
    const best = new Float32Array(N * N).fill(1e9), target = new Float32Array(N * N);
    for (const road of this.roads) for (const p of road.pts) this.eachNear(p.x, p.z, 36, (k, d) => {
      const rel = d - road.width / 2;
      if (rel < best[k]!) { best[k] = rel; target[k] = p.y; }
    });
    for (let k = 0; k < best.length; k++) if (best[k]! < 30) this.heights[k] = lerp(target[k]!, this.heights[k]!, smooth(6, 29, best[k]!));
  }

  /** Река режет карту пополам. У дорог остаётся насыпь, там стоят мосты. */
  private carveRiver() {
    const pts = spline(RIVER, 5); let bed = 1e9;
    this.river = pts.map((p) => { bed = Math.min(bed, this.height(p.x, p.z) - 3); return { ...p, y: Math.max(bed + 0.9, 0.02) }; });
    const src = this.heights.slice(), out = this.heights;
    for (const p of this.river) this.eachNear(p.x, p.z, 48, (k, d) => {
      const x = (k % N) * CELL - HALF, z = Math.floor(k / N) * CELL - HALF, h = src[k]!, floor = Math.min(p.y - 0.95, h); if (h - floor < 0.05) return;
      const r = this.nearestRoad(x, z), hold = r ? smooth(r.road.width / 2 + 1, r.road.width / 2 + 24, r.d) : 1, want = lerp(floor, h, smooth(5, Math.min(46, 9 + (h - floor) * 2.6), d));
      out[k] = Math.min(out[k]!, lerp(h, want, hold));
    });
    for (const road of this.roads) {
      let best = 1e9, at = 0; road.pts.forEach((q, i) => { for (const p of this.river) { const d = dist2(p, q); if (d < best) { best = d; at = i; } } });
      const p = road.pts[at]!, a = road.pts[at - 1]!, b = road.pts[at + 1]!; this.bridges.push({ x: p.x, z: p.z, y: p.y, yaw: Math.atan2(b.x - a.x, b.z - a.z), width: road.width });
    }
  }
  /** Расстояние до русла, не точнее пяти метров. */
  riverDist(x: number, z: number): number { let b = 1e9; for (let i = 0; i < this.river.length; i += 2) { const p = this.river[i]!, d = Math.abs(p.x - x) > 90 ? 1e9 : Math.hypot(p.x - x, p.z - z); if (d < b) b = d; } return b; }

  /** Ближайшая точка дороги в радиусе около 30 м, иначе null. */
  nearestRoad(x: number, z: number): { road: Road; i: number; d: number } | null {
    let out: { road: Road; i: number; d: number } | null = null, rel = 1e9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const list = this.buckets.get(this.bucket(x + a * 32, z + b * 32));
      if (list) for (const e of list) {
        const p = e.road.pts[e.i]!, d = Math.hypot(p.x - x, p.z - z), r = d - e.road.width / 2;
        if (r < rel) { rel = r; out = { road: e.road, i: e.i, d }; }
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

  mud(x: number, z: number): boolean { return x > -330 && this.noise(x / 46 + 40, z / 46 - 17) > 0.6; }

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
    if (poi) for (const id of keys(POIS)) if (dist2(POIS[id], { x, z }) < poi) return false;
    for (const f of this.fields) { const c = Math.cos(f.rot), q = Math.sin(f.rot), dx = x - f.x, dz = z - f.z; if (Math.abs(dx * c - dz * q) < f.w / 2 + 3 && Math.abs(dx * q + dz * c) < f.d / 2 + 3) return false; }
    return dist2(CAMP, { x, z }) > 34;
  }

  private placeProps(rng: Rng) {
    this.farms(rng); this.roadside(rng); this.landmarks(rng); this.buildTown('port', rng); this.buildTown('wells', rng);
    for (const b of this.bridges) this.props.push({ kind: 'bridge', x: b.x, z: b.z, y: b.y + 0.12, rot: b.yaw, s: b.width / 10, r: 0, tint: 0.6 });
    for (let i = 4; i < this.river.length - 4; i += 1) for (const s of [-1, 1]) if (rng.chance(0.5)) { const p = this.river[i]!, q = this.river[i + 1]!, l = dist2(p, q) || 1, o = s * rng.range(6, 9), x = p.x + ((q.z - p.z) / l) * o, z = p.z - ((q.x - p.x) / l) * o; const r = this.nearestRoad(x, z); if (!r || r.d > r.road.width / 2 + 3) this.add('reeds', x, z, rng.range(0, 6), rng.range(0.8, 1.5), 0, rng.next()); }
    // Рощи: лес держится шумовых пятен, между ними остаётся простор для манёвра.
    const solid = this.props.filter((p) => p.r > 1);
    for (let n = 0; n < 9000; n++) {
      const x = rng.range(-HALF + 20, HALF - 20), z = rng.range(-HALF + 20, HALF - 20), d = x - this.shore(z);
      if (d < 45) continue;
      const g = this.noise(x / 85 + 9, z / 85 + 3), coast = 1 - smooth(150, 420, d), wet = this.riverDist(x, z) < 42 ? 0.18 : 0;
      if (solid.some((p) => Math.abs(p.x - x) < 9 && Math.abs(p.z - z) < 9)) continue;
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

  /** Столбы, вешки, щиты и брошенные вещи: по ним видно скорость и расстояние. */
  private roadside(rng: Rng) {
    const [main, track] = this.roads as [Road, Road];
    const side = (r: Road, i: number, off: number) => { const p = r.pts[i]!, q = r.pts[Math.min(r.pts.length - 1, i + 1)]!, yaw = Math.atan2(q.x - p.x, q.z - p.z); return { x: p.x + Math.cos(yaw) * off, z: p.z - Math.sin(yaw) * off, yaw }; };
    let line: number[] = [];
    for (let i = 16; i < main.pts.length - 14; i += 9) {
      const p = side(main, i, -(main.width / 2 + 3.4)); if (this.riverDist(p.x, p.z) < 8) continue;
      this.add('pole', p.x, p.z, p.yaw, 1, 0.4); line.push(p.x, this.height(p.x, p.z) + 6.6, p.z);
      if (i % 27 === 7) this.add('milestone', side(main, i, main.width / 2 + 1.8).x, side(main, i, main.width / 2 + 1.8).z, p.yaw);
    }
    this.wires.push(line); line = [];
    const extras: PropKind[] = ['billboard', 'ruin', 'cart', 'crates', 'hulk', 'ruin', 'billboard', 'barrels', 'cross', 'bones'];
    for (const r of [main, track]) for (let i = 30; i < r.pts.length - 30; i += 15) {
      const k = extras[(i / 15 + (r === track ? 4 : 0)) % extras.length | 0]!, off = (rng.chance(0.5) ? 1 : -1) * (r.width / 2 + (k === 'billboard' || k === 'ruin' ? 6.5 : 4.5)), p = side(r, i, off);
      if (this.riverDist(p.x, p.z) < 16 || !this.clear(p.x, p.z, 2, 24)) continue;
      this.add(k, p.x, p.z, k === 'billboard' ? p.yaw + (off > 0 ? -0.5 : 0.5) + (rng.chance(0.5) ? Math.PI : 0) : rng.range(0, 6), 1, 2.4, rng.next());
      if (k === 'ruin') this.add('ruin', p.x + Math.sin(p.yaw) * 5, p.z + Math.cos(p.yaw) * 5, p.yaw + 1.2, 0.8, 2, rng.next());
    }
    for (const [r, i] of [[main, 13], [main, main.pts.length - 14], [track, 13], [track, track.pts.length - 14]] as const) { const p = side(r, i, r.width / 2 + 2); this.add('sign', p.x, p.z, p.yaw, 1, 0.4); }
  }

  private landmarks(rng: Rng) {
    const p = POIS, ring = (id: PoiId, k: PropKind, n: number, R: number, s = 1, r = 1, face = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + 0.2; this.add(k, p[id].x + Math.cos(a) * R, p[id].z + Math.sin(a) * R, -a + face, s, r, rng.next()); } };
    const at = (id: PoiId, k: PropKind, dx: number, dz: number, rot = 0, r = 2, s = 1) => this.add(k, p[id].x + dx, p[id].z + dz, rot, s, r, rng.next());
    for (let a = 0; a < 6; a++) this.add('tent', CAMP.x - 14 + Math.cos(a * 1.05) * 16, CAMP.z + Math.sin(a * 1.05) * 16, a * 1.05, 1, 1.8, rng.next());
    this.add('barrels', CAMP.x - 12, CAMP.z + 2, 0, 1, 1); this.add('hulk', CAMP.x + 8, CAMP.z - 14, 1, 1, 2); this.add('flag', CAMP.x - 14, CAMP.z - 3, 0, 1, 0.3, 0.1);
    at('lighthouse', 'lighthouse', -14, 0, 0, 4); at('lighthouse', 'cabin', -6, -14, 0.3, 3); at('lighthouse', 'crates', 4, -9, 0.4, 1.4);
    at('airship', 'airship', 6, 12, 0.7, 6); at('airship', 'crates', -10, 4, 0.4, 1.4); at('airship', 'cross', -9, -7, 0.2, 0.4);
    at('farm', 'barn', -14, -8, 0.5, 6); at('farm', 'house', 13, -12, -0.4, 5); at('farm', 'windpump', 17, 6, 0, 1.4); at('farm', 'hay', -18, 8, 0, 1.4); for (let a = 0; a < 6; a++) at('farm', 'fence', -18 + a * 6.2, 18, 0, 0);
    at('field', 'derrick', 0, -12, 0.4, 4); at('field', 'shed', 14, 2, 0.4, 3.4); at('field', 'tank', -14, -6, 0, 4); at('field', 'pipe', -7, -10, 0, 0); at('field', 'barrels', 8, 9, 1, 1);
    at('grove', 'goldtree', 0, -8, 0, 1); ring('grove', 'stone', 16, 21, 1.2, 0.5);
    at('windmill', 'mill', -8, -8, 0.4, 3.5); at('windmill', 'cart', 9, -4, 1, 1.6); at('windmill', 'hay', 6, 9, 0, 1.4);
    at('chapel', 'chapel', 0, -13, 0, 4.5); ring('chapel', 'cross', 7, 19, 1, 0.4, 1.57);
    for (let i = 0; i < 5; i++) at('trench', 'sandbags', -14 + i * 7, -9 - (i % 2) * 2, (i % 2) * 0.3, 3); at('trench', 'flag', 0, -14, 0, 0.3); at('trench', 'crates', 9, 6, 1, 1.4); at('trench', 'cross', -11, 7, 0.1, 0.4);
    for (let i = 0; i < 15; i++) at('graveyard', 'hulk', -16 + (i % 5) * 8, -17 - Math.floor(i / 5) * 9, 1.57, 2);
    at('mine', 'minehead', 0, -13, 0, 4); at('mine', 'shed', 14, -6, -0.4, 3.4); at('mine', 'crates', -9, -4, 0.7, 1.4); at('mine', 'rock', -14, -12, 0, 2, 2.2); at('mine', 'rock', 9, -18, 1, 2, 2.6);
    ring('stones', 'face', 12, 17, 1, 1.2, -1.57); at('stones', 'flowers', 0, 0, 0, 0, 1.6);
    at('wreckship', 'wreckship', -16, 8, 0.5, 9); at('wreckship', 'crates', 6, -6, 0.3, 1.4); at('wreckship', 'barrels', 9, 3, 0.3, 1); at('wreckship', 'bones', 2, 10, 0.3, 0);
    at('weather', 'station', 0, -10, 0, 3); at('weather', 'mast', 8, -9, 0, 1, 0.5); at('weather', 'fence', 0, -16, 0, 0);
    at('circus', 'circus', 0, -17, 0, 8); at('circus', 'wagon', 17, -4, 0.8, 5, 0.6); at('circus', 'stall', -13, -4, 0.5, 1.6); at('circus', 'flag', -8, 2, 0, 0.3);
    at('wagon', 'wagon', 0, -9, 1.4, 6); at('wagon', 'sign', 9, -5, 0.4, 0.4); at('wagon', 'bones', -7, 4, 0, 0);
    at('cabin', 'cabin', 0, -10, 0.2, 3); at('cabin', 'crates', 7, -7, 0, 1.4); at('cabin', 'fence', -8, -4, 0.7, 0);
    at('radio', 'mast', 0, -11, 0, 1.4); at('radio', 'shed', 9, -10, 0.2, 3.4);
    for (const z of [-14, 14]) { at('duel', 'stone', -2, z, 0, 0.4, 1.4); at('duel', 'stone', 2, z, 0, 0.4, 1.4); } at('duel', 'flowers', 0, -17, 0, 0); at('duel', 'cross', 0, 17, 0, 0.4);
    at('tank', 'steamtank', 0, -9, 0.6, 3.4); at('tank', 'crates', 8, -5, 0.3, 1.4); at('tank', 'ruin', -9, -9, 0.4, 3);
    at('spring', 'spring', 0, -9, 0, 0); ring('spring', 'rock', 7, 15, 0.8, 1); at('spring', 'flowers', 5, 3, 0, 0);
  }

  private buildTown(id: 'port' | 'wells', rng: Rng) {
    const t = TOWNS[id], port = id === 'port', free: [number, number, number][] = [];
    const put = (k: PropKind, x: number, z: number, rot: number, s: number, r: number) => {
      const q = this.nearestRoad(x, z); if ((q && q.d < q.road.width / 2 + r + 2.2) || x - this.shore(z) < 30 || free.some((f) => Math.hypot(f[0] - x, f[1] - z) < f[2] + r + 0.6)) return false;
      this.add(k, x, z, rot, s, r, rng.next()); free.push([x, z, r]); return true;
    };
    // Памятник стоит на площади в стороне от обеих дорог.
    let mx = 0, mz = 0; for (const r of this.roads) { const e = port ? r.pts[6]! : r.pts[r.pts.length - 7]!, d = dist2(e, t); mx -= (e.x - t.x) / d; mz -= (e.z - t.z) / d; } const ml = Math.hypot(mx, mz) || 1; put('fountain', t.x + (mx / ml) * 17, t.z + (mz / ml) * 17, 0, 1, 2.8);
    const landmarks: [PropKind, number, number, number][] = port ? [['saloon', 0.95, 33, 7], ['church', 4.3, 38, 7], ['tower', 2.3, 36, 3]] : [['saloon', 2.6, 33, 7], ['church', 5.4, 40, 7], ['tower', 1.2, 36, 3]];
    for (const [k, a0, R, r] of landmarks) for (let n = 0; n < 14; n++) { const a = a0 + n * 0.22; if (put(k, t.x + Math.cos(a) * R, t.z + Math.sin(a) * R, -a - Math.PI / 2, 1, r)) break; }
    for (let n = 0; n < 9; n++) { const a = n * 0.7 + 0.3; put('stall', t.x + Math.cos(a) * 24, t.z + Math.sin(a) * 24, -a - Math.PI / 2, 1, 1.8); }
    // Районы: у порта склады к морю, у нефтяного города промысел с дальней стороны.
    const work = port ? Math.PI : -0.6;
    for (let ring = 0; ring < 4; ring++) { const R = 37 + ring * 15, count = 11 + ring * 5; for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + ring * 0.23 + rng.range(-0.04, 0.04), far = R + rng.range(-1.5, 1.5), x = t.x + Math.cos(a) * far, z = t.z + Math.sin(a) * far, near = Math.cos(a - work) > 0.45;
      const kind: PropKind = near ? (port ? rng.pick(['warehouse', 'shed', 'warehouse', 'crates'] as const) : rng.pick(['derrick', 'tank', 'shed', 'derrick'] as const)) : rng.chance(0.16) ? 'shed' : ring > 2 && rng.chance(0.4) ? 'tent' : 'house';
      put(kind, x, z, -a - Math.PI / 2, rng.range(0.85, 1.1), { warehouse: 6.6, shed: 3.3, crates: 1.6, derrick: 3.4, tank: 3.8, tent: 2, house: 5 }[kind as 'house']);
    } }
    for (let n = 0; n < 70; n++) { const a = rng.range(0, 6.283), R = rng.range(21, 92), k = rng.pick(['barrels', 'crates', 'lamp', 'cart', 'lamp', 'fence', 'barrels'] as const); put(k, t.x + Math.cos(a) * R, t.z + Math.sin(a) * R, rng.range(0, 6), 1, k === 'cart' ? 1.8 : 1.1); }
    for (let n = 0; n < 34; n++) { const a = rng.range(0, 6.283), R = rng.range(18, 66), x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R; put('person', x, z, rng.range(0, 6), rng.range(0.9, 1.1), 0.5); }
    if (port) {
      const sx = this.shore(t.z); this.add('pier', sx - 22, t.z + 6, 0, 1, 0); this.add('crane', sx - 4, t.z - 9, 0.3, 1, 2.5); this.add('ship', sx - 52, t.z + 26, 0.12, 1, 0);
      for (const dz of [-52, 58]) { const s2 = this.shore(t.z + dz); this.add('pier', s2 - 26, t.z + dz, 0, 0.8, 0); this.add('crane', s2 - 2, t.z + dz + 12, -0.2, 1, 2.5); }
      for (let n = 0; n < 12; n++) { const z = t.z - 60 + n * 11; this.add(n % 3 ? 'crates' : 'barrels', this.shore(z) + rng.range(8, 22), z, rng.range(0, 3), 1, 1.4, rng.next()); }
    } else for (let n = 0; n < 6; n++) { const a = work + (n - 2.5) * 0.28; this.add('pipe', t.x + Math.cos(a) * 58, t.z + Math.sin(a) * 58, -a, 1, 0); }
  }
}
