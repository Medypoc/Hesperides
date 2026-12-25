/** Баобабы, тотемы, сценки на полянах, щиты и указатели. */
import { describe, expect, it } from 'vitest';
import { Terrain } from '../src/sim/terrain';
import { DECOR, KINDS } from '../src/sim/decor';
import { TOWNS } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
const LAND = { home: new Terrain(), high: new Terrain(1921, 'high') }, both = ['home', 'high'] as const;
const NEW = ['boulder', 'menhir', 'roller', 'portable', 'thresher', 'plough', 'shovel'];
describe('декорации', () => {
  it.each(both)('поле не ложится на дорогу: %s', (land) => { const t = LAND[land]; for (const p of t.props) if (p.kind === 'crop' || p.kind === 'fence' || p.kind === 'scarecrow') { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d, `${p.kind} ${Math.round(p.x)},${Math.round(p.z)}`).toBeGreaterThan(r.road.width / 2 + 1.5); } });
  it('баобаб стоит далеко от дороги и встречается вдвое реже, тотем редкий', () => {
    const t = LAND.high, all = t.props.filter((p) => p.kind === 'baobab'); expect(all.length).toBeGreaterThan(120); expect(all.length).toBeLessThan(170); expect(t.props.filter((p) => p.kind === 'totem').length).toBeLessThan(20);
    for (const p of all) { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d).toBeGreaterThan(r.road.width / 2 + DECOR.baobab.road - 1); for (const q of all) if (q !== p) expect(dist2(p, q)).toBeGreaterThan(DECOR.baobab.apart - 1); }
  });
  it.each(both)('на полянах есть валуны и старые машины, и ничто не стоит на дороге: %s', (land) => {
    const t = LAND[land], kinds = new Set(t.props.map((p) => p.kind)); for (const k of NEW) expect(kinds.has(k as never), k).toBe(true);
    for (const p of t.props) if (NEW.includes(p.kind)) { const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d, p.kind).toBeGreaterThan(r.road.width / 2 + 2.5); }
  });
  it.each(both)('щиты разных видов, указатели называют настоящие места: %s', (land) => {
    const t = LAND[land], boards = t.props.filter((p) => p.kind === 'billboard'), signs = t.props.filter((p) => p.kind === 'sign'), towns = t.towns.map((k) => TOWNS[k].name); expect(new Set(boards.map((p) => p.v)).size).toBe(KINDS.billboard);
    let named = 0; for (const p of signs) { expect(p.say?.length).toBeGreaterThan(0); expect(p.v).toBeLessThan(KINDS.sign); if (p.say!.some((s) => towns.includes(s.text.split('|')[0]!))) named++; const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d).toBeGreaterThan(r.road.width / 2 + 0.8); } expect(named).toBeGreaterThan(9);
    // На общем холсте 96 мест для стрелок, у каждой надписи две стороны.
    expect(new Set(signs.filter((p) => p.v !== 2).flatMap((p) => p.say!.map((s) => s.text))).size * 2).toBeLessThanOrEqual(96);
  });
  it.each(both)('щиты и указатели стоят только у дорог, а щит знает ближайший город: %s', (land) => {
    const t = LAND[land], gap = (p: { x: number; z: number }) => Math.hypot(p.x, p.z);
    for (const p of t.props) if (p.kind === 'billboard' || p.kind === 'sign') { const r = t.nearestRoad(p.x, p.z); expect(r, `${p.kind} ${p.x} ${p.z}`).not.toBeNull(); expect(r!.d - r!.road.width / 2, `${p.kind} ${p.x} ${p.z}`).toBeLessThanOrEqual(DECOR.roadside); }
    for (const p of t.props) if (p.kind === 'billboard') { const by = [...t.towns].sort((a, b) => gap({ x: TOWNS[a].x - p.x, z: TOWNS[a].z - p.z }) - gap({ x: TOWNS[b].x - p.x, z: TOWNS[b].z - p.z })); expect(p.near).toBe(by[0]); }
    for (const k of t.towns) expect(t.props.filter((p) => p.kind === 'billboard' && p.near === k).length, k).toBeGreaterThan(5);
  });
});
