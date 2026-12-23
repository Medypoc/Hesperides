/** Разрушенный город на нагорье. Кто его разрушил, игра не объясняет: есть только то, что можно осмотреть. Точки в ruins.json отсчитаны от места на карте. */
import type { Game, Thing } from './game';
import raw from '../data/ruins.json';
import { CFG, POIS, type PoiId } from './data';
import { dist2 } from './math';
import { mark } from './state';
import type { Rng } from './rng';
import type { P2, PropKind, Road, Terrain } from './terrain';

interface Clue { id: string; x: number; z: number; r: number; label: string; title: string; text: string; /** Здесь лежит добыча. */ safe?: boolean }
export const RUINS = raw as unknown as { place: PoiId; /** Заброшенная дорога от большой дороги через город. */ road: number[][]; /** Откуда и куда прошло то, что разрушило город. */ path: [number[], number[]]; clues: Clue[] };
/** Радиус города: ближе ничего случайного не растёт и не стоит. */
export const RUIN_R = 92;
type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number) => void;

/** Расставляет развалины вдоль главной улицы. Дома на пути того, кто здесь прошёл, раздавлены, остальные стоят без крыш. */
export function layRuins(T: Terrain, road: Road, rng: Rng, add: Add) {
  const C = POIS[RUINS.place], [a, b] = RUINS.path as [[number, number], [number, number]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, busy: (P2 & { r: number })[] = [{ x: C.x, z: C.z, r: 9 }];
  const off = (p: P2) => Math.abs((p.x - C.x - a[0]) * uz - (p.z - C.z - a[1]) * ux);
  const put = (k: PropKind, x: number, z: number, rot: number, s = 1, r = 1, own = r) => { const q = T.nearestRoad(x, z); if (r > 0 && ((q && q.d < q.road.width / 2 + own * 0.85) || busy.some((o) => dist2(o, { x, z }) < o.r + own))) return false; add(k, x, z, rot, s, r, rng.next()); if (r > 0) busy.push({ x, z, r: own }); return true; };
  const at = (k: PropKind, x: number, z: number, rot: number, s = 1, r = 1, own = r) => put(k, C.x + x, C.z + z, rot, s, r, own);
  // Приметное: расколотая церковь видна с большой дороги, рядом с ней упавшая водонапорная башня.
  at('steeple', 34, -66, -0.7, 1, 7, 8); at('cistern', -48, 22, 0.5, 1, 5, 6); at('husk', -36, -33, 1.45, 1, 5, 5); at('crushed', 33, -24, -1.5, 1, 5, 5); at('vault', 31, 28, -1.6, 1, 3.4, 4);
  for (const c of RUINS.clues) busy.push({ x: C.x + c.x, z: C.z + c.z, r: c.id === 'graves' ? 13 : 3 });
  // Следы идут парами через двадцать метров: левый, правый.
  for (let d = 4, n = 0; d < len; d += 20, n++) { const s = n % 2 ? 5 : -5, x = C.x + a[0] + ux * d + uz * s, z = C.z + a[1] + uz * d - ux * s, y = T.height(x, z); if ([[3, 0], [-3, 0], [0, 3], [0, -3]].every(([i, j]) => Math.abs(T.height(x + i!, z + j!) - y) < 0.5)) add('stomp', x, z, Math.atan2(ux, uz), 1, 0, 0.5); }
  let n = 0; for (let i = 0; i < road.pts.length - 1; i += 4) {
    const p = road.pts[i]!, q = road.pts[i + 1]!; if (dist2(p, C) > RUIN_R - 6) continue; const yaw = Math.atan2(q.x - p.x, q.z - p.z), c = Math.cos(yaw), s = Math.sin(yaw);
    for (const side of [-1, 1]) for (const far of [12.5, 33]) {
      const o = side * (far + rng.range(0, 3)), x = p.x + c * o, z = p.z - s * o, rot = yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + rng.range(-0.12, 0.12), near = off({ x, z }); if (far > 20 && rng.chance(0.3)) continue;
      const k: PropKind = near < 13 ? 'crushed' : near < 24 ? rng.pick(['halfhouse', 'rubble', 'crushed'] as const) : (['husk', 'halfhouse', 'husk', 'rubble'] as const)[n % 4]!; if (put(k, x, z, rot, rng.range(0.92, 1.06), k === 'rubble' ? 2.6 : 5, k === 'rubble' ? 3.4 : 5.6)) n++;
    }
  }
  // Кладбище на окраине: ровно двадцать три креста.
  const g = RUINS.clues.find((k) => k.id === 'graves')!; for (let i = 0; i < 23; i++) add('cross', C.x + g.x - 9 + (i % 6) * 3.3, C.z + g.z + 3 + Math.floor(i / 6) * 3.4, rng.range(-0.15, 0.15), 1, 0.4, rng.next());
  // Брошенные вещи по обочинам.
  for (let i = 0; i < 46; i++) { const t = rng.range(0, 6.283), R = rng.range(14, RUIN_R - 8), k = rng.pick(['rubble', 'cart', 'hulk', 'crates', 'barrels', 'deadtree', 'pole', 'trough', 'rubble'] as const); at(k, Math.cos(t) * R, Math.sin(t) * R, rng.range(0, 6), k === 'rubble' ? rng.range(0.5, 0.8) : 1, k === 'pole' ? 0.4 : k === 'rubble' ? 1.6 : 1.5, 3); }
}

/** Что в городе можно осмотреть. Осмотренное помнят отметки `reston:имя`. */
export class Ruins {
  constructor(private g: Game) {}
  private key = (id: string) => `${RUINS.place}:${id}`;
  seen(id: string) { return this.g.state.marks.includes(this.key(id)); }
  plant() {
    const g = this.g, C = POIS[RUINS.place]; if (g.away(C)) return;
    for (const c of RUINS.clues) if (!this.seen(c.id)) { const t = g.addThing({ kind: 'clue', x: C.x + c.x, z: C.z + c.z, yaw: 0, r: c.r, label: c.label }); t.use = () => this.look(c, t); }
  }
  private look(c: Clue, t: Thing) {
    const g = this.g; if (Math.abs(g.player.speed) > 9) return g.note('Сначала притормозите');
    const done = () => { if (this.seen(c.id)) return; mark(g.state, this.key(c.id)); g.gainXp(CFG.ruins.look); if (!c.safe) g.removeThing(t); if (RUINS.clues.every((k) => this.seen(k.id))) { g.gainXp(CFG.ruins.all); g.note('Вы осмотрели весь город', 'good'); } g.emit({ type: 'save' }); };
    g.ask({ title: c.title, speaker: POIS[RUINS.place].name, face: 'none', text: c.text, options: c.safe ? [{ label: 'Открыть сейф', hint: '', run: () => { done(); this.open(t); } }, { label: 'Ехать дальше', hint: '', run: () => {} }] : [{ label: 'Ехать дальше', hint: '', run: done }] });
  }
  private open(t: Thing) {
    const g = this.g, s = g.state, [a, b] = CFG.ruins.money as [number, number], cash = g.rng.int(a, b); s.money += cash; s.stats.earned += cash; g.note(`В сейфе ${cash} $`, 'good'); g.emit({ type: 'sound', name: 'loot' });
    t.label = 'Открытый сейф'; t.items = g.bundle([g.prize(g.model('hmg', 1)), { id: 'part' }]); t.use = () => { if (t.items!.length) g.openLoot(t, 'Сейф', 'Хозяева за ним уже не вернутся.'); else g.removeThing(t); }; t.use();
  }
}
