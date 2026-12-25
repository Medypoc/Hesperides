/** Облик громадин, ворот и огневых точек. Каждая часть, которую можно оторвать, это отдельная модель. */
import * as THREE from 'three';
import { Builder } from './build';
import { C } from './palette';
import { WORKS } from './henley';
import { gunMesh } from './vehicles';
import type { Vehicle } from '../sim/vehicle';
import type { Seg } from '../sim/giants';
import type { GunId, VehicleKind } from '../sim/data';

const X = Math.PI / 2, HIDE = 0x4c4a44, HULL = 0x7a3a28, PLATE = 0x5d666a, OAK = 0x7a5a3e, SOOT = 0x2c2a28, PRIMER = 0x8a5a42, LIT = 0xffe0a0;
const rnd = (i: number) => { const s = Math.sin(i * 91.7) * 43758.5; return s - Math.floor(s); };
/** Гусеница вдоль борта: катки, лента и щиток. */
function belt(b: Builder, x: number, y: number, len: number, r: number, w: number) {
  for (let i = 0; i < 6; i++) b.cyl(r * 0.8, r * 0.8, w * 0.8, x, y, (i - 2.5) * len * 0.17, 0x3a3029, 9, 0, 0, X).cyl(r * 0.25, r * 0.25, w * 1.05, x, y, (i - 2.5) * len * 0.17, C.brass, 6, 0, 0, X);
  for (const s of [-1, 1]) { b.cyl(r, r, w * 0.9, x, y + r * 0.15, s * len * 0.52, 0x3a3029, 10, 0, 0, X); for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI; b.box(w, 0.12, r * 0.6, x, y + r * 0.1 + Math.cos(a) * r, s * (len * 0.52 + Math.sin(a) * r), 0x24221f, s * -a); } }
  const n = Math.round(len / 0.55); for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * (len / n); b.box(w, 0.13, len / n * 0.8, x, y - r * 0.96, z, 0x24221f).box(w, 0.13, len / n * 0.8, x, y + r * 1.1, z, 0x2c2a27); }
}
const pipe = (b: Builder, x: number, y: number, z: number, h: number, q: number, lean = 0) => b.cyl(q, q * 1.15, h, x, y + h / 2, z, SOOT, 9, 0, 0, lean).cyl(q * 1.5, q * 1.1, q * 1.5, x - Math.sin(lean) * h * 0.5, y + h, z, PRIMER, 9, 0, 0, lean).cyl(q * 1.2, q * 1.2, 0.09, x, y + h * 0.5, z, C.brass, 9, 0, 0, lean);
const patches = (b: Builder, x: number, y: number, len: number, n: number, seed: number) => { for (let i = 0; i < n; i++) { const c = [PRIMER, PLATE, 0x8f918a, 0x6f7a5c, 0x3f4a4c][Math.floor(rnd(seed + i) * 5)]!; b.box(0.08, 0.6 + rnd(seed + i + 9) * 0.9, 0.8 + rnd(seed + i + 5) * 1.3, x, y + (rnd(seed + i + 2) - 0.5) * 1.6, (rnd(seed + i + 7) - 0.5) * len, c, (rnd(seed + i + 3) - 0.5) * 0.2); } };

const base: Partial<Record<VehicleKind, () => Builder>> = {
  ...WORKS,
  whale: () => {
    const b = new Builder(); b.hull([[5.6, -0.9, 1.7], [5.9, 0.1, 1.9], [5.0, 1.3, 1.9], [2.6, 1.9, 2.0], [-1.6, 2.0, 2.0], [-4.6, 1.4, 1.7], [-5.8, 0.5, 1.4], [-5.6, -0.9, 1.5]], 0, HIDE);
    for (const s of [-1, 1]) { belt(b, s * 2.35, -1.55, 10, 0.75, 0.9); b.box(0.9, 0.12, 10.4, s * 2.35, -0.5, 0, HULL, 0, 0, s * -0.12); patches(b, s * 2.02, 0.5, 8, 9, 10 + s); b.cyl(0.42, 0.42, 0.14, s * 1.75, 0.9, 4.9, C.brass, 10, X, 0, s * -0.9).ball(0.33, s * 1.82, 0.9, 5, LIT, 1, 1, 1, 1); for (let i = 0; i < 5; i++) b.box(0.18, 2.5, 0.28, s * 2.0, 0.5, 3.4 - i * 1.9, 0x3a4144, 0, 0, s * 0.08); b.box(0.12, 1.1, 2.6, s * 2.3, 0.3, -4.6, HULL, 0, s * 0.5, s * 0.5); }
    pipe(b, 0, 1.7, 0.6, 2.6, 0.42); pipe(b, 0.9, 1.6, -1, 1.7, 0.26, -0.1); pipe(b, -0.8, 1.6, -0.9, 1.4, 0.22, 0.14); b.box(0.3, 1.6, 2.4, 0, 1.9, -5.2, HULL, -0.5).box(3.6, 0.16, 1.3, 0, 2.5, -5.9, HULL, 0.2);
    // Гарпуны, которые в нём оставили, и чья-то лодка на спине.
    for (let i = 0; i < 5; i++) b.cyl(0.05, 0.05, 2.4, (rnd(i) - 0.5) * 3, 2.5, 3.2 - i * 1.6, 0xb9b4a4, 5, rnd(i + 4) - 0.5, 0, rnd(i + 8) - 0.5); b.hull([[1.4, 0.2, 0.1], [1.2, 0.5, 0.5], [-1.2, 0.5, 0.5], [-1.3, 0.1, 0.3]].map(([z, y, w]) => [z! - 0.6, y! + 2.05, w!] as [number, number, number]), 0.4, OAK); return b;
  },
  loco: () => {
    const b = new Builder().box(2.6, 0.5, 9, 0, -1.2, 0, SOOT).cyl(1.15, 1.15, 5.2, 0, 0.35, 1.4, 0x34383a, 14, X).cone(1.1, 0.9, 0, 0.35, 4.45, PLATE, 14, X).cyl(0.5, 0.5, 0.2, 0, 0.35, 4.6, C.brass, 12, X); for (let i = 0; i < 5; i++) b.cyl(1.2, 1.2, 0.16, 0, 0.35, 3.6 - i * 1.1, i % 2 ? C.brass : HULL, 14, X);
    pipe(b, 0, 1.3, 3.3, 1.5, 0.34); b.ball(0.42, 0, 1.6, 1.9, C.brass, 1, 0.8, 1, 1).ball(0.32, 0, 1.6, 0.7, C.brass, 1, 0.8, 1, 1); b.box(2.8, 2.6, 2, 0, 0.4, -1.8, HULL).box(3.2, 0.18, 2.6, 0, 1.75, -1.8, SOOT); for (const s of [-1, 1]) { b.box(0.06, 0.9, 1.1, s * 1.42, 0.8, -1.8, LIT); for (let i = 0; i < 4; i++) b.cyl(0.72, 0.72, 0.24, s * 1.35, -1.25, 3 - i * 1.7, 0x33302e, 12, 0, 0, X).cyl(0.26, 0.26, 0.34, s * 1.36, -1.25, 3 - i * 1.7, C.brass, 7, 0, 0, X); b.box(0.12, 0.16, 5.4, s * 1.56, -1.1, 0.5, 0xb9b4a4); }
    b.box(2.6, 1.5, 1.8, 0, -0.1, -3.4, SOOT); for (let i = 0; i < 12; i++) b.ball(0.24, (rnd(i) - 0.5) * 2, 0.75, -3.4 + (rnd(i + 20) - 0.5) * 1.4, 0x1d1b1a); b.cyl(0.42, 0.34, 0.5, 0, 1.2, 4.3, C.brass, 10, X).cyl(0.36, 0.36, 0.06, 0, 1.2, 4.56, LIT, 10, X); return b;
  },
  gunwagon: () => { const b = new Builder().box(2.9, 0.4, 7, 0, -0.9, 0, SOOT).box(3, 0.9, 6.8, 0, -0.35, 0, PLATE); for (const s of [-1, 1]) { patches(b, s * 1.52, -0.3, 6, 6, 40 + s); for (let i = 0; i < 4; i++) b.cyl(0.6, 0.6, 0.24, s * 1.3, -1.35, 2.5 - i * 1.65, 0x33302e, 10, 0, 0, X).cyl(0.22, 0.22, 0.32, s * 1.3, -1.35, 2.5 - i * 1.65, C.brass, 6, 0, 0, X); for (let i = 0; i < 7; i++) b.box(0.4, 0.32, 0.8, s * 1.25, 0.26, 3 - i, 0xb29a6c, 0, rnd(i) * 0.3); } return b.box(0.2, 0.2, 1.2, 0, -0.9, 3.9, C.iron); },
  cargowagon: () => { const b = new Builder().box(2.9, 0.4, 7, 0, -1, 0, SOOT); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) b.box(0.12, 2.1, 0.54, s * 1.4, 0.2, (i - 5.5) * 0.57, [OAK, 0x6a4a32, 0x8b6a4a][Math.floor(rnd(i + s) * 3)]!); b.box(2.8, 2.1, 0.12, 0, 0.2, 3.4, OAK).box(2.8, 2.1, 0.12, 0, 0.2, -3.4, OAK).box(3.2, 0.16, 7.2, 0, 1.35, 0, 0x4a3a30); for (const s of [-1, 1]) { b.box(0.14, 0.16, 7, s * 1.5, 0.9, 0, C.iron).box(0.14, 0.16, 7, s * 1.5, -0.5, 0, C.iron); for (let i = 0; i < 4; i++) b.cyl(0.6, 0.6, 0.24, s * 1.3, -1.4, 2.5 - i * 1.65, 0x33302e, 10, 0, 0, X).cyl(0.22, 0.22, 0.32, s * 1.3, -1.4, 2.5 - i * 1.65, C.brass, 6, 0, 0, X); } return b; },
  hive: () => {
    const b = new Builder().hull([[4.7, -0.8, 1.6], [4.9, 0.8, 1.9], [4.2, 1.7, 2.1], [-4.2, 1.7, 2.1], [-4.8, 0.8, 1.9], [-4.6, -0.8, 1.7]], 0, 0xa87a2c); for (let i = 0; i < 5; i++) b.box(4.3, 0.2, 0.7, 0, 1.75, 3.6 - i * 1.8, SOOT);
    for (const s of [-1, 1]) { belt(b, s * 2.2, -1.95, 8.2, 0.72, 0.9); b.box(0.9, 0.14, 8.6, s * 2.3, -0.95, 0, 0x5a4522); patches(b, s * 2.12, 1.1, 8, 5, 70 + s); }
    b.box(2.6, 1.3, 2.6, 0, 2.3, 0, 0x8a6424).box(3, 0.16, 3, 0, 3, 0, SOOT).box(2.2, 0.5, 0.06, 0, 2.5, 1.33, LIT); pipe(b, 1.3, 1.6, -0.9, 2.6, 0.26, -0.1); pipe(b, -1.3, 1.6, -0.9, 2.2, 0.26, 0.1); b.cyl(0.05, 0.05, 2.6, 0, 4.2, 0.8, OAK, 4).box(0.05, 0.8, 1.4, 0, 5, 0.1, 0xf3cf4a); return b;
  },
  gate: () => { const b = new Builder(); for (let i = 0; i < 10; i++) b.box(0.86, 3.1 + rnd(i) * 0.7, 0.2, (i - 4.5) * 0.83, 0.1 + rnd(i) * 0.3, (rnd(i + 7) - 0.5) * 0.16, [OAK, 0x5a5550, PRIMER, 0x6f7a5c, HULL][Math.floor(rnd(i + 3) * 5)]!); b.box(8.3, 0.3, 0.2, 0, 0.9, 0.2, C.iron).box(8.3, 0.3, 0.2, 0, -0.8, 0.2, C.iron).box(0.26, 4, 0.2, 2, 0, 0.24, C.iron, 0, 0, 1.1).box(0.26, 4, 0.2, -2, 0, 0.24, C.iron, 0, 0, -1.1); for (const s of [-1, 1]) b.cyl(0.32, 0.4, 5.4, s * 4.3, 0.6, 0, OAK, 7).ball(0.4, s * 4.3, 3.6, 0, C.bone, 1, 0.9, 1.2); return b.cyl(0.55, 0.55, 0.12, 0, 0.1, 0.36, C.brass, 10, X); },
  wasp: () => {
    const b = new Builder().ball(0.36, 0, 0.05, -0.55, 0xe0a52c, 1, 0.95, 1.5).ball(0.27, 0, 0.08, 0.12, SOOT, 1, 1, 1.1).ball(0.25, 0, 0.12, 0.6, 0xe0a52c, 1, 0.95, 1); for (let i = 0; i < 3; i++) b.cyl(0.35 - i * 0.05, 0.35 - i * 0.05, 0.1, 0, 0.05, -0.4 - i * 0.24, SOOT, 9, X);
    b.cone(0.09, 0.4, 0, 0.03, -1.18, 0xb9b4a4, 6, -X); for (const s of [-1, 1]) { b.ball(0.11, s * 0.15, 0.2, 0.76, 0xd8432a, 1, 1.2, 1).cyl(0.02, 0.02, 0.45, s * 0.1, 0.42, 0.82, SOOT, 4, 0.7, 0, s * -0.3); b.box(0.5, 0.03, 0.8, s * 0.42, 0.36, -0.15, 0xd9dfdc, 0.12, s * 0.35, s * 0.35); }
    // Связка динамита на спине и ключ завода.
    for (let i = 0; i < 3; i++) b.cyl(0.09, 0.09, 0.55, (i - 1) * 0.17, 0.46, 0.05, 0xb3402a, 7, X); b.box(0.56, 0.06, 0.1, 0, 0.5, 0.05, C.brass); return b;
  },
  turret: () => { const b = new Builder(); for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + r * 0.35; b.box(0.85, 0.34, 0.5, Math.cos(a) * (1.35 - r * 0.05), -1.75 + r * 0.42, Math.sin(a) * (1.35 - r * 0.05), r % 2 ? 0xb29a6c : 0xa08a5e, 0, -a + X); } b.cyl(0.9, 1.1, 2, 0, -0.6, 0, PLATE, 10); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) b.cyl(0.06, 0.06, 2.6, x * 1.1, 1.7, z * 1.1, OAK, 4); return b.box(3, 0.12, 3, 0, 3, 0, HULL, 0.1).box(0.05, 0.7, 1.1, 1.1, 3.6, 0.5, 0xb3402a); },
};
/** Отрываемые части. Координаты от центра части. */
function part(s: Seg, kind: VehicleKind): Builder {
  const b = new Builder(), { x: rx, y: ry, z: rz } = s.r;
  if (s.role === 'gun') return b.cyl(rx * 0.95, rx * 1.15, ry * 1.1, 0, -ry * 0.2, 0, PLATE, 10).cyl(rx * 1.05, rx * 1.05, 0.12, 0, -ry * 0.1, 0, C.brass, 10).box(rx * 1.5, ry * 0.9, 0.12, 0, ry * 0.55, rz * 0.9, HULL).box(rx * 0.4, 0.3, 0.5, rx, 0, -0.2, PRIMER);
  if (s.role === 'nest') { const o = Math.sign(s.at.x), q = 0.72; for (const [y, z] of [[0.6, 0.65], [0.6, -0.65], [-0.55, 0], [-0.55, 1.3], [-0.55, -1.3]] as const) b.cyl(q, q, 0.7, -o * 0.1, y, z, 0xc08a2c, 6, 0, 0, X).cyl(q * 0.78, q * 0.78, 0.74, -o * 0.06, y, z, 0x3a2410, 6, 0, 0, X).ball(0.3, o * 0.28, y, z, LIT); return b; }
  if (s.role === 'engine' && kind === 'whale') { b.cyl(1.5, 1.6, 1.4, 0, 0, 0, C.copper, 14, X).cyl(1.66, 1.66, 0.16, 0, 0, 0.4, C.brass, 14, X).cyl(1.62, 1.62, 0.16, 0, 0, -0.4, C.brass, 14, X).cyl(0.7, 0.7, 0.2, 0, 0, -0.8, 0xff9a3a, 10, X); for (let i = 0; i < 4; i++) b.box(0.12, 1.2, 0.1, (i - 1.5) * 0.35, 0, -0.92, SOOT); return b; }
  if (s.role === 'engine') { b.cyl(1.3, 1.3, 3.6, 0, -0.35, 0, C.copper, 14, X); for (let i = 0; i < 4; i++) b.cyl(1.38, 1.38, 0.14, 0, -0.35, 1.5 - i, C.brass, 14, X); return b.cyl(0.1, 0.1, 3.4, 1.25, 0.4, 0, C.iron, 6, X).cyl(0.1, 0.1, 3.4, -1.25, 0.4, 0, C.iron, 6, X); }
  if (s.id === 'jaw') { b.box(4.8, 0.7, 1.1, 0, -0.9, 0, PLATE, 0.2).box(4.4, 0.6, 1, 0, 0.9, -0.2, PLATE, -0.25); for (let i = 0; i < 8; i++) b.cone(0.26, 1, (i - 3.5) * 0.56, -0.2, 0.4, C.bone, 5, 0.3).cone(0.22, 0.8, (i - 3.5) * 0.52, 0.45, 0.3, C.bone, 5, Math.PI - 0.3); for (const q of [-1, 1]) b.cyl(0.4, 0.4, 0.3, q * 2.4, 0, -0.5, C.brass, 9, 0, 0, X).box(0.3, 1.9, 0.4, q * 2.35, 0, -0.4, C.iron); return b; }
  if (s.id === 'plow') { for (const q of [-1, 1]) { b.box(1.9, 1.5, 0.16, q * 0.72, 0, 0, HULL, -0.35, q * 0.55); for (let i = 0; i < 3; i++) b.cone(0.12, 0.7, q * (0.3 + i * 0.5), -0.5, 0.75 - i * 0.28, C.bone, 5, X); } return b; }
  for (const q of [-1, 1]) b.box(0.16, 2, 3.2, q * 1.56, 0, 0, HULL).box(0.2, 0.16, 3.2, q * 1.6, 0.5, 0, C.brass).box(0.2, 0.16, 3.2, q * 1.6, -0.5, 0, C.brass).box(0.26, 0.5, 0.4, q * 1.62, 0, 1.2, C.brass); return b;
}
/** Обломки на месте оторванной части. */
const stump = (s: Seg) => { const b = new Builder(); for (let i = 0; i < 6; i++) b.box(0.12 + rnd(i) * 0.3, 0.5 + rnd(i + 3) * 0.7, 0.12, s.at.x * 0.86 + (rnd(i + 1) - 0.5) * s.r.x * 1.6, s.at.y - s.r.y * 0.4, s.at.z + (rnd(i + 6) - 0.5) * s.r.z * 1.6, 0x26231f, rnd(i + 9) - 0.5, 0, rnd(i + 12) - 0.5); return b; };

export class GiantView {
  root = new THREE.Group(); key = ''; spin = 0; blob = new THREE.Object3D(); /** Места, откуда валит дым. */ smoke: { x: number; y: number; z: number }[] = [];
  private segs = new Map<Seg, { on: THREE.Mesh; off: THREE.Mesh }>(); private guns: { m: THREE.Mesh; i: number }[] = []; private age = 0; private body: THREE.Mesh; /** У заводной осы: две тройки ног, ключ и мигающий огонь. */ private toy: THREE.Mesh[] = [];
  constructor(public v: Vehicle) {
    const kind = v.state.kind; this.body = base[kind]!().weather(-v.half[1] - 0.7, v.half[1] * 2.4, 0.9).mesh(); this.root.add(this.body);
    if (kind === 'wasp') {
      for (const t of [0, 1]) { const b = new Builder(); for (let i = 0; i < 3; i++) { const s = (i + t) % 2 ? 1 : -1, z = 0.42 - i * 0.42; b.cyl(0.035, 0.035, 0.5, s * 0.42, 0.02, z, C.iron, 5, 0, 0, s * -1.1).cyl(0.03, 0.02, 0.62, s * 0.68, -0.4, z, C.brass, 5, 0, 0, s * 0.15); } this.toy.push(b.mesh()); }
      const key = new Builder().cyl(0.03, 0.03, 0.3, 0, 0.15, 0, C.brass, 5).ball(0.12, -0.12, 0.34, 0, C.brass, 1, 1, 0.35).ball(0.12, 0.12, 0.34, 0, C.brass, 1, 1, 0.35).mesh(); key.position.set(0, 0.35, -0.55); const lamp = new Builder().ball(0.1, 0, 0, 0, 0xff5a2c, 1, 1, 1, 1).mesh(); lamp.position.set(0, 0.66, 0.05); this.toy.push(key, lamp); this.root.add(...this.toy);
    }
    for (const s of v.segs ?? []) { const on = part(s, kind).weather(-1.4, 2.8, 0.7).mesh(), off = stump(s).mesh(); on.position.set(s.at.x, s.at.y, s.at.z); off.visible = false; this.root.add(on, off); this.segs.set(s, { on, off }); }
    v.state.guns.forEach((g, i) => { if (!g) return; const m = gunMesh(g as GunId), at = v.gunMount(i); m.position.set(at.x, at.y, at.z); m.scale.setScalar(v.segs ? 1.25 : 1.1); this.root.add(m); this.guns.push({ m, i }); });
  }
  sync(a: number, dt: number) {
    const v = this.v; this.age += dt; const L = (k: 'x' | 'y' | 'z') => v.prevPos[k] + (v.pos[k] - v.prevPos[k]) * a; this.root.position.set(L('x'), L('y'), L('z'));
    qa.set(v.prevRot.x, v.prevRot.y, v.prevRot.z, v.prevRot.w); qb.set(v.rot.x, v.rot.y, v.rot.z, v.rot.w); this.root.quaternion.slerpQuaternions(qa, qb, a);
    if (this.toy.length) { const w = this.age * 26, [a1, b1, key, lamp] = this.toy as [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh]; a1.rotation.y = Math.sin(w) * 0.32; b1.rotation.y = -Math.sin(w) * 0.32; a1.position.y = Math.max(0, Math.cos(w)) * 0.12; b1.position.y = Math.max(0, -Math.cos(w)) * 0.12; this.body.position.y = Math.abs(Math.sin(w)) * 0.05; key.rotation.y = this.age * 9; lamp.scale.setScalar(Math.sin(this.age * 22) > 0 ? 1.7 : 0.6); }
    if (v.segs) this.body.position.y = Math.sin(this.age * 5) * 0.05;
    this.smoke = []; for (const [s, m] of this.segs) { const on = s.hp > 0; m.on.visible = on; m.off.visible = !on; if (!on) this.smoke.push(v.toWorld(s.at)); }
    for (const g of this.guns) { g.m.visible = !!v.state.guns[g.i]; g.m.rotation.y = v.swing[g.i] ?? 0; g.m.rotation.x = v.state.parts.gun <= 0.12 ? 0.4 : 0; }
  }
  dispose() { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
