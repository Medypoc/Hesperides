/** Переход между локациями: тоннель, сохранение по обе стороны, контракт через гору и заезд по пути. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { POIS, TOWNS, keys } from '../src/sim/data';
import { loadGame, newGame, type Contract } from '../src/sim/state';
import { followRoad, newBrain } from '../src/sim/ai';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });
const make = (s = newGame(1921)) => { const g = new Game(RAPIER, s, 5); g.bandits = false; return g; };
/** Доезжает до тоннеля по дороге и проходит его, как это делает точка входа. */
function drive(g: Game, id: 'north' | 'south') {
  const gate = g.terrain.gates.find((k) => k.id === id)!, r = g.terrain.nearestRoad(gate.x, gate.z)!, end = r.i > r.road.pts.length / 2, k = end ? r.road.pts.length - 40 : 40, a = r.road.pts[k]!, dir = end ? 1 : -1, b = r.road.pts[k + dir]!;
  g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); const brain = newBrain('travel'); Object.assign(brain, { road: r.road, roadI: k + dir * 2, roadDir: dir });
  for (let i = 0; i < 40 / DT && !g.leaving; i++) g.step(followRoad(g, g.player, brain, 16, DT)); expect(g.leaving?.id, `до тоннеля «${gate.name}» не доехали`).toBe(id); expect(g.drain().some((e) => e.type === 'gate')).toBe(true); g.cross(g.leaving!);
}
describe('тоннели', () => {
  it('туда через один тоннель, обратно через другой', () => {
    const g = make(); drive(g, 'north'); expect(g.terrain.land).toBe('high'); for (let i = 0; i < 2 / DT; i++) g.step(idle()); expect(g.leaving).toBeNull(); expect(g.player.pos.y).toBeGreaterThan(g.terrain.height(g.player.pos.x, g.player.pos.z) - 0.5);
    expect(g.things.filter((t) => t.kind === 'poi')).toHaveLength(8); expect(g.forts.list()).toHaveLength(3); expect(g.giants.known('train' as never)).toBe(false);
    drive(g, 'south'); expect(g.terrain.land).toBe('home'); expect(dist2(g.player.pos, TOWNS.crown)).toBeLessThan(700); expect(g.things.filter((t) => t.kind === 'poi')).toHaveLength(10);
  });
  it('сохранение открывается там, где стояла машина, а старое сохранение без новых полей живёт', () => {
    const g = make(); g.cross(g.terrain.gates[0]!); g.enterTown('copper'); const s = loadGame(JSON.parse(JSON.stringify(g.state)))!, h = make(s); expect(h.terrain.land).toBe('high'); h.enterTown('copper'); expect(h.state.offers.copper.length).toBeGreaterThan(1);
    const old = JSON.parse(JSON.stringify(newGame(3))); delete old.trail; delete old.offers.copper; delete old.offers.evergreen; delete old.market.copper; delete old.market.evergreen; const o = make(loadGame(old)!); o.enterTown('wells'); expect(o.state.trail.at(-1)).toBe('wells'); expect(o.state.market.evergreen).toEqual({});
  });
  it('цель за горой ведёт к тоннелю, а груз принимают на той стороне', () => {
    const g = make(), s = g.state, c: Contract = { id: 900, type: 'delivery', from: 'wells', to: 'copper', title: 'Проба', text: '', item: 'crate', pay: 100, xp: 10, via: 'semaphore' }; s.contracts = [c]; s.track = 'cargo'; const at = g.goal()!; expect(g.terrain.gates.some((k) => dist2(k, at) < 1)).toBe(true); expect(at.name).toContain(POIS.semaphore.name);
    g.cross(g.wayOut(POIS.semaphore)); expect(dist2(g.goal()!, POIS.semaphore)).toBeLessThan(1); g.enterTown('copper'); expect(s.contracts).toHaveLength(1); g.leaveTown();
    g.player.place(POIS.semaphore.x, POIS.semaphore.z, 0, g.terrain); for (let i = 0; i < 30; i++) g.step(idle()); expect(c.seen).toBe(true); expect(dist2(g.goal()!, TOWNS.copper)).toBeLessThan(1); if (g.dialog) g.answer(g.dialog.options.length - 1); g.enterTown('copper'); expect(s.contracts).toHaveLength(1); g.quests.hand(c.id); expect(s.contracts).toHaveLength(0);
  });
  it('на нагорье стреляют, проигрывают и возвращаются в ближний город', () => {
    const g = make(); g.cross(g.terrain.gates[1]!); g.player.place(TOWNS.evergreen.x + 300, TOWNS.evergreen.z + 300, 0, g.terrain); g.player.state.hp = 0; g.step(idle()); expect(g.mode).toBe('town'); expect(g.town).toBe('evergreen'); expect(keys(TOWNS)).toContain(g.state.lastTown);
  });
});
