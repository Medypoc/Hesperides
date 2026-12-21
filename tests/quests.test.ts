import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { newGame, specOf } from '../src/sim/state';
import { CHARS, QUESTS, TOWNS, keys, type CharId, type QuestId } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
import { makeJob, takeJob, settle } from '../src/sim/economy';
import { Rng } from '../src/sim/rng';
beforeAll(async () => { await RAPIER.init(); });

/** Проходит задание целиком через те же разговоры, что и человек. */
function run(g: Game, id: QuestId, choice: number) {
  const Q = QUESTS[id], s = g.state, pick = (c: CharId, label: string) => {
    g.enterTown(CHARS[c].town, true); expect(g.quests.present(CHARS[c].town), `${c} не в баре`).toContain(c);
    g.bar = { char: c, line: '' }; const o = g.quests.options(c).find((x) => x.label.includes(label)); expect(o, `${id}: нет реплики «${label}»`).toBeTruthy(); expect(o!.disabled).toBeFalsy(); o!.run();
  };
  pick(Q.giver, Q.title); g.quests.options(Q.giver)[0]!.run(); expect(g.quests.status(id)).toBe('active');
  g.leaveTown();
  for (let k = 0; k < Q.stages.length; k++) {
    const st = Q.stages[s.quests[id]!.stage]!;
    if (st.type === 'goto') { g.player.place(st.x!, st.z!, 0, g.terrain); g.step({ ...idle(), aim: g.aim }); expect(g.dialog?.title).toBe(st.title); g.answer(0); }
    else if (st.type === 'kill') { g.player.place(st.x! + 40, st.z!, 0, g.terrain); g.step({ ...idle(), aim: g.aim }); const foes = g.npcs.filter((n) => n.brain.quest === id); expect(foes).toHaveLength(st.enemies!.length); for (const n of foes) g.wound(n.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos); }
    else if (st.type === 'race') { for (const p of st.points!) { g.player.place(p[0]!, p[1]!, 0, g.terrain); g.step({ ...idle(), aim: g.aim }); } }
    else { if (st.type === 'bring') s[st.what!] = st.n! + 1; pick(st.who!, Q.title); if (Q.choices && k === Q.stages.length - 1) { const o = g.quests.options(st.who!); expect(o).toHaveLength(Q.choices.length); o[choice]!.run(); } g.leaveTown(); }
  }
  expect(g.quests.status(id), id).toBe('done');
}
describe('задания', () => {
  it('все восемь проходятся до конца при любом выборе', () => {
    for (let ch = 0; ch < 3; ch++) {
      const g = new Game(RAPIER, newGame(1921), 5); g.bandits = false; g.state.time = 0.4;
      // Дела открываются по очереди: сначала сюжет, потом побочные по числу законченных.
      for (const id of [...keys(QUESTS)].sort((a, b) => (QUESTS[a].need ?? 0) - (QUESTS[b].need ?? 0))) { const m = g.state.money; run(g, id, Math.min(ch, (QUESTS[id].choices?.length ?? 1) - 1)); expect(g.state.money).toBeGreaterThanOrEqual(m - 60); }
      expect(g.quests.active()).toHaveLength(0);
    }
  }, 60000);
  it('в баре от трёх до шести человек, состав меняется', () => {
    const g = new Game(RAPIER, newGame(1921), 5), seen = new Set<string>();
    for (let d = 1; d < 25; d++) { g.state.day = d; for (const t of keys(TOWNS)) { const p = g.quests.present(t); expect(p.length).toBeGreaterThanOrEqual(3); expect(p.length).toBeLessThanOrEqual(6); expect(p.filter((c) => g.quests.mark(c)).length).toBe(keys(CHARS).filter((c) => CHARS[c].town === t && g.quests.mark(c)).length); if (t === 'port') seen.add(p.join()); } }
    expect(seen.size).toBeGreaterThan(2);
  });
  it('работа из бара берётся и оплачивается репутацией своей фракции', () => {
    for (const c of keys(CHARS)) { const s = newGame(1); s.jobs[c] = makeJob(s, c, new Rng(2)); expect(takeJob(s, c)).toBeNull(); const k = s.contracts[0]!, r = s.rep[CHARS[c].faction]; if (k.progress !== undefined) k.progress = k.need; s.scrap = 9; expect(settle(s, k.to).done, c).toHaveLength(1); expect(s.rep[CHARS[c].faction]).toBe(r + 5); }
  });
});
describe('мирные машины', () => {
  it('ездят по дорогам, не застревают и заговаривают при встрече', () => {
    const g = new Game(RAPIER, newGame(1921), 9); g.director.step = () => {}; const p = g.terrain.roads[0]!.pts[150]!; let most = 0, said = 0, moving = 0, all = 0;
    g.player.place(p.x + 7, p.z, 0, g.terrain); const who = new Set<string>(), lines = new Set<string>();
    for (let i = 0; i < 180 / DT; i++) { g.state.time = 0.5; g.player.state.fuel = specOf(g.state).tank; g.step({ ...idle(), aim: g.aim }); for (const e of g.drain()) if (e.type === 'say') { said++; who.add(e.faction); lines.add(e.text); } const cars = g.npcs.filter((n) => n.brain.tag === 'traffic'); most = Math.max(most, cars.length); if (i % 60 === 0) for (const n of cars) { all++; if (Math.abs(n.v.speed) > 2) moving++; } }
    console.log({ most, said, lines: lines.size, who: [...who], едут: +(moving / all).toFixed(2), hp: g.player.state.hp });
    expect(most).toBeGreaterThan(3); expect(said).toBeGreaterThan(4); expect(moving / all).toBeGreaterThan(0.8);
  }, 60000);
});
