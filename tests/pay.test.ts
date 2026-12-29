/** Доход: работа выгоднее грабежа, репутация у того, кто дал дело, и мир за деньги. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { active, count, keep, newGame, specOf, type GameState } from '../src/sim/state';
import { CFG, CHARS, FACTIONS, QUESTS, isPlace, keys, type VehicleKind } from '../src/sim/data';
import { bidPrice, feud, growth, makeJob, makeOffers, makePeace, mountItem, openOffers, peacePrice, questFee, settle } from '../src/sim/economy';
import { qty } from '../src/sim/trunk';
import { Rng } from '../src/sim/rng';
beforeAll(() => RAPIER.init());

/** Средняя добыча с бандита в деньгах, если всё продать в порту. */
function spoils(g: Game, kind: VehicleKind, level: number, n = 1500): number {
  const s = g.state; let sum = 0;
  for (let i = 0; i < n; i++) {
    s.level = level; s.money = 0; g.loot = null; g.mode = 'drive'; for (const t of g.things.filter((k) => k.kind === 'wreck')) g.removeThing(t);
    const p = g.player.pos, e = g.spawnNpc(kind, 'bandits', p.x + 30, p.z, 0, 'fight', 1); g.wound(e.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, e.v.pos);
    const t = g.things.find((k) => k.kind === 'wreck'); if (t) { for (const k of t.items ?? []) sum += bidPrice(s, 'port', k.id, k.trim) * qty(k); t.use!(); sum += s.money; }
  }
  return sum / n;
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
const at = (level: number): GameState => { const s = newGame(1921); s.level = level; return s; };

describe('доход', () => {
  it('на каждом уровне контракт платит больше, чем в среднем снимают с бандита, а задание больше, чем с самого сильного', () => {
    const g = new Game(RAPIER, newGame(1921), 5); g.bandits = false;
    for (const level of [1, 3, 6, 10]) {
      const s = at(level); s.rep.company = 30; const all = Array.from({ length: 40 }, (_, i) => makeOffers(s, 'port', new Rng(i + 1))).flat(), pay = (t: string) => mean(all.filter((c) => c.type === t && !c.cls).map((c) => c.pay)), loot = spoils(g, 'jackal', level), side = questFee(s, 'photos');
      console.log(`уровень ${level}: добыча ${loot.toFixed(0)}, охота ${pay('hunt').toFixed(0)}, доставка ${pay('delivery').toFixed(0)}, задание ${side}`);
      expect(loot, `уровень ${level}`).toBeGreaterThan(5); if (level > 1) expect(pay('hunt')).toBeGreaterThan(loot * 1.3); expect(pay('delivery')).toBeGreaterThan(loot * 1.5); expect(side).toBeGreaterThan(loot * 2.5);
    }
  }, 120000);
  it('на нагорье добыча богаче, но контракт всё равно выгоднее', () => {
    const s0 = newGame(1921); s0.high = true; const g = new Game(RAPIER, s0, 5); g.bandits = false; g.cross(g.terrain.gates[0]!);
    for (const level of [5, 9]) { const s = at(level); s.high = true; s.rep.company = 30; const all = Array.from({ length: 40 }, (_, i) => ((s.day = 2), makeOffers(s, 'copper', new Rng(i + 1)))).flat(), pay = (t: string) => mean(all.filter((c) => c.type === t && !c.cls).map((c) => c.pay)), loot = spoils(g, 'jackal', level); console.log(`нагорье, уровень ${level}: добыча ${loot.toFixed(0)}, охота ${pay('hunt').toFixed(0)}, доставка ${pay('delivery').toFixed(0)}`); expect(pay('hunt')).toBeGreaterThan(loot * 1.3); expect(pay('delivery')).toBeGreaterThan(loot * 1.5); }
    g.world.free();
  }, 120000);
  it('дополнительное задание платит не меньше двух обычных доставок своего уровня, а запчасти оплачены отдельно', () => {
    for (const level of [1, 5, 11, 16]) for (const id of keys(QUESTS)) {
      const Q = QUESTS[id], s = at(level), fee = questFee(s, id); if (Q.kind === 'story' || Q.kind === 'lesson' || Q.fee === 0) { expect(fee, id).toBe(Q.reward?.money ?? 0); continue; }
      const n = Q.stages.reduce((a, st) => a + (st.type === 'bring' ? st.n! : 0), 0); expect(fee, id).toBeGreaterThanOrEqual(Math.floor(2 * CFG.pay.usual * growth(s)) + n * CFG.pay.part);
    }
    for (const c of keys(CHARS)) if (CHARS[c].job === 'hunt') expect(makeJob(at(3), c, new Rng(1)).pay).toBeGreaterThanOrEqual(140);
  });
  it('плата за задание приходит один раз', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; s.level = 4; s.quests.grave = { stage: 0, n: 0, done: true }; s.quests.heart = { stage: 0, n: 0, done: true }; s.quests.wasps = { stage: 2, n: 0 }; g.town = 'wells'; g.quests.sit('osip');
    const cash = s.money, rep = s.rep.prospectors, fee = questFee(s, 'wasps'); g.quests.options().find((o) => o.label.startsWith('Доп. задание: Осиная вышка'))!.run(); expect(s.quests.wasps.done).toBe(true); expect(s.money).toBe(cash + fee); expect(s.rep.prospectors).toBe(rep + 8);
  });
});
describe('репутация', () => {
  it('каждое задание человека из бара поднимает репутацию у его фракции хотя бы при одном исходе, и награда видна заранее', () => {
    const g = new Game(RAPIER, newGame(1921), 5);
    for (const id of keys(QUESTS)) { const Q = QUESTS[id]; if (Q.kind === 'story') continue; const picks = [...(Q.choices ?? []), ...Q.stages.flatMap((s) => s.choices ?? [])], reps = [Q.reward?.rep, ...picks.map((c) => c.rep)].filter(Boolean).flatMap((r) => keys(r!).filter((f) => r![f]! > 0)); expect(reps.length, id).toBeGreaterThan(0); if (!isPlace(Q.giver)) { const own = CHARS[Q.giver].faction; if (!['sleepers', 'liza'].includes(id)) expect(reps, id).toContain(own); } if (id !== 'lesson' && id !== 'floor') expect(g.quests.prize(id), id).toMatch(/^Награда: ./); }
  });
  it('контракт засчитывает фракция того, кто его дал', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); let seen = 0;
    for (const t of ['port', 'crown'] as const) for (let d = 1; d < 30; d++) { s.day = d; s.level = 4; s.contracts = []; s.trunk = []; s.offers[t] = makeOffers(s, t, new Rng(d)); g.town = t; for (const who of g.quests.present(t)) { const k = g.quests.deals(t, who).find((c) => c.type === 'delivery' && !c.cls && !c.via); if (!k || s.contracts.length) continue; g.quests.sit(who); g.quests.options().find((o) => o.label.startsWith(`Контракт: ${k.title}`))!.run(); const yes = g.quests.options()[0]!; if (yes.disabled) continue; const f = CHARS[who].faction; expect(yes.hint).toContain(`${FACTIONS[f].short} +3`); yes.run(); const was = s.rep[f]; settle(s, k.to); expect(s.rep[f]).toBe(was + 3); seen++; } }
    expect(seen).toBeGreaterThan(5); expect(openOffers(s, 'port').length).toBeGreaterThan(0);
  });
});
describe('плата за мир', () => {
  it('поднимает репутацию до нуля и не выше, и чем глубже ссора, тем дороже очко', () => {
    const s = at(1); s.rep.company = 5; expect(peacePrice(s, 'company')).toBe(0); s.rep.company = -9; expect(peacePrice(s, 'company')).toBe(0);
    const p = [-10, -30, -60, -100].map((r) => { s.rep.company = r; return peacePrice(s, 'company') / -r; }); for (let i = 1; i < p.length; i++) expect(p[i]!).toBeGreaterThan(p[i - 1]!);
    s.rep.company = -40; s.money = 10; expect(makePeace(s, 'company')).toBe(false); const c = peacePrice(s, 'company'); s.money = c + 7; expect(makePeace(s, 'company')).toBe(true); expect([s.money, s.rep.company]).toEqual([7, 0]); expect(makePeace(s, 'company')).toBe(false);
  });
  it('мир предлагает человек фракции в баре, а сюжетную ссору деньгами не уладить', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 5); g.town = 'port'; g.quests.sit('pike'); const find = (l: string) => g.quests.options().find((o) => o.label.startsWith(l)); expect(find('Помириться')).toBeUndefined();
    s.rep.company = -60; s.money = 9999; find('Помириться')!.run(); expect(g.bar!.line).toContain(`${peacePrice(s, 'company')} $`); find('Не сейчас')!.run(); expect(s.money).toBe(9999); find('Помириться')!.run(); find('Заплатить')!.run(); expect(s.rep.company).toBe(0); expect(s.money).toBeLessThan(9999); expect(find('Помириться')).toBeUndefined();
    s.rep.company = -60; s.marks.push('act2:stay'); expect(feud(s, 'company')).toBeTruthy(); const cash = s.money; find('Помириться')!.run(); expect(g.bar!.line).toContain('не исправить'); expect(find('Заплатить')).toBeUndefined(); expect(makePeace(s, 'company')).toBe(false); expect([s.money, s.rep.company]).toEqual([cash, -60]); expect(feud(s, 'british')).toBeNull();
  });
});
describe('замена орудия в дороге', () => {
  it('если багажник полон, снятое ложится в добычу на место нового', () => {
    const s = newGame(1), v = active(s); v.guns[0] = 'mg'; s.trunk = []; while (keep(s, 'part') === 'trunk'); s.stash = [];
    const loot = [{ uid: 900, id: 'shotgun' as const, x: 0, y: 0, rot: 0 }], n = s.trunk.length; expect(mountItem(s, 0, 900, [s.trunk, loot], 'trunk')).toBe(false); expect(v.guns[0]).toBe('mg');
    expect(mountItem(s, 0, 900, [s.trunk, loot], 'trunk', { list: loot, size: [6, 4] })).toBe(true); expect(v.guns[0]).toBe('shotgun'); expect(loot.map((i) => i.id)).toEqual(['mg']); expect(s.trunk).toHaveLength(n); expect(count(s, 'part')).toBeGreaterThanOrEqual(0); expect(specOf(s).guns).toBe(1);
  });
});
