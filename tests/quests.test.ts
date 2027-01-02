import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { depot, give, holds, keep, loadGame, newGame, specOf, trait, xpFor } from '../src/sim/state';
import { CFG, CHARS, EPILOGUE, POIS, QUESTS, TOWNS, isPlace, keys, type QuestId, type Who } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
import { addVehicle, makeJob, openOffers, takeContract, takeJob, settle } from '../src/sim/economy';
import { cheat } from '../src/sim/cheats';
import { Rng } from '../src/sim/rng';
import { Bot } from './bot';
import { followRoad } from '../src/sim/ai';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });

const s0 = () => newGame(1921);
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
  // Короткий разговор нескольких человек: дослушиваем до ответов.
  while (g.dialog?.log && options(g).length === 1 && options(g)[0]!.label === 'Дальше') g.answer(0);
  const l = options(g), o = typeof what === 'string' ? l.find((x) => x.label.includes(what)) : l[what] && !l[what]!.disabled && l[what]!.label !== 'Ехать дальше' ? l[what] : l.find((x) => !x.disabled);
  expect(o, `${id}: нет реплики «${what}» среди: ${l.map((x) => x.label).join(', ')}`).toBeTruthy(); expect(o!.disabled, `${id}: «${o!.label}» недоступна`).toBeFalsy(); o!.run();
}
/** Длинный разговор: задаёт все вопросы, потом выбирает. Считает реплики людей. */
function converse(g: Game, id: QuestId, what: string | number) {
  expect(g.dialog?.log, `${id}: разговор не начался`).toBeTruthy(); const now = () => { const q = g.state.quests[id]!; return `${q.stage}:${q.met?.length ?? 0}`; }, at = now();
  for (let k = 0; g.dialog && !g.state.quests[id]!.done && now() === at; k++) {
    if (k > 60) throw new Error(`${id}: разговор не кончается`); const o = g.dialog!.options, ask = o.findIndex((x) => x.kind === 'ask'), skip = o.findIndex((x) => x.kind === 'skip');
    if (skip >= 0) g.answer(k % 2 ? skip : 0); else if (ask >= 0) g.answer(ask); else if (o.length === 1) g.answer(0); else press(g, id, typeof what === 'string' && !o.some((x) => x.label.includes(what)) ? 0 : what);
  }
}
/** Проходит задание целиком через те же разговоры, дороги и бои, что и человек. */
function run(g: Game, id: QuestId, choice: string | number) {
  g.quests.every = true;
  const Q = QUESTS[id], s = g.state; s.trunk = s.trunk.filter((i) => i.quest || i.contract); if (Q.lvl) { s.level = Math.max(s.level, Q.lvl); g.quests.chain(); } else { if (id === 'lesson') s.quests.lesson = { stage: 0, n: 0 }; else { approach(g, g.quests.giver(id)); press(g, id, Q.title); if (g.dialog?.log && s.quests[id]) { converse(g, id, choice); leave(g); } else press(g, id, 'Взяться'); } } expect(g.quests.status(id), id).toBe('active');
  for (let guard = 0; g.quests.status(id) === 'active' && guard < 14; guard++) {
    const at = s.quests[id]!.stage, st = Q.stages[at]!, last = at === Q.stages.length - 1, mine = () => g.npcs.filter((n) => n.brain.quest === id && !n.v.ally);
    if (st.people) { for (const p of [...st.people].reverse()) if (holds(s, p.if)) { approach(g, p.who); press(g, id, Q.title); converse(g, id, choice); leave(g); } expect(s.quests[id]!.done || s.quests[id]!.stage > at, `${id}: свидетели`).toBe(true); continue; }
    if (st.type === 'talk' || st.type === 'bring') {
      if (st.type === 'bring') for (let i = 0; i < st.n!; i++) keep(s, 'part');
      if (st.talk) { approach(g, st.who!); if (g.mode === 'town') press(g, id, QUESTS[id].title); converse(g, id, choice); leave(g); expect(s.quests[id]!.done || s.quests[id]!.stage > at, `${id}: этап ${at}`).toBe(true); continue; }
      approach(g, st.who!); press(g, id, Q.title); if (last ? Q.choices : st.choices) press(g, id, choice); leave(g);
    } else {
      leave(g); if (g.mode === 'town') g.leaveTown(); g.player.state.hp = g.player.spec.hp; g.player.state.fuel = g.player.spec.tank;
      if (st.spots) { near(g, st.spots[0]!); for (const k of [2, 0, 1]) { const o = st.spots[k]!; expect(g.quests.targets().filter((t) => t.id === id).length, id).toBeGreaterThan(0); g.player.place(o.x, o.z, 0, g.terrain); g.step(still(g)); expect(g.dialog!.speaker, id).toBe(o.name); leave(g); } continue; }
      near(g, st.points ? { x: st.points[0]![0]!, z: st.points[0]![1]! } : { x: st.x!, z: st.z! });
      if (st.type === 'race') for (const q of st.points!) { g.player.place(q[0]!, q[1]!, 0, g.terrain); g.step(still(g)); }
      else { g.player.place(st.x! + (st.type === 'goto' ? 0 : st.type === 'boss' ? -40 : 40), st.z!, 0, g.terrain); if (st.night) { s.time = 0.4; g.step(still(g)); expect(g.dialog, `${id}: днём никого`).toBeNull(); s.time = 0.95; } g.step(still(g)); if (st.night) s.time = 0.4; }
      if (st.type === 'escape') { g.player.place(st.x!, st.z!, 0, g.terrain); g.step(still(g)); expect(g.guard.on, id).toBe(true); g.player.place(st.exit![0], st.exit![1], 0, g.terrain); g.step(still(g)); expect(g.guard.on, id).toBe(false); }
      if (st.type === 'goto' && st.talk) converse(g, id, choice); else if (st.type === 'goto') { expect((g.dialog as { title: string } | null)?.title, id).toBe(st.title); press(g, id, st.choices ? choice : 0); }
      if (st.type === 'kill') { expect(mine(), id).toHaveLength(st.enemies!.length); for (const n of mine()) g.wound(n.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, n.v.pos); }
      if (st.type === 'boss') { for (let i = 0; i < 25 && !g.dialog; i++) g.step(still(g)); converse(g, id, 0); leave(g); g.step(still(g)); expect(g.giants.awake, id).toBe(st.boss); const n = g.giants.cars(st.boss!)[0]!; for (const k of n.v.segs!) g.wound(n.v, 9999, 'side', k.at, 1, g.player, n.v.pos); for (let i = 0; i < 9 && !n.v.dead; i++) g.wound(n.v, 9999, 'side', { x: 0, y: -9, z: 0 }, 1, g.player, n.v.pos); g.step(still(g)); }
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
      const g = new Game(RAPIER, newGame(1921), 5); g.bandits = false; g.state.time = 0.4; g.state.money = 400; g.state.level = 6; let ended = false; const free = () => keys(QUESTS).filter((id) => g.quests.status(id) === 'available' || (QUESTS[id].lvl && g.quests.status(id) === 'active')).sort((a, b) => Number(!!QUESTS[a].ending) - Number(!!QUESTS[b].ending) || ['vigil', 'floor'].indexOf(b) - ['vigil', 'floor'].indexOf(a)); run(g, 'lesson', ch); all.add('lesson');
      for (let id = free()[0]; id; id = free()[0]) { run(g, id, ch); all.add(id); ended ||= g.drain().some((e) => e.type === 'ending'); }
      expect(g.quests.active()).toHaveLength(0); expect(g.quests.doneCount('story'), `выбор ${ch}`).toBe(10); expect(g.state.ending).toBeTruthy(); expect(EPILOGUE.endings[g.state.ending!], g.state.ending!).toBeTruthy(); ends.add(g.state.ending!);
      expect(ended).toBe(true); expect(EPILOGUE.heroes.map((l) => g.quests.told(l)).filter(Boolean).length).toBeGreaterThan(4); console.log(ch, g.state.ending, g.quests.doneCount(), g.state.marks.join(' '));
    }
    expect([...ends].sort()).toEqual(['act2:stay', 'act2:take']); expect([...all].sort()).toEqual([...keys(QUESTS)].sort());
  }, 120000);
  it('в каждом сюжетном разговоре не меньше пяти реплик, а у каждой главы есть выбор', () => {
    for (const id of keys(QUESTS)) { const Q = QUESTS[id]; if (Q.kind !== 'story') continue; const all = Q.stages.flatMap((s) => s.people ?? [s]); expect(all.some((s) => (s.choices?.length ?? 0) > 1), id).toBe(true); for (const s of all) if (s.talk) { expect([...s.talk.lines, ...(s.talk.more ?? [])].length, `${id}: ${s.talk.title}`).toBeGreaterThanOrEqual(4); if (s.type === 'talk') expect(s.talk.lines.filter((l) => l[0]).length, `${id}: ${s.talk.title}`).toBeGreaterThan(5); for (const c of s.choices ?? []) expect(c.mark || c.money || c.text, id).toBeTruthy(); } }
  });
  it('между главами нет долгой пустой прокачки', () => {
    // Опыт только за главы: остаток до следующей не больше двенадцати обычных контрактов.
    const story = keys(QUESTS).filter((k) => QUESTS[k].lvl); let xp = 0; for (const id of story) { let need = 0; for (let l = 1; l < QUESTS[id].lvl!; l++) need += xpFor(l); const gap = Math.max(0, need - xp); expect(gap, id).toBeLessThan(65 * 12); xp += gap + QUESTS[id].xp; }
  });
  it('Председатель не занимается мелочами и сам ничего не подписывает', () => { const all = JSON.stringify(QUESTS); expect(all).not.toMatch(/подпись Председателя/); expect(JSON.stringify(QUESTS.ink)).not.toContain('Председател'); expect(JSON.stringify(QUESTS.ink.choices)).toContain('Пайк'); expect(JSON.stringify(QUESTS.price)).toContain('канцелярия'); });
  it('глава начинается сама с нужного уровня, а скрытый город появляется на карте в последней', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; g.quests.chain(); expect(g.quests.active().map(([id]) => id)).toEqual(['grave']); expect(g.quests.known('gorge')).toBe(false);
    for (const id of ['grave', 'well'] as const) s.quests[id] = { stage: 0, n: 0, done: true }; g.quests.chain(); expect(g.quests.status('price')).toBe('locked'); expect(g.quests.coming()).toBe('price'); s.level = 2; g.quests.chain(); expect(g.quests.status('price')).toBe('active');
    s.quests.hidden = { stage: 0, n: 0 }; expect(g.quests.known('gorge')).toBe(true);
  });
  it('страж догоняет, давит и не пробивается пулями, но от него можно уехать', () => {
    const g = new Game(RAPIER, newGame(1921), 5), T = g.terrain, r = T.roads[0]!.pts, a = r[200]!, b = r[204]!; g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), T); g.guard.wake({ x: a.x + 300, z: a.z });
    const hp = g.player.state.hp, d0 = dist2(g.guard.pos, g.player.pos); expect(d0).toBeGreaterThan(80); for (let i = 0; i < 30 / DT && g.mode === 'drive' && g.player.state.hp === hp; i++) g.step(still(g)); expect(g.player.state.hp).toBeLessThan(hp); expect(g.player.state.hp).toBeGreaterThan(0);
    expect(g.guard.blocks({ ...g.guard.pos, y: g.guard.pos.y + 8 })).toBe(true); expect(g.guard.blocks({ x: g.guard.pos.x + 20, y: g.guard.pos.y, z: g.guard.pos.z })).toBe(false); expect(CFG.guard.fast * 3.6).toBeLessThan(specOf(s0()).vmax);
  });
  it('снимки делают в любом порядке, видны все точки, старое сохранение продолжается с тех же снимков', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; g.bandits = false; s.quests.photos = { stage: 0, n: 0, shot: [] }; s.track = 'q:photos'; const st = QUESTS.photos.stages[0]!, all = () => g.errands().filter((e) => e.key.startsWith('q:photos'));
    expect(all()).toHaveLength(3); expect(new Set(all().map((e) => e.key)).size).toBe(3); expect(g.quests.goalText('photos')).toContain('0 из 3'); const far = all()[2]!; s.track = far.key; expect(dist2(g.goal()!, far)).toBeLessThan(1);
    g.player.place(far.x, far.z, 0, g.terrain); g.step(still(g)); leave(g); expect(all()).toHaveLength(2); expect(s.track).toBe('q:photos'); expect(g.quests.goalText('photos')).toContain('1 из 3');
    for (let i = 0; i < 4; i++) { const o = newGame(1); o.quests.photos = { stage: i, n: 0 }; const q = loadGame(JSON.parse(JSON.stringify(o)))!.quests.photos!; expect(q.shot).toEqual([0, 1, 2].slice(0, i)); expect(QUESTS.photos.stages[q.stage]!.type).toBe(i > 2 ? 'talk' : 'shots'); expect(loadGame(JSON.parse(JSON.stringify({ ...o, quests: { photos: q } })))!.quests.photos).toEqual(q); } expect(st.spots).toHaveLength(3);
  });
  it('похититель льва ждёт далеко от цирка', () => { const st = QUESTS.lion.stages[0]!; expect(dist2({ x: st.x!, z: st.z! }, POIS.circus)).toBeGreaterThan(500); });
  it('каждая проверка открывается ровно на нужном числе очков и доводит дело до конца', () => {
    let n = 0; for (const id of keys(QUESTS)) for (const c of [...(QUESTS[id].choices ?? []), ...QUESTS[id].stages.flatMap((s) => s.people ?? [s]).flatMap((s) => s.choices ?? [])].filter((k) => k.check)) {
      const g = new Game(RAPIER, newGame(1921), 5), s = g.state; g.bandits = false; s.money = 400; s.level = 6; s.pass = true; s.rep.british = 20; const Q = QUESTS[id];
      for (let k: QuestId | null = Q.after; k; k = QUESTS[k].after) s.quests[k] = { stage: 0, n: 0, done: true }; for (const r of (Q.if ?? '').split('&')) if (r.startsWith('q:')) s.quests[r.slice(2) as QuestId] = { stage: 0, n: 0, done: true }; else if (r && r[0] !== '!') s.marks.push(r);
      for (const k of keys(QUESTS)) if ((Q.need || Q.branches) && k !== id) s.quests[k] = { stage: 0, n: 0, done: true };
      const k = c.check!; s.skills[k.skill] = k.need - 1; expect(g.quests.pick([c], () => {})[0]!.disabled, id).toBe(true); s.skills[k.skill] = k.need; expect(g.quests.pick([c], () => {})[0]!.disabled, id).toBe(false); run(g, id, c.label); expect(s.marks, id).toContain(c.mark); n++;
    }
    expect(n).toBe(15);
  }, 60000);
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
  for (const store of ['пустой', 'полный'] as const) it(`полный багажник и ${store} склад не вешают игру`, () => {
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
describe('дыра в полу', () => {
  it('Амос рассказывает о ней в баре, после ремонта у Осипа её больше никто не видит', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; g.bandits = false; expect(g.quests.present('port')).not.toContain('amos'); s.quests.grave = { stage: 0, n: 0, done: true }; expect(g.quests.present('port')).toContain('amos');
    run(g, 'floor', 'Взять деньги'); expect(s.marks).toContain('floor:fixed'); const seen = (id: QuestId, word: RegExp) => QUESTS[id].stages.flatMap((k) => k.talk?.lines ?? []).filter((l) => word.test(l[1]) && holds(s, l[2])).map((l) => l[1]);
    expect(seen('deadwater', /дыр/)).toHaveLength(1); expect(seen('deadwater', /дыр/)[0]).toContain('новый лист'); expect(seen('passage', /[Дд]ыру в полу/)).toHaveLength(1); expect(seen('passage', /обещал рассказать/)).toHaveLength(1);
  });
  it('если Амос погиб раньше ремонта, задание даёт Осип, а сюжет до ремонта говорит о дыре по-прежнему', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; for (const k of ['grave', 'well', 'price', 'offer', 'shards', 'ledgerbook', 'passage'] as const) s.quests[k] = { stage: 0, n: 0, done: true }; s.marks.push('amos:dead');
    expect(g.quests.present('port')).not.toContain('amos'); expect(g.quests.status('floor')).toBe('available'); expect(g.quests.giver('floor')).toBe('osip'); expect(QUESTS.deadwater.stages.flatMap((k) => k.talk?.lines ?? []).filter((l) => /дыру в полу/.test(l[1]) && holds(s, l[2]))).toHaveLength(1);
    run(g, 'floor', 'Взять деньги'); expect(s.marks).toContain('floor:fixed');
  });
  it('купил другую машину: задание пропадает, и взятое, и невзятое, и в старом сохранении', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); s.quests.grave = { stage: 0, n: 0, done: true }; expect(g.quests.status('floor')).toBe('available'); expect(g.quests.accept('floor')).toBeNull();
    addVehicle(s, 'medium'); g.quests.chain(); expect(s.quests.floor).toBeUndefined(); expect(g.quests.status('floor')).toBe('locked'); g.quests.sit('amos'); expect(g.bar!.line).not.toContain('должен');
    const old = JSON.parse(JSON.stringify(s)); old.marks = []; old.quests.floor = { stage: 1, n: 0 }; const b = new Game(RAPIER, loadGame(old)!, 5); b.quests.chain(); expect(b.state.quests.floor).toBeUndefined();
  });
});
describe('«Три свидетеля»', () => {
  const at = (stage: number, marks: string[] = []) => { const s = newGame(1921); s.level = 5; for (const k of ['grave', 'well', 'price', 'offer'] as const) s.quests[k] = { stage: 0, n: 0, done: true }; s.quests.shards = { stage, n: 0 }; s.marks.push(...marks); return loadGame(JSON.parse(JSON.stringify(s)))!; };
  const offers = (g: Game, c: 'doe' | 'sam') => g.quests.present('wells').includes(c) && (g.quests.sit(c), g.quests.options().some((o) => o.label.includes('Три свидетеля')));
  it('задание сдают только одному: мисс Доу, а без неё Тихому Сэму', () => {
    const g = new Game(RAPIER, at(2), 5); g.enterTown('wells', true); expect([offers(g, 'doe'), offers(g, 'sam')]).toEqual([true, false]);
    approach(g, 'doe'); press(g, 'shards', 'Три свидетеля'); converse(g, 'shards', 'Берегите'); leave(g); expect(g.state.quests.shards!.done).toBe(true); expect(offers(g, 'sam')).toBe(false); g.world.free();
    const h = new Game(RAPIER, at(2, ['doe:sold']), 5); h.enterTown('wells', true); h.quests.chain(); expect([offers(h, 'doe'), offers(h, 'sam')]).toEqual([false, true]); h.world.free();
  });
  it('свидетелей расспрашивают в любом порядке: видны все, сделанный пропадает, последний закрывает главу', () => {
    const s = at(0), g = new Game(RAPIER, s, 5), q = s.quests.shards!, all = () => g.errands().filter((e) => e.key.startsWith('q:shards')); expect(q.met).toEqual([]); expect(all()).toHaveLength(3); expect(g.quests.goalText('shards')).toContain('0 из 3');
    s.track = all()[1]!.key; approach(g, 'moritz'); expect(g.quests.options().find((o) => o.label.includes('Три свидетеля'))!.label).toContain('взять'); press(g, 'shards', 'Три свидетеля'); converse(g, 'shards', 'Я останусь'); leave(g);
    expect(q.met).toEqual(['moritz']); expect(s.track).toBe('q:shards'); expect(all()).toHaveLength(2); expect(g.quests.options().some((o) => o.label.includes('Три свидетеля'))).toBe(false);
    const back = loadGame(JSON.parse(JSON.stringify(s)))!; expect(back.quests.shards!.met).toEqual(['moritz']);
    approach(g, 'doe'); press(g, 'shards', 'Три свидетеля'); converse(g, 'shards', 'Берегите'); leave(g); expect(q.done).toBeFalsy();
    approach(g, 'hargreave'); expect(g.quests.options().find((o) => o.label.includes('Три свидетеля'))!.label).toContain('завершить'); press(g, 'shards', 'Три свидетеля'); converse(g, 'shards', 0); leave(g); expect(q.done).toBe(true); g.world.free();
  });
  it('сразу после разговора с Пайком Харгрейв в том же баре отвечает об экспедиции', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); g.bandits = false; s.level = 3; for (const k of ['grave', 'well', 'price'] as const) s.quests[k] = { stage: 0, n: 0, done: true };
    run(g, 'offer', 0); g.enterTown('port', true); expect(s.quests.shards).toBeTruthy(); expect(g.quests.present('port')).toContain('hargreave'); g.quests.sit('hargreave'); expect(g.quests.options().some((o) => o.label.includes('Три свидетеля'))).toBe(true); g.world.free();
  });
  it('ночь у парохода: по желанию, только в темноте, рядом с портом, а после тоннеля поздно', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); g.bandits = false; for (const k of ['grave', 'well', 'price', 'offer'] as const) s.quests[k] = { stage: 0, n: 0, done: true };
    const st = QUESTS.vigil.stages[0]!; expect(QUESTS.vigil.kind).toBe('branch'); expect(g.quests.status('vigil')).toBe('available'); expect(s.quests.vigil).toBeUndefined(); expect(dist2({ x: st.x!, z: st.z! }, TOWNS.port)).toBeLessThan(500); expect(g.terrain.props.some((p) => p.kind === 'wreckship' && dist2(p, { x: st.x!, z: st.z! }) < 25)).toBe(true);
    expect(JSON.stringify(st.talk)).not.toMatch(/искал воду|находил воду/); expect(JSON.stringify(st.talk)).toMatch(/любопытн/i); expect(JSON.stringify(st.talk)).toMatch(/храбр/);
    s.quests.vigil = { stage: 0, n: 0 }; s.marks.push('a:passage'); s.quests.passage = { stage: 0, n: 0 }; g.quests.chain(); expect(s.quests.vigil).toBeUndefined(); expect(g.quests.status('vigil')).toBe('locked'); g.world.free();
  });
  it('старые сохранения: ночлег с Амосом засчитан, начатый закрывает разговор с Пайком', () => {
    const load = (fn: (s: ReturnType<typeof s0>) => void) => { const s = s0(); s.quests.grave = { stage: 0, n: 0, done: true }; fn(s); return loadGame(JSON.parse(JSON.stringify(s)))!; };
    const a = load((s) => { s.quests.offer = { stage: 1, n: 0 }; }); expect(a.quests.offer!.done).toBe(true); expect(a.quests.vigil).toBeUndefined();
    const b = load((s) => { s.quests.offer = { stage: 0, n: 0, done: true }; s.marks.push('amos:song'); }); expect(b.quests.vigil!.done).toBe(true);
    const c = load((s) => { s.quests.shards = { stage: 1, n: 0 }; }); expect(c.quests.shards).toMatchObject({ stage: 0, met: ['hargreave'] });
  });
  it('старое сохранение, которое ждало Сэма после мисс Доу, закрывает главу само', () => { const g = new Game(RAPIER, at(3, ['shard:doe']), 5); g.quests.chain(); expect(g.state.quests.shards!.done).toBe(true); g.world.free(); });
  it('до нагорья никто не знает ни о Страже, ни о яблоке, а нанимателя не называют', () => {
    for (const id of ['grave', 'well', 'price', 'offer', 'shards', 'ledgerbook', 'passage'] as const) expect(JSON.stringify(QUESTS[id]), id).not.toMatch(/Страж|яблок|продлева|древн[а-я]+ машин/);
    expect(JSON.stringify(QUESTS.shards)).not.toMatch(/Председател/);
  });
  it('герой на войне не был, отца зовут Джозеф, а по имени героя на побережье зовёт только Амос', () => {
    const coast = ['grave', 'well', 'price', 'offer', 'shards', 'ledgerbook', 'passage'] as const; expect(JSON.stringify(QUESTS)).not.toMatch(/Эдвард Хейл|на войне/i); expect(JSON.stringify(QUESTS.grave)).toContain('Джозеф Хейл');
    for (const id of coast) for (const st of QUESTS[id].stages.flatMap((k) => k.people ?? [k])) for (const [who, text] of [...(st.talk?.lines ?? []), ...(st.talk?.ask ?? []).flatMap((q) => q.a), ...(st.choices ?? []).flatMap((c) => c.then ?? [])]) if (/Эдвард/.test(text)) expect(who, text).toBe('amos');
  });
  it('последние слова Амосу запоминаются, и старое сохранение без них загружается', () => {
    const list = QUESTS.passage.stages[1]!.choices!; expect(list.map((c) => c.also)).toEqual(['amos:forgiven', 'amos:late', 'amos:silent']);
    for (const c of list) { const s = newGame(1921), g = new Game(RAPIER, s, 5); g.quests.pick([c], () => {})[0]!.run(); expect(s.marks).toEqual(expect.arrayContaining(['amos:dead', c.also!])); expect(c.then!.filter((l) => l[0] === 'amos'), c.label).toHaveLength(1); g.world.free(); }
    const old = newGame(1921); old.high = true; old.quests.grave = { stage: 0, n: 0, done: true }; old.quests.passage = { stage: 3, n: 0 }; old.marks.push('amos:dead', 'hat:seat'); const back = loadGame(JSON.parse(JSON.stringify(old)))!; expect(back.quests.passage!.stage).toBe(3); expect(back.marks).toContain('amos:dead');
  });
  it('у каждого варианта в конце разговора с Харгрейвом есть и выгода, и цена', () => { for (const c of QUESTS.shards.stages[0]!.people![0]!.choices!) expect(c.hint).toMatch(/\+.*(−|не будет)/); });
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
  it('красного масла в истории больше нет, за героем следит радиомодуль', () => { const all = JSON.stringify(QUESTS) + JSON.stringify(CHARS); expect(all).not.toMatch(/красн\S+ масл|масл\S+[^.]{0,20} красн/i); expect(all).toContain('радиомодуль'); });
});
