/** Лучший путь по дорогам: для карты, радара и подсказки, сколько ещё ехать. */
import { dist2 } from './math';
import type { P2, Road, Terrain } from './terrain';

/** Во сколько раз метр дороги дороже метра большой: по тропам и просёлкам едут медленнее, по целине ещё медленнее. */
const COST: Record<Road['id'], number> = { main: 1, track: 1.2, spur: 1.35, dirt: 1.8, ledge: 2.2 }, WILD = 3.2;
/** Ближе этого перекрёсток, а не две дороги рядом. С какого расстояния до дороги ещё съезжают, и когда едут прямо. */
const CROSS = 6, REACH = 420, STRAIGHT = 110;
interface Net { pts: P2[]; cost: number[]; near: number[][] }
const nets = new WeakMap<Terrain, Net>();

function net(T: Terrain): Net {
  const old = nets.get(T); if (old) return old;
  const pts: P2[] = [], cost: number[] = [], near: number[][] = [], cell = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (const r of T.roads) r.pts.forEach((p, i) => { const k = pts.push(p) - 1; cost.push(COST[r.id]); near.push(i ? [k - 1] : []); if (i) near[k - 1]!.push(k); const c = key(p.x, p.z); cell.set(c, [...(cell.get(c) ?? []), k]); });
  pts.forEach((p, i) => { for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) for (const k of cell.get(key(p.x + a, p.z + b)) ?? []) if (k !== i && !near[i]!.includes(k) && dist2(p, pts[k]!) < CROSS) near[i]!.push(k); });
  const n = { pts, cost, near }; nets.set(T, n); return n;
}

/** Помнит расчёт до последней цели: пока цель стоит, путь от машины находится одним проходом. */
export class Route {
  private to: P2 | null = null; private land: Terrain | null = null; private far = new Float64Array(0); private next = new Int32Array(0);
  /** Точки пути от машины до цели. Рядом с целью путь прямой. */
  find(T: Terrain, from: P2, to: P2): P2[] {
    if (dist2(from, to) < STRAIGHT) return [from, to];
    if (this.land !== T || !this.to || dist2(this.to, to) > 20) this.solve(T, to);
    const { pts } = net(T); let at = -1, best = 1e9; const near = Math.max(REACH, this.gap(T, from) + 60);
    for (let i = 0; i < pts.length; i++) { const d = dist2(pts[i]!, from); if (d > near) continue; const c = d * WILD + this.far[i]!; if (c < best) { best = c; at = i; } }
    if (at < 0 || best >= 1e9) return [from, to];
    const out: P2[] = [from]; for (let k = at; k >= 0; k = this.next[k]!) out.push(pts[k]!); out.push(to); return out;
  }
  private gap(T: Terrain, p: P2) { return net(T).pts.reduce((m, q) => Math.min(m, dist2(q, p)), 1e9); }
  /** Цена пути от каждой точки дорог до цели. */
  private solve(T: Terrain, to: P2) {
    const { pts, cost, near } = net(T), N = pts.length, far = this.far = new Float64Array(N).fill(1e9), next = this.next = new Int32Array(N).fill(-1), reach = this.gap(T, to) + 40; this.to = { x: to.x, z: to.z }; this.land = T;
    const heap: number[] = [], key: number[] = [];
    const push = (i: number, c: number) => { let k = heap.push(i) - 1; key.push(c); while (k) { const u = (k - 1) >> 1; if (key[u]! <= c) break; heap[k] = heap[u]!; key[k] = key[u]!; k = u; } heap[k] = i; key[k] = c; };
    const pop = (): [number, number] => {
      const top: [number, number] = [heap[0]!, key[0]!], i = heap.pop()!, c = key.pop()!, n = heap.length; if (!n) return top;
      let k = 0; for (;;) { let m = 2 * k + 1; if (m >= n) break; if (m + 1 < n && key[m + 1]! < key[m]!) m++; if (key[m]! >= c) break; heap[k] = heap[m]!; key[k] = key[m]!; k = m; } heap[k] = i; key[k] = c; return top;
    };
    pts.forEach((p, i) => { const d = dist2(p, to); if (d < reach) push(i, far[i] = d * WILD); });
    while (heap.length) { const [u, c] = pop(); if (c > far[u]!) continue; for (const v of near[u]!) { const d = c + Math.max(0.05, dist2(pts[u]!, pts[v]!)) * (cost[u]! + cost[v]!) / 2; if (d < far[v]!) { far[v] = d; next[v] = u; push(v, d); } } }
  }
}
/** Длина ломаной в метрах. */
export const length = (l: P2[]) => l.reduce((n, p, i) => (i ? n + dist2(l[i - 1]!, p) : 0), 0);
