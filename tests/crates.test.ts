/** Ящики у развалин и перенос старых сохранений на уменьшенное нагорье. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { CFG, GOODS, POIS, TOWNS, VEHICLES, keys } from '../src/sim/data';
import { Terrain, yard } from '../src/sim/terrain';
import { loadGame, newGame, type GameState } from '../src/sim/state';
import { dist2 } from '../src/sim/math';
import { qty } from '../src/sim/trunk';
beforeAll(async () => { await RAPIER.init(); });
const box = (g: Game) => g.things.filter((t) => t.kind === 'box');

describe('ящики', () => {
  it.each(['home', 'high'] as const)('ящики лежат в стороне от больших дорог, у примет, и к каждому можно подъехать: %s', (land) => {
    const t = new Terrain(1921, land), S = t.finds.filter((f) => f.n !== 900); /* 900 лежит на горной дороге, его проверяет ledge.test.ts */ console.log(land, 'ящиков', S.length, Object.entries(S.reduce((a, p) => ({ ...a, [p.by]: (a[p.by] ?? 0) + 1 }), {} as Record<string, number>)).join(' ')); const big = t.roads.filter((r) => r.id === 'main' || r.id === 'track'), far = S.map((p) => Math.min(...big.flatMap((r) => r.pts.map((q) => dist2(q, p))))); console.log('до большой дороги, м:', far.map(Math.round).sort((a, b) => a - b).join(' ')); expect(Math.min(...far)).toBeGreaterThan(45); expect(Math.max(...far)).toBeLessThan(145);
    expect(S.length).toBeGreaterThan(17); expect(new Terrain(1921, land).finds).toEqual(t.finds);
    for (const p of S) {
      expect(t.props.filter((q) => q.r > 0 && dist2(q, p) < q.r * q.s + 1), `${p.by} ${p.x} ${p.z}`).toEqual([]); expect(t.props.filter((q) => dist2(q, p) < 16).length).toBeGreaterThan(3); const r = t.nearestRoad(p.x, p.z); if (r) expect(r.d).toBeGreaterThan(r.road.width / 2 + 2); expect(t.height(p.x, p.z)).toBeGreaterThan(0.3); expect(t.riverDist(p.x, p.z)).toBeGreaterThan(14);
      expect(t.bases.every((b) => dist2(b, p) > yard(b) + 20)).toBe(true); expect(t.towns.every((id) => dist2(TOWNS[id], p) > 120)).toBe(true); expect(keys(POIS).every((id) => dist2(POIS[id], p) > 20)).toBe(true); for (const q of S) if (q !== p) expect(dist2(p, q)).toBeGreaterThan(160);
    }
  });
  it('ящик открывают один раз, через несколько дней он появляется снова', () => {
    const g = new Game(RAPIER, newGame(1921), 5), n = box(g).length, t = box(g)[0]!; g.bandits = false; const cash = g.state.money; t.use!(); expect(g.state.money).toBeGreaterThan(cash); if (g.mode === 'loot') { g.lootAll(); g.closeLoot(); }
    expect(box(g).length).toBe(n - 1); const s = loadGame(JSON.parse(JSON.stringify(g.state)))!, h = new Game(RAPIER, s, 6); expect(box(h).length).toBe(n - 1);
    s.day += CFG.crates.rest; h.crates.fill(false); expect(box(h).length).toBe(n); expect(Object.keys(s.boxes)).toEqual([]);
  });
  it('ящики приятны, но машину на них не купить', () => {
    const g = new Game(RAPIER, newGame(1921), 5), N = box(g).length; g.bandits = false; let worth = 0, parts = 0, runs = 5;
    for (let k = 0; k < runs; k++) { for (const t of box(g)) { const m = g.state.money; t.use!(); worth += g.state.money - m; for (const i of g.loot?.items ?? []) { worth += (GOODS[i.id as 'tins']?.base ?? 0) * qty(i); if (i.id === 'part') parts += qty(i); } if (g.mode === 'loot') { g.loot!.items.length = 0; g.closeLoot(); } } g.state.day += CFG.crates.rest; g.crates.fill(false); }
    console.log('один ящик стоит', (worth / runs / N).toFixed(1), '$, запчастей на карту', (parts / runs).toFixed(1)); expect(worth / runs / N).toBeLessThan(VEHICLES.light.price / 10); expect(parts / runs).toBeLessThan(6);
  });
});

describe('нагорье уменьшили', () => {
  it('старое сохранение попадает на дорогу, груз и метка сдвигаются', () => {
    const old = newGame(1921) as Partial<GameState>; delete old.lands; delete old.boxes; Object.assign(old, { pos: { x: 11100, z: 1400, yaw: 0 }, track: 'm:7600:-1400', pile: { x: 8300, z: 1400, hours: 9, items: [] } });
    const s = loadGame(JSON.parse(JSON.stringify(old)))!; expect(s.track).toBe('m:8000:-1000'); expect([s.pile!.x, s.pile!.z].map(Math.round)).toEqual([8500, 1000]);
    const g = new Game(RAPIER, s, 5); expect(g.terrain.land).toBe('high'); expect(g.terrain.nearestRoad(s.pos.x, s.pos.z)!.d).toBeLessThan(3); expect(s.lands).toBe(3);
    const again = loadGame(JSON.parse(JSON.stringify(s)))!; expect(again.track).toBe('m:8000:-1000'); expect(again.pos.x).toBeCloseTo(s.pos.x);
  });
  it('сохранение из 1.14, где нагорье было ещё меньше, растягивается', () => {
    const s = loadGame(JSON.parse(JSON.stringify({ ...newGame(1921), lands: 2, pos: { x: 9700, z: 700, yaw: 0 }, track: 'm:8300:-700' })))!; expect(s.track).toBe('m:8000:-1000'); expect(s.pos).toMatchObject({ x: 10000, z: 1000 });
  });
  it('на побережье сохранение не меняется', () => { const old = newGame(1921) as Partial<GameState>; delete old.lands; const s = loadGame(JSON.parse(JSON.stringify(old)))!; expect(s.pos).toEqual(newGame(1921).pos); });
});
