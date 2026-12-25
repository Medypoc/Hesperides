/** Растения с листвой: деревья с настоящими ветками, кусты, цветы и посевы. Ветку ставит `Builder.rod`, веточку с листьями `Builder.card`. */
import * as THREE from 'three';
import { Rng } from '../sim/rng';
import type { PropKind } from '../sim/terrain';
import { Builder } from './build';
import { L } from './sprigs';

type V = THREE.Vector3; const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), mix = (a: V, b: V, k: number) => a.clone().lerp(b, k);
interface Crown { seed: number; cell: number; /** Высота ствола до макушки. */ top: number; /** Толщина у земли. */ thick: number; bark: number; hues: number[]; limbs: number; /** С какой высоты идут ветки, доля. */ from: number; reach: number; /** Подъём веток, радианы. */ rise: number; twigs: number; cards: number; size: number; /** Приплюснутость пучков: 0 во все стороны, 1 пластом. */ flat?: number; lean?: number }
/** Лиственное дерево: кривой ствол, ветки по спирали, на концах побегов пучки листьев. Между пучками видно ветки и небо. */
function broad(o: Crown, far = false): Builder {
  const b = new Builder(), r = new Rng(o.seed), lean = o.lean ?? 0.5, spine = [v(0, -0.2, 0), v(r.range(-lean, lean) * 0.5, o.top * 0.34, r.range(-lean, lean) * 0.5), v(r.range(-lean, lean), o.top * 0.66, r.range(-lean, lean)), v(r.range(-lean, lean) * 1.4, o.top * 0.88, r.range(-lean, lean) * 1.4)];
  const on = (k: number) => { const s = Math.min(2.999, k * 3), i = Math.floor(s); return mix(spine[i]!, spine[i + 1]!, s - i); }, thick = (k: number) => o.thick * (1 - k * 0.78);
  if (far) b.rod(spine[0]!, spine[2]!, o.thick, o.thick * 0.5, o.bark, 3); else for (let i = 0; i < 3; i++) b.rod(spine[i]!, spine[i + 1]!, i ? thick(i / 3) : o.thick * 1.25, thick((i + 1) / 3), o.bark, 7 - i);
  const tips: { at: V; dir: V }[] = [], mid = v(0, o.top * (o.from + 1) * 0.5, 0);
  for (let i = 0; i < o.limbs; i++) {
    const k = i / (o.limbs - 1), h = o.from + (0.98 - o.from) * k, a = i * 2.4 + r.range(-0.3, 0.3), rise = o.rise + k * (1.25 - o.rise) * 0.8, len = o.reach * (1 - k * 0.45) * r.range(0.85, 1.12), p = on(h), out = v(Math.sin(a), 0, Math.cos(a)), knee = p.clone().addScaledVector(out, Math.cos(rise) * len * 0.5).add(v(0, Math.sin(rise) * len * 0.5, 0)), rise2 = o.flat ? rise * 0.5 : rise + 0.22, end = knee.clone().addScaledVector(out, Math.cos(rise2) * len * 0.5).add(v(0, Math.sin(rise2) * len * 0.5, 0)), w = thick(h) * 0.55;
    if (!far) b.rod(p, knee, w, w * 0.62, o.bark, 5).rod(knee, end, w * 0.62, w * 0.26, o.bark, 4); tips.push({ at: end, dir: end.clone().sub(knee).normalize() });
    for (let j = 0; j < o.twigs; j++) { const t = 0.35 + (j / o.twigs) * 0.6, q = t < 0.5 ? mix(p, knee, t * 2) : mix(knee, end, t * 2 - 1), s = j % 2 ? 1 : -1, dir = out.clone().applyAxisAngle(v(0, 1, 0), s * r.range(0.6, 1.1)).multiplyScalar(0.8).add(v(0, r.range(0.15, 0.75) * (o.flat ? 0.6 : 1), 0)).normalize(), e = q.clone().addScaledVector(dir, len * r.range(0.3, 0.45)); if (!far) b.rod(q, e, w * 0.3, w * 0.12, o.bark, 3); tips.push({ at: e, dir }); }
  }
  const each = far ? 1 : o.cards, size = o.size * (far ? 2 : 1), up = v(0, 1, 0); let lo = 1e9, hi = -1e9; for (const t of tips) { lo = Math.min(lo, t.at.y); hi = Math.max(hi, t.at.y); }
  tips.forEach((t, i) => {
    if (far && i % 2) return; const hue = o.hues[i % o.hues.length]!, high = (t.at.y - lo) / (hi - lo || 1), rim = Math.min(1, Math.hypot(t.at.x, t.at.z) / o.reach);
    for (let j = 0; j < each; j++) {
      const loose = v(r.range(-1, 1), r.range(-0.5, 1), r.range(-1, 1)); if (o.flat) loose.y *= 1 - o.flat; const dir = t.dir.clone().multiplyScalar(0.55).add(loose).normalize(), side = v(r.range(-1, 1), r.range(-1, 1) * (1 - (o.flat ?? 0)), r.range(-1, 1)).cross(dir).normalize(), s = size * r.range(0.8, 1.2), at = t.at.clone().addScaledVector(dir, -s * (far ? 0.5 : 0.32)), core = at.clone().addScaledVector(dir, s * 0.5);
      // Нормаль смотрит от середины кроны: свет ложится на неё как на один объём, а не на каждый лист отдельно.
      const n = core.clone().sub(mid).normalize().multiplyScalar(0.8).add(core.clone().sub(t.at).normalize().multiplyScalar(0.35)).addScaledVector(up, 0.4).normalize(); b.card(o.cell, at, dir, side, s, s, hue, n, (0.66 + high * 0.26 + rim * 0.2) * r.range(0.88, 1.1));
    }
  });
  return b;
}
/** Хвойное дерево: лапы ярусами, нижние длиннее и свисают. */
function conifer(o: { seed: number; top: number; thick: number; bark: number; hues: number[]; from: number; reach: number; tiers: number; per: number }, far = false): Builder {
  const b = new Builder(), r = new Rng(o.seed); b.rod(v(0, -0.2, 0), v(0.1, o.top * 0.96, 0), o.thick, o.thick * 0.12, o.bark, far ? 3 : 6);
  for (let i = 0; i < o.tiers; i++) {
    const k = i / (o.tiers - 1), y = o.top * (o.from + (0.95 - o.from) * k), R = o.reach * (1 - k * 0.84) * (i % 2 ? 1 : 0.86), n = Math.round(o.per * (1 - k * 0.4)), droop = 0.42 - k * 0.75;
    for (let j = 0; j < n; j++) { const a = ((j + (i % 2) * 0.5) / n) * 6.283 + r.range(-0.2, 0.2), out = v(Math.sin(a), -droop, Math.cos(a)).normalize(), roll = (j % 2 ? 1 : -1) * r.range(0.25, 0.6), side = v(Math.cos(a), 0, -Math.sin(a)).applyAxisAngle(out, roll), len = R * r.range(0.88, 1.12), at = v(0.1 * k, y, 0); b.card(L.needle, at, out, side, len * (far ? 1.15 : 0.92), len, o.hues[(i + j) % o.hues.length]!, v(Math.sin(a), 0.75, Math.cos(a)).normalize(), (0.68 + k * 0.32) * r.range(0.9, 1.1), far ? 0 : 0.2); }
  }
  for (let j = 0; j < 2; j++) b.card(L.needle, v(0.1, o.top * 0.84, 0), v(0, 1, 0), v(j, 0, 1 - j), o.reach * 0.42, o.top * 0.2, o.hues[0]!, v(0, 1, 0), 1.05);
  return b;
}
/** Куст, пучок травы или цветов: веточки веером из одной точки. */
function tuft(o: { seed: number; cells: number[]; n: number; w: number; h: number; spread: number; tilt: number; hues: number[] }): Builder {
  const b = new Builder(), r = new Rng(o.seed); for (let i = 0; i < o.n; i++) { const a = i * 2.4, d = Math.sqrt(i / o.n) * o.spread, tilt = o.tilt * (0.3 + (i / o.n) * 0.9), out = v(Math.sin(a), 0, Math.cos(a)), dir = v(out.x * Math.sin(tilt), Math.cos(tilt), out.z * Math.sin(tilt)), side = v(Math.cos(a), 0, -Math.sin(a)).applyAxisAngle(v(0, 1, 0), r.range(-0.6, 0.6)), s = r.range(0.82, 1.18); b.card(o.cells[i % o.cells.length]!, v(out.x * d, -0.04, out.z * d), dir, side, o.w * s, o.h * s, o.hues[i % o.hues.length]!, v(out.x * 0.5, 1, out.z * 0.5).normalize(), r.range(0.85, 1.12)); } return b;
}
const OAK: Crown = { seed: 5, cell: L.oak, top: 11.5, thick: 0.72, bark: 0x5f4a38, hues: [0x7f7f38, 0x8d8a3c, 0x74772f, 0x9a9442], limbs: 9, from: 0.34, reach: 5.6, rise: 0.42, twigs: 3, cards: 4, size: 2.7 };
const TREE: Crown = { seed: 12, cell: L.birch, top: 6.2, thick: 0.27, bark: 0x65503c, hues: [0x8d8a3c, 0xa39a45, 0x7b7c38, 0x99924a], limbs: 7, from: 0.36, reach: 2.7, rise: 0.6, twigs: 2, cards: 4, size: 1.65, lean: 0.4 };
const ACACIA: Crown = { seed: 9, cell: L.acacia, top: 6.6, thick: 0.42, bark: 0x7a5a42, hues: [0x9a8a3e, 0xb09c48, 0x8f8038, 0xa89444], limbs: 7, from: 0.5, reach: 4.4, rise: 0.75, twigs: 3, cards: 3, size: 2.5, flat: 0.75, lean: 0.6 };
const GOLD: Crown = { seed: 21, cell: L.oak, top: 7.4, thick: 0.6, bark: 0x4d3a34, hues: [0xb68c2e, 0xc79a34, 0xd8ab3d], limbs: 8, from: 0.42, reach: 4, rise: 0.5, twigs: 3, cards: 4, size: 1.9 };
const FIR = { seed: 3, top: 18, thick: 0.6, bark: 0x5a4334, hues: [0x3f6448, 0x486e4e, 0x38593f, 0x557a56], from: 0.12, reach: 4.5, tiers: 17, per: 9 };
const PINE = { seed: 8, top: 7.8, thick: 0.28, bark: 0x5d4636, hues: [0x3f6448, 0x486e4e, 0x557a56], from: 0.12, reach: 2.2, tiers: 11, per: 7 };
const frond = (b: Builder, n: number, bend: number) => { const r = new Rng(6); for (let i = 0; i < n; i++) { const a = i * (6.283 / n) + r.range(-0.15, 0.15), up = i % 3 === 0 ? 0.75 : i % 3 === 1 ? 0.3 : -0.1; b.card(L.palm, v(0.78, 7.75, 0), v(Math.sin(a), up, Math.cos(a)).normalize(), v(Math.cos(a), 0, -Math.sin(a)), 1.9, r.range(3.4, 4.1), i % 2 ? 0x8b8f48 : 0x9c9a50, v(Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5).normalize(), i % 3 === 2 ? 0.8 : 1.05, bend); } return b; };
/** Баобаб: толстый бочонок из сросшихся стволов, корни в стороны, наверху короткие кривые сучья. Сучья ветвятся неровно: одни стелются, другие лезут вверх, листва сидит редкими шапками. */
function baobab(far = false): Builder {
  const b = new Builder(), r = new Rng(47), bark = [0x94735a, 0x9d7c62, 0x8a6a52, 0xa28068], tips: { at: V; dir: V }[] = [], up = v(0, 1, 0);
  const trunk: [number, number, number, number][] = [[-0.4, 5.1, 0, 0], [1.6, 4.1, 0.1, 0], [6, 3.9, 0.35, -0.2], [10.5, 3.7, 0.5, -0.1], [14, 2.7, 0.3, 0.2], [16, 1.5, 0.1, 0.3]];
  for (let i = 1; i < trunk.length; i++) { if (far && i === 1) continue; const p = trunk[i - 1]!, q = trunk[i]!; b.rod(v(p[2], p[0], p[3]), v(q[2], q[0], q[3]), p[1], q[1], bark[i % 2]!, far ? 6 : 11); }
  if (!far) {
    // Сросшиеся стволы дают складки, корни расползаются по земле.
    for (const [a, R, w, h] of [[0.2, 3.7, 1.25, 11.5], [0.85, 3.6, 0.95, 8.2], [1.5, 3.7, 1.15, 10.4], [2.3, 3.8, 1.3, 12.6], [3, 3.6, 0.9, 8.8], [3.65, 3.7, 1.2, 11.2], [4.4, 3.7, 1.3, 12.2], [5.1, 3.6, 0.95, 9.2], [5.7, 3.7, 1.1, 10.6]] as const) b.rod(v(Math.sin(a) * (R + 0.9), -0.3, Math.cos(a) * (R + 0.9)), v(Math.sin(a) * (R - 0.1), h * 0.55, Math.cos(a) * (R - 0.1)), w * 1.25, w, bark[2]!, 7).rod(v(Math.sin(a) * (R - 0.1), h * 0.55, Math.cos(a) * (R - 0.1)), v(Math.sin(a) * 1.7, h + 2.4, Math.cos(a) * 1.7), w, w * 0.55, bark[3]!, 7);
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + r.range(-0.2, 0.2), R = r.range(6, 8.6), m = v(Math.sin(a) * 4.6, 0.55, Math.cos(a) * 4.6); b.rod(v(Math.sin(a) * 3.4, 1.9, Math.cos(a) * 3.4), m, 0.95, 0.6, bark[i % 4]!, 5).rod(m, v(Math.sin(a + 0.18) * R, -0.25, Math.cos(a + 0.18) * R), 0.6, 0.18, bark[i % 4]!, 5); }
    // Дупло и старые наплывы.
    b.ball(1.15, 0.2, 3.1, 3.95, 0x33251d, 0.72, 1.5, 0.4, 1).ball(1.35, 0.2, 3.1, 3.68, 0x7a5c47, 0.8, 1.5, 0.4, 1).ball(0.8, -3.6, 7.4, 1.2, 0x7f6049, 0.7, 1, 1).ball(0.65, 3.4, 9, -1.6, 0x7f6049, 0.7, 1, 1).ball(0.5, 1.9, 5.6, 3.5, 0x7f6049);
  }
  const grow = (at: V, dir: V, len: number, w: number, deep: number) => {
    // Каждый сук изломан: сначала тянется в сторону, потом сворачивает вверх или стелется.
    const knee = at.clone().addScaledVector(dir, len * 0.55), turn = dir.clone().add(v(r.range(-0.45, 0.45), r.range(-0.12, 0.6), r.range(-0.45, 0.45))).normalize(), end = knee.clone().addScaledVector(turn, len * 0.55);
    if (!far || deep > 1) b.rod(at, knee, w, w * 0.72, bark[deep]!, far ? 3 : 4 + deep).rod(knee, end, w * 0.72, w * 0.42, bark[deep]!, far ? 3 : 3 + deep);
    if (!deep) { tips.push({ at: end, dir: turn }); return; } const n = deep === 2 ? r.int(2, 4) : r.int(1, 3); if (r.chance(0.35)) tips.push({ at: end, dir: turn });
    for (let i = 0; i < n; i++) { const side = turn.clone().applyAxisAngle(up, (i - (n - 1) / 2) * r.range(0.7, 1.25) + r.range(-0.3, 0.3)); side.y = r.range(-0.1, 0.85); grow(i && r.chance(0.5) ? mix(knee, end, r.range(0.2, 0.8)) : end, side.normalize(), len * r.range(0.5, 0.85), w * 0.45, deep - 1); }
  };
  for (const [a, y, rise, len, w] of [[0.2, 14.2, 0.35, 6.6, 1.25], [1.1, 15.4, 0.9, 5, 0.9], [1.9, 12.8, 0.12, 7.4, 1.35], [3.1, 14.8, 0.6, 5.6, 1.05], [3.75, 11.6, 0.2, 5.2, 0.85], [4.5, 14.6, 0.45, 7, 1.3], [5.5, 15.6, 1.15, 5.2, 0.95]] as const) grow(v(Math.sin(a) * 1.7, y, Math.cos(a) * 1.7), v(Math.sin(a) * Math.cos(rise), Math.sin(rise), Math.cos(a) * Math.cos(rise)).normalize(), len, w, 2);
  const hues = [0x9a8c40, 0xad9a4a, 0x8b8038, 0xa3924a];
  tips.forEach((t, i) => { if (far && i % 2) return; for (let j = 0; j < (far ? 1 : 4); j++) {
    const dir = t.dir.clone().multiplyScalar(0.5).add(v(r.range(-1, 1), r.range(-0.05, 0.6), r.range(-1, 1))).normalize(), side = v(r.range(-1, 1), r.range(-0.3, 0.3), r.range(-1, 1)).cross(dir).normalize(), S = (far ? 6 : 3.3) * r.range(0.8, 1.2), out = v(t.at.x, 0, t.at.z).normalize();
    b.card(L.acacia, t.at.clone().addScaledVector(dir, -S * 0.4), dir, side, S, S, hues[i % 4]!, v(out.x * 0.5, 1, out.z * 0.5).normalize(), r.range(0.76, 1.1)); }
    if (!far && i % 4 === 0) b.rod(t.at, t.at.clone().add(v(0, -1.5, 0)), 0.03, 0.03, bark[2]!, 3).ball(0.26, t.at.x, t.at.y - 1.7, t.at.z, 0x7d6a48, 0.8, 1.5, 0.8); });
  return b;
}

/** Растения, у которых есть листва. Остальные кактусы и камни в `desert.ts`. */
export const PLANTS: Partial<Record<PropKind, () => Builder>> = {
  oak: () => broad(OAK), tree: () => broad(TREE), acacia: () => broad(ACACIA), goldtree: () => broad(GOLD), fir: () => conifer(FIR), pine: () => conifer(PINE), baobab: () => baobab(false),
  palm: () => frond(new Builder().rod(v(0, -0.2, 0), v(0.18, 4, 0), 0.38, 0.27, 0x8a6a48, 7).rod(v(0.18, 4, 0), v(0.8, 7.8, 0), 0.27, 0.2, 0x94734e, 7).ball(0.28, 1, 7.45, 0.25, 0xa86a34).ball(0.28, 0.6, 7.45, -0.2, 0x9a5e2e).ball(0.26, 0.6, 7.4, 0.28, 0x8c5228), 13, 0.55),
  bush: () => tuft({ seed: 2, cells: [L.birch, L.oak], n: 14, w: 1.25, h: 1.2, spread: 0.4, tilt: 0.85, hues: [0x6f7a45, 0x82874a, 0x76803f] }),
  drybush: () => tuft({ seed: 4, cells: [L.twig], n: 8, w: 1.5, h: 1.25, spread: 0.2, tilt: 0.8, hues: [0x8a6c4c, 0x9d7d58, 0xa88a58] }),
  flowers: () => tuft({ seed: 7, cells: [L.poppy, L.bell, L.poppy, L.bell, L.grass], n: 11, w: 0.95, h: 0.9, spread: 0.85, tilt: 0.42, hues: [0x7d8a4c, 0x82874a, 0x6f7a45] }),
  reeds: () => tuft({ seed: 1, cells: [L.reed], n: 6, w: 1.3, h: 2, spread: 0.45, tilt: 0.22, hues: [0x7d9050, 0x6f8248] }),
  straw: () => tuft({ seed: 5, cells: [L.seed, L.grass, L.seed], n: 7, w: 1.1, h: 1.25, spread: 0.3, tilt: 0.5, hues: [0xc9a552, 0xb48f45] }),
  // Ряд посева: колосья в четыре слоя. Цвет спелости задаёт сам куст.
  crop: () => { const b = new Builder(), r = new Rng(3); for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) b.card(L.wheat, v((i - 1) * 1.15 + r.range(-0.1, 0.1), -0.05, (j - 1.5) * 0.42), v(r.range(-0.08, 0.08), 1, r.range(-0.12, 0.12)).normalize(), v(1, 0, r.range(-0.22, 0.22)).normalize(), 1.25, r.range(1.05, 1.25), 0xffffff, v(0, 1, 0), r.range(0.85, 1.05)); return b; },
};
export const PLANTS_FAR: Partial<Record<PropKind, () => Builder>> = {
  oak: () => broad(OAK, true), tree: () => broad(TREE, true), acacia: () => broad(ACACIA, true), goldtree: () => broad(GOLD, true), baobab: () => baobab(true),
  fir: () => conifer({ ...FIR, tiers: 9, per: 5 }, true), pine: () => conifer({ ...PINE, tiers: 6, per: 4 }, true),
  palm: () => frond(new Builder().rod(v(0, -0.2, 0), v(0.8, 7.8, 0), 0.36, 0.2, 0x8a6a48, 3), 8, 0.4),
  crop: () => { const b = new Builder(); for (let j = 0; j < 2; j++) b.card(L.wheat, v(0, -0.05, (j - 0.5) * 0.8), v(0, 1, 0), v(1, 0, 0), 3.5, 1.15, 0xffffff, v(0, 1, 0), 0.95); return b; },
};
