/** Облик машин. Каждое улучшение и каждый ящик груза видно на модели. */
import * as THREE from 'three';
import { Builder } from './build';
import { C } from './palette';
import { VEHICLES, type GunId, type VehicleKind } from '../sim/data';
import type { VehicleState } from '../sim/state';
import type { Faction, Vehicle } from '../sim/vehicle';

export interface Look { kind: VehicleKind; upgrades: VehicleState['upgrades']; kit: VehicleState['kit']; guns: GunId[]; cargo: string[]; faction: Faction }
const LIGHT = new Set<VehicleKind>(['light', 'jackal', 'miner', 'farmer', 'digger']);
const PAINT: Record<Faction, [number, number]> = { player: [0xc2922f, 0x86621f], bandits: [0x8f3c26, 0x5c291c], company: [0x376b80, 0x274a58], british: [0x8f8a5a, 0x5f5c3c], prospectors: [0x8c6a48, 0x5f8a7c], civil: [0xc9c2ae, 0x6f8a6a] };

/** Колёса сборные: спицы от телеги, стальной диск, заплатка на шине. */
function wheelGeo(r: number, w: number, kind: number) {
  const X = Math.PI / 2, b = new Builder().cyl(r, r, w, 0, 0, 0, C.tyre, 12, 0, 0, X); for (let i = 0; i < 8; i++) b.box(w * 1.06, r * 0.16, r * 0.16, 0, Math.cos(i * 0.785) * r * 0.97, Math.sin(i * 0.785) * r * 0.97, 0x2c2a27, -i * 0.785);
  if (kind === 1) { b.cyl(r * 0.72, r * 0.72, w + 0.04, 0, 0, 0, 0x8a5a42, 9, 0, 0, X).cyl(r * 0.3, r * 0.3, w + 0.12, 0, 0, 0, C.brass, 6, 0, 0, X); for (let i = 0; i < 5; i++) b.box(w + 0.09, 0.07, 0.07, 0, Math.cos(i * 1.257) * r * 0.5, Math.sin(i * 1.257) * r * 0.5, C.bone); }
  else { b.cyl(r * 0.74, r * 0.74, w + 0.03, 0, 0, 0, 0x3a3029, 9, 0, 0, X).cyl(r * 0.2, r * 0.2, w + 0.16, 0, 0, 0, C.brass, 6, 0, 0, X); for (let i = 0; i < 4; i++) b.box(w + 0.08, r * 1.42, 0.08, 0, 0, 0, kind ? 0x8f918a : 0x9b7a50, i * 0.785); }
  return b.weather(-r, r * 2, 0.7).geo();
}
function gunMesh(g: GunId) {
  const b = new Builder().cyl(0.4, 0.5, 0.26, 0, -0.18, 0, C.iron, 8);
  b.cyl(0.07, 0.07, 0.5, 0.25, -0.42, 0, C.iron, 5).cyl(0.07, 0.07, 0.5, -0.25, -0.42, 0, C.iron, 5);
  if (g === 'mg') b.cyl(0.17, 0.17, 0.16, 0.3, 0, 0, 0x6f7a5c, 8, 0, 0, Math.PI / 2).box(0.3, 0.22, 0.05, -0.5, 0.06, 0.46, 0x8a5a42, 0, 0, 0.2).box(0.34, 0.3, 0.7, 0, 0.05, 0.05, C.dark).cyl(0.08, 0.08, 1.2, -0.09, 0.08, 0.85, C.iron, 6, Math.PI / 2).cyl(0.08, 0.08, 1.2, 0.09, 0.08, 0.85, C.iron, 6, Math.PI / 2).box(0.8, 0.5, 0.06, 0, 0.1, 0.42, C.brass);
  else b.box(0.7, 0.55, 0.95, 0, 0.12, 0, C.iron).cyl(0.13, 0.17, 1.9, 0, 0.16, 1.2, C.dark, 8, Math.PI / 2).cyl(0.2, 0.2, 0.25, 0, 0.16, 2.1, C.brass, 8, Math.PI / 2).box(1.05, 0.75, 0.08, 0, 0.12, 0.5, C.copper);
  return b.weather(-0.5, 1.2, 0.5).mesh();
}

/** Кузов из рабочих деталей: котлы, заплаты, хлам. Ни одна сторона не повторяет другую. */
function body(l: Look): THREE.Mesh {
  const [w, h, d] = VEHICLES[l.kind].size as [number, number, number], b = new Builder(), hw = w / 2, hh = h / 2, hd = d / 2, light = LIGHT.has(l.kind);
  const [main, dark] = PAINT[l.faction], u = l.upgrades, Y = (y: number) => y - hh, X = Math.PI / 2, primer = 0x8a5a42, tin = 0x8f918a, canvas = 0x9b8a66;
  const salt = l.kind.length * 1.7 + l.faction.length, r = (i: number) => { const s = Math.sin(i * 91.7 + salt * 13.1) * 43758.5; return s - Math.floor(s); };
  const rivets = (x: number, y: number, z: number, n: number, step: number, side: boolean) => { for (let i = 0; i < n; i++) b.box(side ? 0.05 : 0.07, 0.07, side ? 0.07 : 0.05, x + (side ? 0 : (i - (n - 1) / 2) * step), y, z + (side ? (i - (n - 1) / 2) * step : 0), C.brass); };
  /** Заплата: лист другого цвета, прибитый чуть криво. */
  const patch = (x: number, y: number, z: number, a: number, c: number, side: boolean, i: number) => { const col = [primer, tin, dark, 0x6f7a5c][Math.floor(r(i) * 4)]!, t = (r(i + 5) - 0.5) * 0.35; if (side) { b.box(0.05, a, c, x, y, z, col, t); rivets(x + Math.sign(x) * 0.03, y + a * 0.36, z, 3, c * 0.36, true); } else { b.box(c, a, 0.05, x, y, z, col, 0, 0, t); rivets(x, y + a * 0.36, z + Math.sign(z) * 0.03, 3, c * 0.36, false); } };
  const bentPipe = (x: number, y: number, z: number, H: number, q: number, lean: number) => { b.cyl(q, q * 1.15, H, x, y + H / 2, z, C.iron, 7, 0, 0, lean).cyl(q * 1.5, q * 1.1, q * 1.6, x - Math.sin(lean) * H * 0.5, y + H + q * 0.4, z, primer, 7, 0, 0, lean).cyl(q * 1.25, q * 1.25, 0.06, x, y + H * 0.45, z, C.brass, 7, 0, 0, lean); };
  const lamp = (x: number, y: number, z: number, q: number, on: boolean) => { b.cyl(q, q * 0.7, q * 1.3, x, y, z, C.brass, 8, X).cyl(q * 0.82, q * 0.82, 0.05, x, y, z + q * 0.68, on ? 0xffe9a8 : 0x4a4a44, 8, X); };
  const lantern = (x: number, y: number, z: number) => { b.box(0.04, 0.2, 0.04, x, y + 0.2, z, C.dark).box(0.17, 0.22, 0.17, x, y, z, 0xff9a5a).box(0.21, 0.05, 0.21, x, y + 0.13, z, C.dark); };
  // Рама с рессорами, трансмиссия и выхлоп у самой дороги.
  b.box(0.18, 0.2, d * 1.02, hw * 0.5, Y(0.1), 0, C.dark).box(0.18, 0.2, d * 1.02, -hw * 0.5, Y(0.1), 0, C.dark).box(w * 0.7, 0.14, d * 0.8, 0, Y(0.2), 0, 0x3d322b).cyl(0.09, 0.09, d * 0.7, 0, Y(0.02), 0, C.iron, 6, X);
  for (const z of [0.62, -0.62]) for (const s of [-1, 1]) b.box(0.1, 0.06, 1.1, s * hw * 0.74, Y(0.12), z * hd, C.iron).box(0.1, 0.06, 0.7, s * hw * 0.74, Y(0.19), z * hd, primer);
  b.cyl(0.07, 0.09, d * 0.5, hw * 0.62, Y(0.24), -hd * 0.6, primer, 6, X).cyl(0.13, 0.09, 0.2, hw * 0.62, Y(0.26), -hd - 0.12, C.iron, 7, X);

  if (light) {
    const er = 0.34 + u.engine * 0.06, tall = l.kind === 'light' ? 0.12 : 0, cx = l.kind === 'light' ? 0.07 : l.kind === 'digger' ? -0.12 : 0;
    // Котёл вместо капота: обручи, вентиль, наклёпанная заплата, решётка-оскал.
    b.cyl(er, er * 0.94, d * 0.36, cx, Y(0.68), hd * 0.6, C.copper, 9, X, 0, 0).ball(er * 0.92, cx, Y(0.68), hd * 0.95, tin, 1, 1, 0.5);
    for (let i = 0; i < 3; i++) b.cyl(er + 0.04, er + 0.04, 0.07, cx, Y(0.68), hd * (0.3 + i * 0.29), i === 1 ? primer : C.brass, 9, X);
    b.box(w * 0.72, 0.34, d * 0.34, 0, Y(0.38), hd * 0.58, main).box(w * 0.5, 0.3, 0.07, 0, Y(0.36), hd * 0.97, C.dark); for (let i = -2; i <= 2; i++) b.box(0.05, 0.27 - Math.abs(i) * 0.04, 0.06, i * 0.15, Y(0.36), hd * 1.0, C.bone);
    b.cyl(0.13, 0.13, 0.05, cx + er * 0.7, Y(0.98), hd * 0.5, 0xb3402a, 7, 0, 0, -0.7).cyl(0.03, 0.03, 0.3, cx + er * 0.6, Y(0.9), hd * 0.5, C.iron, 5, 0, 0, -0.7).box(0.05, 0.05, 0.34, 0, Y(0.16), hd * 1.07, C.iron).box(0.05, 0.22, 0.05, 0, Y(0.08), hd * 1.14, C.iron);
    for (let i = 0; i <= u.engine; i++) bentPipe(-hw * 0.62 + i * 0.24, Y(0.74), hd * (0.34 + i * 0.12), 0.62 + r(i) * 0.25 + u.engine * 0.08, 0.075, 0.16 - i * 0.22);
    // Кабина собрана из дверей, доски и куска палатки.
    b.box(w * 0.86, 0.62, d * 0.26, cx, Y(0.56), 0.02, main).box(w * 0.9, 0.09, d * 0.28, cx, Y(0.88), 0.02, dark).box(w * 0.74, 0.4 + tall, 0.05, cx, Y(1.12), d * 0.125, C.glass, -0.2).box(0.05, 0.46 + tall, 0.07, cx + 0.12, Y(1.12), d * 0.13, primer, -0.2);
    for (const s of [-1, 1]) b.box(0.07, 0.62 + tall, 0.07, cx + s * hw * 0.74, Y(1.16), -d * 0.12, C.wood, 0, 0, s * 0.05).box(0.06, 0.58 + tall, 0.06, cx + s * hw * 0.76, Y(1.14), d * 0.1, dark);
    b.box(w * 0.88, 0.07, d * 0.32, cx, Y(1.45), -0.06, l.kind === 'farmer' ? canvas : dark, 0.03, 0, -0.03).box(w * 0.42, 0.05, d * 0.22, cx - 0.2, Y(1.5), -0.1, canvas, 0.03, 0.12, -0.05);
    b.box(w * 0.3, 0.42, 0.16, cx - 0.24, Y(1.0), -d * 0.09, 0x6a3a2c).box(w * 0.34, 0.12, 0.34, cx - 0.24, Y(0.86), -0.12, 0x7d4a36);
    // Кузов из разных досок, борта латаные.
    for (let i = 0; i < 5; i++) b.box(w * 0.18, 0.08, d * 0.4, (i - 2) * w * 0.19, Y(0.36 + r(i + 9) * 0.03), -hd * 0.62, [C.wood, 0x8b7355, 0x5f4632][Math.floor(r(i + 20) * 3)]!);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box(0.07, 0.15, d * (0.4 - i * 0.03 * (s + 1)), s * hw * 0.92, Y(0.5 + i * 0.2), -hd * 0.62, i ? [main, dark][(s + 1) / 2]! : C.wood, 0, 0, s * -0.08);
    b.box(w * 0.86, 0.3, 0.07, 0, Y(0.56), -hd * 0.98, dark, 0.12); patch(-0.3, Y(0.58), -hd * 1.02, 0.28, 0.46, false, 31); patch(hw * 0.89, Y(0.58), 0.05, 0.36, 0.42, true, 33); patch(-hw * 0.89, Y(0.5), -0.1, 0.3, 0.55, true, 37);
    // Крылья разного вида: одно железное, другое из бочки.
    for (const s of [-1, 1]) { b.box(0.32, 0.07, 0.8, s * hw * 1.0, Y(0.6), hd * 0.62, s > 0 ? main : primer, 0.06 * s).box(0.32, 0.07, 0.4, s * hw * 1.0, Y(0.46), hd * 0.62 - 0.52, s > 0 ? main : primer, -0.75); if (s > 0) b.box(0.32, 0.07, 0.95, s * hw * 1.0, Y(0.68), -hd * 0.62, dark, -0.05); }
    lamp(hw * 0.62, Y(0.8), hd * 0.98, 0.19, true); lamp(-hw * 0.64, Y(0.72), hd * 0.94, 0.12, l.kind !== 'light');
    // Граммофонная труба вместо гудка и печная труба с крышкой из кабины.
    if (l.faction !== 'bandits') b.cyl(0.04, 0.04, 0.4, hw * 0.82, Y(1.28), 0.42, C.iron, 5, 0.9).cyl(0.24, 0.05, 0.42, hw * 0.86, Y(1.5), 0.66, C.brass, 8, 1.15).cyl(0.2, 0.2, 0.03, hw * 0.86, Y(1.58), 0.85, C.dark, 8, 1.15);
    b.cyl(0.07, 0.08, 0.75, -hw * 0.62, Y(1.72), -0.42, tin, 6, 0, 0, 0.14).cone(0.17, 0.14, -hw * 0.68, Y(2.16), -0.42, primer, 6);
    // Хлам: запаска, скатка, канистра, фонарь, ведро.
    b.cyl(0.36, 0.36, 0.16, -hw * 1.02, Y(0.76), -hd * 0.2, C.tyre, 9, 0, 0, X).cyl(0.15, 0.15, 0.2, -hw * 1.02, Y(0.76), -hd * 0.2, primer, 6, 0, 0, X);
    b.cyl(0.13, 0.13, w * 0.6, 0.1, Y(0.86), -hd * 1.0, 0x6d6a4c, 7, 0, 0, X).cyl(0.14, 0.14, 0.06, 0.4, Y(0.86), -hd * 1.0, C.wood, 7, 0, 0, X).cyl(0.14, 0.14, 0.06, -0.2, Y(0.86), -hd * 1.0, C.wood, 7, 0, 0, X);
    b.box(0.14, 0.4, 0.32, hw * 1.0, Y(0.52), -0.42, 0x5c6b4a).cyl(0.04, 0.04, 0.1, hw * 1.0, Y(0.76), -0.34, C.brass, 5); lantern(-hw * 0.7, Y(0.46), -hd * 1.08); b.cyl(0.13, 0.09, 0.2, hw * 0.3, Y(0.24), -hd * 1.06, tin, 7);
  } else {
    const er = 0.52 + u.engine * 0.08, tilt = l.kind === 'bull' ? 0 : 0.05;
    b.cyl(er, er * 0.95, d * 0.31, 0, Y(1.05), hd * 0.68, C.copper, 11, X).ball(er * 0.9, 0, Y(1.05), hd * 0.97, tin, 1, 1, 0.45);
    for (let i = 0; i < 4; i++) b.cyl(er + 0.05, er + 0.05, 0.09, 0, Y(1.05), hd * (0.42 + i * 0.18), i % 2 ? primer : C.brass, 11, X);
    b.box(w * 0.8, 0.44, d * 0.34, 0, Y(0.44), hd * 0.68, main).box(w * 0.62, 0.36, 0.08, 0, Y(0.44), hd * 1.02, C.dark); for (let i = -3; i <= 3; i++) b.box(0.07, 0.34 - Math.abs(i) * 0.03, 0.08, i * 0.2, Y(0.44), hd * 1.05, i % 2 ? C.bone : tin);
    // Паровой купол, манометр, вентили и трубы вдоль котла.
    b.cyl(0.18, 0.22, 0.3, 0, Y(1.05) + er + 0.08, hd * 0.62, C.brass, 8).ball(0.18, 0, Y(1.05) + er + 0.26, hd * 0.62, C.brass, 1, 0.7, 1).cyl(0.05, 0.05, d * 0.3, er * 0.9, Y(1.4), hd * 0.66, C.iron, 5, X).cyl(0.05, 0.05, d * 0.26, -er * 0.95, Y(1.25), hd * 0.66, primer, 5, X).cyl(0.17, 0.17, 0.06, er * 0.9, Y(1.4), hd * 0.42, 0xb3402a, 7, X).cyl(0.14, 0.14, 0.05, -0.3, Y(1.05) + er * 0.96, hd * 0.44, C.bone, 8, 0.6);
    // Кабина покосилась, стекло наполовину заколочено.
    b.box(w * 0.9, 1.15, d * 0.21, 0, Y(1.0), hd * 0.16, main, 0, 0, tilt * 0.6).box(w * 0.5, 0.42, 0.06, -w * 0.17, Y(1.42), hd * 0.16 + d * 0.112, C.glass).box(w * 0.34, 0.12, 0.08, w * 0.24, Y(1.52), hd * 0.16 + d * 0.114, C.wood, 0, 0, 0.12).box(w * 0.36, 0.12, 0.08, w * 0.24, Y(1.35), hd * 0.16 + d * 0.114, 0x8b7355, 0, 0, -0.09);
    b.box(w * 1.02, 0.1, d * 0.27, 0, Y(1.68), hd * 0.14, dark, 0, 0, tilt).box(w * 0.5, 0.07, d * 0.2, 0.35, Y(1.76), hd * 0.12, primer, 0, 0.1, tilt); for (const s of [-1, 1]) b.box(0.05, 0.36, d * 0.12, s * hw * 0.93, Y(1.38), hd * 0.17, C.glass);
    for (let i = 0; i < 6; i++) b.box(w * 0.165, 0.11, d * 0.51, (i - 2.5) * w * 0.165, Y(0.56 + r(i + 9) * 0.04), -hd * 0.5, [C.wood, 0x8b7355, 0x5f4632][Math.floor(r(i + 20) * 3)]!);
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) b.box(0.08, 0.17, d * (0.5 - 0.03 * r(i + s + 40)), s * hw * 0.97, Y(0.72 + i * 0.21), -hd * 0.5, [C.wood, main, dark][(i + (s + 1)) % 3]!); for (let i = 0; i < 3; i++) b.box(0.12, 0.72, 0.1, s * hw * 1.0, Y(0.9), -hd * (0.08 + i * 0.42), C.iron); }
    b.box(w * 0.94, 0.55, 0.09, 0, Y(0.86), -hd * 0.99, dark, 0.06); patch(-0.5, Y(0.88), -hd * 1.03, 0.42, 0.7, false, 31); patch(0.62, Y(0.78), -hd * 1.03, 0.3, 0.5, false, 35); patch(hw * 0.94, Y(0.9), hd * 0.16, 0.5, 0.6, true, 33); patch(-hw * 0.94, Y(0.8), hd * 0.14, 0.42, 0.8, true, 37);
    for (let i = 0; i <= u.engine; i++) { bentPipe(-hw * 0.84, Y(0.95), hd * 0.42 + i * 0.34, 1.35 + r(i) * 0.4 + u.engine * 0.12, 0.12, 0.09 - i * 0.12); if (i) bentPipe(hw * 0.84, Y(0.95), hd * 0.36 + i * 0.34, 1.05 + r(i + 3) * 0.4, 0.1, -0.08); }
    for (const s of [-1, 1]) b.box(0.42, 0.09, 1.35, s * hw, Y(0.8), hd * 0.66, s > 0 ? dark : primer, 0.05 * s).box(0.42, 0.09, 0.6, s * hw, Y(0.6), hd * 0.66 - 0.88, s > 0 ? dark : primer, -0.8).box(0.42, 0.09, 1.3, s * hw, Y(0.82), -hd * 0.66, s > 0 ? primer : dark);
    // Иллюминатор с корабля, рупор и угольный ящик за кабиной.
    for (const s of [-1, 1]) b.cyl(0.25, 0.25, 0.07, s * hw * 0.95, Y(0.82), hd * 0.2, C.brass, 10, 0, 0, X).cyl(0.18, 0.18, 0.1, s * hw * 0.95, Y(0.82), hd * 0.2, C.glass, 10, 0, 0, X);
    b.cyl(0.34, 0.07, 0.6, hw * 0.62, Y(1.98), hd * 0.28, C.brass, 9, 1.3).cyl(0.28, 0.28, 0.03, hw * 0.62, Y(2.06), hd * 0.28 + 0.29, C.dark, 9, 1.3);
    b.box(w * 0.4, 0.4, 0.5, -hw * 0.5, Y(0.92), -hd * 0.06, C.iron, 0, 0.06); for (let i = 0; i < 5; i++) b.ball(0.15 + r(i + 70) * 0.07, -hw * 0.5 + (i - 2) * 0.2, Y(1.15), -hd * 0.06 + (r(i + 80) - 0.5) * 0.25, 0x211f1e);
    lamp(hw * 0.68, Y(0.95), hd * 1.0, 0.25, true); lamp(-hw * 0.7, Y(0.82), hd * 1.0, 0.17, true); lamp(0.1, Y(1.86), hd * 0.3, 0.14, l.faction !== 'player');
    b.box(w * 0.96, 0.2, 0.18, 0, Y(0.18), hd * 1.04, C.iron, 0, 0, 0.03).cyl(0.42, 0.42, 0.2, hw * 0.45, Y(0.42), -hd * 1.06, C.tyre, 9, X).cyl(0.17, 0.17, 0.24, hw * 0.45, Y(0.42), -hd * 1.06, primer, 6, X);
    b.cyl(0.22, 0.22, 0.7, -hw * 1.06, Y(0.5), -hd * 0.12, 0x5c6b4a, 8, X).box(0.3, 0.34, 0.7, hw * 1.04, Y(0.42), -hd * 0.1, C.wood).box(0.32, 0.05, 0.72, hw * 1.04, Y(0.58), -hd * 0.1, C.brass); lantern(-hw * 0.8, Y(0.5), -hd * 1.08); b.cyl(0.16, 0.16, w * 0.5, -0.2, Y(1.24), -hd * 0.99, 0x6d6a4c, 7, 0, 0, X);
  }
  // Второе орудие стоит на площадке: навес над кузовом на железных стойках, под ним возят груз.
  if (VEHICLES[l.kind].guns > 1) {
    const zc = -hd * 0.55, len = d * 0.42, top = Y(1.98), px = w * 0.44;
    for (const s of [-1, 1]) { for (const k of [-0.5, 0, 0.5]) b.box(0.1, top - Y(0.6), 0.1, s * px, (top + Y(0.6)) / 2, zc + k * (len - 0.12), C.iron); b.box(0.07, 0.07, len, s * px, Y(1.5), zc, primer).box(0.07, 1.1, 0.07, s * px, Y(1.42), zc + len * 0.25, C.iron, s * 0.9); }
    for (let i = 0; i < 6; i++) b.box(w * 0.165, 0.09, len + 0.2 + (r(i + 90) - 0.5) * 0.16, (i - 2.5) * w * 0.168, top, zc, i % 3 === 1 ? main : [C.wood, 0x8b7355][i % 2]!);
    b.box(1.35, 0.1, 1.35, 0, top + 0.08, -hd * 0.62, C.iron); for (const x of [-1, 1]) for (const z of [-1, 1]) b.cyl(0.05, 0.05, 0.06, x * 0.58, top + 0.15, -hd * 0.62 + z * 0.58, C.brass, 6);
    for (const s of [-1, 1]) { b.box(0.05, 0.05, len, s * px, top + 0.34, zc, C.brass); for (const k of [-0.48, 0, 0.48]) b.box(0.05, 0.34, 0.05, s * px, top + 0.17, zc + k * len, C.brass); }
    b.cyl(0.13, 0.13, 0.9, px * 0.72, top + 0.18, zc + len * 0.42, canvas, 7, 0, 0, X);
  }
  const plate = (n: number) => 0.09 + n * 0.07;
  if (u.front) { b.box(w * 1.04, 0.62, plate(u.front), 0, Y(0.45), hd + 0.2, C.iron, 0.28); rivets(0, Y(0.66), hd + 0.24 + plate(u.front) / 2, 6, w * 0.17, false); if (u.front > 1) for (const x of [-0.6, 0, 0.6]) b.cone(0.14, 0.5, x * hw, Y(0.4), hd + 0.5, C.brass, 5, X); }
  if (u.side) for (const s of [-1, 1]) { b.box(plate(u.side), 0.55 + u.side * 0.14, d * 0.36, s * (hw + 0.16), Y(0.75), 0.1, s > 0 ? C.iron : tin, 0, 0, s * 0.1); rivets(s * (hw + 0.2 + plate(u.side) / 2), Y(0.95), 0.1, 5, d * 0.075, true); }
  if (u.rear) { b.box(w * 0.98, 0.5 + u.rear * 0.14, plate(u.rear), 0, Y(0.65), -hd - 0.24, C.iron, -0.14); rivets(0, Y(0.8), -hd - 0.27 - plate(u.rear) / 2, 6, w * 0.16, false); }
  if (l.kit === 'tank') b.cyl(0.24, 0.24, w * 0.9, 0, Y(1.05), -hd * 0.28, C.copper, 8, 0, 0, X).cyl(0.27, 0.27, 0.07, w * 0.25, Y(1.05), -hd * 0.28, C.brass, 8, 0, 0, X).cyl(0.27, 0.27, 0.07, -w * 0.25, Y(1.05), -hd * 0.28, C.brass, 8, 0, 0, X);
  if (l.kit === 'rack') { b.box(w * 0.8, 0.07, d * 0.24, 0, hh + 0.25, light ? -0.1 : hd * 0.16, C.brass); for (const s of [-1, 1]) b.box(0.05, 0.2, d * 0.24, s * w * 0.4, hh + 0.34, light ? -0.1 : hd * 0.16, C.brass); }
  // Приметы соперников: силуэт читается раньше, чем подпись.
  if (l.kind === 'jackal') { for (const s of [-1, 1]) b.cone(0.12, 0.9, s * hw * 0.7, Y(0.5), hd + 0.35, C.bone, 5, X, 0, s * 0.2).cone(0.1, 0.6, s * (hw + 0.2), Y(0.6), 0, C.bone, 5, 0, 0, -s * X); b.ball(0.24, 0, Y(1.08), hd * 0.98, C.bone, 1, 0.9, 1.2).box(0.1, 0.08, 0.05, 0.1, Y(1.1), hd * 1.12, C.dark).box(0.1, 0.08, 0.05, -0.1, Y(1.1), hd * 1.12, C.dark); }
  if (l.kind === 'bull') { b.box(w * 1.25, 1.1, 0.35, 0, Y(0.75), hd + 0.3, C.iron, 0.15); rivets(0, Y(1.1), hd + 0.52, 7, w * 0.17, false); for (const s of [-1, 1]) b.cone(0.22, 1.3, s * hw * 1.05, Y(1.45), hd + 0.75, C.bone, 6, X - 0.3, 0, s * 0.15); b.ball(0.45, 0, Y(1.0), -hd - 0.1, C.apple, 1, 1, 0.6); }
  if (l.kind === 'miner') for (let i = 0; i < 3; i++) b.cyl(0.3, 0.3, 0.2, (i - 1) * 0.6, Y(1.0), -hd * 0.75, C.dark, 8).cyl(0.1, 0.1, 0.12, (i - 1) * 0.6, Y(1.15), -hd * 0.75, C.rust, 6);
  if (l.faction === 'british') b.box(0.06, 0.6, 1, hw * 0.7, hh + 1.2, -hd * 0.8, 0xb3402a).cyl(0.04, 0.04, 1.8, hw * 0.7, hh + 0.6, -hd * 0.6, C.wood, 4).box(w * 0.3, 0.05, 0.9, 0, Y(1.8), hd * 0.16, 0xb3402a);
  if (l.kind === 'digger') b.cone(0.42, 0.9, 0, Y(0.5), hd + 0.4, tin, 7, X).cyl(0.45, 0.45, 0.1, 0, Y(0.5), hd + 0.02, C.brass, 7, X).box(0.08, 0.08, 1.7, 0.5, Y(1.2), -hd * 0.45, C.wood, 0.3).box(0.5, 0.07, 0.07, 0.5, Y(1.44), -hd * 0.86, C.iron, 0, 0.4);
  if (l.kind === 'farmer') b.cyl(0.35, 0.35, w * 0.7, 0, Y(0.8), -hd * 0.65, 0xcaa84c, 8, 0, 0, X).cyl(0.02, 0.02, 1.1, 0.5, Y(1.3), -hd * 0.5, C.wood, 4, 0.2);
  const size = light ? 0.42 : 0.62;
  l.cargo.slice(0, light ? 9 : 18).forEach((c, i) => {
    const row = Math.floor(i / 3) % 3, layer = Math.floor(i / 9);
    b.box(size, size * 0.8, size, ((i % 3) - 1) * size * 1.12, Y((light ? 0.62 : 0.92) + layer * size * 0.84), -hd * (light ? 0.4 : 0.22) - row * size * 1.1, new THREE.Color(c).getHex(), 0, (r(i + 60) - 0.5) * 0.25);
  });
  return b.weather(-hh, h, l.faction === 'company' || l.faction === 'british' ? 0.55 : 1).mesh();
}

export class VehicleView {
  root = new THREE.Group(); wheels: THREE.Mesh[] = []; guns: THREE.Mesh[] = []; spin = 0; flag: THREE.Mesh | null = null; key = ''; age = 0;
  private bodyMesh: THREE.Mesh;
  constructor(public v: Vehicle | null, public look: Look) {
    this.bodyMesh = body(look); this.root.add(this.bodyMesh);
    const s = VEHICLES[look.kind], light = LIGHT.has(look.kind), geos = [0, 1, 2].map((k) => wheelGeo(s.wheelRadius, light ? 0.26 : 0.4, k));
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geos[[0, 1, 2, 0][(i + look.kind.length) % 4]!]!, this.bodyMesh.material); m.scale.setScalar(this.fit(i)); m.castShadow = true; m.position.set((i % 2 ? -1 : 1) * s.track, -s.size[1]! / 2 - 0.1, (i < 2 ? 1 : -1) * s.wheelbase); m.rotation.order = 'YXZ'; this.root.add(m); this.wheels.push(m); }
    look.guns.forEach((k, i) => { const m = gunMesh(k); const at = v?.gunMount(i) ?? { x: 0, y: s.size[1]! / 2 + 0.55, z: i ? -s.size[2]! * 0.31 : s.guns > 1 ? 0.35 : -0.25 }; m.position.set(at.x, at.y, at.z); if (light && k === 'cannon') { m.scale.setScalar(0.58); m.position.y -= 0.2; } this.root.add(m); this.guns.push(m); });
  }
  /** Задние колёса лёгких машин крупнее передних: отсюда посадка кузнечика. */
  private fit(i: number) { return !LIGHT.has(this.look.kind) ? 1 : i < 2 ? 0.92 : 1.16; }
  sync(a: number, dt: number) {
    const v = this.v!; this.age += dt;
    this.root.position.set(v.prevPos.x + (v.pos.x - v.prevPos.x) * a, v.prevPos.y + (v.pos.y - v.prevPos.y) * a, v.prevPos.z + (v.pos.z - v.prevPos.z) * a);
    qa.set(v.prevRot.x, v.prevRot.y, v.prevRot.z, v.prevRot.w); qb.set(v.rot.x, v.rot.y, v.rot.z, v.rot.w); this.root.quaternion.slerpQuaternions(qa, qb, a);
    this.spin += (v.speed / v.spec.wheelRadius) * dt;
    const broken = v.state.parts;
    for (let i = 0; i < 4; i++) {
      const w = v.wheel(i), m = this.wheels[i]!, worn = (i % 2 ? broken.wheelR : broken.wheelL) < 0.4;
      m.position.set(w.x, w.y + (this.fit(i) - 1) * v.spec.wheelRadius, w.z); m.rotation.set(this.spin, i < 2 ? v.steer : 0, worn ? (i % 2 ? -0.22 : 0.22) : 0);
    }
    for (const g of this.guns) { g.rotation.y = v.turret; g.rotation.x = broken.gun <= 0.12 ? 0.35 : 0; }
    this.bodyMesh.position.y = Math.sin(this.age * 41) * 0.012;
    if (v.surrendered && !this.flag) { this.flag = new Builder().cyl(0.04, 0.04, 2.2, 0, 1.6, 0, C.wood, 5).box(0.05, 0.7, 1, 0, 2.3, 0.5, 0xffffff).mesh(); this.root.add(this.flag); }
    if (this.flag) this.flag.visible = v.surrendered;
  }
  dispose() { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
