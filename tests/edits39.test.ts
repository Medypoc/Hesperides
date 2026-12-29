/** Правки 0.39.1: полёт снаряда, фары стартовой кабины, карта в начале игры и знаки над людьми. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { POIS, TOWNS, WEAPONS } from '../src/sim/data';
import { lamps, newGame, newVehicle } from '../src/sim/state';
import { dist2 } from '../src/sim/math';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });
const make = (p = {}) => { const g = new Game(RAPIER, { ...newGame(1921), ...p }, 5); g.bandits = false; return g; };

describe('правки 0.39.1', () => {
  it('снаряд не исчезает в воздухе: он падает на землю около своей дальности', () => {
    const g = make(), r = g.terrain.roads[0]!.pts; let k = 40, best = 1e9; for (let i = 20; i < r.length - 90; i += 12) { const y = r.slice(i, i + 80).map((q) => q.y), d = Math.max(...y) - Math.min(...y) + g.terrain.props.filter((q) => q.r > 0 && [15, 25, 35, 45, 55, 65, 75].some((n) => { const u = n / 60, o = { x: r[i]!.x + (r[i + 60]!.x - r[i]!.x) * u, z: r[i]!.z + (r[i + 60]!.z - r[i]!.z) * u }; return dist2(q, o) < 9; })).length; if (d < best) { best = d; k = i; } }
    const a = r[k]!, b = r[k + 60]!; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); for (let i = 0; i < 60; i++) g.step({ ...idle(), handbrake: true, aim: g.aim });
    const m = { ...g.player.muzzle(0) }, far = g.player.toWorld({ x: 0, y: 0, z: 600 }), aim = { x: far.x, y: m.y, z: far.z }, last = new Map<number, { x: number; y: number; z: number }>(), top = new Map<number, number>();
    for (let i = 0; i < 6 / DT; i++) { g.step({ ...idle(), handbrake: true, aim, fire: i < 180 }); for (const q of g.shots) { last.set(q.id, { ...q.pos }); top.set(q.id, Math.max(top.get(q.id) ?? -99, q.pos.y)); } }
    const R = WEAPONS.lewis.range, ends = [...last.values()]; expect(ends.length).toBeGreaterThan(2); expect(g.shots).toHaveLength(0);
    // Часть очереди ловят деревья и столбы, остальные обязаны дойти до земли.
    const low = ends.slice(1).filter((e) => e.y - g.terrain.height(e.x, e.z) < 1.5); expect(low.length).toBeGreaterThanOrEqual(ends.length / 2); for (const e of low) { expect(dist2(e, m)).toBeGreaterThan(R * 0.55); expect(dist2(e, m)).toBeLessThan(R * 1.4); }
  });
  it('у стартовой кабины фар нет, у других есть', () => {
    const v = newVehicle('light'); expect(lamps(v)).toBe(false); expect(lamps({ ...v, cab: 'heavy' })).toBe(true); expect(lamps(newVehicle('medium'))).toBe(true);
    const g = make({ time: 0.95, lights: true }), W = g.weather, dark = W.reach; W.toggle(); expect(W.reach).toBe(dark);
  });
  it('в начале обучения порта и заправок на карте нет, они появляются, когда их увидишь', () => {
    const g = make({ intro: 0 }); g.answer(0); expect(g.fog.open(TOWNS.port)).toBe(false); expect(g.fog.town('port')).toBe(false); expect(g.terrain.pumps.some((p) => g.fog.pump(p))).toBe(false);
    const q = g.terrain.pumps[0]!; g.player.place(q.x, q.z, 0, g.terrain); for (let i = 0; i < 20; i++) g.step(idle()); expect(g.fog.pump(q)).toBe(true);
  });
  it('знак висит над головой человека и виден только вблизи', () => {
    const g = make(); g.state.level = 6; const T = g.terrain; let seen = 0;
    for (const id of T.places) { const P = POIS[id]; if (!P.who) continue; g.player.place(P.x + 6, P.z, 0, T); const s = g.quests.signs().find((k) => k.key === id); if (!s) continue; seen++; expect(T.props.some((p) => dist2(p, s) < 0.1), id).toBe(true); expect(s.up, id).toBeLessThan(7.1); g.player.place(P.x + 90, P.z, 0, T); expect(g.quests.signs().some((k) => k.key === id), id).toBe(false); }
    expect(seen).toBeGreaterThan(3); expect(WEAPONS.lewis.range).toBeGreaterThan(60);
  });
});
