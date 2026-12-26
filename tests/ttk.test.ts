/** Длительность боя, решение по отзыву: равного врага подбивают примерно за 3 секунды, самое большее за 6, а каждый уровень разницы меняет время на 20 %. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game, DT } from '../src/sim/game';
import { active, newGame, newVehicle } from '../src/sim/state';
import { burst } from '../src/sim/combat';
import { VEHICLES, WEAPONS, type GunId, type VehicleKind } from '../src/sim/data';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });

const make = (lv: number, guns: GunId[], kind: 'light' | 'medium', high = false) => { const s = newGame(1921); s.level = lv; s.garage[0] = { ...newVehicle(kind, guns), hp: 9999 }; if (high) { s.marks.push('visit:high'); s.pos = { x: 8800, z: -900, yaw: 0 }; } const g = new Game(RAPIER, s, 7); g.bandits = false; return g; };
/** Секунды непрерывного огня по врагу уровня lv, все пули в цель. */
const ttk = (g: Game, kind: VehicleKind, lv: number, armor = VEHICLES[kind].armor + g.harsh.armor, elite = false) => g.vigor(kind, lv, armor, elite) / active(g.state).guns.reduce((n, k) => n + (k ? burst(WEAPONS[k], armor) : 0), 0);
/** Обычное снаряжение к каждому уровню. */
const USUAL: [number, GunId[], 'light' | 'medium', boolean][] = [[1, ['lewis'], 'light', false], [3, ['mg'], 'light', false], [4, ['shotgun'], 'light', false], [5, ['madsen'], 'light', false], [7, ['hmg'], 'light', false], [10, ['cannon'], 'light', false], [8, ['vickers', 'hmg'], 'medium', true], [10, ['vickers', 'pompom'], 'medium', true], [12, ['unicorn', 'vickers'], 'medium', true], [14, ['salvo', 'pompom'], 'medium', true]];

describe('длительность боя', () => {
  it('равный враг держится около трёх секунд, тяжёлый не больше шести, слабым орудием не больше чем вдвое дольше', { timeout: 90000 }, () => {
    const rows: string[] = [];
    for (const [lv, guns, kind, high] of USUAL) {
      const g = make(lv, guns, kind, high), a = ttk(g, 'jackal', lv), b = ttk(g, 'bull', lv); rows.push(`${high ? 'нагорье' : 'побережье'} ${lv} ${guns.join('+')}: ${a.toFixed(1)} / ${b.toFixed(1)}`);
      expect.soft(a, rows.at(-1)).toBeGreaterThan(2); expect.soft(a, rows.at(-1)).toBeLessThan(4.2); expect.soft(b, rows.at(-1)).toBeLessThan(6.05); g.world.free();
    }
    console.log(rows.join('\n'));
    for (const [lv, high] of [[5, false], [10, false], [14, true]] as const) { const g = make(lv, ['lewis'], 'light', high); expect(ttk(g, 'jackal', lv)).toBeLessThan(6.05); expect(ttk(g, 'bull', lv)).toBeLessThan(6.05); g.world.free(); }
  });
  it('каждый уровень разницы меняет время на 20 %, именные враги держатся дольше', () => {
    const g = make(5, ['madsen'], 'light'), a = ttk(g, 'jackal', 5); expect(ttk(g, 'jackal', 6) / a).toBeCloseTo(1.2, 1); expect(ttk(g, 'jackal', 7) / a).toBeCloseTo(1.44, 1); expect(ttk(g, 'jackal', 4) / a).toBeCloseTo(1 / 1.2, 1);
    expect(ttk(g, 'jackal', 5, 2, true)).toBeGreaterThan(8); expect(ttk(g, 'jackal', 5, 2, true)).toBeLessThan(16); g.world.free();
  });
  it('в самой игре бой длится столько же, сколько по расчёту', () => {
    for (const gun of ['lewis', 'madsen', 'hmg'] as const) {
      const g = make(5, [gun], 'light'), p = g.player, f = p.forward, n = g.spawnNpc('jackal', 'bandits', p.pos.x + f.x * 16, p.pos.z + f.z * 16, 0, 'parked', 1); n.brain.decided = true; let t = 0;
      while (!n.v.dead && !n.v.surrendered && t < 15) { g.step({ ...idle(), handbrake: true, aim: { ...n.v.pos }, fire: true }); t += DT; }
      const want = n.v.spec.hp / burst(WEAPONS[gun], n.v.spec.armor); console.log(gun, 'бой', t.toFixed(1), 'расчёт', want.toFixed(1)); expect(t).toBeLessThan(want + 2.5); g.world.free();
    }
  });
  it('машина игрока под огнём равного врага держится от 8 до 22 секунд и на побережье, и на нагорье', () => {
    const rows: string[] = [];
    for (const [lv, guns, kind, high, hp, armor] of [[2, ['lewis'], 'light', false, 200, 1], [6, ['madsen'], 'light', false, 260, 2], [9, ['hmg'], 'medium', false, 440, 4], [8, ['vickers'], 'medium', true, 460, 5], [12, ['vickers'], 'medium', true, 560, 6]] as const) {
      const g = make(lv, [...guns], kind, high); let sum = 0; const N = 150;
      for (let i = 0; i < N; i++) { const e = g.spawnNpc(i % 3 ? 'jackal' : 'bull', 'bandits', g.player.pos.x + 30, g.player.pos.z, 0, 'fight', 1); for (const k of e.v.state.guns) if (k) { const w = WEAPONS[k], pw = (w.foe ?? w.power) * e.v.power; sum += (Math.max(0.3 * pw, pw - armor) * w.pellets) / w.interval; } g.drop(e); }
      const t = hp / (sum / N); expect.soft(t, `уровень ${lv}`).toBeGreaterThan(8); expect.soft(t, `уровень ${lv}`).toBeLessThan(22); rows.push(`${high ? 'нагорье' : 'побережье'} ${lv}, прочность ${hp}: ${(hp / (sum / N)).toFixed(1)} с`); g.world.free();
    }
    console.log(rows.join('\n'));
  });
});
