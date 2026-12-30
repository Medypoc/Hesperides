/** Правки 0.41.5: прочность врага учитывает оба орудия, у каждой кабины с фарами есть чему светиться. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { active, newGame, newVehicle, lamps } from '../src/sim/state';
import { burst, damage } from '../src/sim/combat';
import { CABS, CFG, VEHICLES, WEAPONS, type GunId, type VehicleKind, fitOf } from '../src/sim/data';
import { VehicleView, lookOf } from '../src/render/vehicles';
beforeAll(async () => { await RAPIER.init(); });

describe('орудие под цель', () => {
  it('верным орудием равного врага подбивают примерно за пять секунд, неверным вдвое дольше', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 7), rows: string[] = [];
    for (const [lv, light, hard] of [[5, 'madsen', 'cannon'], [8, 'hmg', 'cannon'], [10, 'hmg', 'cannon']] as [number, GunId, GunId][]) {
      s.level = lv; active(s).guns = [light, hard]; const sec = (gun: GunId, kind: VehicleKind) => { const armor = VEHICLES[kind].armor; return g.vigor(kind, lv, armor) / burst(WEAPONS[gun], armor) / fitOf(gun, kind); };
      for (const [kind, right, wrong] of [['jackal', light, hard], ['miner', hard, light]] as [VehicleKind, GunId, GunId][]) { const a = sec(right, kind), b = sec(wrong, kind); rows.push(`${lv} ${kind}: ${right} ${a.toFixed(1)}, ${wrong} ${b.toFixed(1)}`); expect.soft(a, rows.at(-1)).toBeGreaterThan(4); expect.soft(a, rows.at(-1)).toBeLessThan(6.6); expect.soft(b, rows.at(-1)).toBeGreaterThan(7.5); expect.soft(b, rows.at(-1)).toBeLessThan(11.5); }
    }
    console.log(rows.join('\n')); g.world.free();
  });
  it('второе орудие врага не укрепляет, а в бою свои цели бьют сильнее', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 7), p = g.player; s.level = 7; g.bandits = false; active(s).guns = ['hmg']; const one = g.vigor('jackal', 7, 1); active(s).guns = ['hmg', 'cannon']; expect(g.vigor('jackal', 7, 1)).toBeLessThan(one * 1.05);
    const loss = (gun: GunId, kind: VehicleKind) => { const n = g.spawnNpc(kind, 'bandits', p.pos.x + 12, p.pos.z, 0, 'parked', 1), hp = n.v.state.hp; g.wound(n.v, 60, 'side', { x: 0, y: 0, z: 0 }, 1, p, n.v.pos, 'shot', { gun, luck: {} } as never); const d = (hp - n.v.state.hp) / damage(60, n.v.spec.armor); g.drop(n); return d; };
    expect(loss('hmg', 'jackal')).toBeCloseTo(CFG.ttk.right); expect(loss('cannon', 'jackal')).toBeCloseTo(CFG.ttk.wrong[0]!); expect(loss('cannon', 'bull')).toBeCloseTo(CFG.ttk.right); expect(loss('hmg', 'bull')).toBeCloseTo(CFG.ttk.wrong[1]!); g.world.free();
  });
});
describe('фары', () => {
  it('у каждой кабины, которая светит, сияние находит стёкла, у стартовой фар нет', () => {
    const eyes = (kind: VehicleKind, cab?: string) => { const v = newVehicle(kind); if (cab) v.cab = cab as never; const w = new VehicleView(null, lookOf(v, 'player')), n = ((w.root.children[0] as unknown as { geometry: { userData: { eyes: number[] } } }).geometry.userData.eyes).length; w.dispose(); return { n, on: lamps(v) }; };
    for (const f of ['light', 'medium', 'buggy'] as const) for (const cab of Object.keys(CABS[f])) { const e = eyes(f, cab); expect(e.n > 0, `${f} ${cab}`).toBe(e.on); }
    for (const k of Object.keys(VEHICLES) as VehicleKind[]) if (VEHICLES[k].maker) expect(eyes(k).n, k).toBeGreaterThan(0);
  });
});
