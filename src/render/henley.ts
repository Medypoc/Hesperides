/** Птичник Хенли-Пост: курятники, загоны, постройки, которые можно сломать, и маленький город фракции на взятой базе. */
import { Builder } from './build';
import { C } from './palette';
import { FACTIONS, type FactionId, type VehicleKind } from '../sim/data';
import type { PropKind } from '../sim/terrain';

const X = Math.PI / 2, OAK = 0x7a5a3e, DARK = 0x4a3a30, TIN = 0x8f9490, RUST = 0x8a5a42, STRAW = 0xcaa84c, SOOT = 0x2c2a28;
const rnd = (i: number) => { const s = Math.sin(i * 91.7) * 43758.5; return s - Math.floor(s); };
const hen = (b: Builder, x: number, z: number, a: number, c: number) => { const s = Math.sin(a), k = Math.cos(a); b.ball(0.24, x, 0.36, z, c, 0.8, 0.85, 1.15).ball(0.12, x + s * 0.24, 0.62, z + k * 0.24, c).cone(0.05, 0.13, x + s * 0.38, 0.6, z + k * 0.38, 0xe0a02c, 4, X, a).box(0.03, 0.1, 0.12, x + s * 0.22, 0.76, z + k * 0.22, 0xc8302a, 0, a).cone(0.14, 0.3, x - s * 0.28, 0.5, z - k * 0.28, c, 4, -0.7, a); };

export const HENLEY: Partial<Record<PropKind, () => Builder>> = {
  // Длинный курятник на сваях: окна-щели, полки с гнёздами, трап и фонарь вентиляции на крыше.
  coop: () => {
    const b = new Builder().box(10, 0.3, 5.2, 0, 0.45, 0, DARK); for (const x of [-4.6, -1.5, 1.5, 4.6]) for (const z of [-2.3, 2.3]) b.box(0.3, 0.7, 0.3, x, 0.2, z, 0x5d4636);
    for (let i = 0; i < 20; i++) b.box(0.47, 2.5 - rnd(i) * 0.12, 0.12, -4.75 + i * 0.5, 1.8, 2.52, [0xa8483a, 0x9a4034, 0xb0564a, 0x8a5a42][Math.floor(rnd(i + 3) * 4)]!).box(0.47, 2.5, 0.12, -4.75 + i * 0.5, 1.8, -2.52, [0xa8483a, 0x9a4034, 0x8a5a42][i % 3]!);
    b.box(9.9, 2.4, 4.9, 0, 1.75, 0, 0x7c342a).box(0.14, 3.4, 5.1, 5, 2.1, 0, 0x9a4034).box(0.14, 3.4, 5.1, -5, 2.1, 0, 0x9a4034);
    for (let i = 0; i < 4; i++) { const x = -3.6 + i * 2.4; b.box(1.5, 0.62, 0.16, x, 2.3, 2.56, 0x1d1a18).box(1.7, 0.1, 0.22, x, 2.66, 2.6, C.bone).box(1.7, 0.1, 0.22, x, 1.95, 2.6, C.bone); for (let k = 0; k < 4; k++) b.box(0.05, 0.62, 0.05, x - 0.56 + k * 0.38, 2.3, 2.66, 0xb9b4a4); }
    for (const s of [-1, 1]) { b.box(10.9, 0.14, 3.4, 0, 3.7, s * 1.45, i2(s), s * 0.42); for (let i = 0; i < 6; i++) b.box(0.08, 0.1, 3.4, -4.6 + i * 1.84, 3.8, s * 1.45, 0x6d726e, s * 0.42); }
    b.box(10.9, 0.18, 0.4, 0, 4.42, 0, 0x5d6662).box(2.2, 0.7, 0.9, -2, 4.7, 0, 0x7c342a).box(2.6, 0.12, 1.4, -2, 5.12, 0, TIN).cyl(0.22, 0.22, 1, 2.8, 4.8, 0, RUST, 7).cone(0.42, 0.3, 2.8, 5.45, 0, RUST, 7);
    // Трап с перекладинами и петух на коньке.
    b.box(0.9, 0.1, 2.2, 0.1, 0.45, 3.5, OAK, 0.32); for (let i = 0; i < 5; i++) b.box(0.9, 0.08, 0.08, 0.1, 0.2 + i * 0.13, 4.25 - i * 0.38, C.wood); b.box(1, 1.1, 0.2, 0.1, 1.45, 2.58, 0x1d1a18);
    return b.cyl(0.04, 0.04, 1, 4.6, 5, 0, SOOT, 4).box(0.05, 0.4, 0.7, 4.6, 5.5, 0, SOOT).box(0.05, 0.4, 0.2, 4.6, 5.75, 0.36, 0xb3402a);
  },
  pen: () => { const b = new Builder(); for (let i = 0; i < 3; i++) b.cyl(0.08, 0.1, 1.5, -2 + i * 2, 0.7, 0, OAK, 5); for (let k = 0; k < 5; k++) b.box(4, 0.03, 0.03, 0, 0.25 + k * 0.25, 0, 0xb9b4a4); for (let k = 0; k < 11; k++) b.box(0.03, 1.1, 0.03, -1.9 + k * 0.38, 0.75, 0, 0xb9b4a4); return b.box(4.1, 0.1, 0.1, 0, 1.35, 0, C.wood); },
  hens: () => { const b = new Builder(); for (let i = 0; i < 7; i++) hen(b, (rnd(i) - 0.5) * 5, (rnd(i + 11) - 0.5) * 3.4, rnd(i + 20) * 6.3, [0xe6dfcc, 0x9a5a34, 0xe6dfcc, 0x4a3a30][i % 4]!); for (let i = 0; i < 5; i++) b.box(0.5, 0.03, 0.08, (rnd(i + 40) - 0.5) * 5, 0.05, (rnd(i + 50) - 0.5) * 3, STRAW, 0, rnd(i) * 6); return b; },
};
function i2(s: number) { return s > 0 ? 0x8f9490 : 0x7f8480; }

/** Постройки базы. Начало координат в середине постройки, земля ниже на половину высоты и ещё 0.7. */
export const WORKS: Partial<Record<VehicleKind, () => Builder>> = {
  siren: () => {
    const g = -3.5, b = new Builder(); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) b.cyl(0.1, 0.14, 5.6, x * 0.72, g + 2.7, z * 0.72, 0x5d4636, 4, -z * 0.07, 0, x * 0.07);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(1.7, 0.09, 0.09, 0, g + 1.2 + i * 1.5, s * 0.78, OAK, 0, 0, i % 2 ? 0.6 : -0.6);
    b.box(2.1, 0.14, 2.1, 0, g + 5.4, 0, C.wood).cyl(0.42, 0.42, 1, 0, g + 6, 0, 0xb3402a, 10, X); for (const s of [-1, 1]) b.cyl(0.85, 0.36, 0.75, 0, g + 6, s * 0.8, 0xc8402c, 12, s * X).cyl(0.6, 0.6, 0.05, 0, g + 6, s * 1.16, SOOT, 12, X);
    return b.box(0.12, 0.6, 0.12, 0.62, g + 5.9, 0, C.iron).cyl(0.05, 0.05, 0.5, 0.8, g + 5.7, 0, C.brass, 5, 0, 0, X).cone(1.5, 0.6, 0, g + 7.1, 0, RUST, 4).box(0.06, 0.8, 0.06, 0.9, g + 6.6, 0.9, C.wood).box(0.06, 0.8, 0.06, -0.9, g + 6.6, -0.9, C.wood).box(0.8, 0.5, 0.05, 0, g + 4.7, 1.02, 0xf3cf4a);
  },
  weakwall: () => { const g = -2.1, b = new Builder(); for (let i = 0; i < 9; i++) { if (i === 3 || i === 6) continue; b.box(0.72, 1.7 + rnd(i) * 1.2, 0.12, (i - 4) * 0.8, g + 1.1 + rnd(i + 5) * 0.2, (rnd(i + 9) - 0.5) * 0.3, [0x9a8a5e, 0x8b7f62, 0x6f7a4c, 0xa39468][i % 4]!, (rnd(i + 2) - 0.5) * 0.3, 0, (rnd(i + 30) - 0.5) * 0.4); } return b.box(7, 0.14, 0.1, 0, g + 1.2, -0.16, 0x8b7f62, 0, 0, 0.06).box(3.4, 0.14, 0.1, -1.6, g + 2, -0.16, 0x8b7f62, 0, 0, -0.1).box(0.16, 3, 0.16, 2.2, g + 1.2, -0.9, C.wood, -0.6).box(0.16, 3, 0.16, -2.2, g + 1.2, -0.9, C.wood, -0.6); },
};

/** Железный навес вожака: листы на столбах, борта из мешков и плит. Въезд спереди открыт. */
export function awning(): Builder {
  const b = new Builder(); for (const s of [-1, 1]) for (const z of [-5.2, 0, 5.2]) b.box(0.34, 5.4, 0.34, s * 3.9, 2.5, z, i2(s)).box(0.7, 0.3, 0.7, s * 3.9, 0.15, z, 0x3a3734);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(4.5, 0.12, 1.98, s * 2.1, 5.55 + rnd(i) * 0.05, -5 + i * 2, [TIN, RUST, 0x7d827c][(i + (s > 0 ? 1 : 0)) % 3]!, 0, 0, s * -0.2);
  b.box(0.5, 0.2, 12.4, 0, 6.02, 0, 0x5d6662); for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) b.box(0.14, 2.3 + rnd(i + (s > 0 ? 9 : 2)) * 0.5, 2, s * 4.05, 1.5, -4.2 + i * 2.1, [RUST, TIN, 0x6d4a3a][i % 3]!, 0, 0, s * 0.03); for (let i = 0; i < 9; i++) b.ball(0.62, s * 4.6, 0.3 + (i % 2) * 0.42, -4.8 + i * 1.2, STRAW, 0.8, 0.6, 1.2); }
  return b.box(7.8, 2.6, 0.14, 0, 1.6, -5.4, RUST).box(7.8, 1.1, 0.06, 0, 4.7, 5.5, 0x8a3a2c, 0.12).weather(0, 5.6, 0.8);
}
/** Щит на пустой базе: здесь решают, кому она достанется. */
export function claim(): Builder { return new Builder().cyl(0.12, 0.14, 7, 0, 3.4, 0, C.wood, 6).box(2.6, 1.5, 0.12, 0, 1.8, 0.2, C.bone).box(2.8, 0.14, 0.16, 0, 2.6, 0.2, OAK).box(2.8, 0.14, 0.16, 0, 1, 0.2, OAK).box(0.06, 1.3, 2.2, 0, 6, 1.1, 0xe6dfcc).box(1.8, 0.1, 0.04, 0, 2.1, 0.28, SOOT).box(1.4, 0.1, 0.04, -0.2, 1.8, 0.28, SOOT).box(1.6, 0.1, 0.04, -0.1, 1.5, 0.28, SOOT); }

const man = (b: Builder, x: number, z: number, a: number, coat: number, hat: number, gun = false) => { const s = Math.sin(a), k = Math.cos(a); b.box(0.42, 0.8, 0.3, x, 0.4, z, 0x3a332c, 0, a).box(0.56, 0.72, 0.36, x, 1.12, z, coat, 0, a).ball(0.2, x, 1.68, z, 0xc98f6a).cyl(0.24, 0.24, 0.12, x, 1.84, z, hat, 8).cyl(0.36, 0.36, 0.04, x, 1.79, z, hat, 8); if (gun) b.box(0.07, 1.5, 0.07, x + k * 0.36 + s * 0.14, 1.2, z - s * 0.36 + k * 0.14, SOOT, 0.1, a); };
const FLAG: Record<FactionId, [coat: number, hat: number, wall: number, roof: number]> = { company: [0x2f5a6a, 0x1c2a30, 0x5f8f96, 0x24505a], british: [0x9c3f30, 0xd8c9a0, 0xb8a888, 0x6b3a34], prospectors: [0x8a6a2c, 0x6a5238, 0xc9a45c, 0x6a4a36], bandits: [0x3a2420, 0x1c1a18, 0x6a4a36, 0x7c2f22] };
/** Маленький город фракции. Стоит в передней половине двора, вперёд это к воротам, до них 17 метров. */
export function outpost(f: FactionId): Builder {
  const color = parseInt(FACTIONS[f].color.slice(1), 16), [coat, hat, wall, roof] = FLAG[f], b = new Builder(), bar = (x: number, z: number, s: number) => b.cyl(0.4, 0.4, 1, x, 0.5, z, s % 2 ? 0x5b8a94 : 0xb3402a, 9).cyl(0.43, 0.43, 0.08, x, 0.7, z, C.iron, 9);
  // Мачта с флагом посреди двора видна из-за забора.
  b.cyl(1.5, 1.7, 0.4, 0, 0.2, 0, 0xa39c8c, 10).cyl(0.13, 0.2, 13, 0, 6.6, 0, C.bone, 7).ball(0.28, 0, 13.2, 0, C.brass).sail(0.08, 2.4, 4.2, 0, 11.6, 2.2, color, 0).sail(0.12, 0.4, 4.2, 0, 11.6, 2.2, C.bone, 0);
  // Контора коменданта слева, лавка с навесом справа.
  b.box(6, 3.2, 4.8, -19, 1.6, 2, wall).box(0.12, 2.2, 1.2, -15.95, 1.1, 2.6, DARK).box(0.12, 0.9, 1.1, -15.95, 1.9, 0.6, 0xffe0a0).box(0.2, 0.7, 4, -15.9, 3.5, 2, color); for (const s of [-1, 1]) b.box(6.8, 0.18, 3.2, -19, 3.9, 2 + s * 1.3, roof, s * 0.42); b.cyl(0.24, 0.3, 1.6, -20.6, 4.8, 1.4, 0x7a4a3a, 6);
  b.box(6.4, 3, 4.8, 19, 1.5, 3, wall).box(6.8, 0.2, 5.4, 19, 3.1, 3, roof, 0, 0, 0.05).box(0.14, 1.3, 3.2, 15.75, 1.7, 3, DARK).box(1, 0.9, 3.6, 15.2, 0.45, 3, OAK); for (let i = 0; i < 6; i++) b.box(2, 0.1, 0.62, 14.9, 2.9, 1.45 + i * 0.62, i % 2 ? C.bone : color, 0, 0, 0.24); for (let i = 0; i < 4; i++) b.box(0.6, 0.5, 0.55, 15.2, 1.15, 1.8 + i * 0.85, [0xc9a15c, 0x5b8a94, 0xb0603c, 0x6d6a4c][i]!);
  // Колонка с топливом, бочки, фонари и арка с полосами цвета хозяина на месте ворот.
  b.cyl(0.42, 0.5, 2.1, 9.5, 1.05, -2.5, color, 10).ball(0.42, 9.5, 2.4, -2.5, 0xffe9a8, 1, 1, 1, 1).box(0.1, 0.9, 0.1, 9, 1.2, -2.5, SOOT); bar(11, -2.6, 0); bar(11.9, -2.2, 1); bar(11.4, -3.4, 1);
  for (const [x, z] of [[-7.5, 10], [9, 7], [-7, -4]] as const) b.cyl(0.08, 0.11, 4, x, 2, z, SOOT, 6).ball(0.26, x, 4.1, z, 0xffe9a8, 1, 1, 1, 1).cone(0.4, 0.3, x, 4.45, z, SOOT, 6);
  for (const s of [-1, 1]) { b.box(1.1, 5.4, 1.1, s * 5.2, 2.7, 17, wall).box(1.3, 0.3, 1.3, s * 5.2, 5.5, 17, roof).box(0.1, 3, 1, s * 4.6, 3.4, 17, color).box(1.6, 2.3, 1.6, s * 9.4, 1.15, 19.5, wall).box(2, 0.2, 2, s * 9.4, 2.4, 19.5, roof); man(b, s * 7.2, 19.2, 0, coat, hat, true); }
  b.box(11.4, 1.1, 0.4, 0, 6, 17, roof).box(8.6, 0.5, 0.44, 0, 6, 17, C.bone).box(3, 0.08, 0.5, 0, 6.05, 17, SOOT);
  man(b, -14.6, 3.8, 1.4, coat, hat); man(b, 13.8, 4.4, -1.6, 0x7a6a52, 0x4a3a30); man(b, 13.2, 1.8, -1.2, 0x5b6a4c, 0x6a5238); man(b, 8.4, -3.4, -0.6, 0x4d5a5c, hat); man(b, -7.6, 8.2, 2.2, coat, hat, true);
  if (f === 'company') for (let i = 0; i < 5; i++) b.box(1.5, 1.2, 1.5, -12 - (i % 3) * 1.6, 0.6 + Math.floor(i / 3) * 1.2, 7.6, i % 2 ? 0x5b8a94 : 0xc9a15c);
  if (f === 'british') { for (let i = 0; i < 9; i++) b.box(0.9, 0.34, 0.5, -13 + (i % 5) * 0.92, 0.2 + Math.floor(i / 5) * 0.34, 7.6, 0xb29a6c); b.cyl(0.16, 0.22, 2.4, -11.4, 1, 8.8, SOOT, 8, X * 0.86).cyl(0.7, 0.7, 0.16, -10.9, 0.7, 8.1, OAK, 10, 0, 0, X).cyl(0.7, 0.7, 0.16, -11.9, 0.7, 8.1, OAK, 10, 0, 0, X); }
  if (f === 'prospectors') { b.cyl(0.9, 0.9, 0.3, -12, 1, 7.8, 0x33302e, 12, X).box(2.6, 0.5, 1.4, -12, 0.4, 7.8, OAK).cyl(0.5, 0.5, 1.7, -10, 0.9, 7.8, C.copper, 10).box(1.2, 0.3, 0.7, -14.2, 0.8, 8, C.iron).box(0.4, 0.7, 0.4, -14.2, 0.35, 8, OAK); }
  if (f === 'bandits') { for (let i = 0; i < 4; i++) b.box(2, 0.14, 0.34, -12.2, 0.5 + i * 0.4, 7.4, OAK).cyl(0.08, 0.08, 1.8, -12.2, 0.72 + i * 0.4, 7.6, SOOT, 6, 0, 0, X); b.ball(0.6, -5.2, 5.95, 17.3, C.bone, 1, 0.95, 0.8).ball(0.6, 5.2, 5.95, 17.3, C.bone, 1, 0.95, 0.8); }
  return b;
}
