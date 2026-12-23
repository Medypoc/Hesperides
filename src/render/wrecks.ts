/** Развалины мёртвого города: стены без крыш, раздавленные дома, расколотая церковь и вмятины в земле. */
import { Builder } from './build';
import { C } from './palette';
import type { PropKind } from '../sim/terrain';

const PLASTER = 0xcdbd9a, SHADE = 0xb09f7e, BRICK = 0x9c6a4e, BEAM = 0x5a4636, TILE = 0x6f4a3a, DUST = 0x9a8060, HOLE = 0x3a2f28;

/** Стена с проёмами и рваным верхом. x, z это середина стены, turn поворачивает её вокруг вертикали, tops это высота каждого простенка. */
function wall(b: Builder, L: number, x: number, z: number, turn: number, tops: number[], c = PLASTER, lean = 0) {
  const n = tops.length, w = L / n, s = Math.sin(turn), k = Math.cos(turn), at = (u: number, y: number, W: number, H: number, col: number, t = 0.42) => b.box(W, H, t, x + u * k, y, z - u * s, col, lean, turn);
  tops.forEach((h, i) => {
    const u = -L / 2 + w * (i + 0.5); if (h < 0.9) { at(u, h / 2 - 0.3, w, h + 0.6, BRICK); return; }
    // Проём окна: низ, два простенка и перемычка, если стена до неё достаёт.
    const pier = w * 0.27, sill = 1.1, head = 2.5; at(u, sill / 2 - 0.3, w, sill + 0.6, c); if (h > sill) for (const e of [-1, 1]) at(u + (e * (w - pier)) / 2, (sill + h) / 2, pier, h - sill, e > 0 ? c : SHADE);
    if (h > head + 0.3) { at(u, (head + h) / 2, w - pier * 2 + 0.04, h - head, c); if (h > 5) at(u, 4.6, w * 0.4, 1.1, HOLE, 0.5); }
    at(u + w * 0.2, h + 0.12, w * 0.45, 0.5, BRICK, 0.38);
  });
}
/** Груда обломков. */
function heap(b: Builder, x: number, z: number, r: number, h: number, seed = 1) {
  b.cone(r, h, x, h * 0.36, z, DUST, 7, 0, seed); for (let i = 0; i < 9; i++) { const a = i * 2.4 + seed, q = r * (0.3 + ((i * 37 + seed * 11) % 10) / 14), s = 0.5 + ((i * 7 + seed) % 5) * 0.16; b.box(s * 1.5, s * 0.7, s, x + Math.cos(a) * q, h * 0.5 * (1 - q / r) + 0.25, z + Math.sin(a) * q, [PLASTER, BRICK, SHADE][i % 3]!, a, a * 2, 0.4); }
  for (let i = 0; i < 3; i++) b.box(0.2, 0.2, r * 1.5, x + (i - 1) * 0.7, h * 0.62, z, BEAM, 0.35 - i * 0.3, seed + i * 1.1);
}

export const WRECKS: Partial<Record<PropKind, () => Builder>> = {
  // Стены стоят, крыши нет.
  husk: () => { const b = new Builder(); wall(b, 9, 0, 3.8, 0, [5.6, 3.4, 0.7, 4.4]); wall(b, 9, 0, -3.8, 0, [6.2, 6, 4.2, 3]); wall(b, 7.4, -4.5, 0, Math.PI / 2, [5.2, 6.1, 5.8], SHADE); wall(b, 7.4, 4.5, 0, Math.PI / 2, [2.4, 1.6, 4], SHADE); heap(b, 1, 0.4, 2.8, 1.3, 3); return b.box(0.24, 0.24, 7.8, -2.6, 3.2, 0, BEAM, 0.05).box(0.24, 0.24, 6, -0.6, 2.3, 0.6, BEAM, 0.42).box(1.3, 0.12, 2.2, 1.6, 0.6, 5.2, TILE, 0.14, 0.5).box(0.9, 3, 0.9, -3.4, 6.6, -3.2, BRICK); },
  // Половина дома цела, вторая осыпалась: видно пол второго этажа.
  halfhouse: () => { const b = new Builder(); wall(b, 5, -2.4, 3.6, 0, [6, 5.8]); wall(b, 5.4, -2.2, -3.6, 0, [6, 4.6]); wall(b, 7, -4.8, 0, Math.PI / 2, [6, 6, 6], SHADE); b.box(5, 0.24, 7, -2.4, 3.1, 0, 0x7a5f46, 0, 0, -0.04).box(3.4, 0.24, 4.4, -3, 6.9, 1.9, TILE, 0.56).box(3.2, 0.24, 4.4, -3.1, 6.9, -1.9, 0x5f3f32, -0.56).box(1.7, 0.6, 0.9, -3.4, 3.6, -1.6, C.bone).box(1.7, 0.2, 0.9, -3.4, 4, -1.6, 0x7fa9b6).box(0.8, 1.7, 0.6, -4.1, 4.1, 1.6, BEAM); heap(b, 2.8, 0.3, 3.4, 1.8, 5); return b.box(0.22, 0.22, 4.6, 1.2, 2.2, 1.8, BEAM, 0.1, 1.3, 0.5).box(2.6, 0.2, 2.2, 3.6, 1.3, -1.7, TILE, 0.4, 0.4, -0.2); },
  // Раздавлен сверху: крыша на полу, стены упали наружу.
  crushed: () => { const b = new Builder().box(8.6, 0.5, 7.4, 0, 0.1, 0, DUST).box(8.8, 0.3, 4.3, 0, 0.95, 2, TILE, 0.2, 0.04, 0.03).box(8.8, 0.3, 4.3, 0.2, 0.9, -2, 0x5f3f32, -0.22, -0.05, -0.03).box(4.2, 0.26, 3, -2.4, 0.7, 0.2, 0x7c5442, 0.1, 0.3, -0.2); for (const [x, z, t, w] of [[0, 5.4, 0, 7], [0.6, -5.2, 0, 6.4], [5.9, 0.3, Math.PI / 2, 5.6], [-5.8, -0.4, Math.PI / 2, 6]] as const) b.box(t ? 2.4 : w, 0.3, t ? w : 2.4, x, 0.2, z, t ? SHADE : PLASTER, t ? 0 : z > 0 ? 0.1 : -0.1, 0.06, t ? (x > 0 ? -0.1 : 0.1) : 0); for (let i = 0; i < 9; i++) { const a = i * 0.72; b.box(0.18, 0.18, 2.8, Math.cos(a) * 4.4, 0.6, Math.sin(a) * 3.9, BEAM, 0.24 * (i % 2 ? 1 : -1), a * 1.7); } return b.box(1, 1, 1, 2.9, 1.2, -1.2, BRICK, 0.3, 0.4, 0.6).box(0.9, 0.7, 0.9, 3.8, 0.7, 0.3, BRICK, 0.2, 1, 0.2); },
  // Церковь: колокольня расколота и накренилась, шпиль лежит рядом.
  steeple: () => { const b = new Builder(); wall(b, 11, -4, -2.4, Math.PI / 2, [4.6, 5.4, 3, 1.4], PLASTER); wall(b, 11, 4, -2.4, Math.PI / 2, [5.6, 2.2, 0.8, 0.6], PLASTER); wall(b, 8, 0, -8, 0, [5.4, 6.8, 4.2], SHADE); heap(b, 0.6, -3, 3.2, 1.7, 7);
    b.box(4.4, 14.4, 4.4, 0.4, 6.8, 5.5, PLASTER, 0.06, 0, -0.1).box(4.7, 0.4, 4.7, 0.9, 9.4, 5.65, SHADE, 0.06, 0, -0.1).box(1.3, 2.2, 4.7, 1, 11.6, 5.8, HOLE, 0.06, 0, -0.1).box(4.7, 0.4, 4.7, 1.2, 13.6, 5.9, SHADE, 0.06, 0, -0.1).box(1.5, 2.8, 0.2, -0.1, 1.3, 7.75, HOLE, 0.06, 0, -0.1); for (const [x, z, h] of [[-1.5, 3.9, 3.6], [-1.5, 7.3, 2.6], [1.9, 3.9, 1.3]] as const) b.box(0.9, h, 0.9, x + 1.6, 13.6 + h / 2, z + 0.6, PLASTER, 0.06, 0, -0.1); b.ball(0.8, 1.4, 14.3, 6, C.brass, 1, 1.1, 1);
    return b.cone(2.9, 8, 9.2, 1.3, 5.6, TILE, 4, 0, 0, -1.48).box(0.2, 1.8, 0.2, 14, 1.4, 5.8, C.iron, 0, 0, -1.4).box(0.2, 0.2, 1.1, 14.2, 1.4, 5.8, C.iron).box(1.2, 0.9, 1, 5.4, 0.4, 7.6, SHADE, 0.3, 0.6).box(0.9, 0.7, 1.2, 6.6, 0.3, 3.2, BRICK, 0.4, 0.2); },
  // Водонапорная башня лежит на боку.
  cistern: () => { const b = new Builder().cyl(2.5, 2.5, 5, 0, 2.1, 0, 0x7a5a3e, 10, 0, 0.3, Math.PI / 2); for (const x of [-1.8, 0, 1.8]) b.cyl(2.56, 2.56, 0.16, x, 2.1, -x * 0.3, C.iron, 10, 0, 0.3, Math.PI / 2); b.cone(2.7, 1.5, 3.4, 1.9, -1, TILE, 10, 0, 0.3, -Math.PI / 2); for (const [z, r] of [[-1.6, 0.2], [1.6, 0.05]] as const) b.box(6.6, 0.28, 0.28, -5.4, 1.1 + r * 3, z + 1.4, BEAM, 0, 0.3, r).box(0.24, 0.24, 3.4, -5, 0.9, z * 0.4 + 1.2, BEAM, 0.5, 0.3); return b.box(0.24, 1.9, 0.24, -9, 0.7, 2, BEAM, 0.1).box(0.24, 1.1, 0.24, -9.2, 0.4, 5, BEAM, 0, 0, 0.2); },
  rubble: () => { const b = new Builder(); heap(b, 0, 0, 3, 1.6, 2); return b; },
  // Контора банка: угол из двух стен и сейф с перекошенной дверцей.
  vault: () => { const b = new Builder(); wall(b, 7, 0, -3, 0, [5, 5.4, 2.6]); wall(b, 6, -3.5, 0, Math.PI / 2, [4.8, 3, 0.7], SHADE); b.box(7, 0.2, 6, 0, 0.02, 0, 0x8d8b84).box(1.9, 2.1, 1.6, -0.6, 1.1, -1.4, 0x33454a).box(1.6, 1.8, 0.16, -0.3, 1.1, -0.3, 0x46606a, 0, 0.5, 0.05).cyl(0.26, 0.26, 0.2, -0.2, 1.2, -0.15, C.brass, 8, Math.PI / 2, 0, -0.5); return b.box(3, 0.9, 0.7, 1.8, 0.45, 1.4, BEAM, 0, 0.5, 0.16).box(0.8, 0.6, 0.8, 2.6, 0.3, -1.2, BRICK, 0.4, 0.3); },
  // Двор арены: отвал породы за бревенчатой стенкой и блоки для кладки тоннеля.
  spoil: () => { const b = new Builder().ball(1, 0, 0, 0, 0x7d7264, 5.2, 4.1, 3.3, 1).ball(1, -2.4, 0, 0.5, 0x8b7f6e, 3, 3.1, 2.8, 1).ball(1, 2.6, 0, -0.4, 0x6f6558, 2.8, 3.4, 2.7, 1); for (let i = 0; i < 16; i++) { const a = i * 2.4, q = 0.45 + ((i * 7) % 5) * 0.12, s = 0.6 + ((i * 5) % 4) * 0.22; b.box(s * 1.3, s, s, Math.cos(a) * 5 * q, 3.9 * (1 - q * q) + 0.1, Math.sin(a) * 3.2 * q, [0x9a8f7c, 0x6a6156, 0x857a69][i % 3]!, a, a * 1.7, 0.3); } for (let i = 0; i < 6; i++) b.box(0.32, 2.4, 0.32, -4 + i * 1.6, 0.9, 3.1, BEAM, -0.12); return b.box(9, 0.36, 0.24, 0, 0.6, 3.3, 0x7a5f46, -0.1).box(9, 0.36, 0.24, 0, 1.3, 3.2, 0x6d533d, -0.1).box(9, 0.36, 0.24, 0, 2, 3.12, 0x7a5f46, -0.1); },
  blocks: () => { const b = new Builder(), put = (n: number, y: number, w: number) => { for (let i = 0; i < n; i++) for (const z of [-0.85, 0.85]) b.box(w - 0.08, 1.14, 1.62, (i - (n - 1) / 2) * w + ((i + y * 3) % 2) * 0.05, y, z + ((i * 3 + (z > 0 ? 1 : 0)) % 3) * 0.05 - 0.05, [0xa39c8d, 0x948c7d, 0xaaa294, 0x8c8577][(i * 3 + Math.round(y) + (z > 0 ? 1 : 0)) % 4]!); }; put(3, 0.5, 2.4); put(3, 1.68, 2.4); put(2, 2.86, 2.3); for (const x of [-2.6, 2.6]) b.box(0.2, 0.2, 4, x, -0.05, 0, BEAM); return b.box(0.14, 2.6, 0.14, 3.9, 1.2, 1, BEAM, 0, 0, 0.3).box(1.4, 1, 1.4, -4.3, 0.4, 1.4, 0x9c9586, 0, 0.6); },
  // Вмятина: тёмное дно и вывернутый по краю грунт.
  stomp: () => { const b = new Builder().ball(1, 0, 0.1, 0, 0x54402f, 2.3, 0.14, 3.2, 1).ball(1, 0, 0.16, 0.2, 0x3f3025, 1.7, 0.12, 2.5, 1); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, k = 0.85 + ((i * 5) % 4) * 0.12; b.ball(0.62 * k, Math.cos(a) * 2.6, 0.12, Math.sin(a) * 3.5, i % 3 ? DUST : 0x7c6448, 1.25, 0.75, 1.25); } return b; },
};
