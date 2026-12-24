/** Облик машин. Каждое улучшение и каждый ящик груза видно на модели. */
import * as THREE from 'three';
import { Builder } from './build';
import { C } from './palette';
import { rig } from './rigs';
import { PAINTS, VEHICLES, baseOf, famOf, type GunId, type OwnKind, type VehicleKind, type WheelId } from '../sim/data';
import type { VehicleState } from '../sim/state';
import { mountAt, type Faction, type Vehicle } from '../sim/vehicle';

export interface Look { kind: VehicleKind; wheels: VehicleState['wheels']; engine: VehicleState['engine']; ram: VehicleState['ram']; gadget: VehicleState['gadget']; paint?: VehicleState['paint']; emblem?: VehicleState['emblem']; trophy?: VehicleState['trophy']; frame?: OwnKind; cab: VehicleState['cab']; bed: VehicleState['bed']; upgrades: VehicleState['upgrades']; kit: VehicleState['kit']; guns: (GunId | null)[]; cargo: string[]; faction: Faction }
/** Рама: своя у машин игрока и у сборных бандитов, иначе машина цельная. */
export const frameOf = (l: { kind: VehicleKind; frame?: OwnKind }): VehicleKind => l.frame ?? baseOf(l.kind);
/** Размеры машины, которую рисуем: у тяжёлых машин фракций они свои. */
export const shapeOf = (l: { kind: VehicleKind; frame?: OwnKind }) => VEHICLES[VEHICLES[l.kind].maker ? l.kind : frameOf(l)];
export const lookOf = (v: VehicleState, faction: Faction, cargo: string[] = []): Look => ({ kind: v.kind, frame: v.frame, wheels: v.wheels, engine: v.engine, ram: v.ram, gadget: v.gadget, paint: v.paint, emblem: v.emblem, trophy: v.trophy, cab: v.cab, bed: v.bed, upgrades: { ...v.upgrades }, kit: v.kit, guns: [...v.guns], cargo, faction });
const paintOf = (l: Look): [number, number] => { const p = l.paint && PAINTS[l.paint]; return p ? [parseInt(p.main.slice(1), 16), parseInt(p.dark.slice(1), 16)] : PAINT[l.faction]; };
const LIGHT = new Set<VehicleKind>(['light', 'buggy', 'jackal', 'miner', 'farmer', 'digger']);
const PAINT: Record<Faction, [number, number]> = { player: [0xcf9a35, 0x3d4a48], bandits: [0x8f3c26, 0x5c291c], company: [0x376b80, 0x274a58], british: [0x8f8a5a, 0x5f5c3c], prospectors: [0x8c6a48, 0x5f8a7c], civil: [0xc9c2ae, 0x6f8a6a] };

/** Колёса. Дорожные собраны из чего было: спицы от телеги, стальной диск, заплатка на шине. */
function wheelGeo(r: number, w: number, kind: number, type: WheelId = 'road') {
  const X = Math.PI / 2, rim = (n: number, k: number, f: (a: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * 6.2832 * k); };
  if (type === 'field') {
    const b = new Builder().cyl(r * 0.9, r * 0.9, w * 1.15, 0, 0, 0, C.tyre, 12, 0, 0, X); rim(11, 1, (a) => { for (const s of [-1, 1]) b.box(w * 0.66, r * 0.24, r * 0.2, s * w * 0.3, Math.cos(a + s * 0.14) * r * 0.93, Math.sin(a + s * 0.14) * r * 0.93, 0x211f1d, -a, 0, 0); });
    b.cyl(r * 0.5, r * 0.5, w * 1.2, 0, 0, 0, 0xb5742c, 8, 0, 0, X).cyl(r * 0.18, r * 0.18, w * 1.4, 0, 0, 0, C.iron, 6, 0, 0, X); return b.weather(-r, r * 2, 0.8).geo();
  }
  if (type === 'armor') {
    const b = new Builder().cyl(r, r, w, 0, 0, 0, C.tyre, 14, 0, 0, X).cyl(r * 0.84, r * 0.78, w + 0.1, 0, 0, 0, 0x6d7678, 10, 0, 0, X).cyl(r * 0.32, r * 0.24, w + 0.22, 0, 0, 0, 0x565f61, 8, 0, 0, X); rim(8, 1, (a) => b.box(w + 0.14, 0.07, 0.07, 0, Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, C.brass)); return b.weather(-r, r * 2, 0.5).geo();
  }
  const b = new Builder().cyl(r, r, w, 0, 0, 0, C.tyre, 12, 0, 0, X); for (let i = 0; i < 8; i++) b.box(w * 1.06, r * 0.16, r * 0.16, 0, Math.cos(i * 0.785) * r * 0.97, Math.sin(i * 0.785) * r * 0.97, 0x2c2a27, -i * 0.785);
  if (kind === 1) { b.cyl(r * 0.72, r * 0.72, w + 0.04, 0, 0, 0, 0x8a5a42, 9, 0, 0, X).cyl(r * 0.3, r * 0.3, w + 0.12, 0, 0, 0, C.brass, 6, 0, 0, X); for (let i = 0; i < 5; i++) b.box(w + 0.09, 0.07, 0.07, 0, Math.cos(i * 1.257) * r * 0.5, Math.sin(i * 1.257) * r * 0.5, C.bone); }
  else { b.cyl(r * 0.74, r * 0.74, w + 0.03, 0, 0, 0, 0x3a3029, 9, 0, 0, X).cyl(r * 0.2, r * 0.2, w + 0.16, 0, 0, 0, C.brass, 6, 0, 0, X); for (let i = 0; i < 4; i++) b.box(w + 0.08, r * 1.42, 0.08, 0, 0, 0, kind ? 0x8f918a : 0x9b7a50, i * 0.785); }
  return b.weather(-r, r * 2, 0.7).geo();
}
/** Гусеница вместо заднего колеса: рама стоит, а траки и катки бегут. Кадров столько, сколько нужно на два трака, дальше рисунок повторяется. */
const FRAMES = 8, PADS = 26;
/** Длина ленты в радиусах колеса: две прямые и две полуокружности. */
const LOOP = 6 + Math.PI * 2 * 0.64;
function trackGeo(r: number, w: number) { return new Builder().box(w * 0.68, r * 0.46, r * 2.7, 0, -r * 0.36, 0, 0x4d565a).box(w * 0.72, r * 0.1, r * 1.5, 0, -r * 0.2, 0, C.brass).weather(-r, r * 2, 0.8).geo(); }
/** Точка ленты на расстоянии s от переднего нижнего края, если идти назад по земле. a это поворот трака. */
function belt(s: number, r: number): { y: number; z: number; a: number } {
  const L = 1.5, q = 0.64, half = Math.PI * q; s = ((s % LOOP) + LOOP) % LOOP;
  if (s < 2 * L) return { y: -0.99 * r, z: (L - s) * r, a: 0 }; s -= 2 * L;
  if (s < half) { const f = s / q; return { y: (-0.35 - Math.cos(f) * q) * r, z: (-L - Math.sin(f) * q) * r, a: f }; } s -= half;
  if (s < 2 * L) return { y: 0.29 * r, z: (s - L) * r, a: Math.PI }; s -= 2 * L;
  const f = s / q; return { y: (-0.35 + Math.cos(f) * q) * r, z: (L + Math.sin(f) * q) * r, a: Math.PI + f };
}
/** Кадры бегущей ленты. Траки через один светлее, иначе движения не видно. У одинаковых машин кадры общие. */
const reels = new Map<string, THREE.BufferGeometry[]>();
function treads(r: number, w: number): THREE.BufferGeometry[] {
  const key = `${r}:${w}`, old = reels.get(key); if (old) return old; const X = Math.PI / 2, W = w * 1.35, step = LOOP / PADS;
  const list = Array.from({ length: FRAMES }, (_, k) => {
    const b = new Builder(), run = (k / FRAMES) * step * 2;
    for (let i = 0; i < PADS; i++) { const p = belt(i * step + run, r); b.box(W, r * 0.11, r * step * 0.8, 0, p.y, p.z, i % 2 ? 0x24211f : 0x5d5850, p.a).box(W * 0.9, r * 0.07, r * step * 0.2, 0, p.y - Math.cos(p.a) * r * 0.07, p.z - Math.sin(p.a) * r * 0.07, i % 2 ? 0x3a3530 : 0x8a8172, p.a); }
    for (const [z, y, q] of [[-1.5, -0.35, 0.54], [1.5, -0.35, 0.54], [-0.54, -0.52, 0.38], [0.54, -0.52, 0.38]] as const) {
      // Спиц столько, чтобы за два трака каток повернулся ровно на одну спицу: тогда и он крутится без рывка.
      const n = Math.max(3, Math.round((2 * Math.PI * q) / (step * 2))), turn = (k / FRAMES) * ((2 * Math.PI) / n);
      b.cyl(q * r, q * r, W * 0.8, 0, y * r, z * r, 0x3a3029, 12, 0, 0, X).cyl(q * r * 0.3, q * r * 0.3, W * 1.0, 0, y * r, z * r, C.brass, 6, 0, 0, X);
      for (let i = 0; i < n; i++) { const f = turn + (i / n) * Math.PI * 2; b.box(W * 0.88, q * r * 0.62, q * r * 0.2, 0, y * r + Math.cos(f) * q * r * 0.56, z * r + Math.sin(f) * q * r * 0.56, 0x9b7a50, f); }
    }
    return b.geo();
  });
  reels.set(key, list); return list;
}
/** У каждой модели свой силуэт: щиток, диск, кожух, стволы по кругу, раструб, рама с ракетами. */
export function gunMesh(g: GunId) {
  const X = Math.PI / 2, b = new Builder().cyl(0.4, 0.5, 0.26, 0, -0.18, 0, C.iron, 10).cyl(0.07, 0.07, 0.5, 0.25, -0.42, 0, C.iron, 5).cyl(0.07, 0.07, 0.5, -0.25, -0.42, 0, C.iron, 5);
  if (g === 'mg') b.cyl(0.17, 0.17, 0.16, 0.3, 0, 0, 0x6f7a5c, 8, 0, 0, X).box(0.34, 0.3, 0.7, 0, 0.05, 0.05, C.dark).cyl(0.08, 0.08, 1.2, -0.09, 0.08, 0.85, C.iron, 6, X).cyl(0.08, 0.08, 1.2, 0.09, 0.08, 0.85, C.iron, 6, X).box(0.8, 0.5, 0.06, 0, 0.1, 0.42, C.brass);
  else if (g === 'hmg') b.box(0.46, 0.42, 0.95, 0, 0.1, -0.05, C.iron).cyl(0.19, 0.19, 1.25, 0, 0.14, 1.0, 0x6f7a5c, 10, X).cyl(0.075, 0.075, 0.5, 0, 0.14, 1.8, C.dark, 7, X).cyl(0.13, 0.1, 0.16, 0, 0.14, 2.05, C.brass, 8, X).cyl(0.32, 0.32, 0.22, 0.42, 0.1, -0.02, C.dark, 12, 0, 0, X).cyl(0.12, 0.12, 0.26, 0.42, 0.1, -0.02, C.brass, 6, 0, 0, X).box(0.5, 0.62, 0.07, -0.42, 0.16, 0.46, 0x4d565a, 0, 0.25).box(0.5, 0.62, 0.07, 0.42, 0.16, 0.46, 0x4d565a, 0, -0.25).box(0.06, 0.06, 0.3, 0, 0.36, 0.3, C.brass);
  else if (g === 'shotgun') b.box(0.5, 0.36, 0.7, 0, 0.06, -0.05, 0x7a5a3e).box(0.56, 0.1, 0.74, 0, 0.24, -0.05, C.brass).cyl(0.13, 0.13, 0.95, -0.15, 0.1, 0.75, C.dark, 8, X).cyl(0.13, 0.13, 0.95, 0.15, 0.1, 0.75, C.dark, 8, X).cyl(0.24, 0.14, 0.3, -0.17, 0.1, 1.32, C.copper, 9, X).cyl(0.24, 0.14, 0.3, 0.17, 0.1, 1.32, C.copper, 9, X).box(0.7, 0.2, 0.24, 0, -0.02, 0.5, 0x8a6644).box(0.3, 0.4, 0.3, 0.42, 0.02, -0.1, 0xb3402a);
  else if (g === 'cannon') b.box(0.62, 0.5, 0.9, 0, 0.12, -0.05, C.iron).cyl(0.13, 0.17, 1.9, 0, 0.16, 1.2, C.dark, 9, X).cyl(0.2, 0.2, 0.26, 0, 0.16, 2.1, C.brass, 9, X).cyl(0.09, 0.09, 0.9, 0, 0.36, 0.7, C.copper, 7, X).box(0.56, 0.78, 0.08, -0.36, 0.16, 0.5, 0x5a6468, 0, 0.3).box(0.56, 0.78, 0.08, 0.36, 0.16, 0.5, 0x5a6468, 0, -0.3);
  else if (g === 'harpoon') b.box(0.4, 0.34, 0.8, 0, 0.08, -0.05, 0x7a5a3e).cyl(0.11, 0.13, 1.3, 0, 0.16, 0.85, C.iron, 9, X).cyl(0.045, 0.045, 1.1, 0, 0.16, 1.75, 0xb9b4a4, 6, X).cone(0.13, 0.42, 0, 0.16, 2.45, 0xd9d5c6, 4, X).box(0.34, 0.04, 0.16, 0, 0.16, 2.2, 0xb9b4a4).cyl(0.34, 0.34, 0.34, 0.42, 0.02, -0.1, 0xb79a63, 12, 0, 0, X).cyl(0.4, 0.4, 0.05, 0.24, 0.02, -0.1, C.wood, 12, 0, 0, X).cyl(0.4, 0.4, 0.05, 0.6, 0.02, -0.1, C.wood, 12, 0, 0, X).box(0.05, 0.3, 0.05, 0.68, 0.16, -0.1, C.brass);
  else if (g === 'flamer') b.box(0.36, 0.3, 0.6, 0, 0.04, 0.1, C.iron).cyl(0.09, 0.09, 1.0, 0, 0.1, 0.85, C.copper, 8, X).cyl(0.2, 0.1, 0.34, 0, 0.1, 1.45, C.dark, 9, X).box(0.05, 0.18, 0.05, 0, 0.28, 1.5, 0xff9a3a).cyl(0.22, 0.22, 0.85, -0.26, 0.28, -0.36, 0xb3402a, 10, X).cyl(0.22, 0.22, 0.85, 0.26, 0.28, -0.36, 0xb3402a, 10, X).cyl(0.24, 0.24, 0.07, -0.26, 0.28, -0.16, C.brass, 10, X).cyl(0.24, 0.24, 0.07, 0.26, 0.28, -0.16, C.brass, 10, X).cyl(0.04, 0.04, 0.6, 0.2, 0.2, 0.4, C.brass, 6, X);
  else if (g === 'lewis') b.box(0.3, 0.28, 0.7, 0, 0.05, 0, C.dark).cyl(0.15, 0.15, 1.35, 0, 0.1, 0.95, 0x5c5f52, 9, X).cyl(0.17, 0.17, 0.08, 0, 0.1, 1.62, C.iron, 9, X).cyl(0.36, 0.36, 0.13, 0, 0.28, 0.08, C.brass, 12).cyl(0.08, 0.08, 0.2, 0, 0.36, 0.08, C.dark, 6).box(0.1, 0.16, 0.6, 0, 0, -0.55, C.wood);
  else if (g === 'madsen') b.box(0.26, 0.3, 0.8, 0, 0.05, 0, C.dark).cyl(0.07, 0.07, 1.8, 0, 0.1, 1.1, C.iron, 7, X).cyl(0.12, 0.12, 0.9, 0, 0.1, 0.8, 0x6f7a5c, 8, X).box(0.1, 0.52, 0.2, 0.06, 0.42, 0.1, C.brass, -0.35).box(0.12, 0.2, 0.6, 0, 0, -0.6, C.wood).box(0.7, 0.44, 0.05, 0, 0.12, 0.42, 0x5e7468);
  else if (g === 'vickers') { b.box(0.42, 0.4, 0.85, 0, 0.1, -0.1, C.iron).cyl(0.24, 0.24, 1.4, 0, 0.14, 1.0, 0x4f6670, 12, X).cyl(0.07, 0.07, 0.4, 0, 0.14, 1.85, C.dark, 7, X).cyl(0.16, 0.12, 0.14, 0, 0.14, 2.0, C.brass, 8, X).box(0.3, 0.3, 0.4, 0.42, -0.02, 0, 0x5c6b4a).cyl(0.13, 0.13, 0.34, -0.42, -0.02, 0.5, C.copper, 8); for (const z of [0.45, 0.75, 1.05, 1.35]) b.cyl(0.265, 0.265, 0.06, 0, 0.14, z, C.iron, 12, X); }
  else if (g === 'gatling') { b.cyl(0.3, 0.3, 0.6, 0, 0.16, -0.1, C.brass, 12, X).box(0.3, 0.5, 0.3, 0, 0.5, -0.1, 0x75603c).box(0.06, 0.3, 0.06, 0.4, 0.05, -0.2, C.iron); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.cyl(0.055, 0.055, 1.7, Math.cos(a) * 0.17, 0.16 + Math.sin(a) * 0.17, 1.0, C.dark, 6, X); } for (const z of [0.5, 1.2, 1.75]) b.cyl(0.26, 0.26, 0.07, 0, 0.16, z, C.brass, 12, X); }
  else if (g === 'broom') b.box(0.3, 0.32, 0.7, 0, 0.06, -0.05, C.dark).cyl(0.1, 0.1, 1.5, 0, 0.16, 1.0, C.iron, 8, X).cyl(0.08, 0.08, 1.1, 0, -0.02, 0.8, C.iron, 7, X).box(0.24, 0.2, 0.42, 0, -0.02, 0.75, C.wood).box(0.16, 0.24, 0.6, 0, -0.04, -0.6, C.wood).box(0.2, 0.05, 1.2, 0, 0.29, 1.0, 0x9aa0a2).box(0.6, 0.4, 0.05, 0, 0.1, 0.35, 0x8a6a3c);
  else if (g === 'unicorn') b.box(0.6, 0.3, 0.8, 0, -0.04, 0, C.wood).cyl(0.26, 0.3, 1.0, 0, 0.2, 0.4, C.brass, 12, X).cyl(0.38, 0.26, 0.5, 0, 0.2, 1.1, C.brass, 12, X).cyl(0.4, 0.4, 0.09, 0, 0.2, 1.36, 0x7a5626, 12, X).cyl(0.32, 0.32, 0.09, 0, 0.2, 0.1, 0x7a5626, 12, X).ball(0.16, 0, 0.2, -0.18, C.brass);
  else if (g === 'pompom') b.box(0.56, 0.5, 0.95, 0, 0.12, -0.1, C.iron).cyl(0.22, 0.22, 1.3, 0, 0.18, 0.95, 0x4d5c78, 11, X).cyl(0.1, 0.1, 0.5, 0, 0.18, 1.8, C.dark, 8, X).cyl(0.2, 0.13, 0.2, 0, 0.18, 2.05, C.brass, 9, X).cyl(0.34, 0.34, 0.3, 0.46, 0.12, -0.05, C.brass, 12, 0, 0, X).box(0.9, 0.7, 0.07, 0, 0.16, 0.42, 0x4d5c78).box(0.3, 0.06, 0.5, 0.28, 0.42, 0, C.copper, 0, 0, 0.5);
  else if (g === 'field') b.box(0.6, 0.44, 1.0, 0, 0.1, -0.1, 0x4e5a3e).cyl(0.13, 0.2, 2.5, 0, 0.22, 1.4, 0x4e5a3e, 10, X).cyl(0.21, 0.21, 0.36, 0, 0.22, 2.6, C.dark, 10, X).cyl(0.11, 0.11, 1.2, 0, -0.02, 0.8, C.iron, 8, X).box(1.15, 0.95, 0.07, 0, 0.26, 0.5, 0x5c6b4a, -0.12).box(0.3, 0.3, 0.3, 0, 0.2, -0.65, C.brass);
  else if (g === 'salvo') { b.box(0.16, 0.5, 0.16, 0, 0, -0.1, C.iron).box(0.95, 0.12, 1.1, 0, 0.06, 0.2, C.wood); for (const x of [-0.31, 0, 0.31]) b.cyl(0.15, 0.15, 1.3, x, 0.3, 0.3, 0x7a3f5a, 9, X).cone(0.15, 0.4, x, 0.3, 1.12, C.brass, 8, X).box(0.03, 0.24, 0.3, x, 0.5, -0.22, 0xd9d5c6); b.box(1.0, 0.08, 0.1, 0, 0.47, 0.6, C.brass); }
  else if (g === 'comet') b.box(0.2, 0.5, 0.2, 0, 0, -0.1, C.iron).cyl(0.4, 0.4, 1.7, 0, 0.42, 0.3, 0x3f4a78, 12, X).cyl(0.44, 0.44, 0.1, 0, 0.42, -0.4, C.brass, 12, X).cyl(0.44, 0.44, 0.1, 0, 0.42, 1.0, C.brass, 12, X).cone(0.33, 0.75, 0, 0.42, 1.45, C.rust, 10, X).box(0.05, 0.5, 0.05, 0.46, 0.5, -0.2, C.brass);
  else if (g === 'leviathan') b.box(0.5, 0.36, 0.9, 0, 0.06, -0.05, C.iron).cyl(0.15, 0.17, 1.6, 0, 0.18, 0.95, 0x4a6a72, 10, X).cyl(0.06, 0.06, 1.0, 0, 0.18, 2.0, 0xb9b4a4, 6, X).cone(0.2, 0.55, 0, 0.18, 2.7, 0xd9d5c6, 4, X).box(0.5, 0.05, 0.2, 0, 0.18, 2.4, 0xb9b4a4).cyl(0.42, 0.42, 0.4, 0.5, 0.04, -0.1, 0xb79a63, 12, 0, 0, X).cyl(0.5, 0.5, 0.05, 0.28, 0.04, -0.1, C.wood, 12, 0, 0, X).cyl(0.5, 0.5, 0.05, 0.72, 0.04, -0.1, C.wood, 12, 0, 0, X).cyl(0.2, 0.2, 0.7, -0.4, 0.14, -0.05, C.copper, 10, X);
  else if (g === 'gorynych') { b.box(0.7, 0.24, 0.6, 0, 0, 0.1, C.iron); for (const x of [-0.24, 0.24]) b.cyl(0.09, 0.09, 1.3, x, 0.12, 0.95, C.copper, 8, X).cyl(0.22, 0.1, 0.38, x, 0.12, 1.7, C.dark, 9, X).box(0.05, 0.18, 0.05, x, 0.32, 1.75, 0xff9a3a).cyl(0.25, 0.25, 1.0, x * 1.15, 0.3, -0.42, 0x5e7a3c, 10, X).cyl(0.27, 0.27, 0.07, x * 1.15, 0.3, -0.2, C.brass, 10, X); }
  else { b.box(0.16, 0.5, 0.16, 0, 0.0, -0.1, C.iron); for (const x of [-0.3, 0, 0.3]) for (const y of [0.18, 0.5]) b.cyl(0.13, 0.13, 1.5, x, y, 0.3, x ? 0x5c6b4a : 0x6a5238, 9, X).cone(0.11, 0.3, x, y, 1.16, C.rust, 8, X); for (const z of [-0.25, 0.8]) b.box(1.02, 0.72, 0.07, 0, 0.34, z, C.brass); b.box(0.06, 0.3, 0.06, 0.6, 0.4, -0.3, C.iron); }
  return b.weather(-0.5, 1.2, 0.35).mesh();
}

/** Кузов из рабочих деталей: котлы, заплаты, хлам. Ни одна сторона не повторяет другую. */
function body(l: Look): THREE.Mesh {
  const F = frameOf(l); if (F === 'light' || F === 'medium' || F === 'buggy') { const b = rig(l, F, ...paintOf(l)); if (l.kind !== F && !VEHICLES[l.kind].maker) spoils(b, l, F); return b.mesh(); }
  const [w, h, d] = VEHICLES[l.kind].size as [number, number, number], b = new Builder(), hw = w / 2, hh = h / 2, hd = d / 2, light = LIGHT.has(l.kind);
  const [main, dark] = paintOf(l), u = l.upgrades, Y = (y: number) => y - hh, X = Math.PI / 2, primer = 0x8a5a42, tin = 0x8f918a, canvas = 0x9b8a66;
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
    const er = 0.34 + u.engine * 0.06, tall = 0, cx = l.kind === 'digger' ? -0.12 : 0;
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
    lamp(hw * 0.62, Y(0.8), hd * 0.98, 0.19, true); lamp(-hw * 0.64, Y(0.72), hd * 0.94, 0.12, true);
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

/** Приметы ремесла на сборных машинах: череп у «Джекала», нож у «Буллока», мины у «Диггера». */
function spoils(b: Builder, l: Look, F: VehicleKind) {
  const [w, h, d] = VEHICLES[F].size as [number, number, number], hw = w / 2, hh = h / 2, hd = d / 2, X = Math.PI / 2, Y = (y: number) => y - hh;
  if (l.kind === 'jackal') { for (const s of [-1, 1]) b.cone(0.12, 0.8, s * hw * 0.7, Y(0.4), hd + 0.4, C.bone, 5, X, 0, s * 0.2).cone(0.1, 0.5, s * (hw + 0.25), Y(0.55), -0.1, C.bone, 5, 0, 0, -s * X); b.ball(0.22, 0, Y(F === 'buggy' ? 0.8 : 1.02), hd * 0.9, C.bone, 1, 0.9, 1.2).box(0.1, 0.08, 0.05, 0.1, Y(F === 'buggy' ? 0.82 : 1.04), hd * 0.9 + 0.25, C.dark).box(0.1, 0.08, 0.05, -0.1, Y(F === 'buggy' ? 0.82 : 1.04), hd * 0.9 + 0.25, C.dark); }
  if (l.kind === 'bull') { for (const s of [-1, 1]) b.cone(0.2, 1.2, s * hw * 1.0, Y(1.25), hd + 0.95, C.bone, 6, X - 0.3, 0, s * 0.15); }
  // Трофейные тряпки и мешки: своя мелочь у каждой машины.
  const k = l.cab.length * 3 + l.bed.length + l.wheels.length; b.cyl(0.03, 0.03, 1.5, -hw * 0.8, Y(h + 0.7), -hd * 0.3, C.wood, 4).box(0.04, 0.34, 0.6, -hw * 0.8, Y(h + 1.2), -hd * 0.3 - 0.3, [0x7a2a20, 0x2d2a28, 0xa8843a][k % 3]!, 0, 0.2);
  if (k % 2) b.cyl(0.15, 0.15, w * 0.5, 0, Y(0.62), -hd - 0.02, 0x6d6a4c, 7, 0, 0, X); if (k % 3 === 0) b.box(0.4, 0.3, 0.3, hw * 0.98, Y(0.42), 0.1, 0x8b7355, 0, 0.1);
}
/** Масштаб орудий на машинах: чем мельче орудие, тем крупнее выглядит сама машина. */
const GUN = 0.7;
export class VehicleView {
  root = new THREE.Group(); wheels: THREE.Mesh[] = []; guns: THREE.Mesh[] = []; spin = 0; flag: THREE.Mesh | null = null; key = ''; age = 0;
  private bodyMesh: THREE.Mesh; /** Ленты гусениц и их кадры. */ private belts: THREE.Mesh[] = []; private reel: THREE.BufferGeometry[] = []; /** Пятно под машиной, когда настоящих теней нет. */ blob: THREE.Mesh;
  constructor(public v: Vehicle | null, public look: Look) {
    this.bodyMesh = body(look); this.root.add(this.bodyMesh);
    const F = frameOf(look), s = shapeOf(look), light = LIGHT.has(F), wide = light ? 0.26 : s.wheelRadius > 0.75 ? 0.52 : 0.4, track = look.wheels === 'track', geos = track ? [wheelGeo(s.wheelRadius, wide, 0), trackGeo(s.wheelRadius, wide)] : [0, 1, 2].map((k) => wheelGeo(s.wheelRadius, wide, k, look.wheels));
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geos[track ? (i < 2 ? 0 : 1) : [0, 1, 2, 0][(i + look.kind.length) % 4]!]!, this.bodyMesh.material); m.scale.setScalar(this.fit(i)); m.castShadow = true; m.position.set((i % 2 ? -1 : 1) * s.track, -s.size[1]! / 2 - 0.1, (i < 2 ? 1 : -1) * s.wheelbase); m.rotation.order = 'YXZ'; this.root.add(m); this.wheels.push(m); }
    if (track) { this.reel = treads(s.wheelRadius, wide); for (const i of [2, 3]) { const m = new THREE.Mesh(this.reel[0]!, this.bodyMesh.material); m.castShadow = true; this.wheels[i]!.add(m); this.belts.push(m); } }
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 14), blobMat); this.blob.rotation.x = -Math.PI / 2; this.blob.scale.set(s.size[0]! * 0.72, s.size[2]! * 0.62, 1); this.blob.position.y = -s.size[1]! / 2 - 0.3 - s.wheelRadius + 0.1; this.blob.visible = false; this.root.add(this.blob);
    look.guns.forEach((k, i) => { if (!k) return; const m = gunMesh(k), at = mountAt(s.size, i); m.position.set(at.x, at.y, at.z); const fam = famOf(k); const q = GUN * (light && fam !== 'mg' ? (fam === 'shotgun' ? 0.84 : 0.72) : 1); m.scale.setScalar(q); m.position.y -= (1 - q) * 0.45; this.root.add(m); this.guns.push(m); });
  }
  /** Задние колёса лёгких машин крупнее передних: отсюда посадка кузнечика. */
  private fit(i: number) { const F = frameOf(this.look); return F === 'buggy' ? (this.look.wheels === 'track' ? 1 : i < 2 ? 0.86 : 1.12) : !LIGHT.has(F) || F === 'light' ? 1 : i < 2 ? 0.92 : 1.16; }
  /** Прокручивает ленты на столько же, на сколько повернулись колёса. */
  roll() { if (!this.belts.length) return; const k = Math.floor((this.spin / ((LOOP / PADS) * 2)) * FRAMES) % FRAMES; for (const m of this.belts) m.geometry = this.reel[(k + FRAMES) % FRAMES]!; }
  /** ground даёт видимую высоту дороги: колесо не должно в неё уходить. */
  sync(a: number, dt: number, ground?: (x: number, z: number) => number) {
    const v = this.v!; this.age += dt;
    this.root.position.set(v.prevPos.x + (v.pos.x - v.prevPos.x) * a, v.prevPos.y + (v.pos.y - v.prevPos.y) * a, v.prevPos.z + (v.pos.z - v.prevPos.z) * a);
    qa.set(v.prevRot.x, v.prevRot.y, v.prevRot.z, v.prevRot.w); qb.set(v.rot.x, v.rot.y, v.rot.z, v.rot.w); this.root.quaternion.slerpQuaternions(qa, qb, a);
    this.spin += (v.speed / v.spec.wheelRadius) * dt;
    this.roll();
    const broken = v.state.parts;
    for (let i = 0; i < 4; i++) {
      const w = v.wheel(i), m = this.wheels[i]!, worn = (i % 2 ? broken.wheelR : broken.wheelL) < 0.4;
      m.position.set(w.x, w.y + (this.fit(i) - 1) * v.spec.wheelRadius, w.z); m.rotation.set(i > 1 && this.look.wheels === 'track' ? 0 : this.spin, i < 2 ? v.steer : 0, worn ? (i % 2 ? -0.22 : 0.22) : 0);
    }
    if (ground) {
      // Подвеска считается по центру колеса и на шаг отстаёт, а полотно дороги лежит чуть выше земли. Приподнимаем колесо ровно на эту разницу.
      this.root.updateMatrixWorld();
      for (let i = 0; i < 4; i++) { const m = this.wheels[i]!, R = v.spec.wheelRadius * this.fit(i) * 1.02; hub.copy(m.position).applyMatrix4(this.root.matrixWorld); const low = Math.max(ground(hub.x, hub.z), ground(hub.x + v.forward.x * R * 0.5, hub.z + v.forward.z * R * 0.5), ground(hub.x - v.forward.x * R * 0.5, hub.z - v.forward.z * R * 0.5)) - (hub.y - R); if (low > 0) m.position.y += Math.min(low, 0.4); }
    }
    for (const g of this.guns) { g.rotation.y = v.turret; g.rotation.x = broken.gun <= 0.12 ? 0.35 : 0; }
    this.bodyMesh.position.y = Math.sin(this.age * 41) * 0.012;
    if (v.surrendered && !this.flag) { this.flag = new Builder().cyl(0.04, 0.04, 2.2, 0, 1.6, 0, C.wood, 5).box(0.05, 0.7, 1, 0, 2.3, 0.5, 0xffffff).mesh(); this.root.add(this.flag); }
    if (this.flag) this.flag.visible = v.surrendered;
  }
  dispose() { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}
const blobMat = new THREE.MeshBasicMaterial({ color: 0x15110c, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -30 });
const hub = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
