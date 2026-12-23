/** Арены боссов: обычные места на карте, где заранее стоят укрытия. Заехать туда можно в любое время, а бой начинает только задание. Точки в arenas.json отсчитаны от середины арены. */
import raw from '../data/arenas.json';
import type { BossId, PoiId } from './data';
import type { LandId } from './lands';
import type { Rng } from './rng';
import type { P2, Prop, PropKind, Terrain } from './terrain';
import { dist2 } from './math';

export interface Arena { /** Подпись на карте и осмотр. */ place: PoiId; boss: BossId; land: LandId; x: number; z: number; r: number; /** Где стоит босс до боя: место от середины и куда он смотрит. */ post: [number, number, number]; set: [PropKind, number, number, number, number, number][] }
export const ARENAS = Object.values(raw) as unknown as Arena[];
export const arenaOf = (id: BossId) => ARENAS.find((a) => a.boss === id);
/** Начальное место босса в общих координатах. */
export const postOf = (a: Arena) => ({ x: a.x + a.post[0], z: a.z + a.post[1], yaw: a.post[2] });
type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number) => void;

export function layArena(T: Terrain, a: Arena, rng: Rng, add: Add) {
  for (const [k, x, z, rot, s, r] of a.set) { const p = { x: a.x + x, z: a.z + z }, q = T.nearestRoad(p.x, p.z); if (q && q.d < q.road.width / 2 + r * 0.8) continue; add(k, p.x, p.z, rot, s, r, rng.next()); }
}
/** Крепкие укрытия арены: громадина их не ломает, а объезжает. Остальное она сносит. */
const FIRM = new Set<PropKind>(['spoil', 'blocks', 'crane', 'minehead', 'shed', 'crag']);
export const covers = (T: Terrain, a: Arena): Prop[] => T.props.filter((p) => FIRM.has(p.kind) && dist2(p, a) < a.r + 30);
/** Куда повернуть, чтобы обойти укрытия по дороге к точке. */
export function around(at: P2, to: P2, walls: Prop[], own: number): { x: number; z: number } {
  const d = dist2(at, to) || 1; let x = (to.x - at.x) / d, z = (to.z - at.z) / d;
  for (const w of walls) { const q = dist2(w, at) || 1, gap = q - w.r * w.s - own; if (gap > 9) continue; const nx = (at.x - w.x) / q, nz = (at.z - w.z) / q; if (nx * (to.x - at.x) + nz * (to.z - at.z) > 0) continue; const k = Math.min(1.6, (9 - gap) / 7), s = nx * z - nz * x > 0 ? 1 : -1; x += (nx * 0.6 - nz * s) * k; z += (nz * 0.6 + nx * s) * k; }
  return { x, z };
}
