import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { idle, type Vehicle } from '../src/sim/vehicle';
import { CFG } from '../src/sim/data';
import { wrap } from '../src/sim/math';
import { makeRain } from '../src/platform/rain';
import { LEVELS } from '../src/render/quality';
beforeAll(async () => { await RAPIER.init(); });
const make = (level = 1) => { const s = newGame(1921); s.level = level; const g = new Game(RAPIER, s, 5); g.bandits = false; return g; };
const hit = (g: Game, kmh: number) => { const hp = g.player.state.hp; (g as unknown as { impact(v: Vehicle, dv: number): void }).impact(g.player, kmh / 3.6); const d = (hp - g.player.state.hp) / g.player.spec.hp; g.player.state.hp = hp; return d; };

describe('ощущение от езды', () => {
  it('столкновение до 40 км/ч почти не вредит, быстрее больнее, но не смертельно', () => {
    const g = make(); expect(hit(g, 20)).toBeLessThan(0.02); expect(hit(g, 40)).toBeLessThan(0.05); expect(hit(g, 40)).toBeGreaterThan(0); expect(hit(g, 60)).toBeGreaterThan(hit(g, 40) * 2); expect(hit(g, 200)).toBeCloseTo(CFG.bump.cap, 1); g.world.free();
  });
  it('на малом ходу игрок разворачивается быстрее, чем без помощи', () => {
    const turn = (help: boolean) => { const g = make(); let sum = 0; for (const road of g.terrain.roads.slice(0, 4)) { const a = road.pts[Math.floor(road.pts.length * 0.4)]!; g.player.place(a.x, a.z, 0.4, g.terrain); for (let i = 0; i < 40; i++) g.step({ ...idle(), aim: g.aim }); g.player.agile = help; let y = g.player.yaw; for (let i = 0; i < 1 / DT; i++) { g.step({ ...idle(), aim: g.aim, throttle: 1, steer: 1 }); sum += wrap(g.player.yaw - y); y = g.player.yaw; } } g.world.free(); return sum; };
    const now = turn(true), old = turn(false); expect(now).toBeGreaterThan(old * 1.15); expect(now).toBeLessThan(old * 2);
  });
  it('на первых трёх уровнях засады реже, а живых лагерей меньше', () => {
    const green = make(3), later = make(4), days = (g: Game) => { let n = 0; for (let d = 1; d < 40; d++) { g.state.day = d; n += g.camps.live().length; } return n; };
    expect(green.early).toBe(true); expect(later.early).toBe(false); expect(days(green)).toBeLessThan(days(later) * 0.6); const gap = (g: Game) => (g.director as unknown as { gap(): number }).gap(); expect(gap(green)).toBeCloseTo(gap(later) * CFG.early.gap); green.world.free(); later.world.free();
  });
  it('дождь это капли, а не шипение: низы и середина громче верхов, края сходятся', () => {
    const rate = 22050, [l, r] = makeRain(rate); expect(l.length).toBe(r.length); let top = 0, all = 0, m4 = 0; for (let i = 1; i < l.length; i++) { top += (l[i]! - l[i - 1]!) ** 2; all += l[i]! ** 2; m4 += l[i]! ** 4; }
    expect(top / all).toBeLessThan(0.7); expect((m4 * l.length) / all ** 2).toBeGreaterThan(3.4); expect(Math.abs(l[0]! - l.at(-1)!)).toBeLessThan(0.4); expect(Math.sqrt(all / l.length)).toBeGreaterThan(0.08);
  });
  it('дома города подробны издалека на любой ступени качества', () => { for (const q of LEVELS) expect(q.homes).toBeGreaterThanOrEqual(90); expect(LEVELS[0]!.homes).toBeGreaterThan(300); });
});
