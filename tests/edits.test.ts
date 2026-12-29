/** Правки по отзывам игроков, 0.36.3. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { loadGame, newGame } from '../src/sim/state';
import { CFG, POIS, PROLOGUE, QUESTS, TOWNS, keys } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';

beforeAll(async () => { await RAPIER.init(); });
const game = (f?: (s: ReturnType<typeof newGame>) => void) => { const s = newGame(5); f?.(s); return new Game(RAPIER, s); };
const run = (g: Game, sec: number) => { for (let i = 0; i < sec * 60; i++) g.step(idle()); };

describe('правки по отзывам', () => {
  it('вожак базы вступает в бой, если игрок заехал во двор, а ворота целы', () => {
    for (const b0 of [1, 2, 3, 4]) {
      const g = game(), b = g.forts.list().find((k) => k.fort === b0)!, y = { x: b.x + 6, z: b.z + 14 };
      g.player.place(b.x + 60, b.z + 60, 0, g.terrain); run(g, 2); g.player.place(y.x, y.z, 0, g.terrain); g.player.state.hp = 9999; run(g, 4);
      const boss = g.npcs.find((n) => n.brain.post === 'boss'); expect(boss, `база ${b0}`).toBeTruthy(); expect(boss!.brain.mood, `база ${b0}`).toBe('fight');
    }
  });
  it('время гонки своё у каждого отрезка и его хватает на среднем ходу', () => {
    const g = game(); for (const id of keys(QUESTS)) for (const st of QUESTS[id].stages) if (st.type === 'race' && st.points![0]![0]! < 4000) st.points!.forEach((p, i) => { if (!i) return; const q = st.points![i - 1]!, t = g.quests.lap(st, i); expect(t).toBeGreaterThanOrEqual(CFG.race.least); expect(Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!) / t, `${id} ${i}`).toBeLessThan(17); });
  });
  it('от доп. задания можно отказаться, а решённое второй раз не проходят', () => {
    const g = game(), id = keys(QUESTS).find((k) => QUESTS[k].kind === 'side' && QUESTS[k].stages[0]!.type === 'bring' && QUESTS[k].stages.length > 1) ?? 'katya';
    g.state.quests[id] = { stage: 1, n: 0 }; g.quests.quit(id); expect(g.state.quests[id]).toBeUndefined(); expect(g.state.shelved[id]!.stage).toBe(1);
    g.state.quests.grave = { stage: 0, n: 0 }; expect(g.quests.canQuit('grave')).toBe(false); g.quests.quit('grave'); expect(g.state.quests.grave).toBeTruthy();
  });
  it('отказ от контракта забирает груз и стоит репутации', () => {
    const g = game(), s = g.state; s.contracts.push({ id: 77, type: 'delivery', from: 'port', to: 'wells', title: 'Проба', text: '', pay: 1, xp: 1, item: 'crate' as never, faction: 'british' }); s.trunk.push({ uid: 99, id: 'part', x: 3, y: 0, rot: 0, contract: 77 });
    g.quit(77); expect(s.contracts.length).toBe(0); expect(s.trunk.some((i) => i.contract)).toBe(false); expect(s.rep.british).toBe(CFG.quit.rep);
  });
  it('города не видно на карте, пока игрок о нём не знает', () => {
    const g = game(); expect(g.fog.town('port')).toBe(true); expect(g.fog.town('crown')).toBe(false); g.state.track = 't:crown'; expect(g.fog.town('crown')).toBe(false); g.state.track = null; g.fog.look(TOWNS.crown, 100); expect(g.fog.town('crown')).toBe(true);
  });
  it('пробитый бак чинят в дороге', () => {
    const g = game(); run(g, 0.5); const s = g.state; g.player.state.hp = g.player.spec.hp; s.leak = true; g.fieldRepair(); expect(g.fixing).not.toBeNull(); run(g, CFG.fix.sec + 0.5); expect(s.leak).toBe(false);
  });
  it('в обучении дорога огорожена, а сам путь свободен', () => {
    const g = game((s) => { s.intro = 0; }), f = g.things.find((t) => t.kind === 'fence')!; expect(f.rails!.length).toBeGreaterThan(200);
    const road = g.gateRoad('port'), p = g.player.pos, at = g.gate('port', road), me = g.terrain.nearestRoad(p.x, p.z, true)!.i;
    for (let i = Math.min(at, me); i <= Math.max(at, me); i++) for (const [a, b, c, d] of f.rails! as [number, number, number, number][]) expect(dist2({ x: (a + c) / 2, z: (b + d) / 2 }, road.pts[i]!)).toBeGreaterThan(12);
    g.answer(1); expect(g.state.intro).toBe(-1); expect(g.things.some((t) => t.kind === 'fence')).toBe(false); expect(PROLOGUE.steps.length).toBeGreaterThan(5);
  });
  it('бандит в уроке боя появляется на огороженной дороге', () => {
    const g = game((s) => { s.intro = PROLOGUE.steps.findIndex((k) => k.id === 'fight'); }), road = g.gateRoad('port'), at = g.gate('port', road), i = at + (at < road.pts.length / 2 ? 1 : -1) * Math.round(600 / road.step), q = road.pts[i]!; g.player.place(q.x, q.z, 0, g.terrain); run(g, 12);
    const n = g.npcs.find((k) => k.brain.tag === 'lesson'); expect(n).toBeTruthy(); expect(g.terrain.nearestRoad(n!.v.pos.x, n!.v.pos.z, true)!.d).toBeLessThan(24);
  });
  it('грузовик Амоса стоит у тоннеля только в своей главе', () => {
    const g = game(); expect(g.things.some((t) => t.kind === 'block')).toBe(false); g.state.quests.passage = { stage: 0, n: 0 }; g.reveal(); const t = g.things.find((k) => k.kind === 'block')!; expect(dist2(t, g.terrain.gates.find((k) => k.id === 'north')!)).toBeLessThan(60); g.state.quests.passage.stage = 2; g.reveal(); expect(g.things.some((k) => k.kind === 'block')).toBe(false);
  });
  it('старое сохранение с кругом «Катерины» и «Последним кругом» открывается', () => {
    const s = newGame(1); s.quests.katya = { stage: 2, n: 0 }; (s.quests as Record<string, unknown>).lap = { stage: 0, n: 2 }; delete (s as { shelved?: unknown }).shelved; const t = loadGame(JSON.parse(JSON.stringify(s)))!; expect(t.quests.katya!.stage).toBe(1); expect('lap' in t.quests).toBe(false); expect(t.shelved).toEqual({}); expect(POIS.graveyard).toBeTruthy();
  });
});
