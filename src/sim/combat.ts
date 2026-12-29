/** Формула урона и повреждение частей. */
import type { Rng } from './rng';
import type { Parts } from './state';
export type Side = 'front' | 'side' | 'rear';
/** Урон = max(доля·A, A − B): слабое оружие слабеет, но не становится бесполезным. По игроку доля выше (`CFG.bite`): неуязвимой его машина быть не может. */
export const damage = (power: number, armor: number, floor = 0.15) => Math.max(floor * power, power - armor);

/** Какая часть пострадала: зависит от точки попадания в осях машины. */
export function hitPart(side: Side, lx: number, ly: number, lz: number, half: number[], rng: Rng): keyof Parts | null {
  if (side === 'side' && ly < 0 && Math.abs(lz) > half[2]! * 0.35 && rng.chance(0.75)) return lx > 0 ? 'wheelL' : 'wheelR';
  if (side === 'front' && rng.chance(0.4)) return 'engine';
  if (side === 'rear' && rng.chance(0.55)) return 'engine';
  if (rng.chance(0.2)) return 'gun';
  return null;
}
/** Куда именно попал игрок. Случая нет: двигатель это низ носа (решётка) и верх капота сбоку, орудие всё, что над кузовом, колёса низ борта. Выстрел просто в середину машины точным не считается. */
export function aimedPart(side: Side, lx: number, ly: number, lz: number, half: number[]): keyof Parts | null {
  const [w, h, l] = half as [number, number, number]; if (ly > h * 0.8 && Math.abs(lz) < l * 0.7) return 'gun';
  if (side === 'side' && ly < -h * 0.15 && Math.abs(lz) > l * 0.35) return lx > 0 ? 'wheelL' : 'wheelR';
  if (side === 'side' ? lz > l * 0.45 && ly > h * 0.45 : side === 'front' && ly < -h * 0.1 && Math.abs(lx) < w * 0.65) return 'engine';
  return null;
}
/** Попал ли снаряд в навесной бак. У лёгкой рамы он один, на левом борту, у средней и тяжёлой по баку с каждой стороны. Числа те же, что у модели в `rig()`. */
export function tankHit(side: Side, lx: number, ly: number, lz: number, half: number[], big: boolean): boolean {
  if (side !== 'side' || (!big && lx < 0)) return false; const y = (big ? 0.7 : 0.56) - half[1]!; return Math.abs(ly - y) < (big ? 0.5 : 0.42) && Math.abs(lz + 0.1) < (big ? 0.8 : 0.65);
}
/** Доля прочности части, которую снимает попадание. */
export const partDamage = (dmg: number, maxHp: number, mul: number) => (dmg / maxHp) * 2.6 * mul;

type Barrel = { power: number; pellets: number; interval: number; mag: number; load: number };
/** Урон в секунду, пока магазин не пуст. */
export const burst = (w: Barrel, armor = 0) => (damage(w.power, armor) * w.pellets) / w.interval;
/** Урон в секунду при долгой стрельбе по такой броне. Смена магазина уже учтена. */
export function dps(w: Barrel, armor = 0): number {
  const fire = w.mag * w.interval; return burst(w, armor) * (w.mag ? fire / (fire + w.load) : 1);
}
