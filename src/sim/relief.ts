/** Рельеф нового побережья: извилистый берег, обрывы, угольный карьер, чайные террасы и настоящий каньон на востоке. Высоты каньона сняты с карты высот каньона Скипперс, источник назван в README. */
import canyon from '../data/canyon.json';
import { clamp, lerp, smooth } from './math';
import { spline, type P2 } from './terrain';

type Line = number[][];
type Noise = (x: number, z: number) => number;
/** Угольный карьер: одна спиральная полка от кромки до дна. */
export interface Pit { x: number; z: number; /** Радиус кромки. */ rim: number; top: number; floor: number; /** Сколько витков делает спуск и под каким углом он начинается. */ turns: number; from: number; /** Радиус дна. */ bottom: number }
/** Хребет: линия, ширина склона, высота. */
export interface Ridge { line: Line; w: number; h: number }
export interface Shape { coast: Line; /** Угол за морем, который замыкает сушу. */ back: Line; ridges: Ridge[]; pit: Pit; /** Ущелья: дорога, высота дна и крутизна стен. */ gorges: [line: Line, floor: number, steep: number][]; /** Голые красные холмы и чайные террасы: середина и размах. */ red: [number, number, number, number]; tea: [number, number, number, number]; /** Вокруг этих точек круч нет: места и города. */ calm: [number, number, number][] }

const SIDE = 16;
/** Число на редкой сетке: между узлами берём среднее. */
class Grid {
  private v: Float32Array; private n: number;
  constructor(private half: number, f: (x: number, z: number) => number) { const n = this.n = Math.ceil((half * 2) / SIDE) + 1; this.v = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.v[j * n + i] = f(i * SIDE - half, j * SIDE - half); }
  at(x: number, z: number): number { const n = this.n, a = clamp((x + this.half) / SIDE, 0, n - 1.001), b = clamp((z + this.half) / SIDE, 0, n - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, k = j * n + i, v = this.v; return (v[k]! * (1 - u) + v[k + 1]! * u) * (1 - w) + (v[k + n]! * (1 - u) + v[k + n + 1]! * u) * w; }
}
const near = (l: P2[], x: number, z: number) => { let b = 1e12; for (let i = 1; i < l.length; i++) { const p = l[i - 1]!, q = l[i]!, dx = q.x - p.x, dz = q.z - p.z, t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1), a = p.x + dx * t - x, c = p.z + dz * t - z, d = a * a + c * c; if (d < b) b = d; } return Math.sqrt(b); };
const real = (() => { const s = atob(canyon.d), C = canyon; return (x: number, z: number) => { const a = clamp(((x - C.x0) / (C.x1 - C.x0)) * (C.w - 1), 0, C.w - 1.001), b = clamp(((z - C.z0) / (C.z1 - C.z0)) * (C.h - 1), 0, C.h - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j, k = j * C.w + i, v = (n: number) => s.charCodeAt(n) / 255; return (v(k) * (1 - u) + v(k + 1) * u) * (1 - w) + (v(k + C.w) * (1 - u) + v(k + C.w + 1) * u) * w; }; })();

export class Relief {
  private sea: Grid; private water: Grid; private gorge: [Grid, number, number][]; private crest: { pts: P2[]; w: number; h: number; box: [number, number, number, number] }[];
  constructor(readonly S: Shape, river: Line, private half: number, private noise: Noise) {
    const coast = spline(S.coast, 20), ring = [...coast, ...S.back.map(([x, z]) => ({ x: x!, z: z! }))];
    const inside = (x: number, z: number) => { let r = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]!, b = ring[j]!; if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) r = !r; } return r; };
    this.sea = new Grid(half, (x, z) => near(coast, x, z) * (inside(x, z) ? 1 : -1));
    const flow = spline(river, 24); this.water = new Grid(half, (x, z) => near(flow, x, z));
    this.gorge = S.gorges.map(([l, a, b]) => { const p = spline(l, 24); return [new Grid(half, (x, z) => near(p, x, z)), a, b]; });
    this.crest = S.ridges.map((r) => { const pts = spline(r.line, 40), m = r.w * 2.3, X = pts.map((p) => p.x), Z = pts.map((p) => p.z); return { pts, w: r.w, h: r.h, box: [Math.min(...X) - m, Math.max(...X) + m, Math.min(...Z) - m, Math.max(...Z) + m] }; });
  }
  /** Метры до берега: на суше больше нуля, в море меньше. */
  inland(x: number, z: number): number { return this.sea.at(x, z); }
  /** Красные холмы, чайные склоны, каньон и угольная пыль: от 0 до 1. По ним красят землю и сажают растения. */
  /** Внутри кромки карьера. */
  inPit(x: number, z: number) { return Math.hypot(x - this.S.pit.x, z - this.S.pit.z) < this.S.pit.rim; }
  /** Высокий берег. */
  cliff(x: number, z: number) { return smooth(360, 640, z) * (1 - smooth(700, 1000, x)) * (0.85 + 0.25 * this.noise(x / 240 + 91, z / 240)); }
  red(x: number, z: number) { const [a, b, c, d] = this.S.red; return smooth(0.3, 0.62, Math.exp(-(((x - a) / c) ** 2 + ((z - b) / d) ** 2)) + this.noise(x / 120 + 71, z / 120) * 0.12); }
  tea(x: number, z: number) { const [a, b, c, d] = this.S.tea; return 1 - smooth(0.45, 1, Math.hypot((x - a) / c, (z - b) / d) + this.noise(x / 140 + 11, z / 140 - 31) * 0.14); }
  east(x: number, z: number) { return smooth(1000, 1800, x + this.noise(x / 300 + 41, z / 300) * 120); }
  coal(x: number, z: number) { const P = this.S.pit, r = Math.hypot(x - P.x, z - P.z); return 1 - smooth(P.rim + 40, P.rim + 170, r + this.noise(x / 40, z / 40 + 50) * 40); }
  /** Внутри карьера ничего случайного не растёт. */
  hole(x: number, z: number) { return Math.hypot(x - this.S.pit.x, z - this.S.pit.z) < this.S.pit.rim + 14; }
  /** Открытый карьер. На одной из сторон каждого витка лежит полка, остальное уступы. */
  private pit(r: number, a: number): number {
    const P = this.S.pit, gap = (P.rim - P.bottom) / P.turns, drop = (P.top - P.floor) / P.turns, f = ((((a - P.from) / (Math.PI * 2)) % 1) + 1) % 1, q = (P.rim - r) / gap - f, n = Math.floor(q), u = q - n;
    return Math.max(P.floor, P.top - drop * clamp(n + f + 0.5 * smooth(0.56, 0.72, u) + 0.5 * smooth(0.82, 0.98, u), 0, P.turns));
  }
  height(x: number, z: number): number {
    const N = this.noise, S = this.S, d = this.sea.at(x, z); if (d < -4) return Math.max(-7, d * 0.11);
    const P = S.pit, rd = this.water.at(x, z), pr = Math.hypot(x - P.x, z - P.z);
    let h = Math.min(d * 0.05, 5) + smooth(40, 700, d) * 22 + smooth(60, 500, d) * (N(x / 420 + 1, z / 420) * 12 + N(x / 160 + 2, z / 160) * 5) + N(x / 60 + 3, z / 60) * 1.2 * smooth(20, 120, d);
    // Южный и западный берег высокий: от воды сразу стена, дорога идёт по её верху.
    h += this.cliff(x, z) * 46 * smooth(16, 80, d);
    // Мелкие холмы и лощины, чтобы дорога шла не по столу. Сетка шума повёрнута и изогнута, иначе видны её клетки.
    const wx = x * 0.8 + z * 0.6 + N(x / 130 + 5, z / 130) * 40, wz = z * 0.8 - x * 0.6 + N(x / 130, z / 130 + 8) * 40; h += smooth(120, 420, d) * (Math.max(0, 1 - Math.abs(N(wx / 190 + 81, wz / 260)) * 2.2) ** 2 * 26 * smooth(-0.3, 0.4, N(x / 480 + 33, z / 480)) + N(wx / 85 + 17, wz / 85) * 4);
    for (const c of this.crest) { if (x < c.box[0] || x > c.box[1] || z < c.box[2] || z > c.box[3]) continue; const q = near(c.pts, x, z) / c.w; if (q < 2.3) h += c.h * Math.exp(-q * q) * (1 + 0.35 * N(x / 110 + c.h, z / 110) + 0.2 * N(x / 45 - c.h, z / 45)) * smooth(10, 150, d); }
    if (pr < 700) { const cone = P.top * Math.exp(-((Math.max(pr - P.rim - 38, 0) / 270) ** 1.25)) + N(x / 70 + 22, z / 70) * 4 * smooth(290, 380, pr); h = pr < P.rim + 38 ? P.top : Math.max(h, cone); }
    if (pr < P.rim) h = Math.min(h, this.pit(pr, Math.atan2(z - P.z, x - P.x)));
    const [bx, bz, bw, bd] = S.red, b = Math.exp(-(((x - bx) / bw) ** 2 + ((z - bz) / bd) ** 2)); if (b > 0.02) h += b * (30 + 48 * Math.abs(N(wx / 150 + 31, wz / 150)) + 24 * Math.abs(N(wz / 66 + 32, wx / 66)));
    const e = this.east(x, z); if (e > 0) h = h * (1 - 0.75 * e) + e * (20 + real(x, z) * 420 + N(x / 38, z / 38 + 9) * 2.5);
    h += N(x / 210 + 51, z / 210) * smooth(150, 500, d) * 14 + (pr < 700 ? smooth(420, 700, pr) : 1) * Math.max(0, N(x / 330 + 52, z / 330)) * smooth(300, 600, d) * 38;
    for (const [g, floor, steep] of this.gorge) { const t = g.at(x, z); if (t > 420) continue; const top = floor + Math.max(0, t - 14) * steep + N(x / 50 + 61, z / 50) * 5; if (h > top) h = lerp(top + (h - top) * 0.3 * smooth(20, 260, t), h, smooth(260, 420, t)); }
    // Долина реки: к морю она мельче и шире.
    if (rd < 190 && pr > P.rim + 60) { const lvl = clamp((x + 1400) / 3000, 0, 1) * 38 + 2, top = lvl + Math.max(0, rd - 16) * lerp(0.32, 0.7, e); if (h > top) h = lerp(top, h, smooth(60, 190, rd)); }
    const t = this.tea(x, z); if (t > 0.02) { const k = h / 9, s = (Math.floor(k) + smooth(0.55, 0.95, k - Math.floor(k))) * 9; h = lerp(h, s, t * 0.75); }
    const H = this.half, rim = Math.max(0, x - (H - 170), Math.abs(z) - (H - 170)); if (rim > 0) h += (rim / 170) ** 1.5 * 110 * smooth(0, 200, d) * smooth(40, 180, Math.min(this.gorge[1]![0].at(x, z), this.gorge[2]![0].at(x, z))) * (0.85 + 0.3 * N(x / 40, z / 40));
    h *= lerp(1, smooth(-10, 150, d), e);
    return d < 0 ? lerp(d * 0.11, h, smooth(-4, 0, d)) : Math.max(h, Math.min(d * 0.04, 0.8));
  }
}
