/** Лес, города и крупные декорации. */
import { describe, expect, it } from 'vitest';
import { Terrain, type PropKind } from '../src/sim/terrain';
import { TOWNS, keys, type TownId } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { landAt } from '../src/sim/lands';
const LAND = { home: new Terrain(), high: new Terrain(1921, 'high') };
const OWN: Record<TownId, PropKind[]> = { port: ['terrace', 'clocktower', 'cargo'], wells: ['falsefront', 'pumpjack', 'derrick'], crown: ['cottage', 'barrack', 'rampart', 'bastion'], copper: ['adobe', 'smelter', 'slag'], evergreen: ['villa', 'hedge', 'topiary', 'glasshouse'] };
describe('облик мира', () => {
  it.each(keys(TOWNS))('у города свои постройки, чужих нет: %s', (id) => {
    const here = LAND[landAt(TOWNS[id].x, TOWNS[id].z)].props.filter((p) => dist2(p, TOWNS[id]) < 125), kinds = new Set(here.map((p) => p.kind));
    for (const k of OWN[id]) expect(kinds.has(k), k).toBe(true);
    for (const o of keys(OWN)) if (o !== id) expect(kinds.has(OWN[o][0]!), `${o} в ${id}`).toBe(false);
    expect(here.filter((p) => p.kind === OWN[id][0]).length).toBeGreaterThan(24);
  });
  it.each(['home', 'high'] as const)('крупный лес идёт вдоль дорог, но между лесами есть простор: %s', (land) => {
    const t = LAND[land], tall: PropKind[] = land === 'home' ? ['fir', 'oak'] : ['saguaro', 'acacia', 'baobab', 'palm', 'hoodoo'], big = t.props.filter((p) => tall.includes(p.kind) && t.towns.every((id) => dist2(p, TOWNS[id]) > 125)); let wood = 0, all = 0;
    for (const r of t.roads) if (r.id !== 'dirt') for (let i = 12; i < r.pts.length - 12; i += 6) { all++; if (big.filter((p) => dist2(p, r.pts[i]!) < 32).length >= 4) wood++; }
    console.log(land, 'лес у дороги', Math.round((wood / all) * 100), '%, деревьев', big.length); expect(wood / all).toBeGreaterThan(0.25); expect(wood / all).toBeLessThan(0.75);
    for (const p of big) { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d).toBeGreaterThan(r.road.width / 2 + 5); }
  });
  it('на нагорье нет зелёных деревьев побережья, а на побережье кактусов', () => {
    const coast: PropKind[] = ['pine', 'tree', 'fir', 'oak', 'bush'], dry: PropKind[] = ['saguaro', 'pear', 'acacia', 'baobab', 'palm', 'termite', 'hoodoo'], has = (l: PropKind[], t: Terrain) => l.filter((k) => t.props.some((p) => p.kind === k));
    expect(has(coast, LAND.high)).toEqual([]); expect(has(dry, LAND.high)).toEqual(dry); expect(has(dry, LAND.home)).toEqual([]);
    // Пустыня на севере, саванна на юге.
    const mid = (k: PropKind) => { const l = LAND.high.props.filter((p) => p.kind === k); return l.reduce((a, p) => a + p.z, 0) / l.length; }; expect(mid('saguaro')).toBeLessThan(-300); expect(mid('acacia')).toBeGreaterThan(300);
  });
  it('в стене форта есть проезд для каждой дороги', () => {
    const t = LAND.home, wall = t.props.filter((p) => p.kind === 'rampart'); expect(wall.length).toBeGreaterThan(24);
    for (const r of t.roads) for (const p of r.pts) for (const w of wall) if (dist2(p, w) < 30) { const dx = p.x - w.x, dz = p.z - w.z, a = Math.abs(dx * Math.cos(w.rot) - dz * Math.sin(w.rot)), b = Math.abs(dx * Math.sin(w.rot) + dz * Math.cos(w.rot)); expect(a > 6.1 + r.width / 2 - 1 || b > 1.2 + r.width / 2 - 1, `${Math.round(p.x)},${Math.round(p.z)}`).toBe(true); }
  });
});
