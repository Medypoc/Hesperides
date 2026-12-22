import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { holds, mark, newGame, odds } from '../src/sim/state';
import { ECHOES, FACTIONS, NAMED, PROLOGUE, QUESTS, RADIO, TOWNS, keys } from '../src/sim/data';
import { buyTech, crowd, echoes, favor, office, owner, techOf } from '../src/sim/echo';
import { buyPrice, collectDebt, dueSum, fuelPrice, makeOffers, payDebt, repairCost, sellPrice } from '../src/sim/economy';
import { followRoad, steerTo, newBrain } from '../src/sim/ai';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
import { Rng } from '../src/sim/rng';
beforeAll(async () => { await RAPIER.init(); });
const marks = new Set<string>(); const walk = (o: unknown): void => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'mark') marks.add(String(v)); walk(v); } }; walk(QUESTS); marks.add('debt:paid');
const rules = (r: string) => r.split(/[|&]/).map((x) => x.replace('!', ''));

describe('последствия', () => {
  it('ссылаются только на поступки, которые можно совершить', () => {
    for (const e of ECHOES) for (const r of rules(e.if)) expect(marks.has(r), `${e.id}: ${r}`).toBe(true);
    for (const S of RADIO.stations) for (const l of S.lines) for (const r of l.if ? rules(l.if) : []) expect(marks.has(r), `${S.id}: ${r}`).toBe(true);
    expect(new Set(ECHOES.map((e) => e.id)).size).toBe(ECHOES.length);
  });
  it('двигают цены, топливо, платёж и движение на дорогах', () => {
    const s = newGame(1), tools = sellPrice(s, 'wells', 'tools'), fuel = fuelPrice(s, 'wells'); s.dueDays = 2; const due = dueSum(s); expect(echoes(s)).toHaveLength(0);
    mark(s, 'ruth:tree'); mark(s, 'pump:people'); mark(s, 'ruth:debt'); expect(sellPrice(s, 'wells', 'tools')).toBeGreaterThan(tools * 1.25); expect(fuelPrice(s, 'wells')).toBeLessThan(fuel); expect(dueSum(s)).toBe(due - 6); expect(crowd(s, 'civil')).toBe(2);
    s.garage[0]!.hp = 80; s.lastTown = 'wells'; const fix = repairCost(s); mark(s, 'osip:peace'); expect(repairCost(s)).toBeLessThan(fix);
  });
  it('город меняет хозяина только в важных сценах, и скидку даёт новый хозяин', () => {
    const s = newGame(1); s.lastTown = 'wells'; s.rep.company = 70; s.rep.prospectors = 0; expect(owner(s, 'wells')).toBe('company'); const cheap = buyPrice(s, 'wells', 'tools'), fuel = fuelPrice(s, 'wells');
    mark(s, 'notes:burned'); expect(owner(s, 'wells')).toBe('prospectors'); expect(office(s, 'crown')).toBe('company'); expect(fuelPrice(s, 'wells')).toBeGreaterThan(fuel); expect(buyPrice(s, 'wells', 'tools')).toBeGreaterThanOrEqual(cheap); expect(makeOffers(s, 'wells', new Rng(2)).every((c) => c.faction === 'prospectors')).toBe(true);
    mark(s, 'end:flag'); expect(owner(s, 'wells')).toBe('british'); expect(ECHOES.filter((e) => e.owner && !/notes:|end:/.test(e.if))).toHaveLength(0);
  });
  it('выплаченный долг открывает новую главу, а развязка её закрывает', () => {
    const g = new Game(RAPIER, newGame(3), 3), s = g.state; s.quests.signature = { stage: 1, n: 0, done: true }; expect(g.quests.status('folder')).toBe('locked');
    s.money = 9999; expect(payDebt(s, s.debt)).toBe(true); expect(holds(s, 'debt:paid')).toBe(true); expect(g.quests.status('folder')).toBe('available'); expect(collectDebt(s).result).toBe('none');
    mark(s, 'end:chair'); expect(g.quests.status('folder')).toBe('locked');
  });
  it('помощь одним портит отношения с их врагами, но не до войны', () => {
    const s = newGame(1); favor(s, 'company', 20); expect(s.rep.prospectors).toBe(-6); expect(s.rep.bandits).toBe(-26); for (let i = 0; i < 90; i++) favor(s, 'company', 10); expect(s.rep.prospectors).toBe(-40); expect(s.rep.bandits).toBe(-40);
    for (const f of keys(FACTIONS)) { expect(FACTIONS[f].foes).not.toContain(f); expect(TOWNS[FACTIONS[f].shop]).toBeTruthy(); }
  });
  it('с репутацией «Свой» продают технику фракции', () => {
    const s = newGame(1); expect(techOf(s, 'crown')).toHaveLength(0); s.rep.british = 60; const l = techOf(s, 'crown'); expect(l).toHaveLength(2); s.money = 10; expect(buyTech(s, 'crown', l[0]!)).toBe(false); s.money = 999; expect(buyTech(s, 'crown', l[0]!)).toBe(true); expect(s.money).toBe(999 - NAMED[l[0]!].price!); expect(techOf(s, 'crown')).toHaveLength(1);
  });
  it('друзья приезжают в бой один раз за день и потом уезжают', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; s.rep.british = 30; const r = g.terrain.roads[0]!.pts[60]!; g.player.place(r.x, r.z, 0, g.terrain); g.director.toEvent = g.director.toBandit = 1e9; g.rivals.left = 1e9; const n = g.spawnNpc('jackal', 'bandits', r.x + 40, r.z, 0, 'fight', 1, { gun: 'mg' }); n.brain.decided = true; n.v.power = 0;
    const aid = () => g.npcs.find((k) => k.brain.tag === 'aid'); for (let i = 0; i < 40 / DT && !aid(); i++) { n.v.state.hp = 999; n.brain.age = 0; g.player.state.hp = 150; g.step({ ...idle(), aim: g.aim }); } expect(aid()?.v.ally).toBe(true); expect(s.aidDay).toBe(s.day);
    const f = aid()!; if (g.npcs.includes(n)) g.drop(n); for (let i = 0; i < 10 / DT; i++) g.step({ ...idle(), aim: g.aim }); expect(f.v.ally).toBe(false); expect(f.brain.tag).toBe('traffic');
  });
});
describe('проверки в разговорах', () => {
  it('у каждой видимый шанс, своя сцена провала и свой поступок', () => {
    let n = 0; for (const id of keys(QUESTS)) for (const c of [...(QUESTS[id].choices ?? []), ...QUESTS[id].stages.flatMap((x) => x.choices ?? [])]) if (c.check) { n++; expect(c.fail!.text, id).toBeTruthy(); expect(c.fail!.mark, id).toBeTruthy(); expect(c.fail!.text).not.toBe(c.text); const s = newGame(1), low = odds(s, c.check); s.skills[c.check.skill] = 5; expect(odds(s, c.check)).toBeGreaterThan(low); }
    expect(n).toBeGreaterThanOrEqual(12);
  });
});
describe('радио', () => {
  it('переключается по кругу и говорит о ваших делах', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; s.station = 1; mark(s, 'notes:swap'); const said = new Set<string>(); for (let i = 0; i < 40; i++) said.add(g.radio.line()!); expect([...said].some((t) => t.includes('временно должна'))).toBe(true); expect([...said].some((t) => t.includes('Председатель, как громко'))).toBe(false);
    for (let i = 0; i < 3; i++) g.radio.tune(); expect(s.station).toBe(0); expect(g.radio.line()).toBeNull();
  });
});
describe('пролог', () => {
  const start = () => new Game(RAPIER, { ...newGame(1921), intro: 0 }, 4);
  it('проводит по всем урокам и заканчивается в порту', () => {
    const g = start(), s = g.state, brain = newBrain('travel'), seen: string[] = []; expect(g.mode).toBe('dialog'); g.answer(0); const far = dist2(g.player.pos, TOWNS.port); expect(far).toBeGreaterThan(600);
    for (let i = 0; i < 480 / DT && s.intro >= 0; i++) {
      const L = g.prologue.step_!, p = g.player; if (seen.at(-1) !== L.id) seen.push(L.id); if (g.mode === 'loot') { g.lootAll(); g.closeLoot(); }
      const foe = g.npcs.find((n) => n.brain.tag === 'lesson'), wreck = g.things.find((t) => t.kind === 'wreck'), t = L.id === 'loot' ? wreck : null; let c = idle();
      if (L.id === 'repair') { c.throttle = Math.abs(p.speed) > 1 ? -Math.sign(p.speed) : 0; if (Math.abs(p.speed) < 1.5) g.fieldRepair(); }
      else if (t) { const d = dist2(t, p.pos); c = steerTo(g, p, brain, t.x, t.z, d < 25 ? 5 : 14, DT); if (d < 10) g.interact(); }
      else if (foe && dist2(foe.v.pos, p.pos) < 60) c = L.id === 'shoot' && dist2(foe.v.pos, p.pos) < 30 ? { ...idle(), handbrake: true } : steerTo(g, p, brain, foe.v.pos.x + 14, foe.v.pos.z, 13, DT);
      else { if (!brain.road) { brain.road = g.gateRoad('port'); const r = brain.road.pts; let b = 0; r.forEach((q, k) => { if (dist2(q, p.pos) < dist2(r[b]!, p.pos)) b = k; }); brain.roadI = b; brain.roadDir = g.gate('port', brain.road) < b ? -1 : 1; } c = followRoad(g, p, brain, 14, DT); }
      if (L.id === 'trunk' && i % 300 === 0) g.prologue.seen('trunk'); if (L.id === 'brake' && Math.abs(p.speed) > 8) c.handbrake = true;
      c.aim = foe ? { ...foe.v.pos } : { x: p.pos.x + Math.sin(i / 60) * 30, y: p.pos.y, z: p.pos.z + Math.cos(i / 60) * 30 }; c.fire = !!foe && dist2(foe.v.pos, p.pos) < 60; g.step(c); if (g.atTown === 'port' && L.id === 'town') g.interact();
    }
    expect(seen).toEqual(PROLOGUE.steps.map((x) => x.id)); expect(g.mode).toBe('town'); expect(s.marks).toContain('amos'); expect(g.prologue.farewell).toBeTruthy(); console.log('пролог бота, секунд:', Math.round(s.stats.seconds), 'прочность', Math.round(g.player.state.hp)); expect(s.stats.seconds).toBeGreaterThan(90); expect(s.stats.defeats).toBe(0);
  });
  it('пропускается одной кнопкой', () => { const g = start(); g.answer(1); expect(g.state.intro).toBe(-1); expect(dist2(g.player.pos, TOWNS.port)).toBeLessThan(140); expect(newGame(1).intro).toBe(-1); });
});
