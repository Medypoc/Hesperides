import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { give, keep, newGame, specOf } from '../src/sim/state';
import { CHARS, EPILOGUE, POIS, QUESTS, TOWNS, isPlace, keys, type QuestId, type Who } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
import { makeJob, openOffers, takeJob, settle } from '../src/sim/economy';
import { Rng } from '../src/sim/rng';
import { Bot } from './bot';
import { followRoad } from '../src/sim/ai';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });

const still = (g: Game) => ({ ...idle(), aim: g.aim });
/** Варианты перед игроком: в дороге это диалог, в городе разговор в баре. */
const options = (g: Game) => (g.mode === 'dialog' ? g.dialog!.options.map((o, i) => ({ ...o, run: () => g.answer(i) })) : g.quests.options());
/** Закрывает разговор последней доступной репликой. */
function leave(g: Game) { for (let k = 0; g.dialog; k++) { if (k > 12) throw new Error(`разговор не кончается: ${g.dialog.title}: ${g.dialog.options.map((o) => o.label).join(', ')}`); g.answer(g.dialog.options.findLastIndex((o) => !o.disabled)); } }
/** Переезжает в ту локацию, где лежит точка. */
function near(g: Game, p: { x: number; z: number }) { if (g.away(p)) { if (g.mode === 'town') g.leaveTown(); g.cross(g.wayOut(p)); } }
function approach(g: Game, c: Who) {
  leave(g); near(g, isPlace(c) ? POIS[c] : TOWNS[CHARS[c].town]);
  if (isPlace(c)) { if (g.mode === 'town') g.leaveTown(); g.player.place(POIS[c].x, POIS[c].z, 0, g.terrain); g.quests.visit(c); }
  else { g.enterTown(CHARS[c].town, true); expect(g.quests.present(CHARS[c].town), `${c} не в баре`).toContain(c); g.quests.sit(c); }
}
/** Нажимает реплику. Среди вариантов выбора берёт заданный, а если он недоступен, первый доступный. */
function press(g: Game, id: QuestId, what: string | number) {
  const l = options(g), o = typeof what === 'string' ? l.find((x) => x.label.includes(what)) : l[what] && !l[what]!.disabled && l[what]!.label !== 'Ехать дальше' ? l[what] : l.find((x) => !x.disabled);
  expect(o, `${id}: нет реплики «${what}» среди: ${l.map((x) => x.label).join(', ')}`).toBeTruthy(); expect(o!.disabled, `${id}: «${o!.label}» недоступна`).toBeFalsy(); o!.run();
}
/** Проходит задание целиком через те же разговоры, дороги и бои, что и человек. */
function run(g: Game, id: QuestId, choice: string | number) {
  const Q = QUESTS[id], s = g.state; s.trunk = s.trunk.filter((i) => i.quest || i.contract); approach(g, Q.giver); press(g, id, Q.title); press(g, id, 'Взяться'); expect(g.quests.status(id), id).toBe('active');
  for (let guard = 0; g.quests.status(id) === 'active' && guard < 14; guard++) {
    const at = s.quests[id]!.stage, st = Q.stages[at]!, last = at === Q.stages.length - 1, mine = () => g.npcs.filter((n) => n.brain.quest === id && !n.v.ally);
    if (st.type === 'talk' || st.type === 'bring') {
      if (st.type === 'bring') for (let i = 0; i < st.n!; i++) keep(s, 'part');
      approach(g, st.who!); press(g, id, Q.title); if (last ? Q.choices : st.choices) press(g, id, choice); leave(g);
    } else {
      leave(g); if (g.mode === 'town') g.leaveTown(); g.player.state.hp = g.player.spec.hp; g.player.state.fuel = g.player.spec.tank;
      near(g, st.points ? { x: st.points[0]![0]!, z: st.points[0]![1]! } : { x: st.x!, z: st.z! });
      if (st.type === 'race') for (const q of st.points!) { g.player.place(q[0]!, q[1]!, 0, g.terrain); g.step(still(g)); }
      else { g.player.place(st.x! + (st.type === 'goto' ? 0 : 40), st.z!, 0, g.terrain); g.step(still(g)); }
      if (st.type === 'goto') { expect((g.dialog as { title: string } | null)?.title, id).toBe(st.title); press(g, id, st.choices ? choice : 0); }
      if (st.type === 'kill') { expect(mine(), id).toHaveLength(st.enemies!.length); for (const n of mine()) g.wound(n.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos); }
      if (st.type === 'chase') { const n = mine()[0]!; expect(n, id).toBeTruthy(); g.wound(n.v, n.v.spec.hp * 0.7, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos); if (g.dialog) press(g, id, st.choices ? choice : 0); }
      if (st.type === 'escort') { g.player.place(st.x! + 8, st.z!, 0, g.terrain); g.step(still(g)); const n = g.npcs.find((k) => k.brain.quest === id)!; expect(n, id).toBeTruthy(); const r = g.terrain.roads[0]!.pts, a = r[g.gate(st.to!) + (st.to === 'port' ? 12 : -12)]!; n.v.place(a.x, a.z, 0, g.terrain); n.v.sync(DT); g.player.place(a.x + 12, a.z, 0, g.terrain); g.step(still(g)); }
      leave(g);
    }
    expect(s.quests[id]!.done || s.quests[id]!.stage > at, `${id}: этап ${at} (${st.type}) не продвинулся`).toBe(true);
  }
  expect(g.quests.status(id), id).toBe('done'); expect(s.trunk.some((i) => i.quest === id), `${id}: груз остался`).toBe(false);
}
describe('задания', () => {
  it('вся история проходится до развязки при любом выборе', () => {
    const ends = new Set<string>(), all = new Set<string>();
    for (let ch = 0; ch < 5; ch++) {
      const g = new Game(RAPIER, newGame(1921), 5); g.bandits = false; g.state.time = 0.4; g.state.money = 400; if (ch) g.state.marks.push('debt:paid'); let ended = false; const free = () => keys(QUESTS).filter((id) => g.quests.status(id) === 'available').sort((a, b) => Number(!!QUESTS[a].ending) - Number(!!QUESTS[b].ending));
      for (let id = free()[0]; id; id = free()[0]) { run(g, id, ch); all.add(id); ended ||= g.drain().some((e) => e.type === 'ending'); }
      expect(g.quests.active()).toHaveLength(0); expect(g.quests.doneCount('story'), `выбор ${ch}`).toBe(ch ? 7 : 6); expect(g.state.ending).toBeTruthy(); expect(EPILOGUE.endings[g.state.ending!], g.state.ending!).toBeTruthy(); ends.add(g.state.ending!);
      expect(ended).toBe(true); expect(EPILOGUE.heroes.map((l) => g.quests.told(l)).filter(Boolean).length).toBeGreaterThan(4); console.log(ch, g.state.ending, g.quests.doneCount(), g.state.marks.join(' '));
    }
    expect(ends.size).toBeGreaterThan(2); expect([...all].sort()).toEqual([...keys(QUESTS)].sort());
  }, 120000);
  it('каждая проверка навыка доводит дело до конца и при удаче, и при провале', () => {
    let n = 0; for (const id of keys(QUESTS)) for (const c of [...(QUESTS[id].choices ?? []), ...QUESTS[id].stages.flatMap((s) => s.choices ?? [])].filter((k) => k.check)) for (const luck of [true, false]) {
      const g = new Game(RAPIER, newGame(1921), 5), s = g.state; g.bandits = false; s.money = 400; s.level = 6; const Q = QUESTS[id];
      for (let k: QuestId | null = Q.after; k; k = QUESTS[k].after) s.quests[k] = { stage: 0, n: 0, done: true }; for (const r of (Q.if ?? '').split('&')) if (r.startsWith('q:')) s.quests[r.slice(2) as QuestId] = { stage: 0, n: 0, done: true }; else if (r && r[0] !== '!') s.marks.push(r);
      for (const k of keys(QUESTS)) if ((Q.need || Q.branches) && k !== id) s.quests[k] = { stage: 0, n: 0, done: true };
      g.rng.chance = () => luck; run(g, id, c.label); expect(s.marks, `${id} ${luck}`).toContain(luck ? c.mark : c.fail!.mark); n++;
    }
    expect(n).toBeGreaterThan(23);
  }, 60000);
  it('в баре от трёх до шести человек, состав меняется', () => {
    const g = new Game(RAPIER, newGame(1921), 5), seen = new Set<string>();
    for (let d = 1; d < 25; d++) { g.state.day = d; for (const t of keys(TOWNS)) { const p = g.quests.present(t); expect(p.length).toBeGreaterThanOrEqual(3); expect(p.length).toBeLessThanOrEqual(6); expect(p.filter((c) => g.quests.mark(c)).length).toBe(keys(CHARS).filter((c) => CHARS[c].town === t && g.quests.mark(c)).length); if (t === 'port') seen.add(p.join()); } }
    expect(seen.size).toBeGreaterThan(2);
  });
  it('каждый открытый контракт можно взять в разговоре, и только в нём', () => {
    for (let d = 1; d < 13; d++) { const s = newGame(1921); s.level = 1 + (d % 5); s.day = d; const g = new Game(RAPIER, s, d);
      for (const t of keys(TOWNS)) {
        g.town = t; const all = openOffers(s, t).map((c) => c.id), had = g.quests.present(t).flatMap((c) => g.quests.deals(t, c).map((k) => k.id)); expect(all.length).toBeGreaterThan(0); expect(had.sort()).toEqual(all.sort());
        const who = g.quests.present(t).find((c) => g.quests.deals(t, c).length)!, k = g.quests.deals(t, who)[0]!; expect(CHARS[who].faction).not.toBe('bandits'); s.contracts = []; s.trunk = [];
        g.quests.sit(who); const say = (l: string) => g.quests.options().find((o) => o.label.startsWith(l))!; say(`Контракт: ${k.title}`).run(); expect(g.bar!.line).toContain(k.title); say('Не сегодня').run(); expect(s.contracts).toHaveLength(0);
        say(`Контракт: ${k.title}`).run(); const yes = say('По рукам'); if (yes.disabled) { expect(yes.hint).toMatch(/Нужна|места/); continue; } yes.run(); expect(s.contracts.map((c) => c.id)).toEqual([k.id]); expect(openOffers(s, t).some((c) => c.id === k.id)).toBe(false); expect(g.quests.options().some((o) => o.label.includes('выпивк'))).toBe(false);
      } }
  });
  it('работа из бара берётся и оплачивается репутацией своей фракции', () => {
    for (const c of keys(CHARS)) { const s = newGame(1); s.jobs[c] = makeJob(s, c, new Rng(2)); expect(takeJob(s, c)).toBeNull(); const k = s.contracts[0]!, r = s.rep[CHARS[c].faction]; if (k.progress !== undefined) k.progress = k.need; if (k.type === 'salvage') for (let i = 0; i < k.need!; i++) keep(s, 'part'); expect(settle(s, k.to).done, c).toHaveLength(1); expect(s.rep[CHARS[c].faction]).toBe(r + 5); }
  });
});
describe('груз по заданию', () => {
  // Набитый багажник вешал игру: вынутая вещь тут же ложилась обратно, и цикл не кончался.
  for (const store of ['пустой', 'полный'] as const) it(`полный багажник и ${store} склад не вешают игру`, () => {
    for (const id of keys(QUESTS)) QUESTS[id].stages.forEach((st, stage) => {
      if (!st.cargo) return; const s = newGame(1921), g = new Game(RAPIER, s, 7); while (give(s, 'part')); const n = s.trunk.length; if (store === 'полный') while (keep(s, 'part')); const kept = s.stash.length;
      s.quests[id] = { stage: stage - 1, n: 0 }; (g.quests as unknown as { advance(q: string): void }).advance(id); const box = s.trunk.filter((i) => i.quest === id).length;
      expect(s.quests[id]!.stage, id).toBe(stage); expect(s.trunk.length - box + s.stash.length, id).toBe(n + kept); expect(box, id).toBe(store === 'полный' ? 0 : 1);
    });
  });
});
describe('мирные машины', () => {
  it('за рейс попадаются от одной до трёх, выезжают издалека, едут и заговаривают', () => {
    const met: number[] = []; let said = 0, moving = 0, all = 0; const who = new Set<string>();
    for (const seed of [3, 9, 27]) {
      const g = new Game(RAPIER, newGame(1921), seed), bot = new Bot(g), ids = new Set<number>(); g.director.step = () => {}; bot.head('wells');
      for (let i = 0; i < 420 / DT && dist2(g.player.pos, TOWNS.wells) > 60; i++) {
        g.state.time = 0.5; g.player.state.fuel = specOf(g.state).tank; const old = new Set(g.npcs.map((n) => n.v.id)); g.step(followRoad(g, g.player, bot.b, g.player.spec.vmax / 3.6 * 0.85, DT));
        for (const e of g.drain()) if (e.type === 'say') { said++; who.add(e.faction); }
        for (const n of g.npcs) { if (!old.has(n.v.id) && !n.brain.camp) expect(dist2(n.v.pos, g.player.pos)).toBeGreaterThan(150); if (n.brain.met) ids.add(n.v.id); if (i % 60 === 0 && !n.v.rail && n.brain.fort === undefined) { all++; if (Math.abs(n.v.speed) > 2) moving++; } }
      }
      expect(dist2(g.player.pos, TOWNS.wells)).toBeLessThan(70); met.push(ids.size);
    }
    console.log({ met, said, who: [...who], едут: +(moving / all).toFixed(2) });
    for (const m of met) { expect(m).toBeGreaterThanOrEqual(1); expect(m).toBeLessThanOrEqual(3); } expect(said).toBeGreaterThan(2); expect(moving / all).toBeGreaterThan(0.8);
  }, 60000);
});
describe('засады', () => {
  it('бандиты появляются только вне поля зрения и чаще всего из логова', () => {
    let raids = 0, seen = 0, home = 0;
    for (const seed of [2, 8]) {
      const g = new Game(RAPIER, newGame(1921), seed), bot = new Bot(g); g.traffic.step = () => {}; const spawn = g.spawnNpc.bind(g);
      g.spawnNpc = ((...a: Parameters<Game['spawnNpc']>) => { if (a[1] === 'bandits') { raids++; if (g.sees({ x: a[2], z: a[3] })) seen++; if (g.terrain.bases.some((b) => Math.hypot(b.x - a[2], b.z - a[3]) < 40)) home++; } return spawn(...a); }) as Game['spawnNpc'];
      for (let i = 0; i < 700 / DT; i++) bot.tick();
    }
    console.log({ raids, seen, home }); expect(raids).toBeGreaterThan(5); expect(seen).toBeLessThanOrEqual(raids * 0.1); expect(home).toBeGreaterThan(raids * 0.4);
  }, 90000);
});
