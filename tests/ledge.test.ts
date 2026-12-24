import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { gateOf } from '../src/sim/lands';
import { Route } from '../src/sim/route';
import { newBrain, steerTo } from '../src/sim/ai';
import { loadGame, newGame, newVehicle, type GameState } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
import type { OwnKind } from '../src/sim/data';

beforeAll(() => RAPIER.init());
const start = (kind: OwnKind = 'light') => { const s = newGame(1921); s.high = true; s.garage = [newVehicle(kind)]; const g = gateOf('high', 'north'); s.pos = { x: g.x + 60, z: g.z, yaw: 1.57 }; return s; };
const make = (s: GameState) => { const g = new Game(RAPIER, s, 5); g.bandits = false; g.prologue.skip?.(); g.dialog = null; g.mode = 'drive'; return g; };
/** Едет по точкам дороги и считает, сколько раз сорвалась. */
function ride(g: Game, speed: number, back = false) {
  const L = g.terrain.ledge!, pts = back ? [...L.pts].reverse() : L.pts, b = newBrain('travel'); const [a, n] = [pts[2]!, pts[6]!]; g.player.place(a.x, a.z, Math.atan2(n.x - a.x, n.z - a.z), g.terrain); let at = 4, falls = 0, t = 0;
  for (; t < 200 * 60 && at < pts.length - 2; t++) { while (at < pts.length - 2 && dist2(pts[at]!, g.player.pos) < 9) at++; if (g.mode !== 'drive') { g.dialog = null; g.mode = 'drive'; } g.step(steerTo(g, g.player, b, pts[at]!.x, pts[at]!.z, speed, DT)); for (const e of g.drain()) if (e.type === 'fall') falls++; }
  return { done: at >= pts.length - 2, falls, sec: t / 60 };
}
describe('горная дорога', () => {
  it('идёт по склону: полотно ровное, с одной стороны скала, с другой обрыв', () => {
    const g = make(start()), T = g.terrain, L = T.ledge!; let deep = 0;
    L.rows.forEach((r, i) => {
      if (r.k < 0.99) return; const h = (s: number) => T.height(r.x + r.nx * s, r.z + r.nz * s); expect(Math.abs(h(r.half - 0.3) - r.y)).toBeLessThan(0.6); expect(Math.abs(h(0.3 - r.half) - r.y)).toBeLessThan(0.6); expect(h(r.half + 1.5) - r.y, `скала ${i}`).toBeGreaterThan(3); expect(r.y - h(-r.half - 2), `обрыв ${i}`).toBeGreaterThan(5); deep = Math.max(deep, r.y - h(-r.half - 16));
      const n = L.rows[i + 1]!; expect(Math.abs(n.y - r.y) / 4).toBeLessThan(0.22);
    });
    expect(deep).toBeGreaterThan(20); for (const p of T.props) if (p.r > 0) { const r = T.nearestRoad(p.x, p.z); if (r?.road.id === 'ledge') expect(r.d, p.kind).toBeGreaterThan(3 + p.r * 0.5); } expect(T.nearestRoad(L.rows[70]!.x, L.rows[70]!.z, true)?.road.id).not.toBe('ledge'); g.world.free();
  });
  it('по ней проезжают все машины в обе стороны', () => {
    for (const k of ['light', 'medium', 'inspector', 'mammoth', 'juggernaut'] as OwnKind[]) for (const back of [false, true]) { const g = make(start(k)), r = ride(g, 11, back); console.log(k, back ? 'обратно' : 'туда', r.done, r.sec.toFixed(0), 'с, сорвалась', r.falls); expect(r.done).toBe(true); expect(r.falls).toBe(0); g.world.free(); }
  }, 120000);
  it('сорвавшаяся машина не гибнет: лебёдка возвращает её на дорогу с повреждениями', () => {
    for (const hp of [200, 20]) {
      const g = make(start()), L = g.terrain.ledge!, r = L.rows[58]!, p = g.player; p.place(r.x, r.z, Math.atan2(-r.nx, -r.nz), g.terrain); for (let i = 0; i < 30; i++) g.step(idle()); p.state.hp = hp; let fell = false, low = 1e9; for (let i = 0; i < 12 * 60 && !fell; i++) { g.step({ ...idle(), throttle: 1 }); low = Math.min(low, p.pos.y); for (const e of g.drain()) if (e.type === 'fall') fell = true; }
      expect(fell).toBe(true); expect(r.y - low).toBeGreaterThan(8); expect(L.on(p.pos.x, p.pos.z)).toBe(true); expect(Math.abs(p.pos.y - r.y)).toBeLessThan(4); expect(p.state.hp).toBeLessThan(hp === 200 ? 160 : 21); expect(p.state.hp).toBeGreaterThanOrEqual(hp === 200 ? 100 : 20); expect(g.mode).toBe('drive'); for (let i = 0; i < 60; i++) g.step(idle()); expect(L.on(p.pos.x, p.pos.z)).toBe(true); g.world.free();
    }
  });
  it('ящик лежит наверху, сохранение на уступе загружается, путь на карте её знает', () => {
    const g = make(start()), L = g.terrain.ledge!, f = g.terrain.finds.find((k) => k.n === 900)!; expect(L.on(f.x, f.z)).toBe(true); expect(g.things.some((t) => t.kind === 'box' && dist2(t, f) < 1)).toBe(true); const r = L.rows[55]!; g.player.place(r.x, r.z, 0, g.terrain); for (let i = 0; i < 60; i++) g.step(idle()); expect(Math.abs(g.player.pos.y - r.y)).toBeLessThan(2.5);
    const h = make(loadGame(JSON.parse(JSON.stringify(g.state)))!); for (let i = 0; i < 60; i++) h.step(idle()); expect(Math.abs(h.player.pos.y - r.y)).toBeLessThan(2.5); const way = new Route().find(g.terrain, L.pts[30]!, L.pts.at(-1)!); expect(way.length).toBeGreaterThan(20); g.world.free(); h.world.free();
  });
});
