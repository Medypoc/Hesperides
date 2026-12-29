/** Заправки, посты фракций и места прошлых боёв у дороги. Ставят их после всего остального, чтобы мир остался на прежних местах. */
import { ARENAS } from './arenas';
import { TOWNS, type FactionId, type TownId } from './data';
import { dist2 } from './math';
import type { Rng } from './rng';
import type { P2, Prop, PropKind, Road, Terrain } from './terrain';

type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number, v?: number) => void;
/** Вид, вдоль дороги, от края дороги, поворот, радиус, размер, вид модели. */
type Piece = [kind: PropKind, along: number, off: number, rot: number, r: number, s?: number, v?: number];
export interface Pump extends P2 { name: string; yaw: number }
export interface Post extends P2 { who: FactionId }

/** Чей город с самого начала: по нему проведены границы, на которых стоят посты. */
const LORD: Record<TownId, FactionId> = { port: 'company', wells: 'prospectors', crown: 'british', copper: 'company', evergreen: 'company' };
/** Вид флага фракции в Prop.v. Без номера флаг простой, красный. */
export const FLAGS: FactionId[] = ['company', 'british', 'prospectors', 'bandits'];

const STATION: Piece[] = [['fuelpump', 0, 4.2, 0, 1.6], ['tank', -10, 12, 0, 4], ['shed', 9, 11, 0, 3.4], ['barrels', 3.6, 9, 0.4, 1], ['lamp', -4.4, 4, 0, 0.4], ['person', 4.4, 6, 3.1, 0]];
const POST = (v: number): Piece[] => [['sentry', 0, 3, 0, 1], ['boom', -3.4, 1.4, 0, 0.5], ['flag', 3.4, 4, 0, 0.3, 1, v], ['sandbags', -5, 6, 0.2, 2.6], ['sandbags', 6.8, 6.4, -0.3, 2.6], ['tent', 1, 12, 0.2, 1.8], ['crates', -5, 11.6, 0.5, 1.4], ['person', 2, 1.8, 3.1, 0], ['person', -2.4, 8, 2.4, 0]];
const FIELDS: Piece[][] = [
  [['steamtank', 0, 9, 0.7, 3.4], ['crater', -8, 5, 0, 0, 1.2], ['crater', 9, 13, 1, 0, 1.6], ['hulk', -9, 14, 1.9, 2], ['sandbags', 10, 4, 0.4, 2.6], ['cross', 3, 18, 0, 0.4], ['cross', 5.4, 18.4, 0.1, 0.4], ['cross', 7.8, 18, 0, 0.4]],
  [['hulk', -5, 6, 0.4, 2], ['hulk', 5, 10, 2.3, 2], ['hulk', -1, 17, 1.2, 2], ['crater', 0, 9, 0, 0, 1.8], ['crater', 10, 16, 1, 0, 1.1], ['crater', -11, 12, 2, 0, 1.3], ['barrels', 9, 5, 0.3, 1], ['cross', -9, 18, 0.1, 0.4]],
  [['cannon', -6, 5, 0.6, 1.6], ['sandbags', -6, 8, 0.6, 2.6], ['sandbags', 1, 7, -0.2, 2.6], ['steamtank', 7, 15, 2.6, 3.4], ['crater', 0, 13, 0, 0, 1.5], ['crater', -10, 16, 1, 0, 1.2], ['crates', -11, 7, 0.4, 1.4], ['cross', 13, 7, 0, 0.4]],
];

export function layRoadside(T: Terrain, rng: Rng, add: Add) {
  const big = T.roads.filter((r) => r.id === 'main' || r.id === 'track'), taken: P2[] = [];
  const at = (r: Road, i: number, side: number) => { const p = r.pts[i]!, q = r.pts[i + 1]!, l = dist2(p, q) || 1, ux = (q.x - p.x) / l, uz = (q.z - p.z) / l, nx = uz * side, nz = -ux * side; return { spot: (a: number, f: number) => ({ x: p.x + ux * a + nx * (r.width / 2 + f), z: p.z + uz * a + nz * (r.width / 2 + f) }), /** Лицом к дороге. */ yaw: Math.atan2(-nx, -nz) }; };
  const flat = (l: P2[]) => { const y = l.map((p) => T.height(p.x, p.z)); return Math.max(...y) - Math.min(...y); };
  const free = (p: P2, room: number) => T.clear(p.x, p.z, room, 45, 118) && !taken.some((q) => dist2(q, p) < 60) && !T.finds.some((q) => dist2(q, p) < 40) && !ARENAS.some((a) => a.land === T.land && dist2(a, p) < a.r + 26) && !T.gates.some((g) => dist2(g, p) < 90) && !(T.waste && dist2(T.waste, p) < 120) && !(T.ledge && T.ledge.rows.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 50)) && !T.bases.some((b) => (b.watch && dist2(b.watch, p) < 40) || b.lane?.pts.some((q) => dist2(q, p) < 16));
  /** Свободное ровное место у дороги рядом с нужной точкой. */
  const seat = (want: P2, set: Piece[], reach: number) => {
    const depth = Math.max(...set.map((s) => s[2])); let best = 1e9, out: ReturnType<typeof at> | null = null;
    for (const r of big) for (let i = 12; i < r.pts.length - 13; i++) { const d = dist2(r.pts[i]!, want); if (d > reach) continue; for (const side of [-1, 1]) {
      const k = at(r, i, side), l = [-12, 0, 12].flatMap((a) => [k.spot(a, 2), k.spot(a, depth)]), slope = flat(l), score = d + slope * 40; if (slope > 4 || score >= best || !free(k.spot(0, depth / 2 + 1), 2) || l.some((p) => { const n = T.nearestRoad(p.x, p.z); return !!n && n.d < n.road.width / 2 + 1.2; }) || T.props.some((p) => (p.kind === 'billboard' || p.kind === 'sign') && dist2(p, k.spot(0, 5)) < 14)) continue; best = score; out = k;
    } }
    return out;
  };
  const lay = (k: ReturnType<typeof at>, set: Piece[]) => {
    const spots = set.map((s) => k.spot(s[1], s[2])), mid = k.spot(0, 9), keep: Prop[] = T.props.filter((p) => p.kind === 'pole' || p.kind === 'milestone' ? !spots.some((q) => dist2(p, q) < 2.5) : dist2(p, mid) > 17 && !spots.some((q) => dist2(p, q) < 5)); T.props.length = 0; for (const p of keep) T.props.push(p);
    set.forEach(([kind, , , rot, r, s = 1, v], i) => add(kind, spots[i]!.x, spots[i]!.z, k.yaw + rot, s, r, rng.next(), v)); taken.push(mid); return mid;
  };
  const local = (x: number, z: number) => ({ x: x + T.cx, z: z + T.cz });
  for (const [name, x, z] of T.lay.pumps) { const k = seat(local(x, z), STATION, 260); if (k) { lay(k, STATION); T.pumps.push({ ...k.spot(0, 1), yaw: k.yaw, name }); } }
  // Посты там, где дорога переходит с земли одной фракции на землю другой.
  const near = (p: P2) => T.towns.reduce((a, b) => (dist2(TOWNS[b], p) < dist2(TOWNS[a], p) ? b : a)), want: Post[] = T.lay.posts.map(([who, x, z]) => ({ who, ...local(x, z) }));
  for (const r of big) for (let i = 1; i < r.pts.length; i++) { const a = near(r.pts[i - 1]!), b = near(r.pts[i]!); if (LORD[a] !== LORD[b]) for (const [who, j] of [[LORD[a], i - 26], [LORD[b], i + 26]] as const) { const p = r.pts[j]; if (p) want.push({ who, x: p.x, z: p.z }); } }
  for (const w of want) { if (T.posts.some((q) => dist2(q, w) < 420)) continue; const set = POST(FLAGS.indexOf(w.who)), k = seat(w, set, 130); if (k) T.posts.push({ who: w.who, ...lay(k, set) }); }
  T.lay.battles.forEach(([x, z], n) => { const set = FIELDS[n % FIELDS.length]!, k = seat(local(x, z), set, 220); if (k) T.battles.push(lay(k, set)); });
}
