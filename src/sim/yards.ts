/** Планы баз: постройки двора, входы и дорога по нему. Местные точки [вбок, вперёд к воротам], середина двора это ноль. */
import type { PropKind } from './terrain';
import type { VehicleKind } from './data';

/** Двор делится сараями на переднюю и заднюю половину, `out` это всё за забором. */
export type Zone = 'front' | 'back' | 'out';
type Spot = [a: number, f: number];
export interface P { a: number; f: number }
/** Проход между половинами или вход на базу. `need`: что надо сломать, чтобы он открылся, `shut`: что его завалит. */
export interface Portal { id: string; name: string; ends: [[Zone, ...Spot], [Zone, ...Spot]]; need?: string; shut?: string }
/** Постройка, которую можно сломать. */
export interface Post { id: string; kind: VehicleKind; at: Spot; turn: number; name: string }
export interface Plan {
  props: [PropKind, a: number, f: number, rot: number, r: number, size?: number][]; /** Звенья забора, которых нет: пролом сзади и гнилое место. */ gaps: number[];
  portals: Portal[]; posts: Post[]; /** Сдвиг машин во дворе и дозорный круг по задней половине. */ cars: Record<string, Spot>; ring: { f: number; a: number; r: number }; store: Spot; /** Завал: середина и половины сторон. */ fall: { at: Spot; half: Spot }; /** Где стоит шатёр коменданта, когда у базы есть хозяин. */ home: Spot;
}
/** Полуширина ряда сараев и радиус забора. */
export const BAND = 6, WALL = 34;

export const PLANS = {
  /** Птичник: два ряда длинных курятников поперёк двора, между ними два узких прохода. */
  coop: {
    gaps: [9, 16, 17],
    props: [
      ['coop', -3.6, 3.2, 0, 4.6], ['coop', -3.6, -3.2, Math.PI, 4.6], ['coop', -23, 3.2, 0, 4.6], ['coop', -23, -3.2, Math.PI, 4.6], ['coop', 24, 3.2, 0, 4.6], ['coop', 24, -3.2, Math.PI, 4.6],
      ['tank', -31, 0, 0.4, 3], ['tank', 31.4, 0, 0, 3],
      ['pen', -21, 9.5, 0, 0], ['pen', -25, 9.5, 0, 0], ['pen', -18.8, 12, 1.57, 0], ['pen', -21, 14.4, 0, 0], ['pen', -25, 14.4, 0, 0], ['pen', 21.5, 9.5, 0, 0], ['pen', 25.5, 9.5, 0, 0], ['pen', 19.4, 12, 1.57, 0], ['pen', 21.5, 14.4, 0, 0], ['pen', 25.5, 14.4, 0, 0],
      ['hens', -22.5, 12, 0.3, 0], ['hens', 23, 12, 2, 0], ['hens', -7, 14, 1, 0], ['hens', 9, -16, 4, 0],
      ['cabin', -18.5, 21.5, 2.5, 3], ['hay', 20, 20, 0.4, 1.2], ['hay', 22.5, 18.5, 1.2, 1.2], ['trough', 6.5, 13, 0.2, 1], ['trough', -8, 18, 1.4, 1], ['crates', 13, 23.5, 0.3, 1.4], ['laundry', -10, 24, 0.4, 0], ['tent', 25, -26, -0.9, 1.8, 0.8], ['tent', -27, -9.5, 1.5, 1.8], ['crates', 11, -30, 0.2, 1.4], ['barrels', -16, -26, 0.4, 1], ['campfire', 8, -23, 0, 0],
      ['lookout', -15, 26, 0, 2], ['lookout', 15, 26, 0, 2], ['sandbags', -13, 43, -0.3, 3], ['sandbags', 13, 43, 0.3, 3], ['flag', -5.6, 35.5, 0, 0.3], ['flag', 5.6, 35.5, 0, 0.3], ['bones', -9, -44, 0.4, 0], ['sign', -19, -38, 2.6, 0.4],
    ],
    portals: [
      { id: 'left', name: 'Левый проход', ends: [['front', -13.3, 9.5], ['back', -13.3, -9.5]] },
      { id: 'right', name: 'Правый проход', ends: [['front', 14.6, 9.5], ['back', 14.6, -9.5]], shut: 'tower' },
      { id: 'gate', name: 'Ворота', ends: [['front', 0, 26], ['out', 0, 44]], need: 'gate' },
      { id: 'weak', name: 'Гнилой забор', ends: [['back', 25.6, -9.6], ['out', 41, -14.5]], need: 'weak' },
      { id: 'rear', name: 'Пролом сзади', ends: [['back', -8.4, -25], ['out', -13.5, -42]] },
    ],
    posts: [
      { id: 'siren', kind: 'siren', at: [-23, -17], turn: 0, name: 'Сирена' }, { id: 'power', kind: 'generator', at: [19, -25], turn: -0.6, name: 'Генератор' },
      { id: 'fuel', kind: 'fueltank', at: [-4.6, -10.6], turn: 1.57, name: 'Цистерна' }, { id: 'tower', kind: 'feedtower', at: [6, 0], turn: 0, name: 'Зерновая башня' }, { id: 'weak', kind: 'weakwall', at: [32.3, -10.5], turn: 1.885, name: 'Гнилой забор' },
    ],
    cars: { guard0: [-3.4, 47], guard1: [4, -16], guard2: [-9, -19], boss: [12, -17] },
    ring: { f: -20, a: 12, r: 4.5 }, store: [3, -30], fall: { at: [14.6, 0], half: [4.6, 5] }, home: [0, 17],
  },
} satisfies Record<string, Plan>;
export type PlanId = keyof typeof PLANS;

export const zoneOf = (p: P): Zone => (Math.hypot(p.a, p.f) > WALL + 1 ? 'out' : p.f >= 0 ? 'front' : 'back');
const len = (p: P, q: P) => Math.hypot(p.a - q.a, p.f - q.f);
/** Проход, внутри которого стоит машина: пока не выехала, она держится его оси. */
function throat(plan: Plan, p: P): { portal: Portal; } | null {
  for (const portal of plan.portals) { const [[, a0, f0], [, a1, f1]] = portal.ends, L = Math.hypot(a1 - a0, f1 - f0), u = ((p.a - a0) * (a1 - a0) + (p.f - f0) * (f1 - f0)) / L, w = Math.abs(((p.a - a0) * (f1 - f0) - (p.f - f0) * (a1 - a0)) / L); if (u > 1 && u < L - 1 && w < 4) return { portal }; }
  return null;
}
/** За забором едут вокруг него, а не сквозь: точка на дуге, если прямая задевает двор. */
function around(p: P, q: P): P {
  const L = len(p, q) || 1, t = Math.max(0, Math.min(1, -(p.a * (q.a - p.a) + p.f * (q.f - p.f)) / (L * L))), near = Math.hypot(p.a + (q.a - p.a) * t, p.f + (q.f - p.f) * t); if (near > WALL + 3 || t <= 0 || t >= 1) return q;
  const at = Math.atan2(p.a, p.f), to = Math.atan2(q.a, q.f), turn = Math.atan2(Math.sin(to - at), Math.cos(to - at)), R = WALL + 13, next = at + Math.sign(turn || 1) * Math.min(Math.abs(turn), 0.5); return { a: Math.sin(next) * R, f: Math.cos(next) * R };
}
/** Куда ехать прямо сейчас, чтобы попасть из `p` в `q`. null: преград нет, едем сами. `gone`: что на базе уже сломано. */
export function guide(plan: Plan, gone: (id: string) => boolean, p: P, q: P): P | null {
  const open = plan.portals.filter((k) => (!k.need || gone(k.need)) && !(k.shut && gone(k.shut))), goal = zoneOf(q), end = (e: Portal['ends'][number]): P => ({ a: e[1], f: e[2] });
  // Перебираем цепочки проходов: их пять, и длиннее трёх пути не бывает.
  let best = Infinity, first: { portal: Portal; to: 0 | 1 } | null = null; const inside = throat(plan, p);
  const walk = (zone: Zone, at: P, cost: number, used: Portal[], start: { portal: Portal; to: 0 | 1 } | null) => {
    if (cost >= best) return; if (zone === goal) { const c = cost + len(at, q); if (c < best) { best = c; first = start; } }
    if (used.length < 3) for (const k of open) { if (used.includes(k)) continue; const i = k.ends[0][0] === zone ? 0 : k.ends[1][0] === zone ? 1 : -1; if (i < 0) continue; const to = (1 - i) as 0 | 1; walk(k.ends[to][0], end(k.ends[to]), cost + len(at, end(k.ends[i as 0 | 1])) + len(end(k.ends[0]), end(k.ends[1])), [...used, k], start ?? { portal: k, to }); }
  };
  if (inside) { for (const to of [0, 1] as const) { const e = inside.portal.ends[to]; walk(e[0], end(e), len(p, end(e)), [], { portal: inside.portal, to }); } const f = first as { portal: Portal; to: 0 | 1 } | null; return f ? end(f.portal.ends[f.to]) : null; }
  const zone = zoneOf(p); walk(zone, p, 0, [], null); const go = first as { portal: Portal; to: 0 | 1 } | null;
  if (!go) return zone === 'out' && goal === 'out' ? ((w) => (w === q ? null : w))(around(p, q)) : null;
  const near = end(go.portal.ends[(1 - go.to) as 0 | 1]); if (len(p, near) < 4) return end(go.portal.ends[go.to]); return zone === 'out' ? around(p, near) : near;
}
