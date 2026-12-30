/** Длительность боя, решение по отзыву: верным орудием равного врага подбивают примерно за 5 секунд, чужим за 9–11, тяжёлого не дольше чем за 13,5. Меньше трёх попаданий не бывает, а каждый уровень разницы меняет время на 20 %. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game, DT } from '../src/sim/game';
import { active, newGame, newVehicle } from '../src/sim/state';
import { aimedPart, burst, damage } from '../src/sim/combat';
import { fitOf, CFG, GUNS, VEHICLES, WEAPONS, type GunId, type VehicleKind } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });

const make = (lv: number, guns: GunId[], kind: 'light' | 'medium', high = false) => { const s = newGame(1921); s.level = lv; s.garage[0] = { ...newVehicle(kind, guns), hp: 9999 }; if (high) { s.marks.push('visit:high'); s.pos = { x: 8800, z: -900, yaw: 0 }; } const g = new Game(RAPIER, s, 7); g.bandits = false; active(s).guns = guns; return g; };
const UP = CFG.foe.buff.hp;
/** Секунды непрерывного огня по врагу уровня lv, все пули в цель, из лучшего для него орудия. */
const ttk = (g: Game, kind: VehicleKind, lv: number, armor = VEHICLES[kind].armor + g.harsh.armor, elite = false) => g.vigor(kind, lv, armor, elite) / active(g.state).guns.reduce((n, k) => Math.max(n, k ? burst(WEAPONS[k], armor) * fitOf(k, kind) : 0), 0);
/** Обычное снаряжение к каждому уровню. */
const USUAL: [number, GunId[], 'light' | 'medium', boolean][] = [[1, ['lewis'], 'light', false], [3, ['mg'], 'light', false], [4, ['shotgun'], 'light', false], [5, ['madsen'], 'light', false], [7, ['hmg'], 'light', false], [10, ['cannon'], 'light', false], [8, ['vickers', 'hmg'], 'medium', true], [10, ['vickers', 'pompom'], 'medium', true], [12, ['unicorn', 'vickers'], 'medium', true], [14, ['salvo', 'pompom'], 'medium', true]];

describe('длительность боя', () => {
  it('равный враг держится около пяти секунд под верным орудием и до одиннадцати под чужим, тяжёлый не больше тринадцати с половиной', { timeout: 90000 }, () => {
    const rows: string[] = [];
    for (const [lv, guns, kind, high] of USUAL) {
      const g = make(lv, guns, kind, high), a = ttk(g, 'jackal', lv), b = ttk(g, 'bull', lv); rows.push(`${high ? 'нагорье' : 'побережье'} ${lv} ${guns.join('+')}: ${a.toFixed(1)} / ${b.toFixed(1)}`);
      expect.soft(a, rows.at(-1)).toBeGreaterThan(4); expect.soft(a, rows.at(-1)).toBeLessThan(11.4); expect.soft(b, rows.at(-1)).toBeLessThan(9.05 * UP); g.world.free();
    }
    console.log(rows.join('\n'));
    for (const [lv, high] of [[5, false], [10, false], [14, true]] as const) { const g = make(lv, ['lewis'], 'light', high); expect(ttk(g, 'jackal', lv)).toBeLessThan(7.6 * UP); expect(ttk(g, 'bull', lv)).toBeLessThan(9.05 * UP); g.world.free(); }
  });
  it('каждый уровень разницы меняет время на 20 %, именные враги держатся дольше', () => {
    const g = make(5, ['madsen'], 'light'), a = ttk(g, 'jackal', 5); expect(ttk(g, 'jackal', 6) / a).toBeCloseTo(1.2, 1); expect(ttk(g, 'jackal', 7) / a).toBeCloseTo(1.44, 1); expect(ttk(g, 'jackal', 4) / a).toBeCloseTo(1 / 1.2, 1);
    expect(ttk(g, 'jackal', 5, 2, true)).toBeGreaterThan(12); expect(ttk(g, 'jackal', 5, 2, true)).toBeLessThan(20); g.world.free();
  });
  it('врага своего уровня не подбить меньше чем тремя попаданиями из любого орудия', () => {
    for (const [lv, high] of [[5, false], [12, true]] as const) { const g = make(lv, ['lewis'], high ? 'medium' : 'light', high), armor = VEHICLES.jackal.armor + g.harsh.armor; for (const gun of GUNS) { active(g.state).guns = [gun]; const w = WEAPONS[gun]; expect(g.vigor('jackal', lv, armor) / (damage(w.power, armor) * w.pellets * fitOf(gun, 'jackal')), gun).toBeGreaterThan(2); } g.world.free(); }
  });
  it('точное попадание сильнее, и случая в нём нет', () => {
    const half = [1, 0.8, 2], g = make(5, ['lewis'], 'light'), p = g.player, f = p.forward; expect(aimedPart('front', 0, -0.4, 2, half)).toBe('engine'); expect(aimedPart('front', 0, 0.2, 2, half)).toBeNull(); expect(aimedPart('side', 1, 0.5, 1.6, half)).toBe('engine'); expect(aimedPart('side', 1, 0.1, 1.6, half)).toBeNull(); expect(aimedPart('rear', 0, 0.9, -1, half)).toBe('gun'); expect(aimedPart('side', 1, -0.5, -1.5, half)).toBe('wheelL'); expect(aimedPart('rear', 0, 0, -2, half)).toBeNull();
    const n = g.spawnNpc('jackal', 'bandits', p.pos.x + f.x * 16, p.pos.z + f.z * 16, 0, 'parked', 1), [w, h, l] = n.v.half as [number, number, number], loss = (at: { x: number; y: number; z: number }, by: typeof p | null) => { const was = n.v.state.hp; g.wound(n.v, 12, 'front', at, 1, by, n.v.pos); return was - n.v.state.hp; };
    const plain = loss({ x: 0, y: h * 0.3, z: l }, p); for (let i = 0; i < 5; i++) expect(loss({ x: w * 0.2, y: -h * 0.5, z: l }, p)).toBeCloseTo(plain * CFG.crit); expect(loss({ x: 0, y: -h * 0.5, z: l }, null)).toBeCloseTo(plain); g.world.free();
  });
  it('в самой игре бой длится столько же, сколько по расчёту', () => {
    for (const gun of ['lewis', 'madsen', 'hmg'] as const) {
      const g = make(5, [gun], 'light'), p = g.player, f = p.forward, n = g.spawnNpc('jackal', 'bandits', p.pos.x + f.x * 16, p.pos.z + f.z * 16, 0, 'parked', 1); n.brain.decided = true; let t = 0;
      while (!n.v.dead && !n.v.surrendered && t < 30) { g.step({ ...idle(), handbrake: true, aim: { ...n.v.pos }, fire: true }); t += DT; }
      const want = n.v.spec.hp / burst(WEAPONS[gun], n.v.spec.armor) / fitOf(gun, 'jackal'); console.log(gun, 'бой', t.toFixed(1), 'расчёт', want.toFixed(1)); expect(t).toBeLessThan(want * 1.25 + 2.5); g.world.free();
    }
  });
  it('машина игрока под огнём равного врага держится от 9 до 35 секунд и на побережье, и на нагорье', () => {
    const rows: string[] = [];
    for (const [lv, guns, kind, high, hp, armor] of [[2, ['lewis'], 'light', false, 200, 1], [6, ['madsen'], 'light', false, 260, 2], [9, ['hmg'], 'medium', false, 440, 4], [8, ['vickers'], 'medium', true, 460, 5], [12, ['vickers'], 'medium', true, 560, 6]] as const) {
      const g = make(lv, [...guns], kind, high); let sum = 0; const N = 150;
      for (let i = 0; i < N; i++) { const e = g.spawnNpc(i % 3 ? 'jackal' : 'bull', 'bandits', g.player.pos.x + 30, g.player.pos.z, 0, 'fight', 1); for (const k of e.v.state.guns) if (k) { const w = WEAPONS[k], pw = (w.foe ?? w.power) * e.v.power; sum += (Math.max(0.3 * pw, pw - armor) * w.pellets) / w.interval; } g.drop(e); }
      const t = hp / (sum / N); expect.soft(t, `уровень ${lv}`).toBeGreaterThan(9); expect.soft(t, `уровень ${lv}`).toBeLessThan(35); rows.push(`${high ? 'нагорье' : 'побережье'} ${lv}, прочность ${hp}: ${(hp / (sum / N)).toFixed(1)} с`); g.world.free();
    }
    console.log(rows.join('\n'));
  });
});
