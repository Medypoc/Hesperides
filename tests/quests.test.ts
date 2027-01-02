import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { depot, give, keep, loadGame, newGame, specOf, trait } from '../src/sim/state';
import { CHARS, QUESTS, TOWNS, isPlace, keys } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
import { makeJob, openOffers, takeContract, takeJob, settle } from '../src/sim/economy';
import { cheat } from '../src/sim/cheats';
import { Rng } from '../src/sim/rng';
import { Bot } from './bot';
import { followRoad } from '../src/sim/ai';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });

const still = (g: Game) => ({ ...idle(), aim: g.aim });
/** Варианты перед игроком: в дороге это диалог, в городе разговор в баре. */
/** Закрывает разговор последней доступной репликой. */
/** Переезжает в ту локацию, где лежит точка. */
function near(g: Game, p: { x: number; z: number }) { if (g.away(p)) { if (g.mode === 'town') g.leaveTown(); g.cross(g.wayOut(p)); } }
/** Нажимает реплику. Среди вариантов выбора берёт заданный, а если он недоступен, первый доступный. */
/** Длинный разговор: задаёт все вопросы, потом выбирает. Считает реплики людей. */
/** Проходит задание целиком через те же разговоры, дороги и бои, что и человек. */
describe('задания', () => {
  it('каждый открытый контракт можно взять в разговоре, и только в нём', () => {
    for (let d = 1; d < 13; d++) { const s = newGame(1921); s.level = 1 + (d % 5); s.day = d; const g = new Game(RAPIER, s, d);
      for (const t of keys(TOWNS)) {
        g.town = t; const all = openOffers(s, t).map((c) => c.id), had = g.quests.present(t).flatMap((c) => g.quests.deals(t, c).map((k) => k.id)); expect(had.sort()).toEqual(all.sort()); if (!all.length) { expect(g.quests.working(t), t).toHaveLength(1); continue; }
        const who = g.quests.present(t).find((c) => g.quests.deals(t, c).length)!, k = g.quests.deals(t, who)[0]!; expect(CHARS[who].faction).not.toBe('bandits'); s.contracts = []; s.trunk = [];
        g.quests.sit(who); const say = (l: string) => g.quests.options().find((o) => o.label.startsWith(l))!; say(`Контракт: ${k.title}`).run(); expect(g.bar!.line).toContain(k.title); say('Не сегодня').run(); expect(s.contracts).toHaveLength(0);
        say(`Контракт: ${k.title}`).run(); const yes = say('По рукам'); if (yes.disabled) { expect(yes.hint).toMatch(/Нужна|места/); continue; } yes.run(); expect(s.contracts.map((c) => c.id)).toEqual([k.id]); expect(openOffers(s, t).some((c) => c.id === k.id)).toBe(false); expect(g.quests.options().some((o) => o.label.includes('выпивк'))).toBe(false);
      } }
  }, 90000);
  it('выполненный контракт не закрывается сам: его сдают человеку в баре', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state, k = openOffers(s, 'port').find((c) => c.item && !c.via)!, cash = s.money; expect(takeContract(s, 'port', k.id)).toBeNull();
    g.enterTown(k.to); expect(s.contracts).toHaveLength(1); expect(s.money).toBe(cash);
    const who = g.quests.present(k.to).filter((c) => g.quests.due(k.to, c).length); expect(who).toHaveLength(1); g.quests.sit(who[0]!);
    g.quests.options().find((o) => o.label === `Контракт: ${k.title} — сдать`)!.run(); expect(s.contracts).toHaveLength(0); expect(s.money).toBeGreaterThan(cash); expect(s.trunk.some((i) => i.contract === k.id)).toBe(false);
  });
  it('в баре подписан тип задания, а каждое задание кончается разговором с человеком', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); g.town = 'wells'; s.quests.grave = { stage: 0, n: 0, done: true }; s.quests.well = { stage: 1, n: 0 }; g.quests.sit('doe');
    expect(g.quests.options()[0]!.label).toBe(`Основной сюжет: ${QUESTS.well.title} — завершить`);
    for (const id of keys(QUESTS)) { const l = QUESTS[id].stages.at(-1)!; expect(!!l.who || !!l.people?.every((p) => p.who && p.talk) || !!l.talk?.lines.some((x) => x[0] && x[0] !== 'you'), id).toBe(true); }
  });
  it('работа из бара берётся и оплачивается репутацией своей фракции', () => {
    for (const c of keys(CHARS)) { const s = newGame(1); s.jobs[c] = makeJob(s, c, new Rng(2)); expect(takeJob(s, c)).toBeNull(); const k = s.contracts[0]!, r = s.rep[CHARS[c].faction]; if (k.progress !== undefined) k.progress = k.need; if (k.type === 'salvage') for (let i = 0; i < k.need!; i++) keep(s, 'part'); expect(settle(s, k.to).done, c).toHaveLength(1); expect(s.rep[CHARS[c].faction]).toBe(r + 5); }
  });
});
describe('груз по заданию', () => {
  // Набитый багажник вешал игру: вынутая вещь тут же ложилась обратно, и цикл не кончался.
  for (const store of ['пустой', 'полный'] as const) it(`полный багажник и ${store} склад не вешают игру`, { timeout: 120000 }, () => {
    for (const id of keys(QUESTS)) QUESTS[id].stages.forEach((st, stage) => {
      if (!st.cargo) return; const s = newGame(1921), g = new Game(RAPIER, s, 7); while (give(s, 'part')); const n = s.trunk.length; if (store === 'полный') { while (keep(s, 'part')); while (keep(s, 'tools')); } const held = () => s.stash.length + depot(s).length, kept = held();
      s.quests[id] = { stage: stage - 1, n: 0 }; (g.quests as unknown as { advance(q: string): void }).advance(id); const box = s.trunk.filter((i) => i.quest === id).length;
      expect(s.quests[id]!.stage, id).toBe(stage); expect(s.trunk.length - box + held(), id).toBe(n + kept); expect(box, id).toBe(store === 'полный' ? 0 : 1);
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
describe('черты и сопровождение', () => {
  it('черту выключают целиком и только в городе, выбор переживает сохранение', () => {
    const s = newGame(1921); s.traits.push('carter'); const g = new Game(RAPIER, s, 5); expect(trait(s, 'pay')).toBeCloseTo(0.1); g.tame('carter'); expect(s.muted).toEqual([]);
    g.enterTown('port', true); g.tame('carter'); expect(trait(s, 'pay')).toBe(0); const back = loadGame(JSON.parse(JSON.stringify(s)))!; expect(back.muted).toEqual(['carter']); g.tame('carter'); expect(trait(s, 'pay')).toBeCloseTo(0.1); g.world.free();
    const old = JSON.parse(JSON.stringify(s)); delete old.muted; expect(loadGame(old)!.muted).toEqual([]);
  });
  it('столб света гаснет, когда фургон поехал, а метка на карте остаётся', () => {
    for (const id of keys(QUESTS)) { const i = QUESTS[id].stages.findIndex((k) => k.type === 'escort'); if (i < 0) continue; const s = newGame(1921); s.high = true; s.level = 5; s.quests[id] = { stage: i, n: 0 }; const g = new Game(RAPIER, s, 5), st = QUESTS[id].stages[i]!; near(g, { x: st.x!, z: st.z! });
      const mine = () => g.quests.targets().find((t) => t.id === id)!; expect(mine().rides, id).toBeFalsy(); g.player.place(st.x! + 8, st.z!, 0, g.terrain); for (let k = 0; k < 5; k++) g.step(still(g)); expect(mine().rides, id).toBe(true); expect(g.errands().some((e) => e.key.startsWith(`q:${id}`)), id).toBe(true); g.world.free(); }
  });
});
describe('0.38: разговоры', () => {
  it('последствия видны только с навыком «Торг» или командой, а плата вперёд видна всегда', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state, C = QUESTS.well.stages[0]!.choices!, see = () => g.quests.pick(C, () => {}); s.money = 500;
    expect(see().every((o) => !o.fx)).toBe(true); expect(see()[1]!.hint).toBe('Цена: 240 $'); expect(see()[0]!.hint).toBe('');
    cheat(g, 'последствия'); expect(see()[0]!.fx!.map((e) => e.text)).toEqual(['Компания: отношения лучше', 'Старатели: отношения хуже']); expect(see()[0]!.hint).toBe('Выполнить приказ Пайка'); cheat(g, 'последствия'); expect(see()[0]!.fx).toBeUndefined();
    s.skills.trade = 1; s.picks = ['haggle']; expect(see()[2]!.fx).toHaveLength(2); expect(see()[2]!.hint).not.toMatch(/\d/);
  });
  it('в городе за день предлагают не больше одного нового задания, и за несколько дней очередь доходит до каждого', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; s.level = 6; s.quests.grave = { stage: 0, n: 0, done: true }; s.quests.price = { stage: 0, n: 0, done: true };
    for (const t of ['port', 'wells', 'crown'] as const) { const seen = new Set<string>(), all = keys(QUESTS).filter((id) => !isPlace(QUESTS[id].giver) && CHARS[QUESTS[id].giver as keyof typeof CHARS].town === t && !QUESTS[id].lvl && id !== 'floor' && g.quests.status(id) === 'available');
      for (let d = 1; d < 12; d++) { s.day = d; const l = g.quests.present(t).flatMap((c) => g.quests.offers(c)).filter((id) => id !== 'floor'); expect(l.length).toBeLessThanOrEqual(1); l.forEach((id) => seen.add(id)); } expect([...seen].sort(), t).toEqual([...all].sort()); }
  });
  it('у каждого человека в баре есть характер и особенность, и карточка первой встречи не длиннее сорока слов', () => {
    const g = new Game(RAPIER, newGame(1921), 5); for (const c of keys(CHARS)) { const C = CHARS[c]; expect(C.temper && C.quirk, c).toBeTruthy(); expect(`${C.name} ${C.role} ${C.temper} ${C.quirk}`.split(/\s+/).length, c).toBeLessThanOrEqual(48); }
    g.quests.sit('ashworth'); expect(g.bar!.fresh).toBe(true); expect(g.bar!.line).toBe(CHARS.ashworth.hello); g.quests.sit('ashworth'); expect(g.bar!.fresh).toBe(false);
  });
});
