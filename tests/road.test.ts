import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { DT, Game } from '../src/sim/game';
import { CFG, RIDERS, TALES, TOWNS, WILDS, keys } from '../src/sim/data';
import { fixShare, holds, loadGame, newGame } from '../src/sim/state';
import { settle } from '../src/sim/economy';
import { count, keep, stock } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';

beforeAll(() => RAPIER.init());
const make = (seed = 3) => { const g = new Game(RAPIER, newGame(1921), seed); g.bandits = false; return g; };
const run = (g: Game, sec: number, c = {}) => { for (let i = 0; i < sec / DT; i++) { if (g.mode !== 'drive') return; g.step({ ...idle(), aim: g.aim, ...c }); } };
const parked = { handbrake: true };

describe('погода и ночь', () => {
  it('дождь портит сцепление, туман и темнота прячут, фары выдают', () => {
    const g = make(), W = g.weather; g.state.garage[0]!.cab = 'heavy'; g.refit(); g.state.time = 0.5; const day = W.reach; W.set('rain'); run(g, 25, parked); expect(W.wet).toBeGreaterThan(0.7); expect(g.terrain.damp).toBe(W.wet);
    W.set('fog'); run(g, 16, parked); expect(W.reach).toBeLessThan(day * 0.55); W.set('clear'); run(g, 20, parked); g.state.time = 0.95; g.state.lights = true; const lit = W.reach; W.toggle(); expect(W.reach).toBeLessThan(lit * 0.55); W.shot = g.tick; expect(W.reach).toBeGreaterThan(150);
  });
  it('в темноте без фар бандит не замечает машину, которую видит днём', () => {
    const see = (time: number, lights: boolean) => { const g = make(); g.state.garage[0]!.cab = 'heavy'; g.refit(); Object.assign(g.state, { time, lights }); g.player.place(200, 200, 0, g.terrain); const q = g.clearSpot(200, 340, 0, 1), n = g.spawnNpc('jackal', 'bandits', q.x, q.z, 3.14, 'fight', 1); return !!g.pickFoe(n.v); };
    expect(see(0.5, true)).toBe(true); expect(see(0.95, true)).toBe(true); expect(see(0.95, false)).toBe(false);
  });
  it('ночью за работу платят столько же, а в городе можно переждать', () => {
    const pay = (time: number) => { const s = newGame(1); s.time = time; s.contracts = [{ id: 1, type: 'delivery', from: 'port', to: 'wells', title: '', text: '', pay: 100, xp: 10 }]; return settle(s, 'wells').done[0]!.pay; }; expect(pay(0.5)).toBe(100); expect(pay(0.95)).toBe(100);
    const g = make(); g.enterTown('port'); const d = g.state.day; g.rest(); expect(g.isNight()).toBe(true); g.rest(); expect(g.isNight()).toBe(false); expect(g.state.day).toBe(d + 1);
  });
});
describe('истории в дороге', () => {
  it('пять коротких событий и одна цепочка из трёх частей, без медведя и почты', () => {
    const all = keys(TALES).map((k) => TALES[k]); expect(all.filter((t) => t.kind === 'event')).toHaveLength(5); const chains = new Set(all.filter((t) => t.chain).map((t) => t.chain)); expect(chains.size).toBe(1); expect(all.filter((t) => t.chain)).toHaveLength(3); expect(keys(TALES).some((k) => /bear|post/.test(k))).toBe(false);
  });
  it('каждый путь цепочки проходится до конца, выбор есть всегда', () => {
    for (const chain of new Set(keys(TALES).map((k) => TALES[k].chain).filter(Boolean))) {
      const steps = keys(TALES).filter((k) => TALES[k].chain === chain), ways = (i: number, marks: string[]): number => { if (i === steps.length) return 1; const s = { ...newGame(1), marks }, list = TALES[steps[i]!].choices.filter((c) => holds(s, c.if)); expect(list.length, `${steps[i]} ${marks}`).toBeGreaterThan(0); return list.reduce((n, c) => n + ways(i + 1, c.mark ? [...marks, c.mark] : marks), 0); };
      expect(ways(0, []), chain).toBeGreaterThan(5);
    }
  });
  it('каждую сценку можно открыть, выбрать и поехать дальше', () => {
    const g = make(9); g.state.money = 500; keep(g.state, 'part');
    for (const id of keys(TALES)) { g.state.marks = []; const n = TALES[id].choices.length; for (let i = 0; i < n; i++) { const p = g.player.pos, t = g.tales.place(id, { x: p.x + 5, z: p.z, yaw: 0, dir: 1 }); t.use!(); expect(g.mode, id).toBe('dialog'); const o = g.dialog!.options[i]; if (!o || o.disabled) { g.removeThing(t); g.dialog = null; g.mode = 'drive'; continue; } g.answer(i); expect(g.dialog!.text.length).toBeGreaterThan(20); g.answer(0); expect(g.mode).toBe('drive'); expect(g.things.includes(t)).toBe(false); g.state.rider = null; for (const k of [...g.npcs]) g.drop(k); } }
  });
  it('продолжение приходит только через несколько дней', () => {
    const g = make(); expect(g.tales.ready('chain')).toContain('case1'); expect(g.tales.ready('chain')).not.toContain('case2'); g.state.tales.case1 = 1; expect(g.tales.ready('chain')).not.toContain('case2'); g.state.day = 3; expect(g.tales.ready('chain')).toContain('case2');
  });
  it('попутчик платит по приезде', () => {
    const g = make(); g.tales.seat('wounded'); const m = g.state.money; g.enterTown('wells'); expect(g.state.money).toBe(m + RIDERS.wounded.money!); expect(g.state.rider).toBeNull();
  });
});
describe('глушь', () => {
  it('жила даёт от одной до трёх единиц, каждый раз по-разному', () => {
    const g = make(9); g.bandits = false; const t = g.things.find((k) => k.kind === 'vein')!, seen = new Set<number>(); g.player.place(t.x + 6, t.z, 0, g.terrain); for (let i = 0; i < 40; i++) { g.wilds.dig = null; g.wilds.start(0, t); seen.add(g.wilds.dig!.all); } expect([...seen].sort()).toEqual([1, 2, 3]);
  });
  it('у жилы набирается груз и приезжают на шум', () => {
    const g = make(5); g.state.level = 5; const t = g.things.find((k) => k.kind === 'vein')!; g.player.place(t.x + 6, t.z, 0, g.terrain); g.state.garage[0]!.hp = 1e5; g.player.spec = { ...g.player.spec, hp: 1e5 }; run(g, 1, parked); g.interact(); expect(g.wilds.dig).not.toBeNull(); let foes = 0; for (let k = 0; k < 60 && g.wilds.dig; k++) { g.state.garage[0]!.hp = 180; run(g, 1, parked); foes = Math.max(foes, g.npcs.length); if (g.mode !== 'drive') g.answer(0); }
    const got = count(g.state, 'copper'); expect(got).toBeGreaterThan(0); expect(got).toBeLessThanOrEqual(3); expect(foes > 0).toBe(got > 1); expect(g.wilds.rest(0)).toBe(WILDS.dig.rest); expect(keys(TOWNS)).toHaveLength(5);
  });
  it('со «Старателем» жила даёт вдвое больше', () => {
    const dig = (picks: string[]) => { const g = make(5), s = g.state; s.level = 5; s.skills.trade = 2; s.picks = picks; s.trunk = []; const t = g.things.find((k) => k.kind === 'vein')!; g.player.place(t.x + 6, t.z, 0, g.terrain); run(g, 1, parked); g.interact(); g.wilds.dig!.all = 2; for (let k = 0; k < 40 && g.wilds.dig; k++) { s.garage[0]!.hp = 180; run(g, 1, parked); if (g.mode !== 'drive') g.answer(0); } return count(s, 'copper'); };
    expect(dig(['contracts'])).toBe(2); expect(dig(['miner'])).toBe(4);
  });
});
describe('починка в дороге', () => {
  const hurt = () => { const g = make(); g.state.trunk = []; keep(g.state, 'tools'); g.state.garage[0]!.hp = 60; run(g, 1, parked); g.state.garage[0]!.hp = 60; return g; };
  it('длится три секунды и берёт инструменты только в конце', () => {
    const g = hurt(); g.fieldRepair(); run(g, CFG.fix.sec - 0.2); expect(g.state.garage[0]!.hp).toBe(60); expect(count(g.state, 'tools')).toBe(1); g.fieldRepair(); run(g, 0.4); expect(g.state.garage[0]!.hp).toBe(60 + Math.round(g.player.spec.hp * fixShare(g.state.garage[0]!.kind))); expect(count(g.state, 'tools')).toBe(0); expect(g.fixing).toBeNull(); expect(CFG.fix.sec).toBe(3);
    g.fieldRepair(); expect(g.fixing).toBeNull();
  });
  it('срывается от попадания, газа и выстрела, инструменты остаются', () => {
    const hit = hurt(); hit.fieldRepair(); run(hit, 2); hit.wound(hit.player, 10, 'rear', { x: 0, y: 0, z: -2 }, 1, null, { ...hit.player.pos }); expect(hit.fixing).toBeNull(); run(hit, 2); expect(count(hit.state, 'tools')).toBe(1); expect(hit.state.garage[0]!.hp).toBeLessThan(60);
    for (const c of [{ throttle: 1 }, { fire: true }]) { const g = hurt(); g.fieldRepair(); run(g, 2); run(g, 0.1, c); expect(g.fixing).toBeNull(); run(g, 2, parked); expect(count(g.state, 'tools')).toBe(1); expect(g.state.garage[0]!.hp).toBe(60); }
  });
  it('тушит горящую машину: огонь починку не срывает', () => { const g = hurt(); g.state.garage[0]!.hp = 100; g.ignite(g.player, 9, null); g.fieldRepair(); run(g, 3.1); expect(g.player.fire).toBe(0); expect(count(g.state, 'tools')).toBe(0); });
  it('запчастями чинят только с ремкомплектом и только без инструментов', () => {
    const g = hurt(), s = g.state; s.trunk = []; keep(s, 'part'); g.fieldRepair(); expect(g.fixing).toBeNull(); s.garage[0]!.gadget = 'patch'; keep(s, 'tools'); g.fieldRepair(); run(g, 3.1); expect([count(s, 'tools'), count(s, 'part')]).toEqual([0, 1]); s.garage[0]!.hp = 60; g.fieldRepair(); run(g, 3.1); expect(count(s, 'part')).toBe(0); expect(s.garage[0]!.hp).toBe(60 + Math.round(g.player.spec.hp * fixShare(g.state.garage[0]!.kind)));
  });
  it('металлолом из старого сохранения становится запчастями, лишнее деньгами', () => {
    const old = (scrap: number) => { const s = JSON.parse(JSON.stringify(newGame(1))); s.trunk = []; s.scrap = scrap; s.contracts = [{ id: 90, type: 'salvage', from: 'port', to: 'wells', title: 'Металл для верфи', text: 'Привезти 5 металлолома в любой город.', pay: 30, xp: 40, need: 5 }]; return loadGame(s)!; };
    const a = old(9); expect(count(a, 'part')).toBe(3); expect(stock(a, 'part')).toBe(5); expect('scrap' in a).toBe(false); expect(a.contracts[0]!.need).toBe(3); expect(a.contracts[0]!.title).toBe('Запчасти для верфи'); expect(stock(loadGame(JSON.parse(JSON.stringify(a)))!, 'part')).toBe(5);
    const b = old(800); expect(stock(b, 'part')).toBe(303); expect(b.money).toBe(newGame(1).money + 97 * 16); expect(settle(a, 'port').done).toHaveLength(1); expect(stock(a, 'part')).toBe(2);
  });
});
