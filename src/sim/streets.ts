/** Планировка городов. У каждого своя: порт стоит рядами вдоль моря, Карсон-Уэллс вытянут по дорогам, Форт-Виктория квадрат за стеной, Коппер-Хоул лепится кучами вокруг плавилен, Эвергрин вычерчен по циркулю. */
import { Rng } from './rng';
import { dist2 } from './math';
import { TOWNS, type TownId } from './data';
import type { PropKind, Terrain } from './terrain';

type Add = (k: PropKind, x: number, z: number, rot?: number, s?: number, r?: number, tint?: number) => void;
/** Радиус круга, который занимает постройка. */
export const PLOT: Partial<Record<PropKind, number>> = { terrace: 3.95, warehouse: 6.6, shed: 3.3, clocktower: 3.4, cargo: 2.6, boat: 2.2, falsefront: 4.7, pumpjack: 3, derrick: 3.4, tank: 3.8, cottage: 4.6, barrack: 7.6, rampart: 5.9, bastion: 4.4, cannon: 1.6, adobe: 4.4, smelter: 7.4, slag: 5.4, trolley: 3.4, minehead: 4, villa: 5.2, hedge: 3, topiary: 0.9, gazebo: 4, glasshouse: 6.2, oak: 1.2, fir: 1, fountain: 2.8, saloon: 7, church: 7, tower: 3, stall: 1.8, cart: 1.8, tent: 2, sandbags: 3, crates: 1.5, crane: 2.5, steamtank: 3.4 };
const TAU = Math.PI * 2;

export function layTown(T: Terrain, id: TownId, rng: Rng, add: Add) {
  const t = TOWNS[id], free: [number, number, number][] = [];
  /** Ставит предмет, если там не дорога, не море и не занято. a и b это метры от середины города. */
  const put = (k: PropKind, a: number, b: number, rot = 0, s = 1, gap = 0.5) => {
    const x = t.x + a, z = t.z + b, r = (PLOT[k] ?? 1) * s, q = T.nearestRoad(x, z);
    if ((q && q.d < q.road.width / 2 + r + 2.2) || x - T.shore(z) < 30 || free.some((f) => Math.hypot(f[0] - x, f[1] - z) < f[2] + r + gap)) return false;
    add(k, x, z, rot, s, r, rng.next()); free.push([x, z, r]); return true;
  };
  /** То же по кругу: угол и радиус, лицом к середине. */
  const arc = (k: PropKind, a: number, R: number, turn = 0, s = 1, gap?: number) => put(k, Math.cos(a) * R, Math.sin(a) * R, -a - Math.PI / 2 + turn, s, gap);
  const mark = (k: PropKind, a0: number, R: number) => { for (let n = 0; n < 16; n++) if (arc(k, a0 + n * 0.22, R)) return; };
  // Памятник стоит на площади в стороне от всех дорог.
  let mx = 0, mz = 0; for (const r of T.roads) { const e = [r.pts[6]!, r.pts[r.pts.length - 7]!].find((p) => dist2(p, t) < 40); if (!e) continue; const d = dist2(e, t); mx -= (e.x - t.x) / d; mz -= (e.z - t.z) / d; }
  const ml = Math.hypot(mx, mz) || 1, square = (k: PropKind, R = 17) => put(k, (mx / ml) * R, (mz / ml) * R);
  const crowd = (kinds: readonly PropKind[], n: number, from = 21, to = 92) => { for (let i = 0; i < n; i++) { const a = rng.range(0, TAU); arc(rng.pick(kinds), a, rng.range(from, to), rng.range(0, 6)); } };
  const stalls = (n: number) => { for (let i = 0; i < n; i++) arc('stall', i * 0.7 + 0.3, 24); };

  if (id === 'port') {
    square('fountain'); mark('clocktower', 2.3, 30); mark('saloon', 0.95, 33); mark('church', 4.3, 38); stalls(9);
    // Ряды кирпичных домов стена к стене, между рядами улицы, у воды склады.
    for (const [a, face] of [[-26, -1], [-42, 1], [28, 1], [44, -1], [62, 1], [78, -1]] as const) for (let n = -10; n <= 10; n++) if (n % 5 !== 2 && Math.hypot(a, n * 8.6) < 96) put(a < -60 ? 'warehouse' : 'terrace', a, n * 8.6 + (a % 5), face * Math.PI / 2, 1, 0.3);
    for (let n = -5; n <= 5; n++) put(n % 3 ? 'warehouse' : 'cargo', -62, n * 15, Math.PI / 2, 1);
    crowd(['cargo', 'boat', 'lamp', 'barrels', 'cargo', 'crates', 'lamp'], 70);
    const sx = T.shore(t.z); add('pier', sx - 13, t.z + 6); add('crane', sx - 4, t.z - 9, 0.3, 1, 2.5); add('ship', sx - 52, t.z + 26, 0.12);
    for (const dz of [-52, 58]) { const s2 = T.shore(t.z + dz); add('pier', s2 - 13, t.z + dz, 0, 0.8); add('crane', s2 - 2, t.z + dz + 12, -0.2, 1, 2.5); }
    for (let n = 0; n < 14; n++) { const z = t.z - 66 + n * 11; add((['crates', 'boat', 'barrels', 'cargo'] as const)[n % 4]!, T.shore(z) + rng.range(8, 20), z, rng.range(0, 3), 1, 1.6, rng.next()); }
  } else if (id === 'wells') {
    square('fountain'); mark('saloon', 2.6, 32); mark('tower', 1.2, 34); mark('church', 5.4, 40);
    // Город одной улицы: дома с высокими фасадами смотрят на каждую дорогу.
    for (const r of T.roads) for (let i = 0; i < r.pts.length - 1; i++) {
      const p = r.pts[i]!, q = r.pts[i + 1]!, d = dist2(p, t); if (d < 20 || d > 96) continue; const yaw = Math.atan2(q.x - p.x, q.z - p.z);
      for (const s of [-1, 1]) { const o = s * (r.width / 2 + 7.4); put('falsefront', p.x - t.x + Math.cos(yaw) * o, p.z - t.z - Math.sin(yaw) * o, yaw - s * Math.PI / 2, 1, 0.1); }
    }
    // Промысел подступает к задним дворам.
    for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 12 + ring * 4; k++) { const a = (k / (12 + ring * 4)) * TAU + ring * 0.2, near = Math.cos(a + 0.6) > 0.1; arc(near ? rng.pick(['derrick', 'pumpjack', 'tank', 'derrick', 'pumpjack'] as const) : rng.pick(['shed', 'tent', 'falsefront', 'shed'] as const), a, 42 + ring * 16 + rng.range(-2, 2), rng.range(-0.2, 0.2), 1, 2.5); }
    stalls(5); crowd(['barrels', 'cart', 'barrels', 'hay', 'lamp', 'crates', 'fence'], 70);
    for (let n = 0; n < 6; n++) { const a = -0.6 + (n - 2.5) * 0.28; add('pipe', t.x + Math.cos(a) * 58, t.z + Math.sin(a) * 58, -a); }
  } else if (id === 'crown') {
    // Стена по квадрату с проездами там, где проходят дороги, внутри прямые кварталы и плац.
    const W = 78; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) put('bastion', a * W, b * W, 0, 1, 0);
    for (let n = -6; n <= 6; n++) for (const s of [-1, 1]) { put('rampart', n * 12, s * W, s > 0 ? 0 : Math.PI, 1, -2); put('rampart', s * W, n * 12, s * Math.PI / 2, 1, -2); }
    square('steamtank'); mark('church', 1.4, 40); mark('saloon', 2.7, 34); for (const a of [0.4, 4.4]) mark('tower', a, 34);
    for (const b of [-58, -40, 40, 58]) for (const a of [-50, -32, 32, 50]) put('barrack', a * 1.05, b, b > 0 ? Math.PI : 0, 1, 0.3);
    for (let a = -64; a <= 64; a += 12.5) for (let b = -64; b <= 64; b += 14) if (Math.max(Math.abs(a), Math.abs(b)) > 26) put('cottage', a, b, (Math.floor((b + 64) / 14) % 2) * Math.PI, 1, 0.6);
    for (let n = -4; n <= 4; n++) for (const s of [-1, 1]) { put('cannon', n * 15, s * 71, s > 0 ? 0 : Math.PI); put('lamp', n * 13, s * 24); }
    stalls(5); crowd(['sandbags', 'flag', 'crates', 'lamp', 'cannon', 'barrels'], 46, 21, 72);
    for (let n = 0; n < 20; n++) arc(n % 5 ? 'sandbags' : 'flag', (n / 20) * TAU, 104);
  } else if (id === 'copper') {
    square('trolley'); mark('saloon', 3.4, 33); for (const a of [0.2, 1.4]) mark('minehead', a, 40); mark('tower', 5.2, 36);
    for (const [a, R] of [[-0.2, 58], [0.75, 62], [1.6, 60], [0.3, 84]] as const) mark('smelter', a, R);
    for (let n = 0; n < 16; n++) arc('slag', -0.5 + n * 0.16, n % 2 ? 78 : 96, 0, rng.range(0.7, 1.15), 1); for (let n = 0; n < 9; n++) arc('trolley', -0.4 + n * 0.28, 50 + (n % 3) * 8, Math.PI / 2);
    // Дома лепятся друг к другу кучами, между кучами кривые проходы.
    for (let n = 0; n < 15; n++) { const a = 2 + (n % 8) * 0.52, R = n < 8 ? 42 : 72, cx = Math.cos(a) * R, cz = Math.sin(a) * R; for (let k = 0; k < 6; k++) { const b = a + k * 1.047, d = k ? 9.1 : 0; put('adobe', cx + Math.cos(b) * d, cz + Math.sin(b) * d, -a - Math.PI / 2 + (k % 3) * 0.4, rng.range(0.85, 1.05), -0.6); } }
    stalls(7); crowd(['cart', 'barrels', 'lamp', 'crates', 'trolley', 'tent', 'barrels'], 60);
    for (let n = 0; n < 6; n++) { const a = 0.6 + (n - 2.5) * 0.28; add('pipe', t.x + Math.cos(a) * 68, t.z + Math.sin(a) * 68, -a); }
  } else {
    // Город для одного жителя: ровные круги белых домов, живая изгородь, пальмы снаружи.
    square('gazebo', 18); mark('church', 5.6, 38); mark('saloon', 0.6, 34); mark('glasshouse', 2.4, 40); mark('fountain', 4, 30);
    for (const [R, n, turn] of [[40, 14, 0], [68, 22, Math.PI], [86, 28, 0]] as const) for (let k = 0; k < n; k++) arc('villa', (k / n) * TAU, R, turn, 1, 1.2);
    for (const [R, n] of [[53, 48], [99, 92]] as const) for (let k = 0; k < n; k++) if (R > 90 || k % 6) arc('hedge', (k / n) * TAU, R, 0, 1, 0);
    for (let k = 0; k < 36; k++) arc(k % 2 ? 'lamp' : 'topiary', (k / 36) * TAU, 27.5); for (let k = 0; k < 40; k++) arc(k % 2 ? 'topiary' : 'lamp', (k / 40) * TAU, 58, 0, 1, 0.2);
    for (let k = 0; k < 46; k++) arc('palm', (k / 46) * TAU, 110, 0, rng.range(0.9, 1.15)); crowd(['flowers'], 90, 20, 92);
  }
  const folk = id === 'evergreen' ? 12 : 34; for (let n = 0; n < folk; n++) { const a = rng.range(0, TAU), R = rng.range(18, 66), x = Math.cos(a) * R, z = Math.sin(a) * R; const q = T.nearestRoad(t.x + x, t.z + z); if ((q && q.d < q.road.width / 2 + 2.6) || free.some((f) => Math.hypot(f[0] - t.x - x, f[1] - t.z - z) < f[2] + 1)) continue; add('person', t.x + x, t.z + z, rng.range(0, 6), rng.range(0.9, 1.1), 0.5, rng.next()); }
}
