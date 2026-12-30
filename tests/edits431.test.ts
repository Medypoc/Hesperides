/** 0.43.1: семь правок по отзыву. */
import { describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { cheat } from '../src/sim/cheats';
import { newGame } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { CFG, POIS, QUESTS, TALES, TOWNS, keys, type QuestId } from '../src/sim/data';
import { Terrain } from '../src/sim/terrain';
import { Route } from '../src/sim/route';
import { dist2 } from '../src/sim/math';
await RAPIER.init();
const make = (level = 1) => { const s = newGame(1921); s.level = level; const g = new Game(RAPIER, s, 7); g.traffic.step = g.director.step = g.rivals.step = g.camps.step = () => {}; return g; };
const run = (g: Game, sec: number) => { for (let i = 0; i < sec * 60; i++) { g.player.state.hp = g.player.spec.hp; g.step({ ...idle(), handbrake: true }); } };
const O = { x: 0, y: 0, z: 0 };

describe('ответы в разговоре', () => {
  it('не больше четырёх сразу, и каждый вопрос можно задать', () => {
    const g = make(6), box = () => g.dialog, bad: string[] = []; let split = 0;
    for (const id of keys(QUESTS)) for (const [i, one] of QUESTS[id].stages.entries()) for (const st of one.people ?? [one]) {
      if (!st.talk) continue; g.dialog = null; g.mode = 'drive'; g.state.money = 9999; let done = false; const asked = new Set<string>(); g.talk.play(st.talk, st.choices, () => { done = true; });
      for (let k = 0; box() && !done && k < 90; k++) { const o = box()!.options; if (o.length > 4) bad.push(`${id} ${i}: ${o.length}`); if (o.some((x) => x.label === 'Перейти к ответу')) split++; const q = o.findIndex((x) => x.kind === 'ask' && x.label !== 'Спросить ещё'), skip = o.findIndex((x) => x.kind === 'skip'); if (q >= 0) asked.add(o[q]!.label); g.answer(q >= 0 ? q : skip >= 0 ? skip : Math.max(0, o.findIndex((x) => !x.disabled && x.label !== 'Спросить ещё'))); }
      expect(done, `${id} ${i}`).toBe(true); if (st.talk.ask && !st.talk.ask.some((a) => a.if)) expect(asked.size, id).toBe(st.talk.ask.length);
    }
    expect(bad).toEqual([]); expect(split).toBeGreaterThan(5); g.world.free();
  });
  it('к решению можно перейти сразу и вернуться к вопросам', () => {
    const g = make(), st = QUESTS.grave.stages[0]!; g.talk.play(st.talk!, st.choices, () => {}); const press = (l: string) => { const i = g.dialog!.options.findIndex((o) => o.label === l || o.kind === l); expect(i, l).toBeGreaterThanOrEqual(0); g.answer(i); }; press('skip');
    expect(g.dialog!.options.map((o) => o.kind ?? '')).toEqual(['ask', 'ask', 'ask', '']); press('Перейти к ответу'); expect(g.dialog!.options).toHaveLength(4); expect(g.dialog!.options[0]!.label).toBe(st.choices![0]!.label); press('Спросить ещё'); expect(g.dialog!.options[0]!.kind).toBe('ask'); g.world.free();
  });
  it('у картографов тоже', () => { for (const id of ['conrad', 'ines'] as const) { const g = make(); g.state.marks.push('reston:print'); g.quests.visit(id); const seen = new Set<string>(); for (let k = 0; k < 6; k++) { const o = g.dialog!.options; expect(o.length).toBeLessThan(5); const i = o.findIndex((x) => POIS[id].asks!.some((a) => a[0] === x.label)); if (i < 0) break; seen.add(o[i]!.label); g.answer(i); } expect(seen.size).toBe(POIS[id].asks!.length); g.world.free(); } });
});
describe('погоня', () => {
  const chases = keys(QUESTS).filter((id) => QUESTS[id].stages[0]!.type === 'chase');
  it.each(chases)('%s: столб гаснет с началом погони, машина исчезает после разговора', (id: QuestId) => {
    const g = make(5), s = g.state, st = QUESTS[id].stages[0]!; s.quests[id] = { stage: 0, n: 0 }; s.money = 999; g.player.place(st.x! + 300, st.z!, 0, g.terrain); const mark = () => g.quests.targets().find((t) => t.id === id)!; expect(mark().rides).toBeFalsy();
    g.player.place(st.x! + 60, st.z! + 20, 0, g.terrain); run(g, 0.2); const n = g.npcs.find((k) => k.brain.quest === id)!; expect(n.brain.tag).toBe('chase'); expect(mark().rides).toBe(true);
    g.wound(n.v, n.v.spec.hp * 0.7, 'side', O, 1, g.player, n.v.pos); expect(g.mode).toBe('dialog'); expect(g.npcs).toContain(n); for (let k = 0; g.dialog && k < 5; k++) g.answer(g.dialog.options.findIndex((o) => !o.disabled)); expect(g.mode).toBe('drive'); expect(g.npcs).not.toContain(n); run(g, 0.5); g.world.free();
  });
  it('в бою по заданию столб тоже гаснет', () => { const g = make(5), st = QUESTS.wasps.stages[0]!; g.state.quests.wasps = { stage: 0, n: 0 }; expect(g.quests.target('wasps')!.rides).toBeFalsy(); g.player.place(st.x! + 60, st.z!, 0, g.terrain); run(g, 0.2); expect(g.quests.target('wasps')!.rides).toBe(true); g.world.free(); });
});
it('мешок у торговца стоит 120 $, а со скидкой 75 $', () => { expect(TALES.cart.choices.map((c) => c.money)).toEqual([-120, -75, undefined]); });
it('команда «туман» открывает карту обеих локаций', () => { const g = make(); expect(g.fog.full).toBe(false); expect(cheat(g, 'туман').ok).toBe(true); expect(g.fog.full).toBe(true); expect(g.fog.town('crown')).toBe(true); g.cross(g.terrain.gates[0]!); expect(g.terrain.land).toBe('high'); expect(g.fog.full).toBe(true); expect(g.terrain.pumps.every((p) => g.fog.pump(p))).toBe(true); g.world.free(); });
describe('базы', () => {
  it.each([[1, true], [1, false], [9, true]] as const)('игрок уровня %i, автолевелинг %s: рядовые от 5, вожак от 7', (lv, auto) => {
    const g = make(lv); g.state.rules = { ...g.state.rules, auto };
    for (const b of g.forts.list()) { const p = g.forts.at(b, 0, 90); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); run(g, 0.5); const cars = g.forts.crew(b.fort!).filter((k) => !k.v.rail); expect(cars.length).toBeGreaterThan(1); for (const k of cars) expect(k.brain.level!).toBeGreaterThanOrEqual(k.brain.post === 'boss' ? Math.max(CFG.raid.least.boss, lv + 1) : CFG.raid.least.crew); }
    g.world.free();
  });
  it.each(['home', 'high'] as const)('в глуши, среди скал, и до каждой ведёт просёлок: %s', (land) => {
    const T = new Terrain(1921, land), big = T.roads.filter((r) => r.id !== 'dirt').flatMap((r) => r.pts);
    for (const b of T.bases.filter((k) => k.fort !== undefined)) {
      const id = `база ${b.fort}`, l = b.lane!.pts; expect(Math.min(...big.map((p) => dist2(p, b))), id).toBeGreaterThan(350); for (const t of T.towns) expect(dist2(TOWNS[t], b), id).toBeGreaterThan(500); for (const p of T.places) expect(dist2(POIS[p], b), id).toBeGreaterThan(300);
      let high = 0; for (let k = 0; k < 24; k++) if (T.height(b.x + Math.sin(k * 0.262) * 125, b.z + Math.cos(k * 0.262) * 125) - T.height(b.x, b.z) > 15) high++; expect(high, id).toBeGreaterThan(14);
      for (let i = 1; i < l.length; i++) expect(Math.abs(T.height(l[i]!.x, l[i]!.z) - T.height(l[i - 1]!.x, l[i - 1]!.z)) / 4, id).toBeLessThan(0.3); expect(Math.min(...big.map((p) => dist2(p, l.at(-1)!))), id).toBeLessThan(5);
      const way = new Route().find(T, T.towns.map((t) => TOWNS[t])[0]!, b); expect(way.filter((p) => l.some((q) => dist2(p, q) < 1)).length, `${id}: путь на карте идёт по просёлку`).toBeGreaterThan(l.length * 0.7);
    }
  });
  it('подмога по просёлку доезжает до каждой базы', () => {
    for (const high of [false, true]) { const g = make(8); if (high) g.cross(g.terrain.gates[0]!);
      for (const b of g.forts.list()) { if (!b.fort && b.fort !== 0) continue; const l = b.lane!.pts, k = Math.min(l.length - 4, Math.round((34 + CFG.raid.ride) / 4)), p = l[k]!, q = l[k - 1]!, n = g.spawnNpc('jackal', 'bandits', p.x, p.z, Math.atan2(q.x - p.x, q.z - p.z), 'travel', 1, { level: 5 }); Object.assign(n.brain, { provoked: true, camp: b, beat: 'lane', road: b.lane, roadI: k - 2, roadDir: -1, cruise: 13 }); g.player.place(b.x, b.z, 0, g.terrain); let near = 1e9; for (let i = 0; i < 60 * 40 && near > 75; i++) { run(g, 1 / 60); near = Math.min(near, dist2(n.v.pos, b)); if (n.brain.mood !== 'travel') break; } expect(near, `база ${b.fort} ${n.brain.mood}`).toBeLessThan(110); g.drop(n); }
      g.world.free(); }
  }, 120000);
});
