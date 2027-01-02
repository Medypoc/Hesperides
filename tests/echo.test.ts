import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { mark, newGame } from '../src/sim/state';
import { FACTIONS, QUESTS, TOWNS, keys } from '../src/sim/data';
import { crowd, echoes, favor } from '../src/sim/echo';
import { fuelPrice, repairCost, sellPrice } from '../src/sim/economy';

import { idle } from '../src/sim/vehicle';

beforeAll(async () => { await RAPIER.init(); });
const marks = new Set<string>(); const walk = (o: unknown): void => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'mark') marks.add(String(v)); walk(v); } }; walk(QUESTS);

describe('последствия', () => {
  it('двигают цены, топливо, оплату и движение на дорогах', () => {
    const s = newGame(1), tools = sellPrice(s, 'wells', 'tools'), fuel = fuelPrice(s, 'wells'); expect(echoes(s)).toHaveLength(0);
    mark(s, 'ruth:wells'); mark(s, 'pump:people'); expect(sellPrice(s, 'wells', 'tools')).toBeGreaterThan(tools * 1.1); expect(fuelPrice(s, 'wells')).toBeLessThan(fuel); expect(crowd(s, 'civil')).toBe(1.5);
    s.garage[0]!.hp = 80; s.lastTown = 'wells'; const fix = repairCost(s); mark(s, 'osip:peace'); expect(repairCost(s)).toBeLessThan(fix);
  });
  it('помощь одним портит отношения с их врагами, но не до войны', () => {
    const s = newGame(1); favor(s, 'company', 20); expect(s.rep.prospectors).toBe(-6); expect(s.rep.bandits).toBe(-26); for (let i = 0; i < 90; i++) favor(s, 'company', 10); expect(s.rep.prospectors).toBe(-40); expect(s.rep.bandits).toBe(-40);
    for (const f of keys(FACTIONS)) { expect(FACTIONS[f].foes).not.toContain(f); expect(TOWNS[FACTIONS[f].shop]).toBeTruthy(); }
  });
  it('друзья приезжают в бой один раз за день и потом уезжают', () => {
    const g = new Game(RAPIER, newGame(1921), 5), s = g.state; s.rep.british = 30; const r = g.terrain.roads[0]!.pts[60]!; g.player.place(r.x, r.z, 0, g.terrain); g.director.toEvent = g.director.toBandit = 1e9; g.rivals.left = 1e9; const n = g.spawnNpc('jackal', 'bandits', r.x + 40, r.z, 0, 'fight', 1, { gun: 'mg' }); n.brain.decided = true; n.v.power = 0;
    const aid = () => g.npcs.find((k) => k.brain.tag === 'aid'); for (let i = 0; i < 40 / DT && !aid(); i++) { n.v.state.hp = 999; n.brain.age = 0; g.player.state.hp = 150; g.step({ ...idle(), aim: g.aim }); } expect(aid()?.v.ally).toBe(true); expect(s.aidDay).toBe(s.day);
    const f = aid()!; if (g.npcs.includes(n)) g.drop(n); for (let i = 0; i < 10 / DT; i++) g.step({ ...idle(), aim: g.aim }); expect(f.v.ally).toBe(false); expect(f.brain.tag).toBe('traffic');
  });
});
