import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { CAST, CHARS, GUNNERS, PORTRAITS, POSTS, POIS, QUESTS, RIVALS, type Say } from '../src/sim/data';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { heroic, pick, speaks } from '../src/ui/paint';
beforeAll(async () => { await RAPIER.init(); });
const FEELS = ['normal', 'angry', 'sad', 'scared', 'sly'];

describe('живописные портреты', () => {
  it('у каждой записи есть лёгкий файл и настоящий человек, лишних файлов нет', () => {
    const files = new Set(readdirSync('public/portraits')), folk = new Set([CHARS, CAST, POIS, RIVALS, GUNNERS].flatMap((l) => Object.keys(l)).concat('edward', Object.keys(POSTS).map((f) => `post-${f}`)));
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
  it('лицо в разговоре меняется вместе с репликой', () => {
    const g = new Game(RAPIER, newGame(1921), 5), lines: Say[] = [['amos', 'Раз.', '', 'sad'], ['you', 'Два.'], ['amos', 'Три.'], ['pike', 'Четыре.', '', 'sly']];
    g.talk.play({ title: 'Проба', lines }, undefined, () => {}); const seen = [[g.dialog!.who, g.dialog!.feel]];
    for (let i = 0; i < 2; i++) { g.answer(0); seen.push([g.dialog!.who, g.dialog!.feel]); }
    expect(seen).toEqual([['amos', 'sad'], ['amos', 'normal'], ['pike', 'sly']]); g.world.free();
  });
});
