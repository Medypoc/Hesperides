/** Кто сидит в баре и сколько там работы. Отдельный файл: каждая игра держит свой мир физики, и в одном файле им не хватает памяти. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { openOffers, settle, takeContract } from '../src/sim/economy';
import { CFG, TOWNS, keys } from '../src/sim/data';

beforeAll(() => RAPIER.init());
describe('бар', () => {
  it('в начале в каждом баре трое, остальные приходят по одному за заезд, с репутацией или уровнем, и больше не уходят', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); for (const t of keys(TOWNS)) { expect(g.quests.present(t), t).toHaveLength(3); expect(g.quests.waiting(t).length, t).toBeGreaterThan(0); }
    s.rep.prospectors = 15; g.quests.arrive('port'); expect(g.quests.present('port'), 'троих ещё не знаем').toHaveLength(3); expect(g.quests.introduce('port')).toBe(true); while (g.dialog) g.answer(0);
    g.quests.arrive('port'); expect(g.quests.present('port')).toHaveLength(4); expect(g.quests.present('port')).toContain('lam'); s.rep.prospectors = -40; expect(g.quests.present('port')).toContain('lam');
    s.level = 16; for (const t of keys(TOWNS)) { for (let i = 0; i < 6; i++) { const was = g.quests.present(t).length; g.quests.arrive(t); expect(g.quests.present(t).length - was).toBeLessThanOrEqual(1); expect(g.quests.strangers(t).length, t).toBeLessThanOrEqual(3); if (g.quests.introduce(t)) while (g.dialog) g.answer(0); } expect(g.quests.present(t), t).toHaveLength(6); expect(g.quests.waiting(t)).toEqual([]); }
  });
  it('у того, кто ещё не пришёл, задания взять нельзя', () => { const s = newGame(1921), g = new Game(RAPIER, s, 5); s.quests.grave = { stage: 0, n: 0, done: true }; expect(g.quests.status('photos')).toBe('locked'); s.rep.prospectors = 15; s.marks.push('hi:doe'); g.quests.arrive('wells'); expect(g.quests.status('photos')).toBe('available'); });
  it('контракт в городе на день один на любом уровне, с уровнем он дороже, а ночью платят столько же', () => {
    const count = (level: number, rep = 0, day = 1) => { const s = newGame(1921); s.level = level; s.day = day; s.rep.company = s.rep.british = rep; const g = new Game(RAPIER, s, 5); return openOffers(s, 'port').length + g.quests.working('port').length; };
    for (const l of [1, 2, 4, 8]) for (const d of [1, 2, 3, 4]) expect(count(l, 30, d), `уровень ${l}, день ${d}`).toBe(1); expect(CFG.slots.fee.every((k, i, a) => !i || k > a[i - 1]!)).toBe(true);
    const pay = [0.5, 0.02].map((time) => { const s = newGame(1921), g = new Game(RAPIER, s, 5), k = openOffers(s, 'port')[0]!; takeContract(s, 'port', k.id); s.time = time; return settle(s, k.to, k.id).done[0]!.pay - k.pay + 0 * g.tick; }); expect(pay).toEqual([0, 0]);
  }, 60000);
});
