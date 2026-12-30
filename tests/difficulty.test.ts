/** Настройки сложности в паузе: пресеты, ползунки, автолевелинг. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { active, addXp, loadGame, newGame } from '../src/sim/state';
import * as E from '../src/sim/economy';
import { RULES, newRules, pickPreset, rule, settings, tuneRule, type RuleId } from '../src/sim/rules';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });
const O = { x: 0, y: 0, z: 0 };
const make = (level = 5, high = false) => { const s = newGame(1921); s.level = level; s.high = true; const g = new Game(RAPIER, s, 5); g.bandits = false; if (high) g.cross(g.terrain.gates[0]!); return g; };
const foe = (g: Game) => { const p = g.player.pos; return g.spawnNpc('jackal', 'bandits', p.x + 30, p.z, 0, 'fight', 1); };

describe('наборы', () => {
  it('средний набор это баланс игры, остальные лежат в пределах ползунков и попадают на их шаг', () => {
    expect(Object.values(RULES.presets.normal.fx).every((v) => v === 100)).toBe(true);
    for (const P of Object.values(RULES.presets)) for (const k of Object.keys(RULES.sliders) as RuleId[]) { const S = RULES.sliders[k], v = P.fx[k]; expect(v).toBeGreaterThanOrEqual(S.min); expect(v).toBeLessThanOrEqual(S.max); expect(v % RULES.step).toBe(0); }
    const l = (['easy', 'normal', 'hard', 'hardcore'] as const).map((p) => RULES.presets[p].fx); for (let i = 1; i < l.length; i++) { expect(l[i]!.harm).toBeGreaterThan(l[i - 1]!.harm); expect(l[i]!.deal).toBeLessThan(l[i - 1]!.deal); }
  });
  it('сдвинутый ползунок включает особый набор, готовый набор его не стирает', () => {
    const s = newGame(1); pickPreset(s, 'hard'); expect(tuneRule(s, 'xp', 201)).toBe(200); expect(s.rules.preset).toBe('own'); expect(settings(s).harm).toBe(RULES.presets.hard.fx.harm);
    pickPreset(s, 'easy'); expect(rule(s, 'xp')).toBe(1.25); pickPreset(s, 'own'); expect(rule(s, 'xp')).toBe(2);
    expect(tuneRule(s, 'speed', 900)).toBe(150); expect(tuneRule(s, 'harm', 0)).toBe(25); expect(RULES.presets.hard.fx.xp).toBe(90);
  });
  it('настройки переживают сохранение, а в старом сохранении их нет', () => {
    const s = newGame(1); tuneRule(s, 'burn', 300); s.rules.auto = false; const t = loadGame(JSON.parse(JSON.stringify(s)))!; expect(rule(t, 'burn')).toBe(3); expect(t.rules.auto).toBe(false);
    const old = JSON.parse(JSON.stringify(newGame(1))); delete old.rules; expect(loadGame(old)!.rules).toEqual(newRules()); old.rules = { preset: 'own', own: { harm: 'x', deal: 9999 } }; const b = loadGame(old)!; expect(rule(b, 'harm')).toBe(1); expect(rule(b, 'deal')).toBe(4);
  });
});
describe('что меняют ползунки', () => {
  it('урон врагов и свой урон, но не свои аварии', () => {
    const g = make(), n = foe(g), P = g.player, hit = (to: typeof P, by: typeof P | null, cause: 'shot' | 'crash') => { to.state.hp = to.spec.hp = 1e5; g.wound(to, 60, 'side', O, 0, by, to.pos, cause); return 1e5 - to.state.hp; };
    const a = hit(P, n.v, 'shot'), b = hit(n.v, P, 'shot'), c = hit(P, null, 'crash'); expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(0);
    tuneRule(g.state, 'harm', 400); tuneRule(g.state, 'deal', 25); expect(hit(P, n.v, 'shot') / a).toBeCloseTo(4, 3); expect(hit(n.v, P, 'shot') / b).toBeCloseTo(0.25, 3); expect(hit(P, null, 'crash')).toBeCloseTo(c, 3); g.world.free();
  });
  it('опыт, цены починки и топлива', () => {
    const s = newGame(1), v = active(s); v.hp = 60; v.fuel = 5; const fix = E.repairCost(s), town = E.fuelPrice(s, 'port'), pump = E.pumpPrice(s);
    tuneRule(s, 'xp', 50); addXp(s, 40); expect(s.xp).toBe(20); tuneRule(s, 'mend', 400); expect(Math.abs(E.repairCost(s) - fix * 4)).toBeLessThanOrEqual(2); expect(E.fuelPrice(s, 'port')).toBeCloseTo(town); tuneRule(s, 'fuel', 25); expect(E.fuelPrice(s, 'port')).toBeCloseTo(town / 4); expect(E.pumpPrice(s)).toBeCloseTo(pump / 4);
  });
  it('расход топлива', () => {
    const use = (k: number) => { const g = make(); g.state.quests = {}; tuneRule(g.state, 'burn', k); const v = g.player.state; v.fuel = 15; const c = idle(); c.throttle = 1; for (let i = 0; i < 120; i++) g.step(c); const n = 15 - v.fuel; g.world.free(); return n; };
    const one = use(100); expect(use(400) / one).toBeCloseTo(4, 1); expect(use(25) / one).toBeCloseTo(0.25, 1);
  });
});
describe('автолевелинг', () => {
  it('без него уровень врага случайный и от игрока не зависит', () => {
    for (const high of [false, true]) { const g = make(1, high), [lo, hi] = RULES.fixed[high ? 'high' : 'home']; g.state.rules.auto = false; for (const lv of [1, 16]) { g.state.level = lv; const l = new Set(Array.from({ length: 150 }, () => { const n = foe(g), k = n.brain.level!; g.drop(n); return k; })); expect([...l].sort((a, b) => a - b)).toEqual(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)); } g.world.free(); }
  });
});
