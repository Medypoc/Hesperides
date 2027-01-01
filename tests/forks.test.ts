/** Ответы героя посреди разговора. */
import { expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import type { Choice, Script } from '../src/sim/data';
import { newGame } from '../src/sim/state';
await RAPIER.init();

const pick = (label: string, mark: string, words: string): Choice => ({ label, hint: '', text: '', mark, then: [['amos', words]] });
const S: Script = {
  title: 'Проба', lines: [['amos', 'Первая.'], ['you', 'Вторая.'], ['?', 'a'], ['amos', 'Помню.', 'fork:yes'], ['amos', 'Дальше.'], ['?', 'b'], ['amos', 'Конец.']],
  ask: [{ q: 'Вопрос', a: [['amos', 'Ответ.'], ['?', 'c'], ['amos', 'После ответа.']] }],
  forks: { a: [pick('«Да»', 'fork:yes', 'Хорошо.'), pick('«Нет»', 'fork:no', 'Жаль.')], b: [pick('«Один»', 'fork:one', 'Раз.'), pick('«Два»', 'fork:two', 'Два.')], c: [pick('«Ясно»', 'fork:clear', 'Ладно.')] },
};
const play = (skip: boolean, first: string) => {
  const g = new Game(RAPIER, newGame(1921), 7), out: string[] = [], stops: string[] = []; let done = 0; g.talk.play(S, undefined, () => { done++; });
  for (let k = 0; k < 60 && !done; k++) { const d = g.dialog!, o = d.options; d.log!.slice(out.length).forEach((l) => out.push(l.text)); expect(o.length).toBeLessThan(5); if (o[0]!.label.startsWith('«') && !o.some((x) => x.kind)) stops.push(o[0]!.label); const s = o.findIndex((x) => x.kind === 'skip'), q = o.findIndex((x) => x.kind === 'ask'), f = o.findIndex((x) => x.label === first); g.answer(f >= 0 ? f : skip && s >= 0 ? s : q >= 0 ? q : 0); }
  const marks = [...g.state.marks]; g.world.free(); return { out, stops, done, marks };
};
it('разговор останавливается на каждом ответе и идёт дальше', () => {
  const r = play(false, '«Да»'); expect(r.done).toBe(1); expect(r.stops).toEqual(['«Да»', '«Один»', '«Ясно»']); expect(r.marks).toEqual(expect.arrayContaining(['fork:yes', 'fork:one', 'fork:clear']));
  expect(r.out).toEqual(['Первая.', 'Вторая.', 'Да.', 'Хорошо.', 'Помню.', 'Дальше.', 'Один.', 'Раз.', 'Конец.', 'Вопрос.', 'Ответ.', 'Ясно.', 'Ладно.', 'После ответа.']);
});
it('пропуск не проскакивает ответы, условие реплики зависит от ответа', () => {
  const r = play(true, '«Нет»'); expect(r.stops).toEqual(['«Да»', '«Один»', '«Ясно»']); expect(r.out).not.toContain('Помню.'); expect(r.out).toContain('Жаль.'); expect(r.marks).toContain('fork:no');
});
