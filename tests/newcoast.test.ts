import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Terrain } from '../src/sim/terrain';
import { Game, DT } from '../src/sim/game';
import { useCoast } from '../src/sim/coast';

import { POIS, TOWNS } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { buyPrice, gears, rack } from '../src/sim/economy';
import { idle } from '../src/sim/vehicle';
import { newTrial } from '../src/sim/state';

let T: Terrain;
beforeAll(async () => { await RAPIER.init(); useCoast('new'); T = new Terrain(1921, 'home'); });
afterAll(() => useCoast('old'));
const ways = () => T.roads.filter((r) => r.id !== 'dirt');

describe('новое побережье', () => {
  it('карта 4,6 км, три города и «Дора», семь заправок, посёлки и пять баз', () => {
    expect(T.size).toBe(4608); expect(T.towns.sort()).toEqual(['crown', 'dora', 'port', 'wells']); expect(T.pumps).toHaveLength(7); expect(T.sites).toHaveLength(10); expect(T.bases.filter((b) => b.fort !== undefined)).toHaveLength(5);
    for (const k of ['headframe', 'breaker', 'viaduct', 'arch', 'beacon', 'manor', 'teahouse', 'sawmill', 'waterwheel', 'ropebridge'] as const) expect(T.props.some((p) => p.kind === k), k).toBe(true);
    for (const id of T.places) { const r = T.nearestRoad(POIS[id].x, POIS[id].z); expect(r, id).toBeTruthy(); }
  });
  it('кладбище над портом, хутор Ханны и посёлок на дне «Доры»', () => {
    const at = (x: number, z: number, r: number, k: string) => T.props.filter((p) => p.kind === k && dist2(p, { x, z }) < r).length, P = T.relief!.S.pit;
    expect(at(POIS.cemetery.x, POIS.cemetery.z, 40, 'cross')).toBeGreaterThan(12); expect(at(POIS.hamlet.x, POIS.hamlet.z, 40, 'house')).toBe(2);
    for (const id of ['cemetery', 'hamlet'] as const) { const d = T.nearestRoad(POIS[id].x, POIS[id].z, true)!.d; expect(d, id).toBeGreaterThan(8); expect(d, id).toBeLessThan(40); }
    expect(T.height(POIS.cemetery.x, POIS.cemetery.z)).toBeGreaterThan(T.height(TOWNS.port.x, TOWNS.port.z) + 40);
    expect(at(P.x, P.z, P.bottom, 'croft')).toBeGreaterThan(20); for (const k of ['warehouse', 'saloon', 'falsefront', 'chapel']) expect(at(P.x, P.z, 50, k), k).toBeGreaterThan(0);
  });
  it('в «Доре» работают лавка, гараж и стоянка', () => {
    const g = new Game(RAPIER, newTrial(1921)); g.bandits = false; g.enterTown('dora'); expect(g.mode).toBe('town'); expect(g.town).toBe('dora'); expect(g.state.lastTown).toBe('dora'); expect(rack(g.state, 'dora').length).toBeGreaterThan(3); expect(gears(g.state, 'dora').length).toBeGreaterThan(0); expect(buyPrice(g.state, 'dora', 'tins')).toBeGreaterThan(buyPrice(g.state, 'port', 'tins'));
    g.leaveTown(); expect(g.mode).toBe('drive'); expect(dist2(g.player.pos, TOWNS.dora)).toBeLessThan(90); g.world.free();
  });
  it('на дорогах ничего не стоит, склоны проезжие', () => {
    for (const p of T.props) if (p.r > 0 && p.kind !== 'arch' && p.kind !== 'viaduct' && p.kind !== 'ropebridge') { const r = T.nearestRoad(p.x, p.z); if (r) expect(r.d, `${p.kind} ${Math.round(p.x)},${Math.round(p.z)}`).toBeGreaterThan(r.road.width / 2 + Math.min(p.r * p.s, 1.2)); }
    for (const r of ways()) { let over = 0; for (let i = 1; i < r.pts.length; i++) { const g = Math.abs(r.pts[i]!.y - r.pts[i - 1]!.y) / dist2(r.pts[i]!, r.pts[i - 1]!); expect(g).toBeLessThan(0.27); if (g > 0.2) over++; } expect(over / r.pts.length, r.id).toBeLessThan(0.3); }
  });
  it('между любыми городами есть две разные дороги', () => {
    const big = ways(), nodes: { x: number; z: number }[] = [], node = (p: { x: number; z: number }) => { let i = nodes.findIndex((q) => dist2(q, p) < 16); if (i < 0) { nodes.push({ x: p.x, z: p.z }); i = nodes.length - 1; } return i; }, ends = big.flatMap((r) => [r.pts[0]!, r.pts.at(-1)!]), edges: [number, number][] = [];
    for (const r of big) { let from = node(r.pts[0]!); r.pts.forEach((p, i) => { if (i < 5) return; const e = ends.find((q) => dist2(q, p) < 7); if (!e) return; const n = node(e); if (n !== from) { edges.push([from, n]); from = n; } }); }
    const reach = (a: number, b: number, cut: number) => { const seen = new Set([a]), q = [a]; while (q.length) { const u = q.pop()!; edges.forEach(([x, y], i) => { if (i === cut) return; const v = x === u ? y : y === u ? x : -1; if (v >= 0 && !seen.has(v)) { seen.add(v); q.push(v); } }); } return seen.has(b); };
    for (const a of T.towns) for (const b of T.towns) if (a < b && a !== 'dora' && b !== 'dora') /* В карьер ведёт один спуск. */ for (let cut = -1; cut < edges.length; cut++) expect(reach(node(TOWNS[a]), node(TOWNS[b]), cut), `${a}-${b} без ${cut}`).toBe(true);
  });
});
/** Бот проезжает дороги настоящей физикой. Четыре части, чтобы их можно было гонять вместе. */
describe.each([0, 1, 2, 3])('дороги проезжие, часть %i', (part) => {
  it('машина нигде не застревает', { timeout: 120000 }, () => {
    useCoast('new'); const g = new Game(RAPIER, newTrial(1921)); g.bandits = false; const P = g.terrain.roads.filter((r, n) => r.id !== 'dirt' || n % 3 === 0), bad: string[] = [];
    P.forEach((r, n) => {
      if (n % 4 !== part) return; const L = r.pts; let i = 3, t = 0, still = 0; const a = L[2]!, b = L[4]!; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain);
      while (i < L.length - 5 && t < 900) {
        const p = g.player.pos, was = i; while (i < L.length - 5 && Math.hypot(L[i]!.x - p.x, L[i]!.z - p.z) < 8) i++; const q = L[i]!, want = Math.atan2(q.x - p.x, q.z - p.z) - g.player.yaw, d = Math.atan2(Math.sin(want), Math.cos(want)), v = Math.hypot(g.player.vel.x, g.player.vel.z);
        g.player.state.hp = g.player.spec.hp; g.player.state.fuel = 20; g.step({ ...idle(), throttle: v > Math.max(5, 15 - Math.abs(d) * 24) ? -0.2 : 1, steer: Math.max(-1, Math.min(1, d * 2.4)), aim: { x: q.x, y: q.y, z: q.z } }); t += DT; if (g.mode === 'town') g.leaveTown(); else if (g.mode !== 'drive') { g.dialog = null; g.mode = 'drive'; }
        still = i > was ? 0 : still + DT; if (still > 6) { bad.push(`${r.id} ${Math.round(q.x)},${Math.round(q.z)}`); i += 8; still = 0; const c = L[Math.min(i, L.length - 4)]!, e = L[Math.min(i + 2, L.length - 2)]!; g.player.place(c.x, c.z, Math.atan2(e.x - c.x, e.z - c.z), g.terrain); }
      }
      console.log(r.id, `${Math.round(L.length * r.step)} м за ${Math.round(t)} с`);
    });
    expect(bad).toEqual([]);
  });
});
