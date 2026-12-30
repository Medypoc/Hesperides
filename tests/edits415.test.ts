/** Правки 0.41.5: прочность врага учитывает оба орудия, у каждой кабины с фарами есть чему светиться. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { active, newGame, newVehicle, lamps } from '../src/sim/state';
import { burst, damage } from '../src/sim/combat';
import { CABS, CFG, VEHICLES, WEAPONS, type GunId, type VehicleKind } from '../src/sim/data';
import { VehicleView, lookOf } from '../src/render/vehicles';
beforeAll(async () => { await RAPIER.init(); });

describe('два орудия', () => {
  it('бой с двумя орудиями короче, чем с одним, но не вдвое, и длится не меньше трёх залпов', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 7), armor = VEHICLES.jackal.armor + g.harsh.armor, set = (guns: GunId[]) => { active(s).guns = guns; const hp = g.vigor('jackal', s.level, armor); return { sec: hp / guns.reduce((n, k) => n + burst(WEAPONS[k], armor), 0), volleys: hp / guns.reduce((n, k) => n + damage(WEAPONS[k].power, armor) * WEAPONS[k].pellets, 0) }; };
    for (const [lv, list] of [[4, ['mg', 'shotgun', 'hmg']], [6, ['madsen', 'hmg', 'cannon']], [9, ['hmg', 'cannon']]] as [number, GunId[]][]) { s.level = lv; for (const k of list) { const one = set([k]), two = set([k, k]); expect(two.sec / one.sec, `${lv} ${k}`).toBeGreaterThan(0.6); expect(two.sec, `${lv} ${k}`).toBeLessThanOrEqual(one.sec * 1.01); expect(two.volleys, `${lv} ${k}`).toBeGreaterThan(2); expect(CFG.ttk.hits).toBeGreaterThan(2); } }
    g.world.free();
  });
});
describe('фары', () => {
  it('у каждой кабины, которая светит, сияние находит стёкла, у стартовой фар нет', () => {
    const eyes = (kind: VehicleKind, cab?: string) => { const v = newVehicle(kind); if (cab) v.cab = cab as never; const w = new VehicleView(null, lookOf(v, 'player')), n = ((w.root.children[0] as unknown as { geometry: { userData: { eyes: number[] } } }).geometry.userData.eyes).length; w.dispose(); return { n, on: lamps(v) }; };
    for (const f of ['light', 'medium', 'buggy'] as const) for (const cab of Object.keys(CABS[f])) { const e = eyes(f, cab); expect(e.n > 0, `${f} ${cab}`).toBe(e.on); }
    for (const k of Object.keys(VEHICLES) as VehicleKind[]) if (VEHICLES[k].maker) expect(eyes(k).n, k).toBeGreaterThan(0);
  });
});
