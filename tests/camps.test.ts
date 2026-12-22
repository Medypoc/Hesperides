import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { WILDS } from '../src/sim/data';
import { Terrain, yard } from '../src/sim/terrain';
import { dist2 } from '../src/sim/math';
await RAPIER.init();
const T = new Terrain();
function world() {
  const s = newGame(1921); s.level = 6; const g = new Game(RAPIER, s, 7); g.player.spec.hp = 5000; g.player.state.hp = 5000; g.traffic.step = () => {}; g.director.step = () => {}; g.rivals.step = () => {}; g.giants.step = () => {}; g.player.state.fuel = 1e6;
  const run = (sec: number, each?: (t: number) => void) => { for (let i = 0; i < sec * 60; i++) { if (g.mode === 'loot') g.closeLoot(); if (g.mode === 'dialog') g.answer(0); g.player.state.hp = 5000; g.step({ ...idle(), aim: { x: 0, y: 0, z: 0 }, handbrake: true }); each?.(i / 60); } };
  return { g, s, run };
}
describe('1.4: лагеря', () => {
  it('стоят далеко от дорог, у каждого свой просёлок до большой дороги', () => {
    for (const b of T.bases) {
      const l = b.lane!.pts, near = Math.min(...T.roads.filter((r) => r.id !== 'dirt').flatMap((r) => r.pts.map((p) => dist2(p, b)))); expect(near, `${b.kind} ${b.x}`).toBeGreaterThan(105);
      expect(dist2(l[0]!, b)).toBeLessThan(yard(b)); expect(Math.min(...T.roads.filter((r) => r.id !== 'dirt').flatMap((r) => r.pts.map((p) => dist2(p, l.at(-1)!))))).toBeLessThan(5);
      for (const p of l) expect(T.riverDist(p.x, p.z)).toBeGreaterThan(18);
    }
  });
  it('дозорные ездят, а по тревоге все выбираются на просёлок и догоняют', () => {
    const { g, run } = world(), bad: string[] = [];
    for (const b of g.terrain.bases) {
      const l = b.lane!.pts, q = l.at(-3)!, a = l.at(-2)!; for (const n of [...g.npcs]) g.drop(n); g.forts.clear(); for (const t of [...g.things]) if (['wreck', 'junk', 'store'].includes(t.kind)) g.removeThing(t); g.player.place(q.x, q.z, Math.atan2(a.x - q.x, a.z - q.z), g.terrain); g.sees = () => false; run(0.7);
      const fort = b.fort !== undefined, crew = () => (fort ? g.forts.crew(b.fort!).filter((n) => !n.v.rail) : g.camps.crew(b)); const who = crew(); if (!who.length) { bad.push(`${b.kind} ${Math.round(b.x)} пусто`); continue; }
      const way = new Map(who.map((n) => [n, 0])), old = new Map(who.map((n) => [n, { ...n.v.pos }])); run(14, () => { for (const n of who) { way.set(n, way.get(n)! + dist2(n.v.pos, old.get(n)!)); old.set(n, { ...n.v.pos }); } });
      for (const [n, d] of way) if (d < 25) bad.push(`${b.kind} ${Math.round(b.x)} ${n.brain.post ?? n.brain.beat} проехал ${Math.round(d)}`);
      const back = g.terrain.nearestRoad(l.at(-1)!.x, l.at(-1)!.z, true)!; g.player.place(back.road.pts[back.i]!.x, back.road.pts[back.i]!.z, 0, g.terrain);
      if (fort) { const gate = g.forts.crew(b.fort!).find((n) => n.brain.post === 'gate')!; g.drop(gate); g.forts.raise(b.fort!); run(0.5); } else g.camps.send(b, 'проверка');
      const min = new Map(who.map((n) => [n, 1e9])); run(fort ? 50 : 26, () => { for (const n of who) min.set(n, Math.min(min.get(n)!, dist2(n.v.pos, g.player.pos))); }); for (const [n, d] of min) if (d > 75) bad.push(`${b.kind} ${Math.round(b.x)} ${n.brain.post ?? n.brain.beat} не доехал: ${Math.round(d)} ${n.brain.mood}`);
    }
    console.log(bad.join('\n')); expect(bad.length).toBeLessThan(3);
  }, 240000);
});
describe('1.4: жилы', () => {
  it('лежат у подножия гор, в стороне от дорог', () => {
    for (const d of WILDS.digs) {
      expect(Math.min(...T.roads.flatMap((r) => r.pts.map((p) => dist2(p, d)))), `${d.name} ${d.x}`).toBeGreaterThan(45); const up = (r: number) => T.height(d.x + Math.sin(d.up) * r, d.z + Math.cos(d.up) * r) - T.height(d.x, d.z); expect(Math.max(up(48), up(60)), d.name).toBeGreaterThan(14);
    }
  });
});
