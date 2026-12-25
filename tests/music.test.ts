import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { MUSIC, Mood, foesNear, gainOf, inTown, placeIn, songFor } from '../src/platform/music';
beforeAll(async () => { await RAPIER.init(); });
const run = (m: Mood, sec: number, foes: boolean) => { for (let t = 0; t < sec; t += 0.05) m.step(0.05, foes); return m.theme; };

describe('музыка', () => {
  it('бой начинается почти сразу, а заканчивается не раньше, чем враги пропали на несколько секунд', () => {
    const m = new Mood(), F = MUSIC.foes; expect(run(m, 5, false)).toBe('drive'); expect(run(m, F.wait / 2, true)).toBe('drive'); expect(run(m, F.wait, true)).toBe('fight');
    expect(run(m, F.calm - 1, false)).toBe('fight'); run(m, 0.2, true); expect(run(m, F.calm - 1, false)).toBe('fight'); expect(run(m, 1.5, false)).toBe('drive');
  });
  it('боевая тема ждёт врага рядом и держится, пока он не отстал', () => {
    const g = new Game(RAPIER, newGame(1921), 5); g.bandits = false; const p = g.player.pos, n = g.spawnNpc('buggy', 'bandits', p.x + 60, p.z, 0, 'fight', 1, {}); expect(foesNear(g, 'drive')).toBe(true);
    n.v.place(p.x + 150, p.z, 0, g.terrain); expect(foesNear(g, 'drive')).toBe(false); expect(foesNear(g, 'fight')).toBe(true); n.v.place(p.x + 200, p.z, 0, g.terrain); expect(foesNear(g, 'fight')).toBe(false);
    n.v.place(p.x + 60, p.z, 0, g.terrain); n.brain.mood = 'surrender'; expect(foesNear(g, 'fight')).toBe(false); g.world.free();
  });
  it('боевые темы чередуются от боя к бою, а внутри боя тема не меняется', () => {
    const m = new Mood(), heard: (string | null)[] = []; for (let i = 0; i < 4; i++) { run(m, 1, true); const a = songFor(m.theme, 'home', m.fights); run(m, 20, true); expect(songFor(m.theme, 'home', m.fights)).toBe(a); heard.push(a); run(m, MUSIC.foes.calm + 1, false); expect(songFor(m.theme, 'home', m.fights)).toBe('coast-drive'); }
    expect(heard[0]).not.toBe(heard[1]); expect(heard.slice(2)).toEqual(heard.slice(0, 2));
  });
  it('в любом городе и в разговоре в баре звучит тема города, а в разговоре на дороге нет', () => {
    expect(songFor('town', 'home', 0)).toBe('town'); expect(songFor('town', 'high', 3)).toBe('town'); expect(songFor('drive', 'high', 0)).toBe(null);
    expect(inTown({ mode: 'town', back: 'drive' })).toBe(true); expect(inTown({ mode: 'dialog', back: 'town' })).toBe(true); expect(inTown({ mode: 'dialog', back: 'drive' })).toBe(false); expect(inTown({ mode: 'drive', back: 'town' })).toBe(false);
  });
  it('место в треке после повтора считается от начала повтора, а не от начала трека', () => {
    expect(placeIn(0, 50, [18, 109])).toBe(50); expect(placeIn(0, 110, [18, 109])).toBe(19); expect(placeIn(100, 9 + 91 * 3 + 5, [18, 109])).toBeCloseTo(23);
  });
  it('у каждой темы и у дождя есть файл, он легче 3 МБ, и в нём сжатый звук', () => {
    for (const set of Object.values(MUSIC.lands)) for (const name of [...Object.values(set).flat(), ...MUSIC.town]) expect(MUSIC.tracks[name], name).toBeTruthy();
    for (const [name, T] of Object.entries(MUSIC.tracks)) {
      expect(T.loop[1]! - T.loop[0]!, name).toBeGreaterThan(20); const f = `public/music/${name}.js`; expect(existsSync(f), f).toBe(true);
      const s = readFileSync(f, 'utf8'); expect(s.length).toBeLessThan(3e6); expect(s.startsWith(`(window.hesperidaMusic??={})["${name}"]="`)).toBe(true); expect(Buffer.from(s.split('"')[3]!.slice(0, 8), 'base64').toString('latin1').startsWith('OggS')).toBe(true);
    }
  });
});

describe('громкость', () => {
  it('ползунок от нуля до ста: ноль это тишина, сто полная сила, между ними только растёт', () => {
    expect(gainOf(0)).toBe(0); expect(gainOf(100)).toBe(1); expect(gainOf(140)).toBe(1); for (let v = 5; v <= 100; v += 5) expect(gainOf(v)).toBeGreaterThan(gainOf(v - 5)); for (const v of Object.values(MUSIC.volume)) expect(v % 5).toBe(0);
  });
});
