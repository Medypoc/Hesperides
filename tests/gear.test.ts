import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import * as E from '../src/sim/economy';
import { AFFIXES, CFG, NAMED, PERKS, SKILLS, TRAITS, TUNES, WEAPONS, keys, type SkillId } from '../src/sim/data';
import { itemName, rollTrim, weaponOf } from '../src/sim/gear';
import { Rng } from '../src/sim/rng';
import { active, addXp, buildSpec, deed, give, has, learn, loadGame, newGame, perks, specOf, trait, trophies, xpFor } from '../src/sim/state';

beforeAll(async () => { await RAPIER.init(); });

describe('0.12: свойства и доработки', () => {
  it('именных вещей от 15 до 20 и по две у каждой фракции, у каждой история и хозяин', () => { const all = keys(NAMED), tech = all.filter((k) => NAMED[k].from.startsWith('tech:')), n = all.filter((k) => !tech.includes(k)); expect(tech).toHaveLength(8); for (const k of tech) expect(NAMED[k].price).toBeGreaterThan(200); expect(n.length).toBeGreaterThanOrEqual(15); expect(n.length).toBeLessThanOrEqual(20); for (const k of n) { expect(NAMED[k].story.length).toBeGreaterThan(40); expect(NAMED[k].from).toMatch(/^(loot|rival:\w+|fort:\d|boss:\w+|cache:\d+)$/); } });
  it('именная вещь встречается один раз', () => { const g = new Game(RAPIER, newGame(3), 3), a = g.unique('aunt'), b = g.unique('aunt'); expect(a.trim?.named).toBe('aunt'); expect(b.trim?.named).toBeUndefined(); expect(itemName(a)).toBe('«Тётушка Клара»'); });
  it('свойства меняют орудие и переживают снятие и продажу', () => {
    const s = newGame(1); s.trunk = []; s.money = 500; s.garage[0]!.guns = ['mg']; give(s, 'mg', { trim: { affix: 'keen' } }); const uid = s.trunk[0]!.uid; expect(E.mountItem(s, 0, uid)).toBe(true); expect(active(s).trims![0]!.affix).toBe('keen'); expect(weaponOf('mg', active(s).trims![0]).power).toBeCloseTo(WEAPONS.mg.power * 1.12);
    expect(E.unmount(s, 0)).toBe(true); const g = s.trunk.find((i) => i.trim)!; expect(g.trim!.affix).toBe('keen'); expect(E.bidPrice(s, 'port', 'mg', g.trim)).toBeGreaterThan(E.bidPrice(s, 'port', 'mg'));
  });
  it('случайное свойство подходит орудию', () => { const r = new Rng(2); for (let i = 0; i < 60; i++) { const t = rollTrim('cannon', r); expect(t.affix).not.toBe('cold'); expect(AFFIXES[t.affix!].for).toBe('gun'); expect(AFFIXES[rollTrim('gizmo', r).affix!].for).toBe('gizmo'); } });
  it('доработка стоит запчастей, занимает место и остаётся', () => {
    const s = newGame(1); s.money = 500; for (let i = 0; i < 12; i++) give(s, 'part'); const r = active(s).guns[0]!; const before = weaponOf(r).range; expect(E.tune(s, 'gun:0', 'barrel')).toBe(true); expect(weaponOf(r, active(s).trims![0]).range).toBeGreaterThan(before * 1.15); expect(E.tune(s, 'gun:0', 'barrel')).toBe(false); expect(E.tune(s, 'gun:0', 'charge')).toBe(true); expect(E.tune(s, 'gun:0', 'loader')).toBe(false);
    const a = specOf(s).armor; expect(E.tune(s, 'cab', 'sheet')).toBe(true); expect(specOf(s).armor).toBe(a + 1); expect(E.setBody(s, 'cab', 'swift')).toBe(true); expect(E.tuneList(s, 'cab').every((t) => !t.on)).toBe(true); E.setBody(s, 'cab', 'stock'); expect(E.tuneList(s, 'cab').some((t) => t.on)).toBe(true);
  });
  it('прибор на доске меняет машину', () => { const s = newGame(1); s.trunk = []; give(s, 'gizmo', { trim: { affix: 'swift' } }); const v = specOf(s).vmax; expect(E.setDash(s, s.trunk[0]!.uid)).toBe(true); expect(specOf(s).vmax).toBeCloseTo(v * 1.05); expect(E.dropDash(s, 0)).toBe(true); expect(specOf(s).vmax).toBeCloseTo(v); });
  it('у доработок есть цена и смысл', () => { for (const t of keys(TUNES)) { expect(TUNES[t].parts).toBeGreaterThan(0); expect(Object.keys(TUNES[t].fx).length).toBeGreaterThan(0); } });
});

describe('0.12: навыки и черты', () => {
  it('шесть ступеней в ветке, на трёх выбор одного из двух', () => { for (const k of keys(SKILLS)) { const st = SKILLS[k].steps; expect(st).toHaveLength(6); expect(st.filter((o) => o.length === 2)).toHaveLength(3); } expect(new Set(Object.keys(PERKS)).size).toBe(36); });
  it('на развилке действует только выбранное', () => { const s = newGame(1); s.points = 3; expect(learn(s, 'drive')).toBe(true); expect(learn(s, 'drive', 'ramming')).toBe(true); expect(has(s, 'ramming')).toBe(true); expect(has(s, 'drift')).toBe(false); expect(learn(s, 'drive')).toBe(true); expect(has(s, 'boost')).toBe(true); expect(learn(s, 'drive')).toBe(false); });
  it('потолок 16 уровней: 15 очков, после пятого уровня дольше', () => { const s = newGame(1); addXp(s, 1e6); expect(s.level).toBe(16); expect(s.points).toBe(15); expect(CFG.maxLevel).toBe(16); expect(xpFor(5)).toBe(689); expect(xpFor(9) / xpFor(5)).toBeGreaterThan(2.2); });
  it('старые навыки без развилок получают первый вариант', () => { const s = JSON.parse(JSON.stringify(newGame(1))); s.skills.mech = 3; delete s.picks; delete s.traits; const l = loadGame(s)!; expect(has(l, 'strip')).toBe(true); expect(has(l, 'boiler')).toBe(true); expect(l.traits).toEqual([]); });
  it('навыки меняют характеристики', () => { const s = newGame(1), P = perks(s), a = buildSpec(active(s), P); s.skills = { drive: 6, shoot: 6, mech: 6, trade: 6 } as Record<SkillId, number>; s.picks = ['plated']; const b = specOf(s); expect(b.armor).toBe(a.armor + 2); expect(b.vmax).toBeGreaterThan(a.vmax); expect(b.grid[0]).toBe(a.grid[0] + 1); });
  it('черта приходит за поступки и несёт плюс и минус', () => { const s = newGame(1); let t = null; for (let i = 0; i < TRAITS.robber.need; i++) t = deed(s, 'rob'); expect(t).toBe('robber'); expect(trait(s, 'ransom')).toBeGreaterThan(0); expect(trait(s, 'pay')).toBeLessThan(0); expect(deed(s, 'rob')).toBeNull(); for (const k of keys(TRAITS)) expect(TRAITS[k].plus && TRAITS[k].minus).toBeTruthy(); });
  it('трофеи открываются победами', () => { const s = newGame(1); expect(trophies(s)).toEqual(['none']); s.stats.kills = 10; expect(trophies(s)).toContain('jaw'); });
  it('запчасть падает с четверти врагов, с навыком с половины, и только одна', () => {
    const rate = (picks: string[]) => { const s = newGame(5); s.skills.mech = 2; s.picks = picks; const g = new Game(RAPIER, s, 5); g.bandits = false; let n = 0; const p = g.player.pos;
      for (let i = 0; i < 600; i++) { const e = g.spawnNpc('jackal', 'bandits', p.x + 40, p.z, 0, 'parked', 1, { tier: i % 4 }); g.things = []; (g as unknown as { kill(v: unknown, by: unknown): void }).kill(e.v, g.player); const got = g.things.flatMap((t) => t.items ?? []).filter((i) => i.id === 'part').length; expect(got).toBeLessThan(2); n += got; } return n / 600; };
    const bare = rate([]), skilled = rate(['strip']); console.log('запчасти с врага', bare, skilled); expect(Math.abs(bare - CFG.part.drop)).toBeLessThan(0.06); expect(Math.abs(skilled - 0.5)).toBeLessThan(0.07);
  });
  it('последняя заклёпка спасает один раз за рейс', () => { const s = newGame(5); s.skills.mech = 6; s.picks = ['last']; const g = new Game(RAPIER, s, 5); g.bandits = false; const c = { throttle: 0, steer: 0, handbrake: true, boost: false, fire: false, fire2: false, device: false, aim: g.aim }; g.player.state.hp = -5; g.step(c); expect(g.mode).toBe('drive'); expect(g.player.state.hp).toBeGreaterThan(20); g.player.state.hp = -5; g.step(c); expect(g.mode).toBe('town'); });
});
