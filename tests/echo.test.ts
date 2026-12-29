import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { mark, newGame, skilled } from '../src/sim/state';
import { ECHOES, FACTIONS, NAMED, PROLOGUE, QUESTS, TOWNS, keys } from '../src/sim/data';
import { crowd, echoes, favor, makerOf, office, owner, techAt } from '../src/sim/echo';
import { buyGear, fuelPrice, gears, lock, rack, repairCost, sellPrice } from '../src/sim/economy';
import { followRoad, steerTo, newBrain } from '../src/sim/ai';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });
const marks = new Set<string>(); const walk = (o: unknown): void => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'mark') marks.add(String(v)); walk(v); } }; walk(QUESTS);
const rules = (r: string) => r.split(/[|&]/).map((x) => x.replace('!', ''));

describe('последствия', () => {
  it('ссылаются только на поступки, которые можно совершить', () => {
    for (const e of ECHOES) for (const r of rules(e.if)) expect(marks.has(r), `${e.id}: ${r}`).toBe(true);
    expect(new Set(ECHOES.map((e) => e.id)).size).toBe(ECHOES.length);
  });
  it('двигают цены, топливо, оплату и движение на дорогах', () => {
    const s = newGame(1), tools = sellPrice(s, 'wells', 'tools'), fuel = fuelPrice(s, 'wells'); expect(echoes(s)).toHaveLength(0);
    mark(s, 'ruth:wells'); mark(s, 'pump:people'); expect(sellPrice(s, 'wells', 'tools')).toBeGreaterThan(tools * 1.1); expect(fuelPrice(s, 'wells')).toBeLessThan(fuel); expect(crowd(s, 'civil')).toBe(1.5);
    s.garage[0]!.hp = 80; s.lastTown = 'wells'; const fix = repairCost(s); mark(s, 'osip:peace'); expect(repairCost(s)).toBeLessThan(fix);
  });
  it('до третьего акта города остаются у прежних хозяев, а сгоревшая слобода меняет описание города', () => {
    const s = newGame(1); for (const e of ECHOES) { expect(e.owner, e.id).toBeUndefined(); mark(s, rules(e.if)[0]!); } expect(owner(s, 'wells')).toBe('prospectors'); expect(office(s, 'crown')).toBe('company');
    expect(ECHOES.filter((e) => e.about).every((e) => e.town === 'copper')).toBe(true);
  });
  it('помощь одним портит отношения с их врагами, но не до войны', () => {
    const s = newGame(1); favor(s, 'company', 20); expect(s.rep.prospectors).toBe(-6); expect(s.rep.bandits).toBe(-26); for (let i = 0; i < 90; i++) favor(s, 'company', 10); expect(s.rep.prospectors).toBe(-40); expect(s.rep.bandits).toBe(-40);
    for (const f of keys(FACTIONS)) { expect(FACTIONS[f].foes).not.toContain(f); expect(TOWNS[FACTIONS[f].shop]).toBeTruthy(); }
  });
  it('с репутацией «Свой» продают технику фракции', () => {
    const s = newGame(1); const all = techAt(s, 'crown').length; expect(all).toBe(4); const i = gears(s, 'crown').find((k) => k.trim!.named && makerOf(k.trim!.named) === 'british')!, gun = rack(s, 'crown').find((k) => k.trim?.named)!; expect(gun).toBeTruthy(); s.money = 999; expect(lock(s, 'crown', i)!.left).toBeGreaterThan(0); expect(buyGear(s, 'crown', i.uid)).toBeNull(); s.rep.british = 60; s.money = 10; expect(buyGear(s, 'crown', i.uid)).toBeNull(); s.money = 999; expect(buyGear(s, 'crown', i.uid)).toBe('dash'); expect(s.money).toBe(999 - NAMED[i.trim!.named!].price!); expect(techAt(s, 'crown')).toHaveLength(all - 1);
  });
  it('друзья приезжают в бой один раз за день и потом уезжают', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; s.rep.british = 30; const r = g.terrain.roads[0]!.pts[60]!; g.player.place(r.x, r.z, 0, g.terrain); g.director.toEvent = g.director.toBandit = 1e9; g.rivals.left = 1e9; const n = g.spawnNpc('jackal', 'bandits', r.x + 40, r.z, 0, 'fight', 1, { gun: 'mg' }); n.brain.decided = true; n.v.power = 0;
    const aid = () => g.npcs.find((k) => k.brain.tag === 'aid'); for (let i = 0; i < 40 / DT && !aid(); i++) { n.v.state.hp = 999; n.brain.age = 0; g.player.state.hp = 150; g.step({ ...idle(), aim: g.aim }); } expect(aid()?.v.ally).toBe(true); expect(s.aidDay).toBe(s.day);
    const f = aid()!; if (g.npcs.includes(n)) g.drop(n); for (let i = 0; i < 10 / DT; i++) g.step({ ...idle(), aim: g.aim }); expect(f.v.ally).toBe(false); expect(f.brain.tag).toBe('traffic');
  });
});
describe('проверки в разговорах', () => {
  it('требование видно заранее, растёт по сюжету и не выше шести, а рядом есть обычный выбор', () => {
    let n = 0, last = 0; for (const id of keys(QUESTS)) for (const list of [QUESTS[id].choices ?? [], ...QUESTS[id].stages.flatMap((x) => x.people ?? [x]).map((x) => x.choices ?? [])]) for (const c of list) if (c.check) {
      n++; const { need, skill } = c.check, Q = QUESTS[id]; expect(need, id).toBeGreaterThanOrEqual(1); expect(need, id).toBeLessThanOrEqual(6); expect(list.some((o) => !o.check && !o.if && !o.trust && !o.cost && (o.money ?? 0) >= 0), `${id}: нет обычного выбора`).toBe(true);
      // Глава открывается с уровня lvl, к этому времени есть lvl - 1 очков.
      if (Q.lvl) { expect(need, id).toBeLessThanOrEqual(Q.lvl - 1); expect(need, id).toBeGreaterThanOrEqual(last); last = need; }
      const s = newGame(1); expect(skilled(s, c.check)).toBe(0); s.skills[skill] = need; expect(skilled(s, c.check)).toBe(need);
    }
    expect(n).toBe(15); const s = newGame(1); s.skills.trade = 6; expect(skilled(s, { skill: 'mech', need: 4 })).toBe(0); s.picks.push('tongue'); expect(skilled(s, { skill: 'mech', need: 4 })).toBe(6);
  });
});
describe('пролог', () => {
  const start = () => new Game(RAPIER, { ...newGame(1921), intro: 0 }, 4);
  it('проводит по всем урокам и заканчивается в порту', () => {
    const g = start(), s = g.state, brain = newBrain('travel'), seen: string[] = []; expect(g.mode).toBe('dialog'); g.answer(0); const far = dist2(g.player.pos, TOWNS.port); expect(far).toBeGreaterThan(600);
    for (let i = 0; i < 480 / DT && s.intro >= 0; i++) {
      const L = g.prologue.step_!, p = g.player; if (seen.at(-1) !== L.id) seen.push(L.id); if (g.mode === 'loot') { g.lootAll(); g.closeLoot(); }
      const foe = g.npcs.find((n) => n.brain.tag === 'lesson'), wreck = g.things.find((t) => t.kind === 'wreck'), t = L.id === 'loot' ? wreck : null, pump = L.id === 'fuel' ? g.things.find((k) => k.kind === 'pump' && k.look === 'lesson') : null; let c = idle();
      if (L.id === 'repair') { c.throttle = Math.abs(p.speed) > 1 ? -Math.sign(p.speed) : 0; if (Math.abs(p.speed) < 1.5) g.fieldRepair(); }
      else if (pump) { const d = dist2(pump, p.pos); c = d < 10 ? { ...idle(), handbrake: true } : steerTo(g, p, brain, pump.x, pump.z, d < 40 ? 6 : 14, DT); if (d < 10 && Math.abs(p.speed) < 5) g.interact(); }
      else if (t) { const d = dist2(t, p.pos); c = steerTo(g, p, brain, t.x, t.z, d < 25 ? 5 : 14, DT); if (d < 10) g.interact(); }
      else if (foe && dist2(foe.v.pos, p.pos) < 60) c = L.id === 'shoot' && dist2(foe.v.pos, p.pos) < 30 ? { ...idle(), handbrake: true } : steerTo(g, p, brain, foe.v.pos.x + 14, foe.v.pos.z, 13, DT);
      else { if (!brain.road) { brain.road = g.gateRoad('port'); const r = brain.road.pts; let b = 0; r.forEach((q, k) => { if (dist2(q, p.pos) < dist2(r[b]!, p.pos)) b = k; }); brain.roadI = b; brain.roadDir = g.gate('port', brain.road) < b ? -1 : 1; } c = followRoad(g, p, brain, 14, DT); }
      if (L.id === 'trunk' && i % 300 === 0) g.prologue.seen('trunk'); if (L.id === 'brake' && Math.abs(p.speed) > 8) c.handbrake = true;
      c.aim = foe ? { ...foe.v.pos } : { x: p.pos.x + Math.sin(i / 60) * 30, y: p.pos.y, z: p.pos.z + Math.cos(i / 60) * 30 }; c.fire = !!foe && dist2(foe.v.pos, p.pos) < 60; g.step(c); if (g.atTown === 'port' && L.id === 'town') g.interact();
    }
    expect(seen).toEqual(PROLOGUE.steps.map((x) => x.id)); expect(g.mode).toBe('town'); expect(s.quests.lesson).toEqual({ stage: 0, n: 0 }); expect(s.quests.grave).toBeUndefined(); expect(g.quests.present('port')).toContain('amos'); const cash = s.money; g.quests.sit('amos'); const o = g.quests.options()[0]!; expect(o.label).toBe('Обучение: Первый рейс — завершить'); o.run(); expect(g.dialog?.log).toBeTruthy(); for (let k = 0; g.dialog && k < 40; k++) g.answer(g.dialog.options.findLastIndex((x) => x.kind !== 'skip')); expect(s.quests.lesson!.done).toBe(true); expect(s.marks).toContain('amos'); expect(s.money).toBe(cash + 20); expect(s.quests.grave).toBeTruthy(); console.log('пролог бота, секунд:', Math.round(s.stats.seconds), 'прочность', Math.round(g.player.state.hp)); expect(s.stats.seconds).toBeGreaterThan(90); expect(s.stats.defeats).toBe(0);
  });
  it('пропускается одной кнопкой', () => { const g = start(); g.answer(1); expect(g.state.intro).toBe(-1); expect(dist2(g.player.pos, TOWNS.port)).toBeLessThan(140); expect(newGame(1).intro).toBe(-1); });
});
