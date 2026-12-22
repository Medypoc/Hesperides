import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { DT, Game } from '../src/sim/game';
import { RIDERS, TALES, TOWNS, WILDS, keys } from '../src/sim/data';
import { holds, loadGame, newGame, odds } from '../src/sim/state';
import { settle } from '../src/sim/economy';
import { count } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';

beforeAll(() => RAPIER.init());
const make = (seed = 3) => { const g = new Game(RAPIER, newGame(1921), seed); g.bandits = false; return g; };
const run = (g: Game, sec: number, c = {}) => { for (let i = 0; i < sec / DT; i++) { if (g.mode !== 'drive') return; g.step({ ...idle(), aim: g.aim, ...c }); } };
const parked = { handbrake: true };

describe('погода и ночь', () => {
  it('дождь портит сцепление, туман и темнота прячут, фары выдают', () => {
    const g = make(), W = g.weather; g.state.time = 0.5; const day = W.reach; W.set('rain'); run(g, 25, parked); expect(W.wet).toBeGreaterThan(0.7); expect(g.terrain.damp).toBe(W.wet);
    W.set('fog'); run(g, 16, parked); expect(W.reach).toBeLessThan(day * 0.55); W.set('clear'); run(g, 20, parked); g.state.time = 0.95; g.state.lights = true; const lit = W.reach; W.toggle(); expect(W.reach).toBeLessThan(lit * 0.55); W.shot = g.tick; expect(W.reach).toBeGreaterThan(150);
  });
  it('в темноте без фар бандит не замечает машину, которую видит днём', () => {
    const see = (time: number, lights: boolean) => { const g = make(); Object.assign(g.state, { time, lights }); g.player.place(200, 200, 0, g.terrain); const q = g.clearSpot(200, 340, 0, 1), n = g.spawnNpc('jackal', 'bandits', q.x, q.z, 3.14, 'fight', 1); return !!g.pickFoe(n.v); };
    expect(see(0.5, true)).toBe(true); expect(see(0.95, true)).toBe(true); expect(see(0.95, false)).toBe(false);
  });
  it('ночью за работу платят больше, а в городе можно переждать', () => {
    const pay = (time: number) => { const s = newGame(1); s.time = time; s.contracts = [{ id: 1, type: 'delivery', from: 'port', to: 'wells', title: '', text: '', pay: 100, xp: 10 }]; return settle(s, 'wells').done[0]!.pay; }; expect(pay(0.5)).toBe(100); expect(pay(0.95)).toBe(130);
    const g = make(); g.enterTown('port'); const d = g.state.day; g.rest(); expect(g.isNight()).toBe(true); g.rest(); expect(g.isNight()).toBe(false); expect(g.state.day).toBe(d + 1);
  });
});
describe('истории в дороге', () => {
  it('шесть коротких событий и три цепочки по три части', () => {
    const all = keys(TALES).map((k) => TALES[k]); expect(all.filter((t) => t.kind === 'event')).toHaveLength(6); const chains = new Set(all.filter((t) => t.chain).map((t) => t.chain)); expect(chains.size).toBe(3); expect(all.filter((t) => t.chain)).toHaveLength(9);
  });
  it('каждый путь цепочки проходится до конца, выбор есть всегда', () => {
    for (const chain of new Set(keys(TALES).map((k) => TALES[k].chain).filter(Boolean))) {
      const steps = keys(TALES).filter((k) => TALES[k].chain === chain), ways = (i: number, marks: string[]): number => { if (i === steps.length) return 1; const s = { ...newGame(1), marks }, list = TALES[steps[i]!].choices.filter((c) => holds(s, c.if)); expect(list.length, `${steps[i]} ${marks}`).toBeGreaterThan(0); return list.reduce((n, c) => n + ways(i + 1, c.mark ? [...marks, c.mark] : marks) + (c.fail ? ways(i + 1, c.fail.mark ? [...marks, c.fail.mark] : marks) : 0), 0); };
      expect(ways(0, []), chain).toBeGreaterThan(5);
    }
  });
  it('каждую сценку можно открыть, выбрать и поехать дальше', () => {
    const g = make(9); g.state.money = 500; g.state.scrap = 9;
    for (const id of keys(TALES)) { g.state.marks = []; const n = TALES[id].choices.length; for (let i = 0; i < n; i++) { const p = g.player.pos, t = g.tales.place(id, { x: p.x + 5, z: p.z, yaw: 0, dir: 1 }); t.use!(); expect(g.mode, id).toBe('dialog'); const o = g.dialog!.options[i]; if (!o || o.disabled) { g.removeThing(t); g.dialog = null; g.mode = 'drive'; continue; } g.answer(i); expect(g.dialog!.text.length).toBeGreaterThan(20); g.answer(0); expect(g.mode).toBe('drive'); expect(g.things.includes(t)).toBe(false); g.state.rider = null; for (const k of [...g.npcs]) g.drop(k); } }
  });
  it('продолжение приходит только через несколько дней', () => {
    const g = make(); expect(g.tales.ready('chain')).toContain('case1'); expect(g.tales.ready('chain')).not.toContain('case2'); g.state.tales.case1 = 1; expect(g.tales.ready('chain')).not.toContain('case2'); g.state.day = 3; expect(g.tales.ready('chain')).toContain('case2');
  });
  it('попутчик платит по приезде, шанс проверки растёт с навыком', () => {
    const g = make(); g.tales.seat('wounded'); const m = g.state.money; g.enterTown('wells'); expect(g.state.money).toBe(m + RIDERS.wounded.money!); expect(g.state.rider).toBeNull(); const s = newGame(1), c = { skill: 'trade' as const, base: 0.3 }, a = odds(s, c); s.skills.trade = 3; expect(odds(s, c)).toBeGreaterThan(a + 0.15);
  });
});
describe('глушь', () => {
  it('двенадцать тайников доступны, находятся по слухам и открываются один раз', () => {
    const g = make(); expect(WILDS.caches).toHaveLength(12); expect(g.wilds.spots.every((p, i) => dist2(p, WILDS.caches[i]!) < 25 && g.terrain.height(p.x, p.z) > 0.3)).toBe(true);
    for (let i = 0; i < 12; i++) expect(g.wilds.rumor()).not.toBeNull(); expect(g.wilds.rumor()).toBeNull(); expect(new Set(g.state.rumors).size).toBe(12);
    const p = g.wilds.spots[1]!; g.player.place(p.x + 4, p.z, 0, g.terrain); run(g, 1, parked); expect(g.near?.kind).toBe('cache'); const m = g.state.money; g.interact(); expect(g.mode).toBe('loot'); expect(g.state.money).toBeGreaterThan(m); expect(g.state.found).toContain('icon'); g.lootAll(); g.closeLoot(); expect(g.things.filter((t) => t.kind === 'cache')).toHaveLength(11);
    const h = new Game(RAPIER, loadGame(JSON.parse(JSON.stringify(g.state)))!, 1); expect(h.things.filter((t) => t.kind === 'cache')).toHaveLength(11);
  });
  it('у жилы набирается груз и приезжают на шум', () => {
    const g = make(5); g.state.level = 5; const t = g.things.find((k) => k.kind === 'vein')!; g.player.place(t.x + 6, t.z, 0, g.terrain); g.state.garage[0]!.hp = 1e5; g.player.spec = { ...g.player.spec, hp: 1e5 }; run(g, 1, parked); g.interact(); expect(g.wilds.dig).not.toBeNull(); let foes = 0; for (let k = 0; k < 60 && g.wilds.dig; k++) { g.state.garage[0]!.hp = 180; run(g, 1, parked); foes = Math.max(foes, g.npcs.length); if (g.mode !== 'drive') g.answer(0); }
    expect(count(g.state, 'copper')).toBeGreaterThan(3); expect(foes).toBeGreaterThan(0); expect(g.wilds.rest(0)).toBe(WILDS.dig.rest); expect(keys(TOWNS)).toHaveLength(3);
  });
});
