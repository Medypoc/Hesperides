import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { CAST, CHARS, GUNNERS, PORTRAITS, POSTS, POIS, QUESTS, RIVALS, STRANGERS, TALES, TOWNS, keys, moodOf, type Say } from '../src/sim/data';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { COVER, SCENE, heroic, pick, speaks } from '../src/ui/paint';
beforeAll(async () => { await RAPIER.init(); });
const FEELS = ['normal', 'angry', 'sad', 'scared', 'sly'];

describe('живописные портреты', () => {
  it('у каждой записи есть лёгкий файл и настоящий человек, лишних файлов нет', () => {
    const files = new Set(readdirSync('public/portraits')), folk = new Set([CHARS, CAST, POIS, RIVALS, GUNNERS].flatMap((l) => Object.keys(l)).concat('edward', STRANGERS, Object.values(TALES).flatMap((t) => t.who ?? []), Object.keys(POSTS).map((f) => `post-${f}`)));
    for (const [who, feels] of Object.entries(PORTRAITS)) {
      expect(folk.has(who), who).toBe(true); expect(feels, who).toContain('normal');
      for (const f of feels!) { const n = `${who}-${f}.webp`, raw = readFileSync(`public/portraits/${n}`); expect(FEELS).toContain(f); expect(raw.length, n).toBeLessThan(150e3); expect(raw.toString('latin1', 8, 12), n).toBe('WEBP'); files.delete(n); }
    }
    expect([...files]).toEqual([]);
  });
  it('нет эмоции, берётся спокойное лицо, нет портрета, остаётся лицо из граней', () => {
    PORTRAITS.probe = ['normal', 'sad']; expect(pick('probe', 'sad')).toBe('probe-sad'); expect(pick('probe', 'angry')).toBe('probe-normal'); expect(pick('probe')).toBe('probe-normal'); delete PORTRAITS.probe;
    expect(pick('probe', 'sad')).toBeNull(); expect(pick(undefined)).toBeNull();
  });
  it('у всех людей в дороге, соперников, стрелков и комендантов есть портрет', () => {
    for (const who of [...STRANGERS, ...Object.values(TALES).flatMap((t) => (t.face ? t.who ?? t.speaker : [])), ...keys(RIVALS), ...keys(GUNNERS), ...Object.keys(CAST), ...keys(POSTS).map((f) => `post-${f}`)]) expect(PORTRAITS[who], who).toContain('normal');
  });
  it('у братьев Сорокиных свои портреты, а общий появляется после примирения', () => {
    /** Проходит задание и собирает, кто был на портрете. */
    const play = (end: string) => {
      const g = new Game(RAPIER, newGame(1921), 5), before: string[] = [], after: string[] = [], s = g.state; s.high = true; s.trunk = [{ uid: 1, id: 'part', x: 0, y: 0, rot: 0, n: 2 }];
      const say = (label: string, list = before) => { const i = g.dialog!.options.findIndex((o) => o.label.includes(label)); expect(i, label).toBeGreaterThanOrEqual(0); g.answer(i); for (;;) { if (!g.dialog) return; expect(g.dialog.text).not.toMatch(/walt|earl/); list.push(g.dialog.who!); if (g.dialog.options[0]!.label !== 'Дальше') return; g.answer(0); } };
      g.quests.visit('sawmill'); before.push(g.dialog!.who!); say('Дальше'); say('Две ручки'); say('Взяться'); say('Две ручки'); say(end, after); g.world.free(); return { before, after, marks: s.marks };
    };
    const peace = play('Сказать'); expect(new Set(peace.before)).toEqual(new Set(['walt', 'earl'])); expect(peace.marks).toContain('saw:peace'); expect(new Set(peace.after)).toEqual(new Set(['sawmill']));
    const split = play('Распилить'); expect(split.marks).toContain('saw:split'); expect(new Set(split.after)).toEqual(new Set(['walt', 'earl']));
  });
  it('в заданиях названы только известные эмоции', () => {
    let n = 0; const walk = (o: unknown): void => { if (Array.isArray(o)) { if (o.length === 4 && o.every((x) => typeof x === 'string')) { expect(FEELS, o[1]).toContain(o[3]); n++; } else o.forEach(walk); } else if (o && typeof o === 'object') Object.values(o).forEach(walk); };
    walk(QUESTS); expect(n).toBeGreaterThan(20);
  });
  it('светится тот, кто сказал последнее слово, а слушающий затемнён', () => {
    const l = (...who: string[]) => who.map((w) => ({ who: w, name: w, text: '' })), look = ['#000'];
    expect(speaks({ look, log: l('', 'amos'), fresh: 0 })).toBe('them'); expect(speaks({ look, log: l('amos', 'you', 'amos'), fresh: 1 })).toBe('them');
    expect(speaks({ look, log: l('amos', 'you', ''), fresh: 1 })).toBe('you'); expect(speaks({ look })).toBe('them'); expect(speaks({ log: l(''), fresh: 0 })).toBe('you');
    expect(heroic({ label: '«Поехали»' })).toBe(true); expect(heroic({ label: 'Дальше' })).toBe(false); expect(heroic({ label: 'Пропустить разговор', kind: 'skip' })).toBe(false);
  });
  it('у каждого города, поста и главного меню есть картина', () => {
    for (const n of [COVER, ...[...keys(TOWNS), 'post'].map(SCENE)]) { const raw = readFileSync(`public/${n}`); expect(raw.toString('latin1', 8, 12), n).toBe('WEBP'); expect(raw.length, n).toBeLessThan(400e3); }
  });
  it('эмоции стоят и у слов в баре, и у ответов героя', () => {
    const bad: string[] = [], n = { mood: 0, feel: 0 }; const walk = (o: unknown): void => { if (!o || typeof o !== 'object') return; const r = o as Record<string, unknown>; for (const k of ['mood', 'feel'] as const) if (r[k] !== undefined && !Array.isArray(o)) { n[k]++; if (!FEELS.includes(r[k] as string)) bad.push(String(r[k])); } Object.values(o).forEach(walk); };
    walk(QUESTS); walk(CHARS); expect(bad).toEqual([]); expect(n.mood).toBeGreaterThan(60); expect(n.feel).toBeGreaterThan(30);
    expect(moodOf(CHARS.marta.hello)).toBe('sly'); expect(moodOf(`«${CHARS.marta.rumor}»`)).toBe('sad'); expect(moodOf('Чужие слова')).toBe('normal');
    const g = new Game(RAPIER, newGame(1921), 5); g.talk.play({ title: 'Проба', lines: [['pike', 'Раз.'], ['you', 'Два.', '', 'angry'], ['pike', 'Три.']] }, undefined, () => {}); expect(g.dialog!.options[0]!.feel).toBe('angry'); g.answer(0); expect(g.dialog!.mine).toBe('angry'); g.world.free();
  });
  it('лицо в разговоре меняется вместе с репликой', () => {
    const g = new Game(RAPIER, newGame(1921), 5), lines: Say[] = [['amos', 'Раз.', '', 'sad'], ['you', 'Два.'], ['amos', 'Три.'], ['pike', 'Четыре.', '', 'sly']];
    g.talk.play({ title: 'Проба', lines }, undefined, () => {}); const seen = [[g.dialog!.who, g.dialog!.feel]];
    for (let i = 0; i < 2; i++) { g.answer(0); seen.push([g.dialog!.who, g.dialog!.feel]); }
    expect(seen).toEqual([['amos', 'sad'], ['amos', 'normal'], ['pike', 'sly']]); g.world.free();
  });
});
