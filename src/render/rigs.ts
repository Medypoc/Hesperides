/** Машины игрока: рама, кабина и кузов собираются отдельно, как в гараже. */
import { Builder } from './build';
import { C } from './palette';
import { EMBLEMS, VEHICLES, type OwnKind } from '../sim/data';
import type { Look } from './vehicles';

const X = Math.PI / 2, CREAM = 0xd9cfb4, STEEL = 0x6d7678, PLATE = 0x565f61, OAK = 0x8a6644, PINE = 0xa5835a, PITCH = 0x2a2725, SOOT = 0x33302e, LEATHER = 0x6a3a2c, GLASS = 0x8fb4b4, LIT = 0xffe9a8;
type Part = (b: Builder, r: Rig) => void;
interface Rig { w: number; h: number; d: number; hw: number; hd: number; Y: (y: number) => number; main: number; dark: number; look: Look }

const lamp = (b: Builder, x: number, y: number, z: number, q: number) => b.cyl(q, q * 0.6, q * 1.4, x, y, z, C.brass, 10, X).cyl(q * 0.84, q * 0.84, 0.05, x, y, z + q * 0.72, LIT, 10, X);
const bolts = (b: Builder, x: number, y: number, z: number, n: number, step: number, side: boolean) => { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * step; b.box(0.055, 0.055, 0.055, x + (side ? 0 : o), y, z + (side ? o : 0), C.brass); } };
const stack = (b: Builder, x: number, y: number, z: number, H: number, q: number) => b.cyl(q, q * 1.12, H, x, y + H / 2, z, SOOT, 9).cyl(q * 1.5, q * 1.05, q * 1.7, x, y + H, z, PITCH, 9).cyl(q * 1.22, q * 1.22, 0.07, x, y + H * 0.5, z, C.brass, 9);
/** Котёл на боку: обручи и круглая дверца спереди. */
const boiler = (b: Builder, x: number, y: number, z: number, r: number, len: number, hoops: number, c = C.copper as number) => {
  b.cyl(r, r, len, x, y, z, c, 14, X); for (let i = 0; i < hoops; i++) b.cyl(r + 0.035, r + 0.035, 0.07, x, y, z - len / 2 + (len * (i + 0.5)) / hoops, C.brass, 14, X);
  b.cyl(r * 0.94, r * 1.02, 0.1, x, y, z + len / 2 + 0.05, PITCH, 14, X).cyl(r * 0.3, r * 0.34, 0.08, x, y, z + len / 2 + 0.13, C.brass, 8, X); for (let i = 0; i < 8; i++) b.box(0.05, 0.05, 0.05, x + Math.cos(i * 0.785) * r * 0.78, y + Math.sin(i * 0.785) * r * 0.78, z + len / 2 + 0.11, C.brass);
};
const window3 = (b: Builder, z: number, y: number, hw: number, h: number, tilt: number) => { b.box(hw * 2, h, 0.04, 0, y, z, GLASS, tilt).box(0.05, h, 0.07, 0, y, z + 0.01, PITCH, tilt); for (const s of [-1, 1]) b.box(0.06, h + 0.06, 0.08, s * hw, y, z, PITCH, tilt); };

// ---------- «Кузнечик»: рама, высокая посадка, длинные крылья ----------
const lightFrame: Part = (b, { hw, hd, Y, d, look, dark }) => {
  const s = VEHICLES.light, wy = Y(-0.08), R = s.wheelRadius + 0.2, z = s.wheelbase, x = s.track;
  for (const k of [-1, 1]) {
    b.box(0.12, 0.16, d * 0.98, k * 0.5, Y(0.1), 0, PITCH);
    // Дуги крыльев и подножка тянутся одной линией от фары до кормы.
    b.arc(k * x, wy, z, R, 0.36, 0.25, 2.75, 7, dark).arc(k * x, wy, -z, R + 0.06, 0.38, 0.3, 2.9, 7, dark).box(0.34, 0.06, 1.5, k * x * 0.97, Y(0.2), 0, OAK).box(0.36, 0.05, 1.5, k * x * 0.97, Y(0.15), 0, C.brass);
    b.box(0.08, 0.05, 1.1, k * 0.72, Y(0.02), z, C.iron).box(0.08, 0.05, 1.1, k * 0.72, Y(0.02), -z, C.iron);
  }
  b.cyl(0.05, 0.05, 1.8, 0, wy, z, C.iron, 6, 0, 0, X).cyl(0.05, 0.05, 1.8, 0, wy, -z, C.iron, 6, 0, 0, X).cyl(0.15, 0.15, 0.3, 0, wy, -z, C.iron, 8, 0, 0, X);
  b.box(1.5, 0.11, 0.1, 0, Y(0.16), hd + 0.12, STEEL).box(1.4, 0.11, 0.1, 0, Y(0.16), -hd - 0.08, STEEL); b.cyl(0.06, 0.08, 1.2, hw * 0.5, Y(0.05), -hd * 0.62, C.rust, 7, X);
  for (let i = 0; i < look.upgrades.engine; i++) b.cyl(0.055, 0.055, 1.3, hw * 0.8 + 0.02, Y(0.62 + i * 0.13), hd * 0.42, C.brass, 7, X, 0, 0).cyl(0.09, 0.09, 0.14, hw * 0.8 + 0.02, Y(0.62 + i * 0.13), hd * 0.1, PITCH, 7, X);
};
const lightHood = (b: Builder, r: Rig, h: number, c: number, open: boolean) => {
  const { hd, Y } = r;
  b.hull([[hd * 0.98, Y(0.2), 0.34], [hd * 0.98, Y(h - 0.12), 0.3], [hd * 0.92, Y(h), 0.24], [0.32, Y(h + 0.12), 0.42], [0.3, Y(0.2), 0.62]], 0, c);
  b.cyl(0.33, 0.33, 0.12, 0, Y(h * 0.62), hd * 1.0, C.brass, 12, X).cyl(0.27, 0.27, 0.14, 0, Y(h * 0.62), hd * 1.01, PITCH, 12, X); for (let i = -2; i <= 2; i++) b.box(0.03, 0.46 - Math.abs(i) * 0.07, 0.03, i * 0.09, Y(h * 0.62), hd * 1.05, C.brass);
  b.cyl(0.05, 0.08, 0.12, 0, Y(h + 0.05), hd * 0.93, C.brass, 6);
  if (open) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.box(0.03, 0.26, 0.07, s * (0.42 + i * 0.035), Y(h * 0.66), hd * (0.78 - i * 0.13), PITCH, 0.35);
};
const lightCabs: Record<string, Part> = {
  stock(b, r) {
    const { hd, Y, main, dark } = r; lightHood(b, r, 0.82, main, true);
    for (const s of [-1, 1]) b.hull([[0.44, Y(0.2), 0.03], [0.44, Y(0.92), 0.03], [-0.52, Y(0.92), 0.03], [-0.62, Y(0.2), 0.03]], s * 0.72, main).box(0.03, 0.5, 0.72, s * 0.755, Y(0.56), -0.06, dark).cyl(0.03, 0.03, 0.12, s * 0.79, Y(0.68), -0.32, C.brass, 5, X);
    b.box(1.44, 0.6, 0.07, 0, Y(0.56), -0.58, main).box(1.44, 0.09, 0.09, 0, Y(0.93), 0.42, C.brass); window3(b, 0.4, Y(1.17), 0.68, 0.44, -0.12);
    for (const s of [-1, 1]) b.box(0.07, 0.56, 0.07, s * 0.7, Y(1.18), -0.55, PITCH).box(0.03, 0.03, 0.9, s * 0.7, Y(1.42), -0.08, PITCH);
    // Крыша: выгнутый брезент на трёх дугах.
    for (const [x, y, t] of [[-0.52, 1.44, 0.22], [0, 1.5, 0], [0.52, 1.44, -0.22]] as const) b.box(0.56, 0.05, 1.24, x, Y(y), -0.08, CREAM, 0, 0, t);
    b.box(1.1, 0.14, 0.4, 0, Y(0.62), -0.32, LEATHER).box(1.1, 0.4, 0.12, 0, Y(0.84), -0.5, LEATHER, -0.1).cyl(0.17, 0.17, 0.03, -0.3, Y(0.95), 0.16, PITCH, 10, 0.9);
    lamp(b, 0.62, Y(0.72), hd * 0.93, 0.18); lamp(b, -0.62, Y(0.72), hd * 0.93, 0.18); stack(b, -0.62, Y(0.86), 0.62, 0.62, 0.07); b.cyl(0.16, 0.04, 0.32, 0.8, Y(1.1), 0.62, C.brass, 9, 1.3);
  },
  swift(b, r) {
    const { hd, Y, main, dark } = r;
    // Сигара: низкий нос, ремень через капот, шесть голых выхлопных труб.
    b.hull([[hd * 1.12, Y(0.36), 0.12], [hd * 0.9, Y(0.7), 0.3], [0.4, Y(0.92), 0.5], [-0.35, Y(0.95), 0.55], [-0.62, Y(0.3), 0.58], [0.4, Y(0.16), 0.56], [hd * 0.92, Y(0.18), 0.34]], 0, main).box(0.3, 0.02, 2.1, 0, Y(0.86), hd * 0.42, CREAM, 0.12);
    b.cyl(0.2, 0.2, 0.1, 0, Y(0.44), hd * 1.06, C.brass, 10, X).cyl(0.15, 0.15, 0.12, 0, Y(0.44), hd * 1.07, PITCH, 10, X); for (const z of [0.8, 1.25]) b.box(1.02 - z * 0.26, 0.05, 0.08, 0, Y(1.0 - z * 0.13), z, LEATHER, 0.1);
    for (let i = 0; i < 4; i++) b.cyl(0.055, 0.055, 0.42, 0.62, Y(0.62), 1.4 - i * 0.26, C.brass, 7, 0, 0, -1.1); b.cyl(0.1, 0.1, 1.9, 0.8, Y(0.5), 0.35, SOOT, 8, X).cyl(0.13, 0.1, 0.2, 0.8, Y(0.5), -0.68, C.brass, 8, X);
    b.hull([[0.3, Y(0.9), 0.44], [0.12, Y(1.24), 0.3], [0.06, Y(1.24), 0.3], [0.2, Y(0.9), 0.44]], 0, GLASS); b.box(0.92, 0.1, 0.62, 0, Y(0.92), -0.2, PITCH).box(0.7, 0.44, 0.14, 0, Y(1.02), -0.46, LEATHER, -0.18).cyl(0.16, 0.16, 0.03, 0, Y(1.02), 0.04, PITCH, 10, 1);
    b.hull([[-0.5, Y(0.95), 0.2], [-0.56, Y(1.36), 0.1], [-0.7, Y(1.36), 0.1], [-0.98, Y(0.95), 0.06]], 0, dark); for (const s of [-1, 1]) b.box(0.07, 0.62, 0.07, s * 0.36, Y(1.16), -0.2, STEEL, 0, 0, s * 0.35); b.box(0.5, 0.06, 0.4, 0, Y(1.42), -0.2, STEEL);
    lamp(b, 0.5, Y(0.66), hd * 0.98, 0.15); lamp(b, -0.5, Y(0.66), hd * 0.98, 0.15); b.cyl(0.24, 0.24, 0.03, -0.56, Y(0.6), 0.5, CREAM, 12, 0, 0, X).box(0.04, 0.24, 0.06, -0.58, Y(0.6), 0.5, PITCH);
  },
  heavy(b, r) {
    const { hd, Y, main } = r; lightHood(b, r, 0.88, PLATE, false);
    b.hull([[hd * 1.08, Y(0.1), 0.62], [hd * 1.02, Y(0.66), 0.56], [hd * 0.86, Y(0.72), 0.5], [hd * 0.86, Y(0.1), 0.6]], 0, STEEL); for (let i = -2; i <= 2; i++) b.box(0.13, 0.05, 0.05, i * 0.2, Y(0.46), hd * 1.07, PITCH);
    // Банковский сейф с прорезью и вентилем на двери.
    b.hull([[0.5, Y(0.18), 0.78], [0.42, Y(1.3), 0.7], [0.3, Y(1.42), 0.64], [-0.56, Y(1.42), 0.64], [-0.66, Y(1.3), 0.7], [-0.66, Y(0.18), 0.78]], 0, main).box(1.12, 0.13, 0.08, 0, Y(1.1), 0.47, PITCH, -0.07).box(1.2, 0.05, 0.14, 0, Y(1.2), 0.5, STEEL, 0.3);
    for (const s of [-1, 1]) { b.box(0.05, 0.86, 0.72, s * 0.755, Y(0.74), -0.08, STEEL, 0, 0, s * 0.07).cyl(0.2, 0.2, 0.04, s * 0.81, Y(0.78), -0.08, C.brass, 12, 0, 0, X); for (let i = 0; i < 3; i++) b.box(0.05, 0.4, 0.045, s * 0.84, Y(0.78), -0.08, C.brass, i * 1.047); bolts(b, s * 0.78, Y(1.12), -0.08, 5, 0.17, true); bolts(b, s * 0.82, Y(0.36), -0.08, 5, 0.17, true); }
    bolts(b, 0, Y(0.94), 0.5, 7, 0.18, false); lamp(b, 0.6, Y(0.76), hd * 0.95, 0.16); lamp(b, -0.6, Y(0.76), hd * 0.95, 0.16); stack(b, -0.5, Y(1.4), -0.46, 0.5, 0.08); b.cyl(0.3, 0.34, 0.08, 0, Y(1.46), -0.12, STEEL, 10);
  },
};
const lightBeds: Record<string, Part> = {
  stock(b, r) {
    const { hd, Y, main } = r, z = -hd * 0.66, L = 1.3; b.box(1.44, 0.08, L, 0, Y(0.32), z, OAK);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.06, 0.13, L, s * (0.74 + i * 0.03), Y(0.44 + i * 0.17), z, i === 2 ? main : i ? PINE : OAK, 0, 0, s * -0.12);
    for (const s of [-1, 1]) for (const k of [-0.5, 0, 0.5]) b.box(0.05, 0.56, 0.06, s * 0.83, Y(0.58), z + k * (L - 0.1), PITCH, 0, 0, s * -0.12);
    for (let i = 0; i < 3; i++) b.box(1.46 + i * 0.05, 0.13, 0.06, 0, Y(0.44 + i * 0.17), z - L / 2, i === 2 ? main : PINE); b.cyl(0.38, 0.38, 0.15, 0, Y(0.58), -hd - 0.12, C.tyre, 12, X).cyl(0.2, 0.2, 0.17, 0, Y(0.58), -hd - 0.12, C.brass, 8, X);
  },
  van(b, r) {
    const { hd, Y, main } = r, z = -hd * 0.66, L = 1.36, a = z + L / 2, e = z - L / 2;
    b.hull([[a, Y(0.24), 0.76], [a, Y(1.3), 0.78], [e, Y(1.3), 0.78], [e, Y(0.24), 0.76]], 0, CREAM).box(1.6, 0.2, L + 0.04, 0, Y(0.42), z, main);
    for (const [x, y, t] of [[-0.58, 1.4, 0.42], [-0.2, 1.52, 0.14], [0.2, 1.52, -0.14], [0.58, 1.4, -0.42]] as const) b.box(0.46, 0.06, L + 0.12, x, Y(y), z, main, 0, 0, t);
    b.hull([[a + 0.03, Y(1.28), 0.74], [a + 0.03, Y(1.5), 0.3], [e - 0.03, Y(1.5), 0.3], [e - 0.03, Y(1.28), 0.74]], 0, CREAM);
    for (const s of [-1, 1]) b.cyl(0.24, 0.24, 0.06, s * 0.79, Y(0.94), z, C.brass, 14, 0, 0, X).cyl(0.18, 0.18, 0.08, s * 0.79, Y(0.94), z, GLASS, 14, 0, 0, X).box(0.05, 0.05, L, s * 0.8, Y(0.56), z, C.brass);
    b.box(0.7, 0.86, 0.05, -0.37, Y(0.82), e - 0.02, main).box(0.7, 0.86, 0.05, 0.37, Y(0.82), e - 0.02, main).cyl(0.03, 0.03, 0.24, 0.06, Y(0.84), e - 0.07, C.brass, 6); for (const x of [-1, 1]) b.cyl(0.13, 0.16, 0.42, x * 0.36, Y(0.4), e - 0.18, STEEL, 9);
  },
  war(b, r) {
    const { hd, Y, main } = r, z = -hd * 0.66, L = 1.3, a = z + L / 2, e = z - L / 2;
    b.box(1.44, 0.08, L, 0, Y(0.3), z, PITCH); for (const s of [-1, 1]) b.hull([[a, Y(0.24), 0.05], [a, Y(0.86), 0.04], [e + 0.2, Y(1.0), 0.04], [e, Y(0.6), 0.05]], s * 0.78, PLATE).box(0.07, 0.12, 0.5, s * 0.8, Y(0.68), z, PITCH), bolts(b, s * 0.83, Y(0.36), z, 6, 0.2, true);
    b.hull([[e - 0.02, Y(0.24), 0.78], [e + 0.1, Y(0.86), 0.7], [e + 0.17, Y(0.86), 0.7], [e + 0.06, Y(0.24), 0.78]], 0, main);
    // Тумба и кольцо под второе орудие.
    b.cyl(0.24, 0.4, 0.98, 0, Y(0.82), -hd * 0.62, STEEL, 10).cyl(0.56, 0.56, 0.09, 0, Y(1.34), -hd * 0.62, C.brass, 16).cyl(0.46, 0.46, 0.11, 0, Y(1.34), -hd * 0.62, PITCH, 16); for (const s of [-1, 1]) b.box(0.34, 0.24, 0.3, s * 0.5, Y(0.46), a - 0.24, 0x5c6b4a);
  },
};

// ---------- «Мул»: паровой тягач ----------
const mediumFrame: Part = (b, { hw, hd, Y, d, look, dark }) => {
  const s = VEHICLES.medium, wy = Y(-0.08), R = s.wheelRadius + 0.24, z = s.wheelbase, x = s.track;
  for (const k of [-1, 1]) {
    b.box(0.2, 0.28, d * 1.0, k * 0.62, Y(0.14), 0, PITCH).arc(k * x, wy, z, R, 0.56, 0.2, 2.9, 7, dark, 0.09).arc(k * x, wy, -z, R, 0.58, 0.2, 2.95, 7, dark, 0.09);
    b.box(0.42, 0.4, 1.3, k * x * 0.9, Y(0.16), 0, k > 0 ? OAK : STEEL).box(0.44, 0.06, 1.34, k * x * 0.9, Y(0.38), 0, C.brass); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) b.box(0.13, 0.05, 1.4 - i * 0.36, k * 0.9, Y(0.02 + i * 0.05), e * z, C.iron);
  }
  for (const e of [-1, 1]) b.cyl(0.08, 0.08, 2.3, 0, wy, e * z, C.iron, 7, 0, 0, X).cyl(0.24, 0.24, 0.42, 0, wy, e * z, C.iron, 9, 0, 0, X);
  b.box(2.3, 0.24, 0.16, 0, Y(0.16), hd + 0.1, STEEL).box(2.2, 0.2, 0.14, 0, Y(0.16), -hd - 0.06, STEEL); for (const k of [-1, 1]) b.cyl(0.05, 0.05, 0.3, k * 0.7, Y(0.16), hd + 0.24, C.iron, 6, X).cyl(0.12, 0.12, 0.06, k * 0.7, Y(0.16), hd + 0.38, C.brass, 8, X);
  for (let i = 0; i < look.upgrades.engine; i++) stack(b, (i % 2 ? 1 : -1) * hw * 0.92, Y(1.1), -0.12 - (i > 1 ? 0.36 : 0), 1.15 + i * 0.12, 0.11);
};
const mediumCabs: Record<string, Part> = {
  stock(b, r) {
    const { hd, Y, main, dark } = r; boiler(b, 0, Y(0.92), hd * 0.74, 0.56, 1.3, 3);
    b.hull([[hd * 0.98, Y(0.16), 0.74], [hd * 0.96, Y(0.52), 0.7], [hd * 0.5, Y(0.62), 0.94], [hd * 0.5, Y(0.16), 0.98]], 0, main);
    // Высокая будка с выгнутой крышей и толстой трубой перед ней.
    b.hull([[1.34, Y(0.36), 1.1], [1.28, Y(1.2), 1.1], [-0.12, Y(1.2), 1.12], [-0.12, Y(0.36), 1.12]], 0, main).box(2.24, 0.07, 1.46, 0, Y(1.2), 0.58, C.brass);
    window3(b, 1.24, Y(1.5), 1.0, 0.54, -0.08); for (const s of [-1, 1]) { b.box(0.05, 0.46, 0.82, s * 1.04, Y(1.48), 0.68, GLASS).box(0.09, 0.62, 0.1, s * 1.04, Y(1.5), 1.18, dark).box(0.09, 0.62, 0.1, s * 1.05, Y(1.5), 0.2, dark).box(0.09, 0.62, 0.34, s * 1.05, Y(1.5), 0.04, main).box(0.04, 0.6, 0.78, s * 1.13, Y(0.8), 0.7, dark).cyl(0.03, 0.03, 0.16, s * 1.17, Y(0.94), 0.42, C.brass, 6, X); }
    b.box(2.2, 0.62, 0.08, 0, Y(1.5), -0.1, main); for (const [x, y, t] of [[-0.86, 1.82, 0.26], [0, 1.94, 0], [0.86, 1.82, -0.26]] as const) b.box(0.96, 0.08, 1.7, x, Y(y), 0.6, dark, 0, 0, t);
    stack(b, 0, Y(1.42), hd * 0.82, 0.62, 0.15); b.cyl(0.17, 0.2, 0.24, 0, Y(1.52), hd * 0.6, C.brass, 9).ball(0.17, 0, Y(1.66), hd * 0.6, C.brass, 1, 0.7, 1);
    lamp(b, 0.82, Y(0.74), hd * 0.96, 0.24); lamp(b, -0.82, Y(0.74), hd * 0.96, 0.24); b.cyl(0.24, 0.05, 0.5, 0.92, Y(2.0), 1.26, C.brass, 10, 1.45);
  },
  swift(b, r) {
    const { hd, Y, main, dark } = r;
    // Нос курьерского паровоза: котёл во всю длину, скотосбрасыватель, красная звезда-дверца.
    boiler(b, 0, Y(1.0), hd * 0.62, 0.64, 2.3, 5, main); b.cyl(0.5, 0.5, 0.06, 0, Y(1.0), hd * 0.62 + 1.27, C.rust, 14, X).cyl(0.16, 0.16, 0.12, 0, Y(1.0), hd * 0.62 + 1.31, C.brass, 8, X);
    for (let i = -4; i <= 4; i++) b.box(0.08, 0.62, 0.08, i * 0.24, Y(0.16), hd + 0.5 - Math.abs(i) * 0.09, i % 2 ? C.rust : STEEL, -0.62, 0, i * -0.05); b.box(2.0, 0.09, 0.12, 0, Y(0.4), hd + 0.18, C.brass);
    stack(b, 0, Y(1.56), hd * 0.96, 0.6, 0.18); b.cyl(0.22, 0.26, 0.3, 0, Y(1.7), hd * 0.6, C.brass, 10).ball(0.22, 0, Y(1.86), hd * 0.6, C.brass, 1, 0.7, 1); for (const s of [-1, 1]) b.cyl(0.05, 0.05, 2.3, s * 0.72, Y(1.24), hd * 0.62, C.brass, 6, X).box(0.4, 0.05, 2.0, s * 0.8, Y(0.56), hd * 0.6, dark);
    b.hull([[0.92, Y(0.36), 1.04], [0.7, Y(1.78), 0.94], [-0.12, Y(1.78), 1.0], [-0.12, Y(0.36), 1.1]], 0, main); window3(b, 0.82, Y(1.52), 0.78, 0.36, -0.15); for (const s of [-1, 1]) b.box(0.05, 0.42, 0.5, s * 1.0, Y(1.46), 0.3, GLASS, 0, 0, s * 0.06).box(0.05, 0.08, 0.9, s * 1.08, Y(1.0), 0.34, CREAM);
    b.hull([[1.02, Y(1.76), 0.9], [0.94, Y(1.9), 0.7], [-0.4, Y(1.96), 0.74], [-0.44, Y(1.8), 1.08]], 0, dark); lamp(b, 0, Y(1.78), hd * 0.96 + 0.34, 0.2); lamp(b, 0.8, Y(0.62), hd * 0.98, 0.2); lamp(b, -0.8, Y(0.62), hd * 0.98, 0.2);
  },
  heavy(b, r) {
    const { hd, Y, main } = r;
    // Клёпаный клин с канонерки, смотровая щель и рубка на крыше.
    b.hull([[hd + 0.42, Y(0.34), 0.7], [hd * 0.62, Y(1.12), 1.02], [1.2, Y(1.22), 1.12], [1.2, Y(0.1), 1.18], [hd * 0.96, Y(0.04), 1.0]], 0, PLATE); b.box(1.3, 0.05, 0.9, 0, Y(1.02), hd * 0.72, STEEL, 0.42);
    b.hull([[1.28, Y(0.3), 1.18], [1.0, Y(1.8), 0.94], [-0.1, Y(1.8), 0.98], [-0.14, Y(0.3), 1.2]], 0, main).box(1.7, 0.15, 0.1, 0, Y(1.44), 1.1, PITCH, -0.18).box(1.84, 0.06, 0.2, 0, Y(1.56), 1.13, STEEL, 0.35);
    for (const s of [-1, 1]) { b.box(0.06, 1.1, 0.8, s * 1.13, Y(0.94), 0.5, STEEL, 0, 0, s * 0.15).box(0.08, 0.12, 0.44, s * 1.07, Y(1.44), 0.5, PITCH, 0, 0, s * 0.15); bolts(b, s * 1.16, Y(0.5), 0.5, 6, 0.18, true); bolts(b, s * 1.06, Y(1.64), 0.44, 6, 0.18, true); b.cyl(0.2, 0.2, 0.06, s * 1.0, Y(0.66), hd * 0.72, C.brass, 10, 0, 0, X); }
    bolts(b, 0, Y(1.16), 1.24, 9, 0.22, false); bolts(b, 0, Y(0.5), hd + 0.36, 5, 0.24, false); b.cyl(0.62, 0.72, 0.14, 0, Y(1.86), 0.4, STEEL, 12); stack(b, -0.8, Y(1.74), 0.02, 0.72, 0.13); stack(b, 0.8, Y(1.74), 0.02, 0.72, 0.13); lamp(b, 0.78, Y(0.96), hd * 0.8, 0.18); lamp(b, -0.78, Y(0.96), hd * 0.8, 0.18);
  },
};
const mediumBeds: Record<string, Part> = {
  stock(b, r) {
    const { hd, Y, main } = r, a = -0.22, e = -hd, z = (a + e) / 2, L = a - e; b.box(2.3, 0.14, L, 0, Y(0.5), z, OAK);
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) b.box(0.08, 0.2, L, s * 1.18, Y(0.68 + i * 0.25), z, [OAK, PINE, main][i]!); for (let i = 0; i < 4; i++) b.box(0.12, 0.86, 0.12, s * 1.24, Y(0.86), a - 0.1 - (i * (L - 0.2)) / 3, PITCH); }
    for (let i = 0; i < 3; i++) b.box(2.36, 0.2, 0.08, 0, Y(0.68 + i * 0.25), e, [OAK, PINE, main][i]!);
    // Площадка для второго орудия стоит на раме над грузом.
    const top = Y(1.98), zc = -hd * 0.55, len = 2.0; for (const s of [-1, 1]) { for (const k of [-0.5, 0.5]) b.box(0.11, 1.0, 0.11, s * 1.08, Y(1.48), zc + k * (len - 0.12), PITCH); b.box(0.07, 1.15, 0.07, s * 1.08, Y(1.46), zc, C.iron, s * 0.95).box(0.05, 0.05, len, s * 1.08, top + 0.32, zc, C.brass); for (const k of [-0.48, 0, 0.48]) b.box(0.05, 0.32, 0.05, s * 1.08, top + 0.16, zc + k * len, C.brass); }
    for (let i = 0; i < 6; i++) b.box(0.36, 0.08, len, (i - 2.5) * 0.38, top, zc, i % 2 ? PINE : OAK); b.cyl(0.58, 0.58, 0.08, 0, top + 0.08, -hd * 0.62, STEEL, 14); b.cyl(0.48, 0.48, 0.2, 0.5, Y(0.66), e - 0.16, C.tyre, 12, X).cyl(0.24, 0.24, 0.22, 0.5, Y(0.66), e - 0.16, C.brass, 8, X);
  },
  van(b, r) {
    const { hd, Y, main, dark } = r, a = -0.2, e = -hd - 0.1, z = (a + e) / 2, L = a - e;
    b.hull([[a, Y(0.42), 1.2], [a, Y(2.0), 1.18], [e, Y(2.0), 1.18], [e, Y(0.42), 1.2]], 0, main).box(2.46, 0.16, L + 0.06, 0, Y(0.5), z, PITCH).box(2.44, 0.08, L + 0.05, 0, Y(1.98), z, C.brass);
    for (const [x, y, t] of [[-0.95, 2.1, 0.42], [-0.36, 2.3, 0.16], [0.36, 2.3, -0.16], [0.95, 2.1, -0.42]] as const) b.box(0.74, 0.08, L + 0.24, x, Y(y), z, dark, 0, 0, t); b.hull([[a + 0.02, Y(1.98), 1.14], [a + 0.02, Y(2.28), 0.5], [e - 0.02, Y(2.28), 0.5], [e - 0.02, Y(1.98), 1.14]], 0, CREAM);
    // Вагонная обшивка, раздвижная дверь и вентиляторы на крыше.
    for (const s of [-1, 1]) { for (let i = 0; i <= 7; i++) b.box(0.05, 1.42, 0.05, s * 1.2, Y(1.26), a - 0.06 - (i * (L - 0.12)) / 7, dark); b.box(0.08, 1.24, 1.0, s * 1.22, Y(1.2), z, CREAM).box(0.09, 0.07, 1.3, s * 1.23, Y(1.86), z, C.iron).cyl(0.04, 0.04, 0.3, s * 1.28, Y(1.16), z + 0.36, C.brass, 6).box(0.1, 1.24, 0.06, s * 1.23, Y(1.2), z, dark, 0.67 * s); }
    for (const k of [-0.8, 0.5]) b.cyl(0.12, 0.12, 0.2, 0, Y(2.42), z + k, STEEL, 8).cone(0.22, 0.14, 0, Y(2.58), z + k, STEEL, 8); b.box(1.0, 1.3, 0.06, 0, Y(1.16), e - 0.02, CREAM).box(0.05, 1.3, 0.08, 0, Y(1.16), e - 0.03, dark); for (let i = 0; i < 4; i++) b.box(0.44, 0.05, 0.06, 0.88, Y(0.7 + i * 0.36), e - 0.08, C.iron); for (const x of [0.68, 1.08]) b.box(0.05, 1.5, 0.06, x, Y(1.24), e - 0.07, C.iron);
  },
  war(b, r) {
    const { hd, Y, main } = r, a = -0.2, e = -hd, z = (a + e) / 2, L = a - e; b.box(2.3, 0.14, L, 0, Y(0.46), z, PITCH);
    for (const s of [-1, 1]) { b.hull([[a, Y(0.36), 0.06], [a, Y(1.3), 0.05], [e + 0.5, Y(1.3), 0.05], [e, Y(0.9), 0.06], [e, Y(0.36), 0.06]], s * 1.16, PLATE).box(0.06, 0.9, 0.9, s * 1.24, Y(0.84), z + 0.4, STEEL, 0, 0, s * 0.05); for (const k of [0.75, 0.05, -0.65]) b.box(0.1, 0.12, 0.34, s * 1.25, Y(1.08), z + k, PITCH); bolts(b, s * 1.24, Y(0.46), z, 10, 0.26, true); }
    b.hull([[e - 0.12, Y(0.34), 1.16], [e + 0.1, Y(1.26), 1.0], [e + 0.2, Y(1.26), 1.0], [e, Y(0.34), 1.16]], 0, main); bolts(b, 0, Y(0.7), e - 0.07, 8, 0.26, false);
    // Башня на корме.
    const zc = -hd * 0.62; b.cyl(0.8, 0.98, 1.1, 0, Y(1.16), zc, main, 12).cyl(0.92, 0.92, 0.1, 0, Y(1.74), zc, C.brass, 16).cyl(0.74, 0.74, 0.14, 0, Y(1.82), zc, STEEL, 14); for (let i = 0; i < 12; i++) b.box(0.06, 0.06, 0.06, Math.sin(i * 0.5236) * 0.9, Y(1.4), zc + Math.cos(i * 0.5236) * 0.9, C.brass);
  },
};

// ---------- «Стрекоза»: трубы, сиденье и мотор ----------
const tube = (b: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, q = 0.045, c = STEEL as number) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz); b.box(q * 2, q * 2, L, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c, -Math.atan2(dy, flat), Math.atan2(dx, dz)); };
const buggyFrame: Part = (b, { hd, Y, look, main }) => {
  const s = VEHICLES.buggy, wy = Y(-0.08), z = s.wheelbase, x = s.track;
  for (const k of [-1, 1]) {
    tube(b, k * 0.34, Y(0.18), hd * 0.98, k * 0.52, Y(0.12), 0.4, 0.05, main); tube(b, k * 0.52, Y(0.12), 0.4, k * 0.52, Y(0.12), -0.8, 0.05, main); tube(b, k * 0.52, Y(0.12), -0.8, k * 0.36, Y(0.3), -hd, 0.05, main);
    for (const e of [-1, 1]) { tube(b, k * 0.42, Y(0.16), e * z, k * x * 0.94, wy, e * z, 0.05, C.iron); tube(b, k * 0.44, Y(0.62), e * (z - 0.14), k * x * 0.86, wy, e * z, 0.055, C.brass); }
    b.box(0.3, 0.04, 0.72, k * x, Y(0.6), z - 0.05, PINE, 0.1);
  }
  b.box(0.98, 0.05, 1.6, 0, Y(0.1), -0.2, OAK).box(0.9, 0.05, 0.05, 0, Y(0.2), hd, STEEL);
  // Мотор открыт всем ветрам: ребристые цилиндры и пучок труб.
  b.box(0.62, 0.36, 0.62, 0, Y(0.42), -hd * 0.72, PITCH); for (const k of [-1, 1]) for (let i = 0; i < 2; i++) { const zc = -hd * 0.72 + (i - 0.5) * 0.3; b.cyl(0.12, 0.12, 0.3, k * 0.24, Y(0.72), zc, 0x8f918a, 8, 0, 0, k * -0.4); for (let j = 0; j < 3; j++) b.cyl(0.16, 0.16, 0.03, k * (0.22 + j * 0.035), Y(0.64 + j * 0.08), zc, STEEL, 8, 0, 0, k * -0.4); b.cyl(0.045, 0.045, 0.8 + i * 0.2, k * (0.46 + i * 0.08), Y(0.5), -hd - 0.05, C.rust, 7, X + 0.25); }
  b.cyl(0.05, 0.05, 1.3, 0, Y(0.36), -hd * 0.72, C.iron, 6, 0, 0, X); for (let i = 0; i < look.upgrades.engine; i++) b.cyl(0.13, 0.05, 0.22, (i - 1) * 0.24, Y(1.0), -hd * 0.72, C.brass, 9);
};
const seat = (b: Builder, Y: Rig['Y']) => b.box(0.62, 0.12, 0.44, 0, Y(0.3), -0.3, LEATHER).box(0.62, 0.5, 0.12, 0, Y(0.58), -0.52, LEATHER, -0.16).cyl(0.16, 0.16, 0.03, 0, Y(0.66), 0.14, PITCH, 10, 1).cyl(0.025, 0.025, 0.4, 0, Y(0.5), 0.24, C.brass, 5, 0.7);
const buggyCabs: Record<string, Part> = {
  stock(b, r) {
    const { hd, Y, main } = r; seat(b, Y);
    for (const k of [-1, 1]) { tube(b, k * 0.5, Y(0.14), 0.42, k * 0.4, Y(1.3), -0.02, 0.05); tube(b, k * 0.4, Y(1.3), -0.02, k * 0.42, Y(1.3), -0.56, 0.05); tube(b, k * 0.42, Y(1.3), -0.56, k * 0.44, Y(0.16), -hd * 0.94, 0.05); }
    b.box(0.84, 0.08, 0.08, 0, Y(1.3), -0.02, STEEL).box(0.86, 0.08, 0.08, 0, Y(1.3), -0.56, STEEL).box(0.78, 0.03, 0.5, 0, Y(1.36), -0.29, CREAM, 0.05);
    b.hull([[hd * 0.98, Y(0.12), 0.26], [hd * 0.96, Y(0.38), 0.24], [0.5, Y(0.62), 0.42], [0.42, Y(0.14), 0.46]], 0, main); lamp(b, 0.34, Y(0.62), hd * 0.72, 0.17); lamp(b, -0.34, Y(0.56), hd * 0.74, 0.12); b.cyl(0.13, 0.04, 0.28, 0.62, Y(0.8), 0.3, C.brass, 9, 1.4);
  },
  swift(b, r) {
    const { hd, Y, main, dark } = r; seat(b, Y);
    b.hull([[hd * 1.22, Y(0.3), 0.07], [hd * 0.9, Y(0.56), 0.24], [0.42, Y(0.8), 0.44], [0.3, Y(0.8), 0.44], [0.3, Y(0.1), 0.48], [hd * 0.9, Y(0.12), 0.28]], 0, main); b.hull([[-0.48, Y(0.9), 0.24], [-0.56, Y(1.28), 0.14], [-0.74, Y(1.28), 0.12], [-hd * 1.1, Y(0.9), 0.06]], 0, main);
    b.hull([[0.36, Y(0.78), 0.4], [0.16, Y(1.1), 0.26], [0.11, Y(1.1), 0.26], [0.26, Y(0.78), 0.4]], 0, GLASS); for (const k of [-1, 1]) { b.box(0.04, 0.42, 0.98, k * 0.52, Y(0.42), -0.12, main); tube(b, k * 0.34, Y(0.74), -0.2, k * 0.24, Y(1.3), -0.2, 0.04); }
    b.box(0.54, 0.06, 0.34, 0, Y(1.32), -0.2, STEEL).box(1.5, 0.03, 0.3, 0, Y(1.36), -hd * 0.98, dark, -0.16).box(0.04, 0.5, 0.26, 0.4, Y(1.12), -hd * 0.98, STEEL).box(0.04, 0.5, 0.26, -0.4, Y(1.12), -hd * 0.98, STEEL).cyl(0.2, 0.2, 0.03, 0.55, Y(0.46), 0.1, CREAM, 12, 0, 0, X); lamp(b, 0.3, Y(0.44), hd * 0.98, 0.1); lamp(b, -0.3, Y(0.44), hd * 0.98, 0.1);
  },
  heavy(b, r) {
    const { hd, Y, main } = r; seat(b, Y);
    for (const k of [-1, 1]) { for (const o of [0, 0.12]) { tube(b, k * (0.54 + o * 0.4), Y(0.14), 0.5 - o, k * (0.46 + o * 0.4), Y(1.34), 0.04 - o, 0.045); tube(b, k * (0.46 + o * 0.4), Y(1.34), 0.04 - o, k * (0.46 + o * 0.4), Y(1.34), -0.6, 0.045); } tube(b, k * 0.48, Y(1.34), -0.6, k * 0.48, Y(0.16), -hd * 0.94, 0.05); tube(b, k * 0.54, Y(0.2), 0.4, k * 0.5, Y(1.24), -0.6, 0.035, C.rust); b.box(0.05, 0.46, 0.92, k * 0.6, Y(0.42), -0.1, PLATE, 0, 0, k * 0.1); bolts(b, k * 0.64, Y(0.56), -0.1, 5, 0.18, true); }
    b.box(1.04, 0.06, 0.7, 0, Y(1.38), -0.3, PLATE).box(0.94, 0.5, 0.06, 0, Y(0.62), 0.5, main, -0.35).box(0.7, 0.1, 0.08, 0, Y(0.98), 0.32, PITCH, -0.35); b.hull([[hd * 1.08, Y(0.06), 0.5], [hd * 1.0, Y(0.44), 0.44], [0.6, Y(0.56), 0.5], [0.5, Y(0.1), 0.54]], 0, PLATE); bolts(b, 0, Y(0.4), hd * 1.05, 6, 0.14, false); lamp(b, 0.36, Y(0.62), hd * 0.8, 0.13); lamp(b, -0.36, Y(0.62), hd * 0.8, 0.13);
  },
};
const buggyBeds: Record<string, Part> = {
  stock(b, { hd, Y }) { const z = -hd * 0.86; b.box(1.0, 0.05, 0.62, 0, Y(0.98), z, OAK); for (let i = 0; i < 3; i++) { for (const k of [-1, 1]) b.box(0.04, 0.07, 0.62, k * 0.5, Y(1.06 + i * 0.1), z, i % 2 ? PINE : 0xb99a62); for (const e of [-1, 1]) b.box(1.0, 0.07, 0.04, 0, Y(1.06 + i * 0.1), z + e * 0.31, i % 2 ? PINE : 0xb99a62); } },
  van(b, { hd, Y, main }) { const z = -hd * 0.84; b.box(1.16, 0.56, 0.76, 0, Y(1.24), z, OAK).box(1.2, 0.08, 0.8, 0, Y(1.54), z, main); for (const x of [-0.4, 0.4]) b.box(0.08, 0.62, 0.8, x, Y(1.25), z, C.brass); b.box(0.2, 0.2, 0.05, 0, Y(1.3), z - 0.4, C.brass).cyl(0.03, 0.03, 0.3, 0, Y(1.62), z, C.iron, 5, 0, 0, X); },
  war(b, { hd, Y }) { const z = -hd * 0.62; b.cyl(0.2, 0.32, 0.44, 0, Y(1.02), z, STEEL, 9).cyl(0.46, 0.46, 0.08, 0, Y(1.27), z, C.brass, 14).cyl(0.38, 0.38, 0.1, 0, Y(1.28), z, PITCH, 14); for (const k of [-1, 1]) b.box(0.05, 0.4, 0.6, k * 0.5, Y(1.06), z - 0.2, PLATE, 0, 0, k * 0.15); },
};
/** Чужой для этой рамы двигатель видно сразу: труба пара, бак дизеля, рёбра бензинового мотора. */
const engineBits = (b: Builder, r: Rig, F: OwnKind) => {
  const { hd, Y, look } = r, big = F === 'medium', x = big ? 1.02 : F === 'buggy' ? 0.4 : 0.66, z = F === 'buggy' ? -hd * 0.6 : hd * (big ? 0.5 : 0.5), y = big ? 1.0 : F === 'buggy' ? 0.7 : 0.7, q = big ? 1.5 : 1;
  if (look.engine === 'steam' && !big) { boiler(b, x, Y(y), z, 0.17, 0.8, 3); stack(b, x, Y(y + 0.12), z - 0.2, 0.8, 0.07); }
  if (look.engine === 'diesel') { b.box(0.3 * q, 0.42 * q, 0.7 * q, x, Y(y), z, 0x5c6b4a).cyl(0.06 * q, 0.06 * q, 0.95 * q, x + 0.05, Y(y + 0.6 * q), z - 0.2, C.iron, 7).box(0.12 * q, 0.04, 0.14 * q, x + 0.05, Y(y + 1.08 * q), z - 0.24, C.iron, 0.5); for (let i = 0; i < 3; i++) b.box(0.32 * q, 0.03, 0.72 * q, x, Y(y - 0.1 + i * 0.12), z, C.brass); }
  if (look.engine === 'petrol' && big) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.cyl(0.075, 0.075, 0.62, s * 1.0, Y(0.92), z + 0.5 - i * 0.24, C.brass, 7, 0, 0, s * -1.0).cyl(0.11, 0.11, 0.1, s * 0.78, Y(1.1), z + 0.5 - i * 0.24, PITCH, 7);
};

/** Собирает машину игрока. Грузы видны в открытых кузовах. */
export function rig(look: Look, F: OwnKind, main: number, dark: number): Builder {
  const big = F === 'medium', tiny = F === 'buggy', [w, h, d] = VEHICLES[F].size as [number, number, number], b = new Builder(), hh = h / 2, r: Rig = { w, h, d, hw: w / 2, hd: d / 2, Y: (y) => y - hh, main, dark, look }, { hw, hd, Y } = r;
  (big ? mediumFrame : tiny ? buggyFrame : lightFrame)(b, r); (big ? mediumCabs : tiny ? buggyCabs : lightCabs)[look.cab]!(b, r); (big ? mediumBeds : tiny ? buggyBeds : lightBeds)[look.bed]!(b, r); engineBits(b, r, F);
  // Броневые листы: юбки по бортам, потом нос, потом шипы.
  const a = look.upgrades.armor, side = tiny ? 0.68 : hw * (big ? 1.1 : 1.02) + 0.14; if (a) for (const s of [-1, 1]) { b.box(0.06 + a * 0.02, big ? 0.6 : 0.42, big ? 1.5 : 1.25, s * side, Y(big ? 0.34 : 0.32), 0, STEEL, 0, 0, s * 0.06); bolts(b, s * (side + 0.05), Y(big ? 0.56 : 0.46), 0, 6, big ? 0.24 : 0.2, true); }
  if (a > 1) { b.box(w * 0.92, 0.42, 0.1, 0, Y(0.2), hd + (big ? 0.34 : 0.24), PLATE, 0.25); bolts(b, 0, Y(0.32), hd + (big ? 0.42 : 0.31), 7, w * 0.13, false); }
  if (a > 2) for (const x of [-0.7, -0.25, 0.25, 0.7]) b.cone(big ? 0.15 : 0.11, big ? 0.6 : 0.42, x * hw, Y(0.16), hd + (big ? 0.66 : 0.48), C.bone, 6, X);
  const tankX = tiny ? 0.66 : hw + 0.1; if (look.kit === 'tank') for (const s of big ? [-1, 1] : [1]) b.cyl(big ? 0.26 : 0.19, big ? 0.26 : 0.19, big ? 1.3 : 1.0, s * tankX, Y(big ? 0.7 : 0.56), big ? -0.1 : -0.1, C.copper, 10, X).cyl(big ? 0.29 : 0.22, big ? 0.29 : 0.22, 0.07, s * tankX, Y(big ? 0.7 : 0.56), 0.2, C.brass, 10, X).cyl(big ? 0.29 : 0.22, big ? 0.29 : 0.22, 0.07, s * tankX, Y(big ? 0.7 : 0.56), -0.4, C.brass, 10, X);
  if (look.kit === 'rack' && tiny) b.box(0.8, 0.05, 0.5, 0, Y(1.46), -0.3, OAK).box(0.84, 0.12, 0.05, 0, Y(1.52), -0.04, C.brass).box(0.84, 0.12, 0.05, 0, Y(1.52), -0.56, C.brass); else if (look.kit === 'rack') { const y = Y(big ? 1.3 : 1.02), z = -hd * 0.55, L = big ? 1.9 : 1.1; if (look.bed !== 'van') for (const s of [-1, 1]) b.box(0.05, 0.05, L, s * (hw - 0.02), y + 0.24, z, C.brass).box(0.05, 0.34, 0.05, s * (hw - 0.02), y + 0.08, z + L / 2, C.brass).box(0.05, 0.34, 0.05, s * (hw - 0.02), y + 0.08, z - L / 2, C.brass); b.box(w * 0.7, 0.36, 0.4, 0, Y(0.4), -hd - (big ? 0.3 : 0.28), OAK).box(w * 0.72, 0.06, 0.42, 0, Y(0.52), -hd - (big ? 0.3 : 0.28), C.brass); }
  // Таран и оснастка: видно и у своих, и у бандитов.
  if (look.ram === 'spikes') { b.cyl(0.07, 0.07, w * 0.94, 0, Y(0.16), hd + 0.2, C.iron, 7, 0, 0, X); for (let i = -2; i <= 2; i++) b.cone(big ? 0.13 : 0.085, big ? 0.95 : 0.66, i * w * 0.2, Y(0.18 + (i & 1) * 0.1), hd + (big ? 0.7 : 0.5), i & 1 ? 0x9da39a : C.rust, 5, X + (i & 1) * 0.08); }
  if (look.ram === 'plow') { const H = big ? 0.86 : 0.5, z = hd + (big ? 0.62 : 0.42); for (const s of [-1, 1]) b.box(w * 0.64, H, 0.09, s * w * 0.29, Y(H * 0.42), z - 0.14, 0x59666a, -0.2, s * 0.36).box(w * 0.64, 0.1, 0.14, s * w * 0.29, Y(0.04), z - 0.06, C.brass, -0.2, s * 0.36).box(0.07, 0.07, 0.7, s * hw * 0.6, Y(0.24), hd + 0.1, C.iron); bolts(b, 0, Y(H * 0.74), z + 0.04, 7, w * 0.15, false); }
  if (look.gadget === 'smoke') for (const s of [-1, 1]) b.cyl(0.12, 0.12, 0.5, s * hw * 0.62, Y(0.36), -hd - 0.2, 0x7d8a86, 8, X - 0.5).cyl(0.14, 0.1, 0.1, s * hw * 0.62, Y(0.48), -hd - 0.4, C.brass, 8, X - 0.5);
  if (look.gadget === 'oil') b.cyl(0.2, 0.2, w * 0.56, 0, Y(0.36), -hd - 0.26, 0x23201d, 10, 0, 0, X).cyl(0.22, 0.22, 0.07, w * 0.14, Y(0.36), -hd - 0.26, 0xb98d3e, 10, 0, 0, X).cyl(0.22, 0.22, 0.07, -w * 0.14, Y(0.36), -hd - 0.26, 0xb98d3e, 10, 0, 0, X).cyl(0.05, 0.05, 0.26, 0, Y(0.12), -hd - 0.32, C.copper, 6);
  if (look.gadget === 'patch') b.box(0.62, 0.34, 0.3, 0, Y(0.4), -hd - 0.24, 0xd8cba4).box(0.3, 0.09, 0.03, 0, Y(0.4), -hd - 0.4, 0xb3402a).box(0.09, 0.26, 0.03, 0, Y(0.4), -hd - 0.4, 0xb3402a).cyl(0.03, 0.03, 0.7, 0.36, Y(0.5), -hd - 0.2, C.wood, 5, 0, 0, 1.1);
  if (look.gadget === 'mines') for (let i = -1; i <= 1; i++) b.cyl(big ? 0.27 : 0.21, big ? 0.27 : 0.21, 0.16, i * (big ? 0.62 : 0.46), Y(0.3), -hd - 0.24, PITCH, 10, X + 0.3).cyl(0.07, 0.07, 0.2, i * (big ? 0.62 : 0.46), Y(0.3), -hd - 0.27, 0xff5a3c, 6, X + 0.3).box(big ? 0.62 : 0.46, 0.05, 0.3, i * (big ? 0.62 : 0.46), Y(0.12), -hd - 0.2, C.iron);
  if (look.bed !== 'van') { const q = big ? 0.5 : tiny ? 0.28 : 0.34, y0 = big ? 0.8 : tiny ? 1.14 : 0.52, z0 = big ? -0.62 : tiny ? -hd * 0.78 : -hd * 0.42, half = look.bed === 'war'; look.cargo.slice(0, tiny ? 6 : half ? 6 : big ? 18 : 9).forEach((c, i) => { const row = Math.floor(i / 3) % (half ? 1 : big ? 3 : 2), lay = Math.floor(i / (half ? 3 : big ? 9 : 6)); b.box(q, q * 0.8, q, ((i % 3) - 1) * q * 1.12, Y(y0 + lay * q * 0.84), z0 - row * q * 1.12, parseInt(c.slice(1), 16), 0, Math.sin(i * 7.3) * 0.12); }); }
  b.weather(-hh, h, 0.36);
  // Флаг и трофей чистые: ими гордятся и протирают.
  const E = EMBLEMS[look.emblem ?? 'none']; if (E.map.length) { const cl = parseInt(E.cloth.slice(1), 16), ink = parseInt(E.color.slice(1), 16), q = big ? 0.13 : 0.1, px = -hw * 0.86, top = Y(h) + (big ? 1.5 : 1.0), pz = -hd * 0.72; b.cyl(0.03, 0.03, top - Y(0.4), px, (top + Y(0.4)) / 2, pz, C.wood, 5).box(0.03, q * 7, q * 7, px, top - q * 3.5, pz - q * 3.6, cl); E.map.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') b.box(0.05, q, q, px, top - q * (y + 1.5), pz - q * (x + 1.6), ink); })); }
  const nz = hd + (big ? 0.3 : 0.2), ny = Y(big ? 0.95 : tiny ? 0.5 : 0.62);
  if (look.trophy === 'jaw') { b.box(0.46, 0.08, 0.2, 0, ny - 0.1, nz, C.bone, 0.2); for (let i = -2; i <= 2; i++) b.cone(0.045, 0.2, i * 0.1, ny + 0.02, nz + 0.06, 0xfff6dd, 4); }
  if (look.trophy === 'horns') for (const s of [-1, 1]) b.cone(0.1, 0.7, s * 0.46, ny + 0.18, nz, C.bone, 6, 0, 0, -s * 1.05).cone(0.07, 0.4, s * 0.82, ny + 0.5, nz, C.bone, 6, 0, 0, s * 0.2);
  if (look.trophy === 'chain') for (let i = 0; i < 6; i++) b.box(0.24, 0.13, 0.03, (i - 2.5) * w * 0.15, ny - 0.16 - (2.6 - Math.abs(i - 2.5)) * 0.05, nz + 0.1, [0xe8dcc0, 0x2f5b72, 0xb3402a][i % 3]!, 0, 0, (i - 2.5) * 0.09);
  if (look.trophy === 'gate') b.box(0.36, 0.32, 0.14, 0, ny - 0.08, nz + 0.06, 0x8f7a3c).cyl(0.17, 0.17, 0.06, 0, ny + 0.14, nz + 0.06, C.iron, 10, X).box(0.07, 0.13, 0.03, 0, ny - 0.08, nz + 0.14, C.dark);
  if (look.trophy === 'crown') { b.cyl(0.26, 0.24, 0.12, 0, ny + 0.02, nz, 0xf3cf4a, 8); for (let i = 0; i < 6; i++) b.cone(0.07, 0.2, Math.cos(i * 1.047) * 0.22, ny + 0.17, nz + Math.sin(i * 1.047) * 0.22, 0xf3cf4a, 4); }
  if (look.trophy === 'figurehead') b.cone(0.2, 0.8, 0, ny + 0.1, nz + 0.2, 0xd8cba4, 7, 0.9).ball(0.17, 0, ny + 0.42, nz + 0.46, 0xe0a878, 1).box(0.4, 0.08, 0.12, 0, ny + 0.2, nz + 0.24, 0x3f7f7a, 0.9).ball(0.19, 0, ny + 0.48, nz + 0.4, 0x8f3c26, 1);
  return b;
}
