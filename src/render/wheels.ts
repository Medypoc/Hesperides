/** Колёса: резиновая шина с протектором на штампованном стальном колесе, из немногих крупных граней, как всё в игре. Спиц и колпаков нет, решение по отзыву. */
import type * as THREE from 'three';
import type { WheelId } from '../sim/data';
import { Builder } from './build';
import { C } from './palette';

const X = Math.PI / 2, STEEL = 0x838a87, WELL = 0x4b5452, HOLE = 0x1a1c1b, GROOVE = 0x211f1d, BLOCK = 0x2c2a27;
const TAU = Math.PI * 2;

/** Подробное колесо 0.41.1. В игре его нет: оно выбивалось из стиля. Оставлено на будущее по просьбе illia. few это та же модель попроще. */
export function fineWheel(r: number, w: number, type: WheelId, few = false): Builder {
  const b = new Builder(), field = type === 'field', n = few ? 14 : 20, deep = r * (field ? 0.12 : 0.055), base = r - deep, h = w / 2;
  // Полотно шины и покатые плечи.
  b.lathe([[base, -h * 0.74], [base, h * 0.74]], n, GROOVE);
  for (const s of [-1, 1]) {
    const side = (pts: [number, number][], c: number) => b.lathe((s > 0 ? pts : [...pts].reverse()).map(([q, y]) => [q, y * s]), n, c);
    side([[base, h * 0.74], [r * 0.9, h * 0.94], [r * 0.8, h * 1.02], [r * 0.7, h * 0.96]], C.tyre);
    // Валик на боковине: по нему видно, что это резина, а не обод.
    side([[r * 0.7, h * 0.96], [r * 0.675, h * 1.0], [r * 0.645, h * 0.92]], BLOCK);
    if (type === 'armor') {
      side([[r * 0.7, h * 1.0], [r * 0.66, h * 1.16], [r * 0.3, h * 1.3], [0.001, h * 1.32]], 0x6d7678);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; b.cyl(r * 0.05, r * 0.05, h * 0.12, Math.cos(a) * r * 0.54, s * h * 1.24, Math.sin(a) * r * 0.54, C.brass, 6); }
      continue;
    }
    const rim = field ? 0x6a4236 : STEEL;
    // Закраина обода, ручей под ней и выпуклая штамповка с отверстиями.
    side([[r * 0.645, h * 0.92], [r * 0.625, h * 1.0], [r * 0.59, h * 0.94]], rim);
    side([[r * 0.59, h * 0.94], [r * 0.55, h * 0.42]], WELL);
    side([[r * 0.55, h * 0.42], [r * 0.46, h * 0.52], [r * 0.32, h * 0.8], [r * 0.25, h * 0.8]], rim);
    side([[r * 0.25, h * 0.8], [r * 0.21, h * 0.62], [0.001, h * 0.62]], rim);
    const holes = few ? 6 : 8, slope = Math.atan2(h * 0.28, r * 0.14);
    for (let i = 0; i < holes; i++) { const a = ((i + 0.5) / holes) * TAU; b.cyl(r * 0.062, r * 0.062, 0.02, Math.cos(a) * r * 0.405, s * h * 0.645, Math.sin(a) * r * 0.405, HOLE, few ? 5 : 7, 0, -a, -s * slope); }
    b.cyl(r * 0.075, r * 0.075, h * 0.3, 0, s * h * 0.72, 0, WELL, 8); if (few) continue;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; b.cyl(r * 0.03, r * 0.03, h * 0.16, Math.cos(a) * r * 0.15, s * h * 0.68, Math.sin(a) * r * 0.15, HOLE, 5); }
  }
  // Протектор: у вездеходной шины косые грунтозацепы ёлочкой, у дорожной шашки по краям и сплошное ребро зигзагом посередине.
  const m = few ? 14 : field ? 14 : 22, step = (TAU * r) / m;
  for (let i = 0; i < m; i++) for (const s of [-1, 1]) {
    const a = ((i + (s > 0 ? 0.5 : 0)) / m) * TAU, q = r - deep * 0.6, put = (long: number, thick: number, y: number, skew: number, c: number, f = a) => b.block(long, deep * 1.2, thick, Math.cos(f) * q, y, Math.sin(f) * q, f, skew, c);
    if (field) { put(h * 1.02, step * 0.34, s * h * 0.46, s * 0.5, BLOCK); continue; }
    put(h * 0.5, step * 0.62, s * h * 0.62, 0, BLOCK);
    if (!few) put(h * 0.42, step * 0.5, s * h * 0.17, s * 0.55, 0x23201d, a + step * 0.2 / r);
  }
  return b;
}
/** Колесо с осью вдоль y, обе стороны одинаковые: одна и та же модель стоит слева и справа. */
function make(r: number, w: number, type: WheelId): Builder {
  const b = new Builder(), h = w / 2, field = type === 'field', n = 12, deep = r * (field ? 0.1 : 0.045), base = r - deep, rim = type === 'armor' ? 0x5f686a : field ? 0x6a4236 : 0x74776f;
  b.lathe([[r * 0.58, -h * 0.82], [r * 0.84, -h], [base, -h * 0.62], [base, h * 0.62], [r * 0.84, h], [r * 0.58, h * 0.82]], n, C.tyre, true);
  for (const s of [-1, 1]) {
    const side = (pts: [number, number][], c: number, k = n) => b.lathe((s > 0 ? pts : [...pts].reverse()).map(([q, y]) => [q, y * s]), k, c, true);
    if (type === 'armor') { side([[r * 0.68, h * 0.9], [r * 0.3, h * 1.18], [0.001, h * 1.18]], rim, 8); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.39; b.cyl(r * 0.06, r * 0.06, h * 0.14, Math.cos(a) * r * 0.46, s * h * 1.08, Math.sin(a) * r * 0.46, C.brass, 5); } continue; }
    side([[r * 0.58, h * 0.82], [r * 0.5, h * 0.4], [r * 0.24, h * 0.72], [0.001, h * 0.72]], rim);
    for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; b.cyl(r * 0.06, r * 0.06, 0.02, Math.cos(a) * r * 0.37, s * h * 0.57, Math.sin(a) * r * 0.37, HOLE, 5, 0, -a, -s * Math.atan2(h * 0.32, r * 0.26)); }
    b.cyl(r * 0.09, r * 0.09, h * 0.2, 0, s * h * 0.76, 0, WELL, 6);
  }
  // Крупные шашки: по одной на грань шины, левые и правые вразбежку.
  const q = base * Math.cos(Math.PI / n) + deep * 0.5;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = ((i + (s > 0 ? 0.5 : 0)) / n) * TAU, d = s > 0 ? q : q + base * (1 - Math.cos(Math.PI / n)); b.block(h * (field ? 1.0 : 0.72), deep * 1.3, r * (field ? 0.17 : 0.27), Math.cos(a) * d, s * h * (field ? 0.5 : 0.42), Math.sin(a) * d, a, field ? s * 0.45 : 0, BLOCK); }
  return b;
}
const made = new Map<string, THREE.BufferGeometry>();
/** Колесо машины с осью вдоль x. У одинаковых машин модель общая. */
export function wheelGeo(r: number, w: number, type: WheelId = 'road'): THREE.BufferGeometry {
  const key = `${r}:${w}:${type}`, old = made.get(key); if (old) return old;
  const g = make(r, w, type === 'track' ? 'road' : type).turn(0, 0, X).weather(-r, r * 2, 0.3).geo(); made.set(key, g); return g;
}
/** Отдельное колесо для обстановки гаража: axle это направление оси. На машинах запасок нет, решение по отзыву. */
export const spare = (b: Builder, r: number, w: number, x: number, y: number, z: number, axle: 'x' | 'y' | 'z') => b.join(make(r, w, 'road'), x, y, z, axle === 'z' ? X : 0, 0, axle === 'x' ? X : 0);
