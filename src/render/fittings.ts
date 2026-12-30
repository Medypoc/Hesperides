/** Детали, из которых собирают машины: фары, трубы, котлы, заклёпки. */
import { LENS, type Builder } from './build';
import { C } from './palette';
import type { Look } from './vehicles';

export const X = Math.PI / 2, CREAM = 0xd9cfb4, STEEL = 0x6d7678, SILVER = 0xc6ccce, PLATE = 0x565f61, OAK = 0x8a6644, PINE = 0xa5835a, PITCH = 0x2a2725, SOOT = 0x33302e, LEATHER = 0x6a3a2c, GLASS = 0x8fb4b4, LIT = LENS;
export interface Rig { w: number; h: number; d: number; hw: number; hd: number; Y: (y: number) => number; main: number; dark: number; look: Look }
export type Part = (b: Builder, r: Rig) => void;

export const lamp = (b: Builder, x: number, y: number, z: number, q: number) => b.cyl(q, q * 0.6, q * 1.4, x, y, z, C.brass, 10, X).cyl(q * 0.84, q * 0.84, 0.05, x, y, z + q * 0.72, LIT, 10, X);
export const bolts = (b: Builder, x: number, y: number, z: number, n: number, step: number, side: boolean) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * step; b.box(0.055, 0.055, 0.055, x + (side ? 0 : o), y, z + (side ? o : 0), C.brass); } };
export const stack = (b: Builder, x: number, y: number, z: number, H: number, q: number) => b.cyl(q, q * 1.12, H, x, y + H / 2, z, SOOT, 9).cyl(q * 1.5, q * 1.05, q * 1.7, x, y + H, z, PITCH, 9).cyl(q * 1.22, q * 1.22, 0.07, x, y + H * 0.5, z, C.brass, 9);
/** Котёл на боку: обручи и круглая дверца спереди. */
export const boiler = (b: Builder, x: number, y: number, z: number, r: number, len: number, hoops: number, c = C.copper as number) => {
  b.cyl(r, r, len, x, y, z, c, 14, X); for (let i = 0; i < hoops; i++) b.cyl(r + 0.035, r + 0.035, 0.07, x, y, z - len / 2 + (len * (i + 0.5)) / hoops, C.brass, 14, X);
  b.cyl(r * 0.94, r * 1.02, 0.1, x, y, z + len / 2 + 0.05, PITCH, 14, X).cyl(r * 0.3, r * 0.34, 0.08, x, y, z + len / 2 + 0.13, C.brass, 8, X); for (let i = 0; i < 8; i++) b.box(0.05, 0.05, 0.05, x + Math.cos(i * 0.785) * r * 0.78, y + Math.sin(i * 0.785) * r * 0.78, z + len / 2 + 0.11, C.brass);
};
export const window3 = (b: Builder, z: number, y: number, hw: number, h: number, tilt: number) => { b.box(hw * 2, h, 0.04, 0, y, z, GLASS, tilt).box(0.05, h, 0.07, 0, y, z + 0.01, PITCH, tilt); for (const s of [-1, 1]) b.box(0.06, h + 0.06, 0.08, s * hw, y, z, PITCH, tilt); };
export const tube = (b: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, q = 0.045, c = STEEL as number) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz); b.box(q * 2, q * 2, L, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c, Math.atan2(-dy, dz), Math.asin(dx / L)); };
export const seat = (b: Builder, Y: Rig['Y']) => b.box(0.62, 0.12, 0.44, 0, Y(0.3), -0.3, LEATHER).box(0.62, 0.5, 0.12, 0, Y(0.58), -0.52, LEATHER, -0.16).cyl(0.16, 0.16, 0.03, 0, Y(0.66), 0.14, PITCH, 10, 1).cyl(0.025, 0.025, 0.4, 0, Y(0.5), 0.24, C.brass, 5, 0.7);
