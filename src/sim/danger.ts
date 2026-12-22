/** Опасность земель: чем дальше от Порт-Мёрси, тем злее бандиты и богаче добыча. */
import { CFG, TOWNS } from './data';
import { clamp, dist2 } from './math';
import type { Terrain } from './terrain';

/** Ступень земли от 0 до 3. Вокруг Карсон-Уэллса и Форт-Виктории держат порядок, там не выше первой. */
export function bandAt(x: number, z: number): number {
  const D = CFG.danger, b = clamp(Math.floor(dist2(TOWNS.port, { x, z }) / D.step), 0, 3);
  return dist2(TOWNS.wells, { x, z }) < D.wells || dist2(TOWNS.crown, { x, z }) < D.wells ? Math.min(b, 1) : b;
}
/** Насколько сильны здесь враги: на большой дороге на ступень спокойнее, чем вокруг. */
export const dangerAt = (t: Terrain, x: number, z: number) => clamp(bandAt(x, z) - (t.nearestRoad(x, z, true)?.road.id === 'main' ? CFG.danger.road : 0), 0, 3);
