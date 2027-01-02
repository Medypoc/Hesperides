/** Планировка городов. У каждого своя: порт стоит рядами вдоль моря, Карсон-Уэллс вытянут по дорогам, Форт-Виктория квадрат за стеной, Коппер-Хоул лепится кучами вокруг плавилен, Эвергрин вычерчен по циркулю. */
import { Rng } from './rng';
import { dist2 } from './math';
import { HOUSES, TOWNS, type HouseKind, type TownId } from './data';
import type { P2, PropKind, Road, Terrain } from './terrain';

type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number, v?: number) => void;
/** Половина стороны, которую занимает постройка. Размеры домов лежат в houses.json. */
export const PLOT: Partial<Record<PropKind, number>> = { warehouse: 6.6, shed: 3.3, clocktower: 3.4, cargo: 2.6, boat: 2.2, pumpjack: 3, derrick: 3.4, tank: 3.8, barrack: 7.6, rampart: 5.9, bastion: 4.4, cannon: 1.6, smelter: 7.4, slag: 5.4, trolley: 3.4, minehead: 4, hedge: 3, topiary: 0.9, gazebo: 4, glasshouse: 6.2, oak: 1.2, fir: 1, fountain: 2.8, church: 7, tower: 3, stall: 1.8, cart: 1.8, tent: 2, sandbags: 3, crates: 1.5, crane: 2.5, steamtank: 3.4, bench: 0.9, laundry: 2.3, trough: 1.5, sentry: 0.8, picket: 1.6, planter: 0.8, lamp: 0.3 };
const TAU = Math.PI * 2;

/** Прямоугольник на земле: середина, полуширина, полуглубина и поворот. */
interface Plot { x: number; z: number; a: number; b: number; c: number; s: number }
const apart = (p: Plot, q: Plot, gap: number) => {
  const dx = q.x - p.x, dz = q.z - p.z; if (Math.hypot(dx, dz) > Math.hypot(p.a, p.b) + Math.hypot(q.a, q.b) + gap) return true;
  for (const [m, n] of [[p, q], [q, p]] as const) for (const [ux, uz, own] of [[m.c, -m.s, m.a], [m.s, m.c, m.b]] as const) if (Math.abs(dx * ux + dz * uz) > own + n.a * Math.abs(n.c * ux - n.s * uz) + n.b * Math.abs(n.s * ux + n.c * uz) + gap) return true;
  return false;
};
/** Крыльцо и ступени выступают перед стеной. */
const front = (x: readonly string[], door: string) => (x.includes('porch') ? 2.4 : door === 'portico' ? 2 : 1.1);

/** Половина стороны стены Форт-Виктории и половина проезда на КПП. */
export const WALL = 78, PASS = 5.4;
/** Проезд в стене: середина, куда смотрит наружу и сторона, вдоль которой идёт стена. */
export interface Pass { x: number; z: number; yaw: number; /** Дорога и точка, где она пересекает стену. */ road: Road; i: number; /** В какую сторону по точкам дороги выезжают из города. */ out: 1 | -1 }
/** Где дороги пересекают стену форта. Там стоят КПП. */
export function passes(T: Terrain): Pass[] {
  const t = TOWNS.crown, out: Pass[] = [], far = (p: P2) => Math.max(Math.abs(p.x - t.x), Math.abs(p.z - t.z)); if (!T.towns.includes('crown')) return out;
  for (const road of T.roads) for (let i = 1; i < road.pts.length; i++) {
    const p = road.pts[i - 1]!, q = road.pts[i]!, a = far(p), b = far(q); if (a > WALL === b > WALL) continue; const k = (WALL - a) / (b - a), dx = p.x + (q.x - p.x) * k - t.x, dz = p.z + (q.z - p.z) * k - t.z, side = Math.abs(dx) > Math.abs(dz), way = b > a ? 1 : -1;
    out.push({ x: t.x + (side ? Math.sign(dx) * WALL : dx), z: t.z + (side ? dz : Math.sign(dz) * WALL), yaw: side ? (Math.sign(dx) * Math.PI) / 2 : dz > 0 ? 0 : Math.PI, road, i, out: way });
  }
  return out;
}
/** Сплошная стена с КПП в каждом проезде: объехать нельзя, решение по отзыву. Звенья лежат внахлёст, поэтому щелей нет при любой ширине простенка. */
function rampart(T: Terrain, t: P2, set: (k: PropKind, x: number, z: number, rot: number, r: number, a: number, b: number) => void) {
  const list = passes(T), HALF = 6.1, POST = PASS + 1.5;
  for (let n = 0; n < 4; n++) {
    const yaw = (n * Math.PI) / 2, s = Math.sin(yaw), c = Math.cos(yaw), at = (u: number, w = WALL) => ({ x: t.x + s * w + c * u, z: t.z + c * w - s * u }), wall = (u: number, up: number) => { const p = at(u, WALL + up); set('rampart', p.x, p.z, yaw, 5.9, HALF, 1.2); };
    const holes = list.filter((g) => Math.cos(g.yaw - yaw) > 0.9).map((g) => (g.x - t.x) * c - (g.z - t.z) * s).sort((a, b) => a - b); let from = -WALL;
    for (const u of [...holes, WALL + PASS + 3]) {
      const to = u - PASS - 3, len = to - from, m = Math.max(1, Math.ceil(len / 12)); if (len > 0.5) for (let i = 0; i < m; i++) wall(m === 1 ? (u > WALL ? from + HALF : to - HALF) : from + HALF + ((len - 2 * HALF) * i) / (m - 1), i % 2 ? 0.05 : 0);
      if (u < WALL) for (const e of [-1, 1]) { const p = at(u + e * POST), q = at(u + e * (POST + 0.4), WALL + 3.4); set('gatepost', p.x, p.z, yaw + (e > 0 ? Math.PI : 0), 1.6, 1.6, 1.8); set('sentry', q.x, q.z, yaw, 0.8, 0.8, 0.8); }
      from = u + PASS + 3;
    }
  }
}

export function layTown(T: Terrain, id: TownId, rng: Rng, add: Add) {
  const t = TOWNS[id], free: Plot[] = [], spin = (rot: number) => ({ c: Math.cos(rot), s: Math.sin(rot) });
  /** Свободно ли: не дорога, не море и не занято. a и b это метры от середины города. */
  const fits = (p: Plot, gap: number, road = 2) => {
    if (free.some((f) => !apart(p, f, gap))) return false;
    for (const u of [-1, 0, 1]) for (const w of [-1, 0, 1]) { const x = p.x + u * p.a * p.c + w * p.b * p.s, z = p.z - u * p.a * p.s + w * p.b * p.c; if (T.inland(x, z) < 26) return false; const q = T.nearestRoad(x, z); if (q && q.d < q.road.width / 2 + road) return false; }
    return true;
  };
  const put = (k: PropKind, a: number, b: number, rot = 0, s = 1, gap = 0.5) => { const r = (PLOT[k] ?? 1) * s, p = { x: t.x + a, z: t.z + b, a: r, b: r, ...spin(rot) }; if (!fits(p, gap)) return false; add(k, p.x, p.z, rot, s, r, rng.next()); free.push(p); return true; };
  /** Дом с размерами из houses.json. Место под крыльцо тоже занято. */
  const build = (k: HouseKind, v: number, x: number, z: number, rot: number, gap = 0.1) => {
    const h = HOUSES[k][v]!, f = front(h.x, h.door[0]) / 2, q = spin(rot), p = { x: x + q.s * f, z: z + q.c * f, a: h.w / 2 + 0.2, b: h.d / 2 + f, ...q }; if (!fits(p, gap)) return false;
    add(k, x, z, rot, 1, Math.max(h.w, h.d) / 2, rng.next(), v); free.push(p); return true;
  };
  /** То же по кругу: угол и радиус, лицом к середине. */
  const arc = (k: PropKind, a: number, R: number, turn = 0, s = 1, gap?: number) => put(k, Math.cos(a) * R, Math.sin(a) * R, -a - Math.PI / 2 + turn, s, gap);
  /** Приметная постройка: ищет место рядом с заданным углом, всё дальше от площади. */
  const mark = (k: PropKind, a0: number, R: number, v?: number) => {
    for (let far = 0; far < 14; far++) for (let n = 0; n < 16; n++) {
      const a = a0 + (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 0.16, q = R + far * 3, rot = -a - Math.PI / 2, x = Math.cos(a) * q, z = Math.sin(a) * q;
      if (k === 'saloon') { if (build('saloon', v!, t.x + x, t.z + z, rot)) return; } else if (k === 'church') { const p = { x: t.x + x, z: t.z + z, a: 5, b: 8, ...spin(rot) }; if (fits(p, 0.5)) { add(k, p.x, p.z, rot, 1, 7, 0.5, v); free.push(p); return; } } else if (arc(k, a, q)) return;
    }
  };
  // Памятник стоит на площади в стороне от всех дорог.
  let mx = 0, mz = 0; for (const r of T.roads) { const e = [r.pts[6]!, r.pts[r.pts.length - 7]!].find((p) => dist2(p, t) < 40); if (!e) continue; const d = dist2(e, t); mx -= (e.x - t.x) / d; mz -= (e.z - t.z) / d; }
  const ml = Math.hypot(mx, mz) || 1, square = (k: PropKind, R = 17) => put(k, (mx / ml) * R, (mz / ml) * R);
  const crowd = (kinds: readonly PropKind[], n: number, from = 21, to = 92) => { for (let i = 0; i < n; i++) { const a = rng.range(0, TAU); arc(rng.pick(kinds), a, rng.range(from, to), rng.range(0, 6)); } };
  const stalls = (n: number) => { for (let i = 0; i < n; i++) arc('stall', i * 0.7 + 0.3, 25); };

  // ---------- улицы ----------
  type Street = { pts: P2[]; w: number };
  /** Прокладывает улицу. Точки в метрах от середины города, в море и за край улица не заходит. */
  const way = (raw: readonly (readonly [number, number])[], w: number): Street[] => {
    const all: P2[] = []; for (let i = 1; i < raw.length; i++) { const [ax, az] = raw[i - 1]!, [bx, bz] = raw[i]!, k = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 3)); for (let j = i > 1 ? 1 : 0; j <= k; j++) all.push({ x: t.x + ax + ((bx - ax) * j) / k, z: t.z + az + ((bz - az) * j) / k }); }
    const out: Street[] = []; let run: P2[] = []; const end = () => { if (run.length > 3) out.push({ pts: run, w }); run = []; };
    for (const p of all) { const r = T.nearestRoad(p.x, p.z); if (T.inland(p.x, p.z) < 30 || (r && r.d < r.road.width / 2 - 1.5) || dist2(p, t) < 14) end(); else run.push(p); } end();
    for (const s of out) { T.ways.push({ town: id, w, pts: s.pts }); for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1]!, b = s.pts[i]!; free.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, a: w / 2, b: dist2(a, b) / 2, ...spin(Math.atan2(b.x - a.x, b.z - a.z)) }); } }
    return out;
  };
  const ring = (R: number, w: number, from = 0, to = TAU, wave = 0) => { const n = Math.ceil((R * (to - from)) / 5); return way(Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n, q = R + Math.sin(a * 5 + R) * wave; return [Math.cos(a) * q, Math.sin(a) * q] as const; }), w); };
  /** Точка улицы на расстоянии d от начала: место и направление. */
  const along = (s: Street, d: number) => { let left = d; for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1]!, b = s.pts[i]!, l = dist2(a, b); if (left <= l) { const k = left / l; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l }; } left -= l; } return null; };
  /** Соседние дома всегда разные: вид берём из перетасованной колоды. */
  let deck: number[] = []; const last: number[] = [];
  let kind: HouseKind | '' = '';
  const draw = (k: HouseKind) => { if (id === 'dora' && kind !== k) { deck = []; kind = k; } if (deck.length < 3) { const n = HOUSES[k].map((_, i) => i).filter((i) => id !== 'dora' || k !== 'croft' || (i > 2 && i < 6) || i === 1); for (let i = n.length - 1; i > 0; i--) { const j = Math.floor(rng.range(0, i + 1)); [n[i], n[j]] = [n[j]!, n[i]!]; } deck.push(...n); } return deck; };
  /** Ставит дома лицом к улице и ведёт дорожку к каждой двери. gap это щель между домами, set отступ от улицы. */
  const homes = (k: HouseKind, streets: Street[], o: { gap: [number, number]; set: [number, number]; sides?: number[]; skip?: number }) => {
    for (const s of streets) for (const side of o.sides ?? [-1, 1]) for (let d = 1; along(s, d); ) {
      if (o.skip && rng.chance(o.skip)) { d += rng.range(5, 9); continue; }
      const hand = draw(k); let done = 0;
      for (let i = 0; i < Math.min(5, hand.length) && !done; i++) {
        const v = hand[i]!, h = HOUSES[k][v]!; if (last.includes(v)) continue; const p = along(s, d + h.w / 2); if (!p) continue;
        const nx = p.dz * side, nz = -p.dx * side, set = rng.range(...o.set), off = s.w / 2 + front(h.x, h.door[0]) + set + h.d / 2, rot = Math.atan2(-nx, -nz), x = p.x + nx * off, z = p.z + nz * off;
        if (!build(k, v, x, z, rot)) continue;
        done = h.w + rng.range(...o.gap); hand.splice(i, 1); last.push(v); if (last.length > 2) last.shift();
        const u = h.door[1], e = h.d / 2 + 0.3, X = x + Math.cos(rot) * u, Z = z - Math.sin(rot) * u; if (off - e > s.w / 2 + 0.4) T.ways.push({ town: id, w: 1.5, walk: true, pts: [{ x: X - nx * e, z: Z - nz * e }, { x: X - nx * (off - s.w / 2 + 0.3), z: Z - nz * (off - s.w / 2 + 0.3) }] });
      }
      d += done || 2.5;
    }
  };
  /** Мелочь по краю улицы, в щелях между крыльцами. */
  const dress = (streets: Street[], kinds: readonly PropKind[], step: number) => { for (const s of streets) for (let d = 4, n = 0; ; d += step, n++) { const p = along(s, d); if (!p) break; const side = n % 2 ? 1 : -1, k = rng.pick(kinds), o = s.w / 2 + (PLOT[k] ?? 1) + 0.15; put(k, p.x + p.dz * side * o - t.x, p.z - p.dx * side * o - t.z, Math.atan2(-p.dz * side, p.dx * side), 1, 0.05); } };

  if (id === 'port') {
    // Улицы идут вдоль моря, поперёк их режут переулки к причалам.
    square('fountain'); const long = [-37, 33, 61].flatMap((a) => way([[a, -92], [a, 92]], 5)), lanes = [-50, 48].flatMap((b) => way([[-72, b], [88, b]], 3.6)), round = ring(21, 3);
    mark('clocktower', 2.3, 28); mark('saloon', 0.95, 32, 0); mark('church', 4.3, 36, 0); stalls(9);
    for (let n = -5; n <= 5; n++) put(n % 3 ? 'warehouse' : 'cargo', -66, n * 15, Math.PI / 2, 1);
    homes('terrace', long, { gap: [0, 0.5], set: [0.2, 0.9], skip: 0.06 }); homes('terrace', round, { gap: [0.3, 3], set: [0.2, 1.4], skip: 0.1, sides: [1] }); homes('terrace', lanes, { gap: [0.3, 3], set: [0.2, 1.4], skip: 0.1 });
    dress([...long, ...lanes], ['lamp', 'lamp', 'bench', 'crates', 'barrels', 'planter'], 8); crowd(['cargo', 'boat', 'laundry', 'barrels', 'cargo', 'crates', 'laundry'], 60);
    const sx = T.shore(t.z); add('pier', sx - 13, t.z + 6); add('crane', sx - 4, t.z - 9, 0.3, 1, 2.5); add('ship', sx - 52, t.z + 26, 0.12);
    for (const dz of [-52, 58]) { const s2 = T.shore(t.z + dz); add('pier', s2 - 13, t.z + dz, 0, 0.8); add('crane', s2 - 2, t.z + dz + 12, -0.2, 1, 2.5); }
    for (let n = 0; n < 14; n++) { const z = t.z - 66 + n * 11; add((['crates', 'boat', 'barrels', 'cargo'] as const)[n % 4]!, T.shore(z) + rng.range(8, 20), z, rng.range(0, 3), 1, 1.6, rng.next()); }
  } else if (id === 'wells') {
    // Дощатый тротуар по обе стороны каждой дороги, за домами задний переулок.
    square('fountain'); const walks: (Street & { side: number })[] = [];
    for (const r of T.roads) for (const s of [-1, 1]) {
      const raw = r.pts.map((p, i) => ({ p, q: r.pts[Math.min(i + 1, r.pts.length - 1)]!, d: dist2(p, t) })).filter((e) => e.d > 22 && e.d < 98 && e.q !== e.p); if (raw.length < 4) continue; const o = s * (r.width / 2 + 2.6);
      for (const w of way(raw.map(({ p, q }) => { const l = dist2(p, q); return [p.x - t.x + ((q.z - p.z) / l) * o, p.z - t.z - ((q.x - p.x) / l) * o] as const; }), 2.4)) walks.push({ ...w, side: s });
    }
    const back = ring(58, 3.4, 0, TAU, 3); mark('saloon', 2.6, 32, 1); mark('tower', 1.2, 34); mark('church', 5.4, 40, 1);
    for (const w of walks) homes('falsefront', [w], { gap: [0.2, 2.6], set: [0, 0.6], sides: [w.side] });
    homes('falsefront', back, { gap: [3, 9], set: [0.6, 3], skip: 0.35 });
    // Промысел подступает к задним дворам.
    for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 12 + ring * 4; k++) { const a = (k / (12 + ring * 4)) * TAU + ring * 0.2, near = Math.cos(a + 0.6) > 0.1; arc(near ? rng.pick(['derrick', 'pumpjack', 'tank', 'derrick', 'pumpjack'] as const) : rng.pick(['shed', 'tent', 'laundry', 'shed'] as const), a, 42 + ring * 16 + rng.range(-2, 2), rng.range(-0.2, 0.2), 1, 2); }
    stalls(5); dress(walks, ['trough', 'barrels', 'lamp', 'bench', 'lamp'], 7); crowd(['barrels', 'cart', 'laundry', 'hay', 'lamp', 'crates', 'fence', 'trough'], 60);
  } else if (id === 'crown') {
    // Стена по квадрату с проездами там, где проходят дороги, внутри прямые кварталы и плац.
    const W = WALL; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) put('bastion', a * W, b * W, 0, 1, 0);
    // Прежняя кладка оставляла широкие просветы. Она только занимает место и тратит те же случайные числа, чтобы дома остались где были, а стену строит `rampart()`.
    const ghost = (a: number, b: number, rot: number) => { const p = { x: t.x + a, z: t.z + b, a: PLOT.rampart!, b: PLOT.rampart!, ...spin(rot) }; if (fits(p, -6)) { rng.next(); free.push(p); } };
    for (let n = -6; n <= 6; n++) for (const s of [-1, 1]) { ghost(n * 12, s * W, s > 0 ? 0 : Math.PI); ghost(s * W, n * 12, s * Math.PI / 2); }
    rampart(T, t, (k, x, z, rot, r, a, b) => { add(k, x, z, rot, 1, r, 0.5); free.push({ x, z, a, b, ...spin(rot) }); });
    const box = (R: number, w: number) => way([[-R, -R], [R, -R]], w).concat(way([[R, -R], [R, R]], w), way([[R, R], [-R, R]], w), way([[-R, R], [-R, -R]], w)), inner = box(25, 3.6), outer = box(53, 4.4), cross = way([[-53, 0], [-25, 0]], 3).concat(way([[25, 0], [53, 0]], 3), way([[0, -53], [0, -25]], 3), way([[0, 25], [0, 53]], 3));
    square('steamtank'); mark('church', 1.4, 38, 2); mark('saloon', 2.7, 32, 2); for (const a of [0.4, 4.4]) mark('tower', a, 34);
    for (const s of [-1, 1]) for (const a of [-46, -28, 28, 46]) put('barrack', a, s * 64, s > 0 ? Math.PI : 0, 1, -1.5);
    homes('cottage', inner, { gap: [0.6, 3], set: [0.3, 1.6], skip: 0.06, sides: [1] }); homes('cottage', [...outer, ...cross], { gap: [0.6, 3], set: [0.3, 1.6], skip: 0.06 });
    for (let n = -4; n <= 4; n++) for (const s of [-1, 1]) put('cannon', n * 15, s * 72, s > 0 ? 0 : Math.PI);
    stalls(5); dress([...outer, ...inner], ['lamp', 'sentry', 'bench', 'lamp', 'planter'], 9); crowd(['sandbags', 'flag', 'crates', 'laundry', 'cannon', 'barrels'], 46, 21, 72);
    for (let n = 0; n < 20; n++) arc(n % 5 ? 'sandbags' : 'flag', (n / 20) * TAU, 104);
  } else if (id === 'copper') {
    // Кривые улочки рабочей половины, напротив плавильни и отвалы.
    square('trolley'); const lanes = [[37, 3.2], [60, 3.6], [82, 3]].flatMap(([R, w]) => ring(R!, w!, 1.95, 5.75, 2.4)), steps = [2.5, 3.3, 4.1, 4.9].flatMap((a) => way([[Math.cos(a) * 22, Math.sin(a) * 22], [Math.cos(a + 0.1) * 48, Math.sin(a + 0.1) * 48], [Math.cos(a - 0.04) * 86, Math.sin(a - 0.04) * 86]], 2.6)), yard = ring(47, 3.6, -0.75, 1.75);
    mark('saloon', 3.4, 30, 3); for (const a of [0.2, 1.4]) mark('minehead', a, 38); mark('tower', 5.2, 34); mark('church', 4.4, 42, 3);
    for (const [a, R] of [[-0.2, 58], [0.75, 62], [1.6, 60], [0.3, 84]] as const) mark('smelter', a, R);
    for (let n = 0; n < 16; n++) arc('slag', -0.5 + n * 0.16, n % 2 ? 78 : 96, 0, rng.range(0.7, 1.15), 1); for (let n = 0; n < 9; n++) arc('trolley', -0.4 + n * 0.28, 53 + (n % 3) * 6, Math.PI / 2);
    homes('adobe', [...lanes, ...steps], { gap: [0, 2.2], set: [0.1, 1.8], skip: 0.05 });
    stalls(7); dress([...lanes, ...yard], ['lamp', 'barrels', 'crates', 'cart', 'laundry'], 9); crowd(['cart', 'barrels', 'laundry', 'crates', 'trolley', 'tent', 'barrels'], 50);
    for (let n = 0; n < 6; n++) { const a = 0.6 + (n - 2.5) * 0.28; add('pipe', t.x + Math.cos(a) * 68, t.z + Math.sin(a) * 68, -a); }
  } else if (id === 'dora') {
    // Шахтёрский посёлок на дне карьера: площадь, два кольца улиц и проулки между ними. Школа в одну комнату похожа на часовню.
    square('trough'); const near = ring(46, 3.6), far = ring(80, 3.4), lanes = [0.6, 2, 3.4, 4.8].flatMap((a) => way([[Math.cos(a) * 22, Math.sin(a) * 22], [Math.cos(a) * 46, Math.sin(a) * 46], [Math.cos(a + 0.08) * 80, Math.sin(a + 0.08) * 80]], 2.8));
    mark('saloon', 3, 30, 0); mark('warehouse', 1.3, 31); mark('chapel', 4.1, 30); mark('crane', 5.5, 31); mark('tower', 0.1, 33); homes('falsefront', near, { gap: [14, 22], set: [0.4, 1], sides: [-1], skip: 0.3 });
    homes('croft', near, { gap: [1.2, 3.4], set: [0.6, 1.4], sides: [1] }); homes('croft', lanes, { gap: [1.2, 3], set: [0.6, 1.4] }); homes('croft', far, { gap: [1.6, 4.5], set: [0.6, 1.6], sides: [-1, 1], skip: 0.08 });
    dress([...near, ...far, ...lanes], ['lamp', 'laundry', 'barrels', 'bench', 'crates', 'lamp', 'cart'], 9); crowd(['minecar', 'laundry', 'barrels', 'crates', 'coop', 'cart'], 36, 21, 90);
  } else {
    // Город для одного жителя: ровные круги белых дорожек, живая изгородь, пальмы снаружи.
    square('gazebo', 18); const near = ring(31, 3), mid = ring(56, 4), far = ring(83, 4), spokes = [0.35, 1.4, 2.45, 3.5, 4.55, 5.6].flatMap((a) => way([[Math.cos(a) * 31, Math.sin(a) * 31], [Math.cos(a) * 83, Math.sin(a) * 83]], 2.6));
    mark('church', 5.6, 41, 4); mark('saloon', 0.6, 40, 4); mark('glasshouse', 2.4, 42); mark('fountain', 4, 25);
    homes('villa', near, { gap: [3, 6], set: [1.4, 2.4], sides: [1] }); homes('villa', mid, { gap: [2.6, 5], set: [1.4, 2.2] }); homes('villa', far, { gap: [3.4, 7], set: [1.2, 2.4], sides: [-1, 1] });
    dress([...mid, ...far], ['picket', 'picket', 'lamp', 'topiary', 'planter'], 4.2); dress([...near, ...spokes], ['topiary', 'lamp', 'bench', 'planter'], 5);
    for (let k = 0; k < 92; k++) arc('hedge', (k / 92) * TAU, 101, 0, 1, -2);
    for (let k = 0; k < 46; k++) arc('palm', (k / 46) * TAU, 110, 0, rng.range(0.9, 1.15)); crowd(['flowers'], 90, 20, 92);
  }
  const folk = id === 'evergreen' ? 12 : 34; for (let n = 0; n < folk; n++) { const a = rng.range(0, TAU), R = rng.range(18, 66), x = t.x + Math.cos(a) * R, z = t.z + Math.sin(a) * R, q = T.nearestRoad(x, z), p = { x, z, a: 0.5, b: 0.5, c: 1, s: 0 }; if ((q && q.d < q.road.width / 2 + 2.6) || free.some((f) => (f.a > 3 || f.b > 2) && !apart(p, f, 0.4))) continue; add('person', x, z, rng.range(0, 6), rng.range(0.9, 1.1), 0.5, rng.next()); }
}
