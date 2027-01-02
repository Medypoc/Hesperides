/** Лес, города и крупные декорации. */
import { describe, expect, it } from 'vitest';
import { Terrain, type PropKind } from '../src/sim/terrain';
import { HOUSES, TOWNS, houseOf, keys, type TownId } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { landAt } from '../src/sim/lands';
const LAND = { home: new Terrain(), high: new Terrain(1921, 'high') };
const OWN: Record<TownId, PropKind[]> = { port: ['terrace', 'clocktower', 'cargo'], wells: ['falsefront', 'pumpjack', 'derrick'], crown: ['cottage', 'barrack', 'rampart', 'bastion'], copper: ['adobe', 'smelter', 'slag'], evergreen: ['villa', 'hedge', 'topiary', 'glasshouse'], dora: ['croft'] };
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
  it.each(keys(TOWNS))('дома в городе разные, стоят вдоль улиц и не заходят друг на друга: %s', (id) => {
    const t = LAND[landAt(TOWNS[id].x, TOWNS[id].z)], homes = t.props.filter((p) => houseOf(p.kind, p.v) && dist2(p, TOWNS[id]) < 125), kind = OWN[id][0]!, own = homes.filter((p) => p.kind === kind), ways = t.ways.filter((w) => w.town === id);
    expect(new Set(own.map((p) => p.v)).size).toBe(HOUSES[kind as keyof typeof HOUSES].length); expect(homes.filter((p) => p.kind === 'saloon').length).toBe(1);
    expect(ways.filter((w) => !w.walk).length).toBeGreaterThan(2); expect(ways.filter((w) => w.walk).length).toBeGreaterThan(10);
    const inside = (p: (typeof homes)[0], x: number, z: number) => { const h = houseOf(p.kind, p.v)!, dx = x - p.x, dz = z - p.z, c = Math.cos(p.rot), s = Math.sin(p.rot); return Math.abs(dx * c - dz * s) < h.w / 2 - 0.05 && Math.abs(dx * s + dz * c) < h.d / 2 - 0.05; };
    for (const p of homes) { const h = houseOf(p.kind, p.v)!; for (const u of [-1, 0, 1]) for (const w of [-1, 0, 1]) { const a = (u * h.w) / 2, b = (w * h.d) / 2, x = p.x + a * Math.cos(p.rot) + b * Math.sin(p.rot), z = p.z - a * Math.sin(p.rot) + b * Math.cos(p.rot); for (const q of homes) if (q !== p) expect(inside(q, x, z), `${p.kind}:${p.v} и ${q.kind}:${q.v}`).toBe(false); const r = t.nearestRoad(x, z); if (r) expect(r.d).toBeGreaterThan(r.road.width / 2 + 1); } }
    for (const w of ways) if (!w.walk) for (const p of w.pts) for (const h of homes) expect(inside(h, p.x, p.z), `${h.kind}:${h.v} на улице`).toBe(false);
    console.log(id, 'домов', homes.length, 'улиц', ways.filter((w) => !w.walk).length);
  });
  it.each(keys(TOWNS))('на дорогах города ничего не лежит: %s', (id) => {
    const t = LAND[landAt(TOWNS[id].x, TOWNS[id].z)];
    for (const p of t.props) if (dist2(p, TOWNS[id]) < 125) for (const u of p.kind === 'pipe' ? [-7, -3.5, 0, 3.5, 7] : [0]) { const x = p.x + Math.cos(p.rot) * u, z = p.z - Math.sin(p.rot) * u, r = t.nearestRoad(x, z); if (r) expect(r.d, `${p.kind} на дороге`).toBeGreaterThan(r.road.width / 2 + 1); }
  });
  it('в стене форта есть проезд для каждой дороги', () => {
    const t = LAND.home, wall = t.props.filter((p) => p.kind === 'rampart'); expect(wall.length).toBeGreaterThan(24);
    for (const r of t.roads) for (const p of r.pts) for (const w of wall) if (dist2(p, w) < 30) { const dx = p.x - w.x, dz = p.z - w.z, a = Math.abs(dx * Math.cos(w.rot) - dz * Math.sin(w.rot)), b = Math.abs(dx * Math.sin(w.rot) + dz * Math.cos(w.rot)); expect(a > 6.1 + r.width / 2 - 1 || b > 1.2 + r.width / 2 - 1, `${Math.round(p.x)},${Math.round(p.z)}`).toBe(true); }
  });
});
