import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { ACT1, CHARS, POIS, QUESTS, TOWNS, keys, type QuestId, type Say } from '../src/sim/data';
import { dist2 } from '../src/sim/math';
import { idle } from '../src/sim/vehicle';
import { holds, loadGame, newStory, opened } from '../src/sim/state';
import { drive } from './storybot';

beforeAll(() => RAPIER.init());

/** Отметки, которые проверяем: у каждого прохода свои решения. */
const WAYS: { name: string; want: string[]; seen: string[]; not?: string[]; say?: string }[] = [
  { name: 'подписал, забрал насос, отвёз ящик не глядя', want: ['Подписать', 'Мне придётся забрать', '«Хорошо, отвезу»', 'не открывая', 'переспросила'], seen: ['paper:signed', 'pump:taken', 'crate:given', 'agnes:named'], not: ['crate:opened'] },
  { name: 'не подписал, соврал про насос, вскрыл и прибил крышку', want: ['подписывать нет', 'насос сломан', '«Хорошо, отвезу»', 'Вскрыть', 'Забьём', 'Я знаю, что там', 'Дайте письмо', 'Нет, никто'], seen: ['paper:refused', 'pump:lied', 'crate:opened', 'crate:given', 'jenks:truth', 'agnes:letter', 'agnes:hidden'] },
  { name: 'расписка, насос в долг, винтовки в реку', want: ['Подпишу, если', 'Насос останется здесь', '«Хорошо, отвезу»', 'Вскрыть', 'Утопим'], seen: ['paper:receipt', 'pump:owe', 'crate:river'], not: ['crate:given'], say: 'перила' },
  { name: 'заплатил за насос, отдал винтовки патрулю', want: ['$', 'подписывать нет', 'Насос останется здесь', '«Хорошо, отвезу»', 'Вскрыть', 'патрулю'], seen: ['pump:paid', 'crate:patrol'], say: 'Харгрейву' },
  { name: 'отказался везти ящик', want: ['Подписать', 'насос сломан', '«Нет. Я не вожу'], seen: ['crate:refused'], not: ['crate:taken'] },
];
describe('главы 1–3 проходятся целиком', () => {
  it.each(WAYS)('$name', { timeout: 120000 }, ({ want, seen, not, say }) => {
    const g = new Game(RAPIER, newStory(1921)), rich = want[0] === '$'; const log = drive(g, want, rich);
    for (const q of ['hopes', 'stone', 'pandora'] as const) expect(g.state.quests[q]?.done, `${q} ${g.state.quests[q]?.stage}`).toBe(true);
    for (const m of seen) expect(g.state.marks, m).toContain(m); for (const m of not ?? []) expect(g.state.marks, m).not.toContain(m);
    expect(g.state.trunk.some((k) => k.quest)).toBe(false); expect(log.close).toBe(1); if (say) expect(log.lines.join(' ')).toContain(say);
    console.log(want.join(' / '), `деньги ${g.state.money}, уровень ${g.state.level}, день ${g.state.day}`); g.world.free();
  });
});
describe('тормоза на спуске', () => {
  const scene = () => { const g = new Game(RAPIER, newStory(1921)); let n = 0; while (g.dialog && n++ < 90) g.answer(g.dialog.options.findIndex((o) => o.label === '«Я уже умею»') > 0 ? 1 : 0); g.bandits = false; g.state.quests = { hopes: { stage: 5, n: 0, done: true }, stone: { stage: 8, n: 0, done: true }, pandora: { stage: 4, n: 0 } }; return g; };
  const stand = (g: Game, m: number) => { const b = g.brakes.at(), r = g.terrain.nearestRoad(b.x, b.z)!, P = r.road.pts, k = Math.round(m / r.road.step), d = P[r.i + k]!.y < P[r.i - k]!.y ? k : -k, a = P[r.i + d]!; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); };
  it('машина, которая стоит под грузовиком, его останавливает', () => {
    const g = scene(); stand(g, 24); let t = 0; for (; t < 60 * 30 && g.state.quests.pandora!.stage === 4; t++) { g.step(idle()); while (g.dialog) g.answer(0); } expect(g.state.quests.pandora!.stage).toBe(5); expect(g.player.state.hp).toBeGreaterThan(g.player.spec.hp * 0.5); console.log(`грузовик остановлен за ${Math.round(t / 60)} с, прочность ${Math.round(g.player.state.hp)} из ${g.player.spec.hp}`); g.world.free();
  });
  it('упустил грузовик: сцена начинается заново', () => {
    const g = scene(); stand(g, 24); for (let i = 0; i < 90 && !g.brakes.on; i++) { g.step(idle()); while (g.dialog) g.answer(0); } expect(g.brakes.on).toBe(true); g.player.place(g.player.pos.x + 60, g.player.pos.z, 0, g.terrain); for (let i = 0; i < 60 * 60 && g.brakes.on; i++) g.step(idle()); expect(g.state.quests.pandora!.stage).toBe(4); expect(dist2(g.player.pos, g.brakes.at())).toBeGreaterThan(20); g.world.free();
  });
});
describe('новая игра', () => {
  it('начинается на кладбище, нагорье закрыто, сохранение остаётся новым', () => {
    const g = new Game(RAPIER, newStory(1921)); expect(dist2(g.player.pos, POIS.cemetery)).toBeLessThan(70); expect(g.dialog?.title).toBe('Кладбище над портом'); expect(opened(g.state)).toBe(false); expect(g.state.pass).toBeFalsy();
    const back = loadGame(JSON.parse(JSON.stringify(g.snapshot())))!; expect(back.coast).toBe('new'); expect(back.quests.hopes).toBeTruthy(); expect(opened({ ...back, high: true })).toBe(false); g.world.free();
  });
  it('в барах только люди нового сюжета, контрактов и историй в дороге нет', () => {
    const g = new Game(RAPIER, newStory(1921)); expect(keys(CHARS).sort()).toEqual(['agnes', 'amos', 'hargreave', 'isaac', 'malcolm', 'marta', 'pike', 'ruth']); expect(keys(QUESTS)).toEqual(['hopes', 'stone', 'pandora'] satisfies QuestId[]);
    g.refreshOffers(); for (const t of g.terrain.towns) expect(g.state.offers[t] ?? [], t).toHaveLength(0); expect(Object.keys(g.state.jobs ?? {})).toHaveLength(0); g.world.free();
  });
  it('без пулемёта на машине уроки не заканчиваются, раньше времени в порт не пускают', () => {
    const g = new Game(RAPIER, newStory(1921)); let n = 0; while (g.dialog && n++ < 80) g.answer(0); expect(g.prologue.on).toBe(true); expect(g.player.state.guns.some((k) => k)).toBe(false); g.enterTown('port'); expect(g.mode).toBe('drive'); expect(g.prologue.close()).toBe(false); for (let i = 0; i < 30; i++) g.step(idle()); expect(g.prologue.on).toBe(true); g.world.free();
  });
});
describe('тексты глав 1–3', () => {
  const all: string[] = []; const walk = (o: unknown) => { if (typeof o === 'string') all.push(o); else if (o && typeof o === 'object') Object.values(o).forEach(walk); }; walk(ACT1);
  it('никто не знает о Страже и яблоке, нет дыры в полу и прежних имён', () => { for (const t of all) expect(t).not.toMatch(/Страж|яблок|дыр[аыуе] в полу|Председател|Братств|долговая книга/i); });
  it('условия в репликах ссылаются на отметки, которые где-то ставят', () => {
    const marks = new Set<string>(), used = new Set<string>(); const scan = (o: unknown, k = ''): void => { if (Array.isArray(o)) { if (o.length > 2 && o.length < 5 && o.every((x) => typeof x === 'string') && !k.match(/look|ride|company|british|prospectors|civil|bandits|night|hurt|shot|bump/)) { const c = (o as Say)[2]; if (c) used.add(c); } o.forEach((x) => scan(x, k)); } else if (o && typeof o === 'object') for (const [a, b] of Object.entries(o)) { if (a === 'mark') marks.add(b as string); if ((a === 'if' || a === 'load' || a === 'empty') && typeof b === 'string') used.add(b); scan(b, a); } }; scan(ACT1);
    for (const u of used) for (const r of u.split(/[|&]/)) { const k = r.replace('!', ''); if (/^(q:|a:|\$:|none)/.test(k)) continue; expect([...marks], u).toContain(k); }
  });
  it('места сцен стоят у дорог', () => { const g = new Game(RAPIER, newStory(1921)); for (const Q of Object.values(ACT1.quests)) for (const s of Q.stages) if (s.x !== undefined && s.type !== 'hold') expect(g.terrain.nearestRoad(s.x, s.z!, true)?.d ?? 99, s.goal).toBeLessThan(9); expect(holds(g.state, 'none')).toBe(false); expect(TOWNS.dora).toBeTruthy(); g.world.free(); });
});
