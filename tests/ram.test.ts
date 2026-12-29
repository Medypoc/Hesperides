/** Гибель от удара: ворота, турель, бандит и громадина умирают посреди шага, а игра едет дальше. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame, newVehicle } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { BOSSES, keys } from '../src/sim/data';
beforeAll(async () => { await RAPIER.init(); });
const make = (kind: 'light' | 'medium' = 'medium') => { const s = newGame(1921); s.level = 4; s.garage[0] = { ...newVehicle(kind, ['mg']), ram: 'none' }; const g = new Game(RAPIER, s, 5); g.traffic.step = () => {}; g.director.step = () => {}; g.player.state.hp = g.player.spec.hp = 9999; return g; };
/** Разгоняет игрока вперёд и едет дальше, закрывая добычу и разговоры. */
const charge = (g: Game, sec: number, v = 22) => { const f = g.player.forward; g.player.body.setLinvel({ x: f.x * v, y: 0, z: f.z * v }, true); for (let i = 0; i < sec * 60; i++) { if (g.mode === 'dialog') { g.answer(0); continue; } if (g.mode === 'loot') { g.closeLoot(); continue; } g.step({ ...idle(), throttle: 1 }); } };
describe('таран насмерть', () => {
  it('ворота базы рушатся от удара, игра едет дальше', () => {
    const g = make(), b = g.forts.list()[1]!, p = g.forts.at(b, 0, 50); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); charge(g, 0.4, 0); const gate = g.forts.crew(1).find((k) => k.brain.post === 'gate')!; gate.v.state.hp = 5; charge(g, 4, 19); expect(gate.v.dead).toBe(true);
  });
  it('бандит погибает от удара, игра едет дальше', () => {
    for (const n of [1, 3]) for (const kind of ['jackal', 'bull'] as const) { const g = make(), r = g.terrain.roads[0]!.pts, a = r[300]!, b = r[304]!, yaw = Math.atan2(b.x - a.x, b.z - a.z); g.player.place(a.x, a.z, yaw, g.terrain); charge(g, 0.3, 0); const f = g.player.forward, P = { ...g.player.pos }; const foes = Array.from({ length: n }, (_, i) => g.spawnNpc(kind, 'bandits', P.x + f.x * (16 + i * 5), P.z + f.z * (16 + i * 5), yaw + 1.57, 'parked', 1, { tier: 0 })); charge(g, 0.7, 0); for (const k of foes) k.v.state.hp = 1; charge(g, 5); expect(foes[0]!.v.dead, `${kind} ${n}`).toBe(true); }
  });
  it('турель крепости рушится от удара', () => {
    const g = make(), b = g.forts.list()[1]!, p = g.forts.at(b, 0, 60); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); charge(g, 0.5, 0); const t = g.forts.crew(1).find((k) => k.v.state.kind === 'turret')!, q = t.v.pos, a0 = Math.atan2(b.x - q.x, b.z - q.z), from = (): [number, number, number] => [q.x + Math.sin(a0) * 9, q.z + Math.cos(a0) * 9, a0 + Math.PI]; expect(t.v.rail).toBe(true); t.v.state.hp = 2; g.player.place(...from(), g.terrain); g.player.grace = 0; charge(g, 0.3, 0); for (let i = 0; i < 6 && !t.v.dead; i++) { g.player.place(...from(), g.terrain); charge(g, 0.6, 0); charge(g, 1, 22); } expect(t.v.dead).toBe(true); charge(g, 1, 0);
  });
  it('громадина погибает от удара вместе со всеми вагонами', () => {
    for (const id of keys(BOSSES)) {
      const g = make(), s = g.state; s.level = 10; const Q = BOSSES[id].quest; if (Q) { s.quests[Q] = { stage: 0, n: 0 }; s.marks.push(`met:${id}`); } const w = g.giants.where(id), c = g.clearSpot(w.x - 30, w.z + 20, 0, 1); g.player.place(c.x, c.z, 0, g.terrain); charge(g, 0.6, 0); const list = g.giants.cars(id); expect(list.length, id).toBe(BOSSES[id].cars.length);
      for (const n of list) for (const k of n.v.segs!) { k.hp = 0; } list[0]!.v.state.hp = 1; const v = list[0]!.v;
      // Состав едет: целимся с упреждением, иначе удар придётся по вагону.
      for (let i = 0; i < 12 && !v.dead; i++) { const lead = BOSSES[id].track ? 3 + i * 1.5 : 0, q = v.toWorld({ x: v.half[0] + 7, y: 0, z: lead }), side = v.toWorld({ x: 0, y: 0, z: lead }), yaw = Math.atan2(side.x - q.x, side.z - q.z); g.player.place(q.x, q.z, yaw, g.terrain); charge(g, 0.6, 0); charge(g, 0.8, 24); } expect(v.dead, id).toBe(true); expect(g.giants.cars(id)).toHaveLength(0); charge(g, 1, 0);
    }
  }, 60000);
  it('убранная машина не роняет физику', () => { const g = make(), n = g.spawnNpc('jackal', 'bandits', g.player.pos.x + 20, g.player.pos.z, 0, 'parked', 1, { tier: 0 }); g.drop(n); n.v.free(); expect(n.v.dead).toBe(true); expect(n.v.sync(1 / 60)).toBe(0); charge(g, 0.2, 0); });
  it('у ворот и турелей нет колёс и двигателя: детали целы до самой гибели', () => {
    const g = make(), b = g.forts.list()[1]!, p = g.forts.at(b, 0, 50); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); charge(g, 0.4, 0);
    const list = g.forts.crew(1).filter((k) => k.v.rail); expect(list.length).toBeGreaterThan(1);
    for (const { v } of list) for (const side of ['front', 'side', 'rear'] as const) for (let i = 0; i < 12; i++) { v.state.hp = v.spec.hp; g.wound(v, 60, side, { x: side === 'side' ? v.half[0] : 0, y: -0.4, z: 0.5 }, 3, g.player, v.pos); expect(v.state.parts).toEqual({ engine: 1, wheelL: 1, wheelR: 1, gun: 1 }); }
  });
});
