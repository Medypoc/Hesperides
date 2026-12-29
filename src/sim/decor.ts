/** Декорации простора: баобабы, тотемы, сценки на полянах, таблички и щиты. Их ставят последними, поэтому остальной мир остаётся на прежних местах. */
import { ARENAS } from './arenas';
import { POIS, TOWNS, type PoiId, type TownId } from './data';
import { dist2 } from './math';
import { Rng } from './rng';
import type { P2, Prop, PropKind, Road, Terrain } from './terrain';

type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number, v?: number) => void;
type Piece = [kind: PropKind, x: number, z: number, rot: number, r: number, s?: number, v?: number];

/** Сколько видов у предмета: какой достался, лежит в `Prop.v`. Модели в `src/render/relics.ts` и `boards.ts`. */
/** Какие щиты ставят у каждого города, номера моделей из render/boards.ts. */
export const FORMS: Record<TownId, number[]> = { port: [0, 9, 2, 4, 8], wells: [3, 1, 5, 7, 6], crown: [6, 0, 8, 2, 4], copper: [5, 3, 7, 6, 1], evergreen: [0, 4, 9, 8, 2] };
export const KINDS = { boulder: 4, menhir: 3, billboard: 10, sign: 3 } as const;
/** Полуразмеры щитов для столкновений, по видам. */
export const BOARD_SIZE: [number, number, number][] = [[3, 3, 0.4], [4, 2.8, 0.4], [1.3, 4, 1.3], [2.6, 3, 0.8], [2.6, 3, 1], [1.3, 1.6, 3.4], [2.8, 3, 0.6], [3, 1.5, 0.8], [2.4, 3, 0.5], [2, 3, 2.6]];
export const DECOR = {
  /** Дальше этого от края дороги щитов и указателей нет. */ roadside: 12,
  /** Баобаб огромный: метров от края дороги, между собой и до мелких деревьев, доля от прежнего числа. */ baobab: { road: 26, apart: 46, room: 9, share: 0.5 },
  /** Из скольких прежних тотемов у дороги остаётся один. */ totem: 4,
  /** Сценки: сколько, как далеко от края дороги и друг от друга. */ glade: { home: 52, high: 70, near: 17, far: 80, apart: 95 },
};
/** Сценки на полянах. Ящиков у них нет: это просто то, мимо чего едешь. */
const STONES: Piece[][] = [
  [['boulder', 0, 0, 0.4, 3, 1.45, 0], ['boulder', 5.6, 2.4, 2, 2, 0.75, 1], ['boulder', -4.6, 3.4, 4, 2, 0.6, 0], ['rock', 3, 5.6, 1, 1, 0.8]],
  [['boulder', 0, 0, 0, 3, 1.3, 2], ['rock', 5, 1, 0.5, 1, 1.1], ['rock', -4.4, -2, 2.2, 1, 0.9]],
  [['boulder', 0, 0, 1.2, 3, 1.25, 3], ['boulder', -6, 1.6, 0.3, 2, 0.7, 1]],
  [['boulder', 0, 0, 2.6, 3, 1.8, 1], ['boulder', 7, -2, 1, 2, 0.9, 0], ['boulder', 4, 5.4, 5, 2, 0.55, 1], ['rock', -5.6, 3.4, 3, 1, 1.2]],
];
const RING: Piece[] = [['menhir', -7, 0, 1.4, 1.4, 1.1, 0], ['menhir', -4.6, -5, 0.8, 1.4, 1.25, 1], ['menhir', 0.4, -7, 0.1, 1.4, 1.4, 0], ['menhir', 5.2, -4.8, -0.8, 1.4, 1.1, 1], ['menhir', 7.4, 0.6, -1.4, 1.8, 1, 2]];
const PAIR: Piece[] = [['menhir', -2.6, 0, 0.2, 1.4, 1.35, 1], ['menhir', 2.8, 0.8, -0.3, 1.4, 1, 0]];
const ROLLER: Piece[] = [['roller', 0, 0, 0.5, 2.6], ['rock', 5, -2, 1, 1, 0.8], ['rock', 6, 1, 2, 1, 0.6], ['barrels', -4.4, 2, 0.3, 1]];
const SHOVEL: Piece[] = [['shovel', 0, 0, 0.3, 3], ['boulder', 1.4, 9.6, 0.5, 2, 0.6, 1], ['rock', 4.6, 8.4, 2, 1, 1.1], ['rock', -2.4, 10.4, 1, 1, 0.8]];
const SCENES: Record<'home' | 'high', Piece[][]> = {
  home: [STONES[0]!, [['portable', -5, 0, 0.2, 2.2], ['thresher', 4.4, 0.4, 0.2, 2.8], ['hay', 10, 3, 0, 1.4], ['hay', 9.4, -3.4, 1, 1.4, 0.8]], STONES[1]!, RING, ROLLER, STONES[3]!, [['plough', 0, 0, 0.7, 2.2], ['traction', 2.6, 8.6, 0.5, 2.4]], STONES[2]!, SHOVEL, PAIR, STONES[0]!, [['portable', 0, 0, 1.1, 2.2], ['log', 5, 2.4, 0.5, 2], ['log', 5.6, -1, 0.7, 2], ['crates', -4, 2, 0.4, 1.4]]],
  high: [STONES[0]!, SHOVEL, STONES[1]!, [['portable', 0, 0, 1.1, 2.2], ['barrels', 4, 2.4, 0.4, 1], ['cart', -5, 1, 0.7, 1.6]], STONES[3]!, ROLLER, PAIR, STONES[2]!, [['thresher', 0, 0, 0.6, 2.8], ['skull', 5, 3.4, 0.4, 0.5], ['barrels', -5, -2, 1, 1]], STONES[0]!, RING, [['plough', 0, 0, 0.4, 2.2], ['traction', 3, 8.4, 0.2, 2.4], ['bones', -4, 6, 1, 0]]],
};
const TREES = new Set<PropKind>(['fir', 'oak', 'pine', 'tree', 'acacia', 'baobab', 'saguaro', 'hoodoo', 'crag', 'palm', 'deadtree', 'termite']);

export function layDecor(T: Terrain, rng: Rng, add: Add) {
  const high = T.land === 'high', big = T.roads.filter((r) => r.id !== 'dirt' && r.id !== 'ledge');
  const swap = (list: Prop[]) => { T.props.length = 0; for (const p of list) T.props.push(p); };
  // Сетка по 32 м: предметов десятки тысяч, перебирать их для каждого места долго.
  const G = 32, cells = new Map<number, Prop[]>(), key = (x: number, z: number) => Math.floor((x - T.x0) / G) * 1000 + Math.floor((z - T.z0) / G), index = () => { cells.clear(); for (const p of T.props) { const k = key(p.x, p.z), l = cells.get(k); if (l) l.push(p); else cells.set(k, [p]); } };
  const near = (x: number, z: number, r: number) => { const out: Prop[] = [], n = Math.ceil(r / G); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const p of cells.get(key(x + a * G, z + b * G)) ?? []) if (Math.hypot(p.x - x, p.z - z) < r) out.push(p); return out; };
  const steep = (x: number, z: number, r: number) => { let lo = 1e9, hi = -1e9; for (let k = 0; k < 9; k++) { const y = T.height(x + (k ? Math.cos(k * 0.785) * r : 0), z + (k ? Math.sin(k * 0.785) * r : 0)); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
  // С дороги к находке ведёт взгляд: эту полосу ничем не загораживаем.
  const views = T.finds.map((f) => { let d = 1e9, at: P2 = f; for (const r of big) for (let i = 0; i < r.pts.length; i += 2) { const e = dist2(r.pts[i]!, f); if (e < d) { d = e; at = r.pts[i]!; } } return [f, at] as const; });
  const hides = (x: number, z: number, r: number) => views.some(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * k - x, a.z + dz * k - z) < r; });
  /** Свободно ли: ни дороги, ни города, ни находки, ни лагеря, ни арены, ни уступа рядом. */
  const free = (x: number, z: number, road: number, r: number) => T.clear(x, z, road, 62, 150) && !hides(x, z, r + 9) && !T.bases.some((b) => dist2(b, { x, z }) < 62 || (b.watch && dist2(b.watch, { x, z }) < 26 + r)) && !ARENAS.some((a) => a.land === T.land && dist2(a, { x, z }) < a.r + 16 + r) && !(T.waste && dist2(T.waste, { x, z }) < 120) && !(T.ledge && T.ledge.rows.some((q) => Math.hypot(q.x - x, q.z - z) < 40 + r)) && T.riverDist(x, z) > 20;

  if (high) {
    // Баобаб втрое больше прежнего: стоит один, далеко от дороги, вокруг него поляна. У самой дороги вместо него акации.
    const B = DECOR.baobab, old = T.props.filter((p) => p.kind === 'baobab'), want = Math.round(old.length * B.share), out: P2[] = [];
    for (const p of old) p.kind = 'acacia'; const mine = new Set(old);
    const fits = (x: number, z: number) => free(x, z, B.road, 12) && steep(x, z, 7) < 2.6 && !out.some((q) => dist2(q, { x, z }) < B.apart);
    for (const p of old) if (out.length < want && fits(p.x, p.z)) out.push({ x: p.x, z: p.z });
    for (let n = 0; n < 40000 && out.length < want; n++) { const x = T.cx + rng.range(-1, 1) * (T.half - 60), z = T.cz + rng.range(-0.1, 1) * (T.half - 60); if (fits(x, z)) out.push({ x, z }); }
    index(); const gone = new Set<Prop>(); for (const q of out) for (const p of near(q.x, q.z, B.room + 4)) if (TREES.has(p.kind) || dist2(p, q) < 7) gone.add(p);
    // В рощах, где баобаб стоял вдали от дороги, лишней акации быть не должно.
    for (const p of mine) { const r = T.nearestRoad(p.x, p.z); if (!r || r.d > r.road.width / 2 + 40) gone.add(p); }
    swap(T.props.filter((p) => !gone.has(p))); for (const q of out) add('baobab', q.x, q.z, rng.range(0, 6.28), rng.range(0.85, 1.15), 5, rng.next());
  }

  // Приметы у самой дороги: тотем теперь редкость, а тягачи стоят вперемешку с другими старыми машинами.
  const lone = (p: Prop) => !T.finds.some((f) => dist2(f, p) < 22) && !ARENAS.some((a) => a.land === T.land && dist2(a, p) < a.r + 4), side: [PropKind, number, number?][] = [['menhir', 1, 0], ['boulder', 0.62, 0], ['menhir', 1.05, 1], ['boulder', 0.6, 1], ['boulder', 0.6, 3]], iron: PropKind[] = ['traction', 'roller', 'portable', 'traction', 'plough']; let a = 0, b = 0, c = 0;
  for (const p of T.props) if (p.kind === 'totem' && lone(p) && a++ % DECOR.totem) { const [k, s, v] = side[b++ % side.length]!; p.kind = k; p.s = s; p.v = v!; } else if (p.kind === 'traction' && lone(p)) p.kind = iron[c++ % iron.length]!;

  // Сценки на открытых полянах, с дороги их видно.
  index(); const list = SCENES[T.land], D = DECOR.glade, done: P2[] = []; let n = rng.int(0, list.length - 1);
  for (let tries = 0; tries < 30000 && done.length < D[T.land]; tries++) {
    const r = rng.pick(big), i = rng.int(8, r.pts.length - 10), p = r.pts[i]!, q = r.pts[i + 1]!, l = dist2(p, q) || 1, off = (rng.chance(0.5) ? 1 : -1) * (r.width / 2 + rng.range(D.near, D.far)), x = p.x + ((q.z - p.z) / l) * off, z = p.z - ((q.x - p.x) / l) * off;
    if (done.some((o) => dist2(o, { x, z }) < D.apart) || !free(x, z, D.near, 10) || steep(x, z, 9) > 3.2 || near(x, z, 17).some((t) => t.r > 0)) continue;
    const yaw = Math.atan2(p.x - x, p.z - z) + rng.range(-0.5, 0.5), cos = Math.cos(yaw), sin = Math.sin(yaw), set = list[n++ % list.length]!, spots = set.map((o) => ({ x: x + cos * o[1] + sin * o[2], z: z - sin * o[1] + cos * o[2] }));
    const gone = new Set<Prop>(); for (const s of spots) for (const t of near(s.x, s.z, 3)) gone.add(t); if (gone.size) swap(T.props.filter((t) => !gone.has(t)));
    set.forEach(([k, , , rot, rad, s = 1, v], j) => add(k, spots[j]!.x, spots[j]!.z, yaw + rot, s, rad, rng.next(), v)); done.push({ x, z });
  }
  boards(T, rng, add); if (GROVES.on && !high) groves(T, new Rng(T.seed + 389), add, free, steep, near, index);
}
/** Проба, по умолчанию выключена: рощи на полянах и опушках в стороне от дорог. */
export const GROVES = { on: false, tries: 2600, road: 15 };
function groves(T: Terrain, rng: Rng, add: Add, free: (x: number, z: number, road: number, r: number) => boolean, steep: (x: number, z: number, r: number) => number, near: (x: number, z: number, r: number) => Prop[], index: () => void) {
  index(); const reach = T.half - 60, mine = new Map<number, P2[]>(), cell = (x: number, z: number) => Math.floor(x / 5) * 8192 + Math.floor(z / 5), tight = (x: number, z: number) => { for (const a of [-5, 0, 5]) for (const b of [-5, 0, 5]) if (mine.get(cell(x + a, z + b))?.some((p) => Math.hypot(p.x - x, p.z - z) < 4.6)) return true; return false; };
  for (let i = 0; i < GROVES.tries; i++) {
    const x = T.cx + rng.range(-reach, reach), z = T.cz + rng.range(-reach, reach), R = rng.range(6, 17); if (T.height(x, z) > 48 || !free(x, z, GROVES.road + R, R) || steep(x, z, R) > R * 0.7 || x - T.shore(z) < 70) continue;
    // Опушка дополняет лес рядом, поляна получает отдельную рощу, а совсем пустого места остаётся больше половины.
    const wood = near(x, z, 34).filter((p) => TREES.has(p.kind)).length; if (wood > 16 || !rng.chance(wood > 2 ? 0.85 : 0.4)) continue;
    const fir = rng.chance(0.75 - Math.min(0.55, (x - T.shore(z)) / 1500)), n = Math.round(R * rng.range(0.45, 0.8));
    for (let k = 0; k < n * 2; k++) {
      const a = rng.range(0, 6.283), d = Math.sqrt(rng.next()) * R, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, edge = d / R; if (tight(px, pz) || T.mud(px, pz) || near(px, pz, 5).some((p) => p.r > 0) || near(px, pz, 14).some((p) => p.kind === 'boulder' || p.kind === 'menhir')) continue;
      // В середине высокие деревья, к краю ниже, по кромке кусты и цветы.
      if (edge > 0.82) { add(rng.chance(0.3) ? 'flowers' : 'bush', px, pz, rng.range(0, 6.28), rng.range(0.8, 1.5), 0, rng.next()); continue; }
      const at = cell(px, pz); mine.set(at, [...(mine.get(at) ?? []), { x: px, z: pz }]); const tall = edge < 0.55; add(fir !== rng.chance(0.15) ? (tall ? 'fir' : 'pine') : tall ? 'oak' : 'tree', px, pz, rng.range(0, 6.28), rng.range(0.8, 1.3), tall ? 1 : 0.5, rng.next());
    }
  }
}

/** Места, которые можно назвать на указателе: ни тайных, ни сюжетных среди них нет. */
const SECRET = new Set<PoiId>(['reston', 'yard', 'quarry', 'dam'] as PoiId[]);
/** Щиты получают вид по порядку, поэтому соседние разные. На указателях настоящие места и расстояния, у опасных мест стоят предупреждения. */
function boards(T: Terrain, rng: Rng, add: Add) {
  // Щиты и указатели стоят только у дорог: всё, что попало в поле, становится грудой камней.
  for (const p of T.props) if (p.kind === 'sign') { const r = T.nearestRoad(p.x, p.z); if (!r || r.d - r.road.width / 2 > DECOR.roadside) p.kind = 'cairn'; }
  // Что на щите и как он выглядит, решает ближайший город.
  const turn: Partial<Record<TownId, number>> = {}; for (const p of T.props) if (p.kind === 'billboard') { const t = T.towns.reduce((a, b) => (dist2(TOWNS[b], p) < dist2(TOWNS[a], p) ? b : a)), n = turn[t] ?? 0; turn[t] = n + 1; p.near = t; p.v = FORMS[t][n % FORMS[t].length]!; }
  const big = T.roads.filter((r) => r.id !== 'dirt' && r.id !== 'ledge'), names = [...T.towns.map((t) => ({ name: TOWNS[t].name, x: TOWNS[t].x, z: TOWNS[t].z, town: true })), ...T.places.filter((k) => !POIS[k].hid && !(POIS[k] as { if?: string }).if && !SECRET.has(k)).map((k) => ({ name: POIS[k].name, x: POIS[k].x, z: POIS[k].z, town: false }))];
  const km = (m: number) => (m < 950 ? `${Math.max(1, Math.round(m / 100)) * 100} м` : `${(m / 1000).toFixed(1).replace('.0', '').replace('.', ',')} км`);
  /** Куда ведёт дорога в эту сторону: первое место по пути и город в конце. */
  const ahead = (r: Road, i: number, d: 1 | -1) => {
    const out: { text: string; yaw: number }[] = [], end = d > 0 ? r.pts.length - 1 : 0, q = r.pts[Math.max(0, Math.min(r.pts.length - 1, i + d * 4))]!, yaw = Math.atan2(q.x - r.pts[i]!.x, q.z - r.pts[i]!.z); if (Math.abs(end - i) < 12) return out;
    const say = (o: (typeof names)[0], m: number) => { if (!out.some((e) => e.text.startsWith(o.name))) out.push({ text: `${o.name}|${km(m)}`, yaw }); };
    for (let k = i + d * 12; k !== end && !out.length; k += d) for (const o of names) if (!o.town && dist2(o, r.pts[k]!) < 75) { say(o, Math.abs(k - i) * r.step); break; }
    const e = r.pts[end]!, t = names.filter((o) => o.town).sort((a, b) => dist2(a, e) - dist2(b, e))[0]!; if (dist2(t, r.pts[i]!) > 160) say(t, Math.abs(end - i) * r.step + dist2(t, e)); return out;
  };
  let m = 0; for (const p of T.props) if (p.kind === 'sign') {
    p.v = m++ % 2; const at = T.nearestRoad(p.x, p.z, true); if (!at) { p.say = [{ text: 'Тупик', yaw: p.rot }]; continue; }
    // Второй столб у съезда называет и ту дорогу, от которой он отходит.
    p.say = [...ahead(at.road, at.i, 1), ...ahead(at.road, at.i, -1)].slice(0, 3); if (!p.say.length) p.say = [{ text: 'Тупик', yaw: p.rot }];
  }
  const warn = (r: Road, i: number, text: string) => { const p = r.pts[i], q = r.pts[i + 1]; if (!p || !q) return; const yaw = Math.atan2(q.x - p.x, q.z - p.z); for (const s of [1, -1]) { const off = s * (r.width / 2 + 2.3), x = p.x + Math.cos(yaw) * off, z = p.z - Math.sin(yaw) * off, c = T.nearestRoad(x, z); if ((c && c.d < c.road.width / 2 + 1.4) || T.riverDist(x, z) < 9 || T.props.some((o) => o.r > 0 && dist2(o, { x, z }) < o.r * o.s + 1.6)) continue; add('sign', x, z, yaw + rng.range(-0.15, 0.15), 1, 0.4, rng.next(), 2); T.props[T.props.length - 1]!.say = [{ text, yaw }]; return; } };
  for (const b of T.bridges) { const r = T.nearestRoad(b.x, b.z, true); if (r) { warn(r.road, r.i - 10, 'мост'); warn(r.road, r.i + 10, 'мост'); } }
  for (const g of T.gates) { const r = big.map((r) => [r, dist2(r.pts[0]!, g), dist2(r.pts.at(-1)!, g)] as const).sort((a, b) => Math.min(a[1], a[2]) - Math.min(b[1], b[2]))[0]!; warn(r[0], r[1] < r[2] ? 24 : r[0].pts.length - 25, 'тоннель'); }
  if (T.ledge) { const r = T.roads.find((q) => q.id === 'ledge')!; warn(r, 11, 'обрыв'); warn(r, r.pts.length - 12, 'обрыв'); }
  // Поворот к лагерю: проезжие предупреждают друг друга. У крепостей таблички нет, её могли бы взять и отдать под город.
  T.bases.forEach((b, i) => { if (b.fort === undefined && b.lane && i % 2 === 0) warn(b.lane, b.lane.pts.length - 11, 'бандиты'); });
  // У дворов через дорогу ходит скот.
  for (const f of T.fields.filter((_, i) => i % 3 === 0)) { let d = 60, at: [Road, number] | null = null; for (const r of big) r.pts.forEach((p, i) => { const e = dist2(p, f); if (e < d && i > 12 && i < r.pts.length - 12) { d = e; at = [r, i]; } }); if (at) warn(at[0], at[1], 'скот'); }
}
