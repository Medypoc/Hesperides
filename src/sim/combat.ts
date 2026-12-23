/** Формула урона и повреждение частей. */
import type { Rng } from './rng';
import type { Parts } from './state';
import { CFG } from './data';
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
/** Доля прочности части, которую снимает попадание. */
export const partDamage = (dmg: number, maxHp: number, mul: number) => (dmg / maxHp) * 2.6 * mul;

type Barrel = { power: number; pellets: number; interval: number; heat: number };
/** Урон в секунду при долгой стрельбе по такой броне. Перегрев уже учтён: горячее орудие часть времени молчит. */
export function dps(w: Barrel, armor = 0): number {
  const gain = w.heat / w.interval - CFG.heat.cool, fire = gain > 0 ? (CFG.heat.jam * CFG.heat.cool) / gain : 1;
  return (damage(w.power, armor) * w.pellets) / w.interval * (gain > 0 ? fire / (fire + CFG.heat.jam) : 1);
}
