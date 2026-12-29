/** Заборчики вдоль дорог, вокруг ферм и жилых мест. Ставят их последними, чтобы мир остался на прежних местах. Ломаются от выстрела и под колёсами, машину и пулю не держат. */
import { ARENAS } from './arenas';
import { dist2 } from './math';
import type { Rng } from './rng';
import type { P2, Prop, PropKind, Road, Terrain } from './terrain';

type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number, v?: number) => void;
/** Расстояния в метрах. */
export const FENCE = {
  /** Звено: длина модели и шаг между серединами. */ long: 6, step: 5.8,
  /** Сколько метров от края полотна. */ road: 7,
  /** Звеньев в одном ряду, не меньше скольких подряд и сколько метров до следующего ряда. */ run: [5, 12], least: 4, gap: { home: [30, 100], high: [80, 220] },
  /** Простор до деревьев, до других предметов, до чужой дороги, до города. */ tree: 5.5, thing: 3, cross: 20, town: 150,
  /** Самый крутой склон, по которому тянут забор: подъём на метр пути. */ steep: 0.28,
};
const TREES = new Set<PropKind>(['fir', 'oak', 'pine', 'tree', 'acacia', 'baobab', 'saguaro', 'hoodoo', 'crag', 'palm', 'deadtree', 'termite', 'boulder']);
/** Мелочь под ногами забору не мешает. */
const LOW = new Set<PropKind>(['flowers', 'crop', 'fence', 'straw', 'person', 'cow', 'hens', 'stone', 'drybush', 'agave']);
/** Места с хозяином: половины сторон ограды. Проезд остаётся со стороны дороги. */
const YARDS: Record<string, [number, number]> = { farm: [27, 21], hamlet: [29, 23], cemetery: [23, 25], windmill: [20, 20], apiary: [23, 32], chapel: [24, 24], weather: [16, 19] };

export function layFences(T: Terrain, rng: Rng, add: Add) {
  // Прежние редкие заборы у ферм и дворов заменяет ограда целиком.
  const spots = T.spots, home = Object.keys(YARDS).filter((k) => spots[k]).map((k) => spots[k]!);
  const keep = T.props.filter((p) => p.kind !== 'fence' || !(home.some((q) => dist2(p, q) < 36) || T.farmland.some((f) => Math.hypot(f[0] - p.x, f[1] - p.z) < 75))); T.props.length = 0; for (const p of keep) T.props.push(p);

  const G = 16, cell = (x: number, z: number) => Math.floor((x - T.x0) / G) * 4096 + Math.floor((z - T.z0) / G), props = new Map<number, Prop[]>(), lanes = new Map<number, [Road, P2][]>();
  const put = <V>(m: Map<number, V[]>, p: P2, v: V) => { const k = cell(p.x, p.z), l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  for (const p of T.props) if (!LOW.has(p.kind)) put(props, p, p); for (const r of T.roads) for (const p of r.pts) put(lanes, p, [r, p] as [Road, P2]);
  const around = <V>(m: Map<number, V[]>, x: number, z: number, r: number, hit: (v: V) => boolean) => { const n = Math.ceil(r / G); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (m.get(cell(x + a * G, z + b * G))?.some(hit)) return true; return false; };
  // Съезд к находке остаётся открытым: туда ведёт взгляд с дороги.
  const views = T.finds.map((f) => { let d = 1e9, at: P2 = f; for (const r of T.roads) if (r.id !== 'dirt') for (const p of r.pts) { const e = dist2(p, f); if (e < d) { d = e; at = p; } } return [f, at] as const; });
  const leads = (x: number, z: number) => views.some(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * k - x, a.z + dz * k - z) < 16; });
  type Bar = { x: number; z: number; rot: number; lean: number };
  /** Звено от a к b, если земля под ним ровная и сухая. */
  const bar = (a: P2, b: P2): Bar | null => {
    const l = dist2(a, b) || 1, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, ya = T.height(a.x, a.z), yb = T.height(b.x, b.z), y = T.height(x, z); if (Math.min(ya, yb, y) < 0.5 || Math.abs(yb - ya) / l > FENCE.steep || Math.abs((ya + yb) / 2 - y) > 0.3 || T.riverDist(x, z) < 14) return null;
    return { x, z, rot: Math.atan2(-(b.z - a.z), b.x - a.x), lean: Math.atan2(yb - ya, l) };
  };
  /** Не стоит ли звено на предмете: расстояние считаем до всей его длины. */
  const reach = (b: Bar, p: P2) => { const c = Math.cos(b.rot), s = -Math.sin(b.rot), k = Math.max(-FENCE.long / 2, Math.min(FENCE.long / 2, (p.x - b.x) * c + (p.z - b.z) * s)); return Math.hypot(b.x + c * k - p.x, b.z + s * k - p.z); };
  const tight = (b: Bar, tree: number, thing: number) => around(props, b.x, b.z, 16, (p) => reach(b, p) < (TREES.has(p.kind) ? tree : p.kind === 'pole' || p.kind === 'milestone' ? 1 : p.kind === 'billboard' || p.kind === 'sign' ? 9 : p.r + (p.r ? thing : 0.6)));
  const onRoad = (b: Bar, own: Road | null, gap: number) => around(lanes, b.x, b.z, 32, ([r, p]) => r !== own && reach(b, p) < r.width / 2 + gap);
  const stay = (b: Bar, own: Road, gap: number) => around(lanes, b.x, b.z, 32, ([r, p]) => r === own && reach(b, p) < r.width / 2 + gap);
  const lay = (b: Bar) => { add('fence', b.x, b.z, b.rot, 1, 0, rng.next()); T.props[T.props.length - 1]!.lean = b.lean; };

  // Дворы и фермы: прямоугольник с проездом к дороге.
  const ring = (at: (a: number, b: number) => P2, [a0, a1, b0, b1]: [number, number, number, number]) => {
    const mid = at((a0 + a1) / 2, (b0 + b1) / 2); let best = 1e9, gate: P2 = mid; for (const r of T.roads) for (const p of r.pts) { const d = dist2(p, mid); if (d < best) { best = d; gate = p; } }
    const way = (b: Bar) => { const dx = gate.x - mid.x, dz = gate.z - mid.z, k = Math.max(0, Math.min(1, ((b.x - mid.x) * dx + (b.z - mid.z) * dz) / (dx * dx + dz * dz || 1))); return reach(b, { x: mid.x + dx * k, z: mid.z + dz * k }) < 7; };
    const side = (p: [number, number], q: [number, number]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / FENCE.step), u = (k: number) => at(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n); for (let k = 0; k < n; k++) { const b = bar(u(k), u(k + 1)); if (b && !way(b) && !onRoad(b, null, 3.5) && !tight(b, 1.6, 0.6)) lay(b); } };
    side([a0, b0], [a1, b0]); side([a1, b0], [a1, b1]); side([a1, b1], [a0, b1]); side([a0, b1], [a0, b0]);
  };
  for (const [x, z, rot] of T.farmland) {
    const near = T.fields.filter((f) => Math.hypot(f.x - x, f.z - z) < 60); if (!near.length) continue; const at = (a: number, b: number) => ({ x: x + a * Math.cos(rot) + b * Math.sin(rot), z: z - a * Math.sin(rot) + b * Math.cos(rot) }), left = near.some((f) => dist2(f, at(-21, 32)) < 5), right = near.some((f) => dist2(f, at(21, 32)) < 5), S = FENCE.step;
    ring(at, [left ? -7 * S : -5 * S, right ? 7 * S : 5 * S, -3 * S, 49.4]);
  }
  for (const k in YARDS) { const p = spots[k], y = YARDS[k]!; if (p) ring((a, b) => ({ x: p.x + a, z: p.z + b }), [-y[0], y[0], -y[1], y[1]]); }

  // Ряды вдоль дорог: ряд, потом простор, сторона меняется случайно.
  const poi = [...Object.values(spots), ...T.pumps, ...T.posts, ...T.battles], free = (b: Bar) => T.clear(b.x, b.z, FENCE.road - 2.5, 42, FENCE.town) && !poi.some((q) => dist2(q, b) < 42) && !T.gates.some((g) => dist2(g, b) < 90) && !T.finds.some((f) => dist2(f, b) < 24) && !leads(b.x, b.z) && !ARENAS.some((a) => a.land === T.land && dist2(a, b) < a.r + 18) && !(T.waste && dist2(T.waste, b) < 130) && !(T.ledge && T.ledge.rows.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 45)) && !T.bases.some((c) => dist2(c, b) < 70 || (c.watch && dist2(c.watch, b) < 40));
  const laid: Bar[] = [];
  for (const r of T.roads) {
    if (r.id !== 'main' && r.id !== 'track') continue; const [g0, g1] = FENCE.gap[T.land], n = r.pts.length;
    const edge = (i: number, s: number): P2 => { const p = r.pts[i]!, q = r.pts[Math.min(n - 1, i + 1)]!, o = r.pts[Math.max(0, i - 1)]!, l = dist2(q, o) || 1, w = r.width / 2 + FENCE.road; return { x: p.x + ((q.z - o.z) / l) * w * s, z: p.z - ((q.x - o.x) / l) * w * s }; };
    for (let i = Math.round(rng.range(20, 80) / r.step); i < n - 8;) {
      const s = rng.chance(0.5) ? 1 : -1, want = rng.int(FENCE.run[0]!, FENCE.run[1]!); let a = edge(i, s), j = i; const row: Bar[] = [];
      // Идём вдоль края и ставим столб через каждый шаг звена.
      while (row.length < want && j < n - 8) {
        let b = edge(j, s); while (j < n - 8 && dist2(a, b) < FENCE.step) b = edge(++j, s); const l = dist2(a, b); if (l > FENCE.step * 2.2) break; const to = { x: a.x + ((b.x - a.x) * FENCE.step) / l, z: a.z + ((b.z - a.z) * FENCE.step) / l }, c = bar(a, to);
        if (!c || !free(c) || tight(c, FENCE.tree, FENCE.thing) || onRoad(c, r, FENCE.cross) || stay(c, r, FENCE.road - 2) || laid.some((q) => dist2(q, c) < 12)) { if (row.length >= FENCE.least) break; row.length = 0; a = edge(++j, s); if ((j - i) * r.step > 60) break; continue; }
        row.push(c); a = to;
      }
      if (row.length >= FENCE.least) { for (const c of row) { lay(c); laid.push(c); } i = j + Math.round(rng.range(g0!, g1!) / r.step); } else i = Math.max(j, i + 1) + Math.round(12 / r.step);
    }
  }
}
