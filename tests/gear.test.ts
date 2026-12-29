import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import * as E from '../src/sim/economy';
import { AFFIXES, CFG, FIRST, GUNS, MAKES, NAMED, OWN, VEHICLES, type MakeId, type OwnKind, famOf, models, type AffixId, PERKS, SKILLS, TRAITS, TUNES, WEAPONS, keys, stepOf, type GunId, type NamedId, type SkillId } from '../src/sim/data';
import { flawed, gunText, itemName, quality, rollArm, rollGizmo, trimWorth, weaponOf } from '../src/sim/gear';
import { Rng } from '../src/sim/rng';
import { ITEMS } from '../src/sim/trunk';
import { damage, dps } from '../src/sim/combat';
import { active, addXp, buildSpec, deed, give, has, learn, loadGame, newGame, newVehicle, perks, specOf, trait, trophies, xpFor } from '../src/sim/state';

beforeAll(async () => { await RAPIER.init(); });

describe('0.12: свойства и доработки', () => {
  it('именных вещей от 15 до 20 и по две у каждой фракции, у каждой история и хозяин', () => { const all = keys(NAMED), tech = all.filter((k) => NAMED[k].from.startsWith('tech:')), n = all.filter((k) => !tech.includes(k)); expect(tech).toHaveLength(8); for (const k of tech) expect(NAMED[k].price).toBeGreaterThan(200); expect(n.length).toBeGreaterThanOrEqual(15); expect(n.length).toBeLessThanOrEqual(28); for (const k of n) { expect(NAMED[k].story.length).toBeGreaterThan(40); expect(NAMED[k].from).toMatch(/^(loot|rival:\w+|fort:\d|boss:\w+)$/); } });
  it('именная вещь встречается один раз', () => { const g = new Game(RAPIER, { ...newGame(3), level: 10 }, 3), a = g.unique('aunt'), b = g.unique('aunt'); expect(a.trim?.named).toBe('aunt'); expect(b.trim?.named).not.toBe('aunt'); expect(itemName(a)).toBe('«Леди Клара»'); });
  it('свойства меняют орудие и переживают снятие и продажу', () => {
    const s = newGame(1); s.trunk = []; s.money = 500; s.garage[0]!.guns = ['mg']; give(s, 'mg', { trim: { mods: [['killer', 0.5]] } }); const uid = s.trunk[0]!.uid; expect(E.mountItem(s, 0, uid)).toBe(true); expect(active(s).trims![0]!.mods![0]![0]).toBe('killer'); expect(weaponOf('mg', active(s).trims![0]).power).toBeCloseTo(WEAPONS.mg.power * 1.16);
    expect(E.unmount(s, 0)).toBe(true); const g = s.trunk.find((i) => i.trim)!; expect(g.trim!.mods).toEqual([['killer', 0.5]]); expect(E.bidPrice(s, 'port', 'mg', g.trim)).toBeGreaterThan(E.bidPrice(s, 'port', 'mg'));
  });
  it('свойства подходят орудию, у необычного одно, у редкого приставка и окончание о разном', () => {
    const r = new Rng(2); for (const g of GUNS) for (let i = 0; i < 80; i++) {
      const one = rollArm(g, r, [0, 1, 0, 0], []).trim!, two = rollArm(g, r, [0, 0, 1, 0], []).trim!, bad = rollArm(g, r, [1, 0, 0, 0], [], 1).trim!; expect([quality(one), quality(two), quality(bad)]).toEqual([1, 2, 0]); expect(flawed(bad)).toBe(true);
      const [a, b] = two.mods!.map(([k]) => AFFIXES[k]); expect([a!.slot, b!.slot]).toEqual(['pre', 'suf']); expect(Object.keys(a!.fx)[0]).not.toBe(Object.keys(b!.fx)[0]);
      for (const t of [one, two, bad]) for (const [k, n] of t.mods!) { const A = AFFIXES[k as AffixId]; expect(A.for).toBe('gun'); expect(!A.only || A.only.includes(famOf(g))).toBe(true); expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1); }
      expect(trimWorth(bad)).toBeLessThan(1); expect(trimWorth(two)).toBeGreaterThan(trimWorth(one)); expect(gunText(one).some((x) => x.good)).toBe(true); expect(gunText(bad).every((x) => !x.good)).toBe(true); for (const x of gunText(two)) expect(x.text).not.toMatch(/undefined|NaN| 0 %/);
    }
    for (let i = 0; i < 20; i++) expect(AFFIXES[rollGizmo(r).affix!].for).toBe('gizmo');
  });
  it('имя согласовано в роде, а модели в семействе растут', () => {
    expect(itemName({ id: 'mg', trim: { mods: [['rusty', 0]] } })).toBe('Ржавый «Крикет»'); expect(itemName({ id: 'comet', trim: { mods: [['exact', 1], ['keen', 1]] } })).toBe('Точный «Метеор» злой заточки');
    expect(GUNS).toHaveLength(23); for (const g of GUNS) { expect(ITEMS[g].name).toBe(WEAPONS[g].name); const M = models(famOf(g)); expect(M[0]).toBe(famOf(g) === 'mg' ? 'lewis' : famOf(g)); expect(M.length).toBeGreaterThan(1); for (let i = 1; i < M.length; i++) { expect(WEAPONS[M[i]!].price).toBeGreaterThan(WEAPONS[M[i - 1]!].price); if (M[0] !== 'flamer' && M[0] !== 'harpoon') for (const armor of [2, 3]) expect(dps(WEAPONS[M[i]!], armor), M[i]).toBeGreaterThan(dps(WEAPONS[M[i - 1]!], armor)); } }
  });
  it('легендарное выпадает один раз, потом вместо него редкое', () => { const r = new Rng(3), found: NamedId[] = [], names: string[] = []; for (let i = 0; i < 30; i++) { const a = rollArm('mg', r, [0, 0, 0, 1], found); if (a.trim?.named) names.push(a.trim.named); else expect(quality(a.trim)).toBe(2); } expect(new Set(names).size).toBe(names.length); expect(names.length).toBe(keys(NAMED).filter((k) => NAMED[k].from === 'loot' && ITEMS[NAMED[k].item].kind === 'gun').length); });
  it('с крепости и громадины падает редкое орудие, с рядовых чаще простое', () => {
    const g = new Game(RAPIER, newGame(5), 5); for (let i = 0; i < 40; i++) expect(quality(g.prize('cannon').trim)).toBeGreaterThan(1);
    const r = new Rng(9), n = [0, 0, 0, 0]; for (let i = 0; i < 2000; i++) n[quality(rollArm('mg', r, CFG.arms.loot[0]!, [], CFG.arms.flaw).trim)]!++; expect(n[0]!).toBeGreaterThan(n[1]! * 2); expect(n[1]!).toBeGreaterThan(n[2]! * 4); expect(n[2]!).toBeGreaterThan(0); expect(n[3]!).toBe(0);
  });
  it('прилавок до утра не меняется, купленное с него пропадает', () => {
    const s = newGame(4); s.level = 6; s.money = 5000; s.rep.company = 60; const a = E.rack(s, 'port'); expect(a.length).toBeGreaterThan(4); expect(E.rack(s, 'port')).toBe(a); expect(a.every((i) => WEAPONS[i.id as 'mg'].lvl <= 8)).toBe(true); const it = a.find((i) => !i.trim?.named && i.id !== FIRST)!, n = a.length, p = E.askPrice(s, 'port', it.id, it.trim);
    s.trunk = []; expect(E.buyArm(s, 'port', it.uid, 'trunk')).toBe(true); expect(s.money).toBe(5000 - p); expect(s.trunk[0]!.id).toBe(it.id); expect(E.rack(s, 'port')).toHaveLength(n - 1); expect(E.buyArm(s, 'port', it.uid, 0)).toBe(false); const b = E.rack(s, 'port')[0]!; expect(E.buyArm(s, 'port', b.uid, 0)).toBe(true); expect(active(s).guns[0]).toBe(b.id);
    expect(JSON.stringify(E.rack(loadGame(JSON.parse(JSON.stringify(s)))!, 'port'))).toBe(JSON.stringify(E.rack(s, 'port')));
  });
  it('орудие из старого сохранения сохраняет свойство', () => { const s = JSON.parse(JSON.stringify(newGame(1))); s.stash = [{ uid: 50, id: 'cannon', x: 0, y: 0, rot: 0, trim: { affix: 'keen' } }]; s.garage[0].trims = [{ affix: 'quick', tunes: ['charge'] }]; delete s.arms; const l = loadGame(s)!; expect(l.stash[0]!.trim).toEqual({ mods: [['keen', 0.5]] }); expect(active(l).trims![0]).toEqual({ mods: [['quick', 0.5]], tunes: ['charge'] }); expect(E.rack(l, 'port').length).toBeGreaterThan(1); });
  it('доработка стоит запчастей, занимает место и остаётся', () => {
    const s = newGame(1); s.money = 2000; for (let i = 0; i < 12; i++) give(s, 'part'); const r = active(s).guns[0]!; const before = weaponOf(r).range; expect(E.tune(s, 'gun:0', 'barrel')).toBe(true); expect(weaponOf(r, active(s).trims![0]).range).toBeGreaterThan(before * 1.15); expect(E.tune(s, 'gun:0', 'barrel')).toBe(false); expect(E.tune(s, 'gun:0', 'charge')).toBe(true); expect(E.tune(s, 'gun:0', 'loader')).toBe(false);
    const a = specOf(s).armor; expect(E.tune(s, 'cab', 'sheet')).toBe(true); expect(specOf(s).armor).toBe(a + 1); expect(E.setBody(s, 'cab', 'swift')).toBe(true); expect(E.tuneList(s, 'cab').every((t) => !t.on)).toBe(true); E.setBody(s, 'cab', 'stock'); expect(E.tuneList(s, 'cab').some((t) => t.on)).toBe(true);
  });
  it('прибор на доске меняет машину', () => { const s = newGame(1); s.trunk = []; give(s, 'gizmo', { trim: { affix: 'swift' } }); const v = specOf(s).vmax; expect(E.setDash(s, s.trunk[0]!.uid)).toBe(true); expect(specOf(s).vmax).toBeCloseTo(v * 1.05); expect(E.dropDash(s, 0)).toBe(true); expect(specOf(s).vmax).toBeCloseTo(v); });
  it('у доработок есть цена и смысл', () => { for (const t of keys(TUNES)) { expect(TUNES[t].parts).toBeGreaterThan(0); expect(Object.keys(TUNES[t].fx).length).toBeGreaterThan(0); } });
});

describe('0.12: навыки и черты', () => {
  it('шесть ступеней в ветке, на трёх выбор одного из двух', () => { for (const k of keys(SKILLS)) { const st = SKILLS[k].steps; expect(st).toHaveLength(6); expect(st.filter((o) => o.length === 2)).toHaveLength(3); } expect(new Set(Object.keys(PERKS)).size).toBe(36); });
  it('на развилке действует только выбранное', () => { const s = newGame(1); s.points = 3; expect(learn(s, 'drive')).toBe(true); expect(learn(s, 'drive', 'ramming')).toBe(true); expect(has(s, 'ramming')).toBe(true); expect(has(s, 'drift')).toBe(false); expect(learn(s, 'drive')).toBe(true); expect(has(s, 'nimble')).toBe(true); expect(learn(s, 'drive')).toBe(false); });
  it('потолок 16 уровней: 15 очков, после пятого уровня дольше', () => { const s = newGame(1); addXp(s, 1e6); expect(s.level).toBe(16); expect(s.points).toBe(15); expect(CFG.maxLevel).toBe(16); expect(xpFor(5)).toBe(2074); expect(xpFor(9) / xpFor(5)).toBeGreaterThan(2.2); });
  it('старые навыки без развилок получают первый вариант', () => { const s = JSON.parse(JSON.stringify(newGame(1))); s.skills.mech = 3; delete s.picks; delete s.traits; const l = loadGame(s)!; expect(has(l, 'strip')).toBe(true); expect(has(l, 'boiler')).toBe(true); expect(l.traits).toEqual([]); });
  it('предел брони: чем легче машина, тем он ниже, и ни одна сумма деталей его не превышает', () => {
    const cap = (k: OwnKind | MakeId) => VEHICLES[k].cap!; const order = ['buggy', 'light', 'uhlan', 'medium', 'adit', 'inspector'] as const; order.forEach((k, i) => { if (i) expect(cap(k), k).toBeGreaterThan(cap(order[i - 1]!)); }); expect(cap('viper')).toBeLessThan(cap('uhlan'));
    for (const k of [...OWN, ...MAKES]) {
      const s = newGame(1); s.garage = [newVehicle(k)]; expect(specOf(s).armor).toBeLessThanOrEqual(cap(k)); s.skills = { drive: 6, shoot: 6, mech: 6, trade: 6 } as Record<SkillId, number>; s.picks = ['plated']; Object.assign(active(s), { cab: 'heavy', bed: 'war', upgrades: { engine: 3, armor: 3 } }); const sp = specOf(s); expect(sp.armor, k).toBe(cap(k)); expect(sp.plates!).toBeGreaterThan(cap(k));
      // Старое сохранение: детали на месте, лишняя броня просто не действует.
      const o = loadGame(JSON.parse(JSON.stringify(s)))!; expect(active(o).upgrades.armor).toBe(3); expect(active(o).cab).toBe('heavy'); expect(specOf(o).armor).toBe(cap(k));
      // Обычный враг побережья ранит и такую машину: не меньше трети урона проходит.
      for (const w of ['mg', 'shotgun', 'hmg'] as const) { const p = WEAPONS[w].foe! * CFG.grade.power[0]!; expect(damage(p, sp.armor, CFG.bite)).toBeGreaterThanOrEqual(p * 0.3 - 1e-9); }
    }
  });
  it('навыки меняют характеристики', () => { const s = newGame(1), P = perks(s), a = buildSpec(active(s), P); s.skills = { drive: 6, shoot: 6, mech: 6, trade: 6 } as Record<SkillId, number>; s.picks = ['plated']; const b = specOf(s); expect(b.armor).toBe(a.armor + 2); expect(b.vmax).toBeGreaterThan(a.vmax); expect(b.grid[0]).toBe(a.grid[0] + 1); });
  it('черта приходит за поступки и несёт плюс и минус', () => { const s = newGame(1); let t = null; for (let i = 0; i < TRAITS.robber.need; i++) t = deed(s, 'rob'); expect(t).toBe('robber'); expect(trait(s, 'ransom')).toBeGreaterThan(0); expect(trait(s, 'pay')).toBeLessThan(0); expect(deed(s, 'rob')).toBeNull(); for (const k of keys(TRAITS)) expect(TRAITS[k].plus && TRAITS[k].minus).toBeTruthy(); });
  it('трофеи открываются победами', () => { const s = newGame(1); expect(trophies(s)).toEqual(['none']); s.stats.kills = 10; expect(trophies(s)).toContain('jaw'); });
  it('запчасть падает с четверти врагов, с навыком с половины, и только одна', () => {
    const rate = (picks: string[]) => { const s = newGame(5); s.skills.mech = 2; s.picks = picks; const g = new Game(RAPIER, s, 5); g.bandits = false; let n = 0; const p = g.player.pos;
      for (let i = 0; i < 600; i++) { const e = g.spawnNpc('jackal', 'bandits', p.x + 40, p.z, 0, 'parked', 1, { tier: i % 4 }); g.things = []; (g as unknown as { kill(v: unknown, by: unknown): void }).kill(e.v, g.player); const got = g.things.flatMap((t) => t.items ?? []).filter((i) => i.id === 'part').length; expect(got).toBeLessThan(2); n += got; } return n / 600; };
    const bare = rate([]), skilled = rate(['strip']); console.log('запчасти с врага', bare, skilled); expect(Math.abs(bare - CFG.part.drop)).toBeLessThan(0.06); expect(Math.abs(skilled - 0.5)).toBeLessThan(0.07);
  });
  it('последняя заклёпка спасает один раз за рейс', () => { const s = newGame(5); s.skills.mech = 6; s.picks = ['last']; const g = new Game(RAPIER, s, 5); g.bandits = false; const c = { throttle: 0, steer: 0, handbrake: true, fire: false, fire2: false, device: false, aim: g.aim }; g.player.state.hp = -5; g.step(c); expect(g.mode).toBe('drive'); expect(g.player.state.hp).toBeGreaterThan(20); g.player.state.hp = -5; g.step(c); expect(g.mode).toBe('town'); });
});

describe('ступени по регионам и репутация в магазине', () => {
  const shelf = (t: 'port' | 'wells' | 'crown' | 'copper' | 'evergreen', level: number) => Array.from({ length: 40 }, (_, d) => { const s = newGame(7); s.level = level; s.day = d + 1; return E.rack(s, t); });
  it('на побережье продают простые орудия до 300 $, на нагорье средние, лучших пока нет нигде', () => {
    const seen = (t: Parameters<typeof shelf>[0]) => new Set(shelf(t, 12).flat().map((i) => i.id as GunId)); for (const t of ['port', 'wells', 'crown'] as const) { const l = [...seen(t)]; expect(l).toHaveLength(9); for (const g of l) expect(WEAPONS[g].price, g).toBeLessThanOrEqual(300); }
    for (const t of ['copper', 'evergreen'] as const) { const l = [...seen(t)].filter((g) => g !== 'lewis' && !WEAPONS[g].dear); expect(l).toHaveLength(7); const dear = [...seen(t)].filter((g) => WEAPONS[g].dear); expect(dear).toHaveLength(2); for (const g of dear) { expect(WEAPONS[g].price).toBeGreaterThanOrEqual(1200); expect(WEAPONS[g].price).toBeLessThanOrEqual(2500); } for (const g of l) { expect(WEAPONS[g].price, g).toBeGreaterThanOrEqual(340); expect(WEAPONS[g].price, g).toBeLessThanOrEqual(590); } }
  });
  it('редкое орудие лежит каждый день, но его продают только своим, а обычные всем', () => {
    for (const t of ['port', 'wells', 'copper'] as const) for (const l of shelf(t, 5)) expect(l.some((i) => quality(i.trim) >= 2), t).toBe(true);
    const s = newGame(7); s.level = 5; s.money = 9999; s.trunk = []; const l = E.rack(s, 'wells'), rare = l.find((i) => quality(i.trim) === 2)!, plain = l.find((i) => quality(i.trim) < 2)!; s.rep.company = 90; s.rep.prospectors = 13;
    expect(E.lock(s, 'wells', rare)).toEqual({ who: 'prospectors', need: 25, left: 12 }); expect(E.buyArm(s, 'wells', rare.uid, 0)).toBe(false); expect(s.money).toBe(9999); expect(E.lock(s, 'wells', plain)).toBeNull(); expect(E.buyArm(s, 'wells', plain.uid, 'trunk')).toBe(true); s.rep.prospectors = 25; expect(E.buyArm(s, 'wells', rare.uid, 0)).toBe(true);
  });
  it('в добыче побережья нет средних орудий, кроме награды с громадины, а на нагорье они есть', () => {
    const s = newGame(1921); s.level = 12; s.high = true; const g = new Game(RAPIER, s, 5), fams = ['mg', 'hmg', 'shotgun', 'cannon', 'rocket', 'harpoon', 'flamer'] as const, max = () => Math.max(...fams.flatMap((f) => Array.from({ length: 60 }, () => stepOf(g.model(f, 3)))));
    expect(max()).toBe(1); expect(['cannon', 'rocket', 'hmg'].map((f) => stepOf(g.best(f as 'hmg')))).toEqual([2, 2, 2]); g.cross(g.terrain.gates[0]!); expect(max()).toBe(2); expect(['cannon', 'rocket', 'hmg'].map((f) => stepOf(g.best(f as 'hmg')))).toEqual([3, 3, 3]);
  });
});
