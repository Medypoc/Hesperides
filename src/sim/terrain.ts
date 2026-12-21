/** Рельеф, дороги и расстановка предметов. Не знает ни о физике, ни о графике. */
import { Rng } from './rng';
import { clamp, dist2, lerp, smooth } from './math';
import { TOWNS, POIS, keys } from './data';

export const SIZE = 1536, HALF = SIZE / 2, CELLS = 240, N = CELLS + 1, CELL = SIZE / CELLS;
export type Surface = 'road' | 'track' | 'grass' | 'sand' | 'mud' | 'water';
export interface P2 { x: number; z: number }
export interface RoadPoint extends P2 { y: number }
export interface Road { id: 'main' | 'track'; width: number; pts: RoadPoint[]; step: number }
export type PropKind = 'pine' | 'tree' | 'bush' | 'rock' | 'house' | 'shed' | 'tank' | 'derrick' | 'crane' | 'lighthouse' | 'airship' | 'barn' | 'goldtree' | 'tent' | 'pier' | 'ship' | 'warehouse' | 'fence';
export interface Prop { kind: PropKind; x: number; z: number; y: number; rot: number; s: number; r: number; tint: number }

const MAIN: number[][] = [[-430, 330], [-345, 425], [-190, 478], [-20, 420], [95, 300], [90, 140], [70, 30], [170, -55], [330, -70], [455, -160], [485, -290], [430, -380]];
const TRACK: number[][] = [[-430, 330], [-425, 215], [-320, 80], [-190, 0], [-95, -130], [-20, -270], [120, -340], [270, -335], [430, -380]];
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
  props: Prop[] = [];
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

  private placeProps(rng: Rng) {
    const clearOf = (x: number, z: number, road: number) => {
      const r = this.nearestRoad(x, z);
      if (r && r.d < r.road.width / 2 + road) return false;
      for (const id of keys(TOWNS)) if (dist2(TOWNS[id], { x, z }) < 88) return false;
      for (const id of keys(POIS)) if (dist2(POIS[id], { x, z }) < 30) return false;
      return dist2(CAMP, { x, z }) > 32;
    };
    // Рощи: лес держится шумовых пятен, между ними остаётся простор для манёвра.
    for (let n = 0; n < 5200; n++) {
      const x = rng.range(-HALF + 20, HALF - 20), z = rng.range(-HALF + 20, HALF - 20);
      const d = x - this.shore(z);
      if (d < 45) continue;
      const g = this.noise(x / 85 + 9, z / 85 + 3), coast = 1 - smooth(150, 420, d);
      if (g > 0.34 - coast * 0.2 && clearOf(x, z, 9) && rng.chance(0.62)) {
        const pine = rng.chance(0.25 + coast * 0.6);
        this.add(pine ? 'pine' : 'tree', x, z, rng.range(0, 6.28), rng.range(0.75, 1.4), 0.5, rng.next());
      } else if (g < -0.25 && rng.chance(0.09) && clearOf(x, z, 8)) {
        this.add('rock', x, z, rng.range(0, 6.28), rng.range(0.6, 2.1), 1, rng.next());
      } else if (rng.chance(0.2) && clearOf(x, z, 2)) this.add('bush', x, z, rng.range(0, 6.28), rng.range(0.6, 1.3), 0, rng.next());
    }
    this.buildTown('port', rng);
    this.buildTown('wells', rng);
    for (let a = 0; a < 5; a++) this.add('tent', CAMP.x - 14 + Math.cos(a * 1.25) * 15, CAMP.z + Math.sin(a * 1.25) * 15, a * 1.25, 1, 1.8, rng.next());
    const p = POIS;
    this.add('lighthouse', p.lighthouse.x - 14, p.lighthouse.z, 0, 1, 4);
    this.add('airship', p.airship.x + 6, p.airship.z + 12, 0.7, 1, 6);
    this.add('barn', p.farm.x - 14, p.farm.z - 8, 0.5, 1, 6);
    this.add('house', p.farm.x + 13, p.farm.z - 12, -0.4, 1, 5, 0.3);
    for (let a = 0; a < 6; a++) this.add('fence', p.farm.x - 18 + a * 6.2, p.farm.z + 18, 0, 1, 0);
    this.add('derrick', p.field.x, p.field.z - 12, 0.4, 1, 4);
    this.add('shed', p.field.x + 14, p.field.z + 2, 0.4, 1, 3.4);
    this.add('goldtree', p.grove.x, p.grove.z - 8, 0, 1, 1);
  }

  private buildTown(id: 'port' | 'wells', rng: Rng) {
    const t = TOWNS[id];
    let made = 0;
    for (let ring = 0; ring < 3; ring++) {
      const R = 34 + ring * 17, count = 9 + ring * 5;
      for (let a = 0; a < count; a++) {
        const ang = (a / count) * Math.PI * 2 + ring * 0.3 + rng.range(-0.05, 0.05), x = t.x + Math.cos(ang) * R, z = t.z + Math.sin(ang) * R;
        const r = this.nearestRoad(x, z);
        if ((r && r.d < r.road.width / 2 + 8.5) || x - this.shore(z) < 34) continue;
        const oil = id === 'wells';
        const kind: PropKind = made % 6 === 2 ? (oil ? 'tank' : 'warehouse') : made % 6 === 4 ? (oil && ring > 0 ? 'derrick' : 'shed') : 'house';
        this.add(kind, x, z, -ang + Math.PI / 2, rng.range(0.9, 1.15), { tank: 4, warehouse: 6, derrick: 4, shed: 3.4, house: 5 }[kind as 'tank'] ?? 5, rng.next());
        made++;
      }
    }
    if (id === 'port') {
      const sx = this.shore(t.z);
      this.add('pier', sx - 22, t.z + 6, 0, 1, 0);
      this.add('crane', sx - 4, t.z - 9, 0.3, 1, 2.5);
      this.add('ship', sx - 52, t.z + 26, 0.12, 1, 0);
    }
  }
}
