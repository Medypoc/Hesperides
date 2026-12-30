import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Terrain, CELL } from '../src/sim/terrain';
import { LANDS, landAt } from '../src/sim/lands';
import { Vehicle, idle, GRAVITY, type Controls } from '../src/sim/vehicle';
import type { Surface } from '../src/sim/terrain';
import { OWN, type OwnKind } from '../src/sim/data';
import { buildSpec, newVehicle, type VehicleState } from '../src/sim/state';

beforeAll(async () => { await RAPIER.init(); });
/** Одна ровная земля на все заезды: строить её заново долго. */
const flat = new Terrain(); flat.heights.fill(5);

function rig(kind: OwnKind, parts: Partial<VehicleState> = {}, land: Surface = 'road') {
  const st = { ...newVehicle(kind), ...parts };
  const t = flat;  t.surface = () => land;
  const w = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 }); w.timestep = 1 / 60;
  w.createCollider(RAPIER.ColliderDesc.cuboid(900, 1, 900).setTranslation(0, 4, 0));
  const v = new Vehicle(RAPIER, w, t, buildSpec(st), st, 'player', 0, 0, 0);
  const run = (sec: number, c: Partial<Controls>) => { for (let i = 0; i < sec * 60; i++) { v.drive({ ...idle(), ...c }, 1 / 60, t, true); w.step(); v.sync(1 / 60); } };
  return { v, run };
}

describe('машина на ровном поле', () => {
  for (const kind of OWN) it(`${kind}: разгон, поворот, тормоз`, () => {
    const { v, run } = rig(kind);
    run(1, {});
    expect(Math.abs(v.pos.y - 5)).toBeLessThan(3);
    run(3, { throttle: 1 }); const v3 = v.speed * 3.6;
    run(9, { throttle: 1 }); const top = v.speed * 3.6;
    console.log(kind, 'через 3 с', v3.toFixed(0), 'предел', top.toFixed(0), 'y', v.pos.y.toFixed(2), 'z', v.pos.z.toFixed(0));
    expect(v.pos.z).toBeGreaterThan(50);
    expect(top).toBeGreaterThan(v.spec.vmax * 0.88);
    const y0 = v.yaw; run(1.5, { throttle: 1, steer: 1 });
    console.log('  поворот за 1.5 с', ((v.yaw - y0) * 57.3).toFixed(0), 'крен-флип', v.flipped, 'slip', v.slip.toFixed(1), 'v', (v.speed * 3.6).toFixed(0));
    expect(v.yaw - y0).toBeGreaterThan(0.2); // A = влево = рост курса
    expect(v.flipped).toBe(0);
    run(1.2, { throttle: 0.6, steer: 1, handbrake: true });
    console.log('  занос slip', v.slip.toFixed(1), 'yaw', (v.yaw * 57.3).toFixed(0));
    run(4, { throttle: -1 }); console.log('  задний ход', (v.speed * 3.6).toFixed(0));
    expect(v.speed).toBeLessThan(0);
  });
});

describe('колёса и двигатели', () => {
  const dash = (kind: OwnKind, parts: Partial<VehicleState>, land: Surface, sec: number) => { const r = rig(kind, parts, land); r.run(1, {}); r.run(sec, { throttle: 1 }); return r.v.speed * 3.6; };
  it('вездеходные и гусеницы хороши в грязи, дорожные на дороге', () => {
    const mud = { road: dash('light', { wheels: 'road' }, 'mud', 8), field: dash('light', { wheels: 'field' }, 'mud', 8), track: dash('light', { wheels: 'track' }, 'mud', 8) }, road = { road: dash('light', { wheels: 'road' }, 'road', 12), track: dash('light', { wheels: 'track' }, 'road', 12) };
    console.log('грязь', mud, 'дорога', road); expect(mud.field).toBeGreaterThan(mud.road * 1.15); expect(mud.track).toBeGreaterThan(mud.field * 1.05); expect(road.road).toBeGreaterThan(road.track * 1.1);
  });
  it('пар медленно трогается, бензин быстрее всех, дизель экономнее', () => {
    const at = (engine: 'petrol' | 'diesel' | 'steam', t: number) => dash('light', { engine }, 'road', t); const t1 = { petrol: at('petrol', 1.2), diesel: at('diesel', 1.2), steam: at('steam', 1.2) }; console.log('за 1.2 с', t1);
    expect(t1.petrol).toBeGreaterThan(t1.diesel); expect(t1.diesel).toBeGreaterThan(t1.steam * 1.1); expect(at('petrol', 14)).toBeGreaterThan(at('steam', 14));
    const v = newVehicle('light'); expect(buildSpec({ ...v, engine: 'diesel' }).burn).toBeLessThan(buildSpec(v).burn * 0.7);
  });
});

describe('рельеф', () => {
  it('дороги соединяют города и проходимы', () => {
    const t = new Terrain(), high = new Terrain(1921, 'high'), at = (p: { x: number; z: number }) => (landAt(p.x, p.z) === 'home' ? t : high).height(p.x, p.z);
    for (const r of [...t.roads, ...high.roads].map((r) => ({ ...r, pts: r.pts.filter((p) => landAt(p.x, p.z) !== 'home' ? p.x > LANDS.high.x + LANDS.high.at.north[0] + 12 : p.x < LANDS.home.at.north[0] - 12) }))) {
      let worst = 0;
      for (let i = 1; i < r.pts.length; i++) worst = Math.max(worst, Math.abs(at(r.pts[i]!) - at(r.pts[i - 1]!)) / r.step);
      console.log(r.id, 'длина', r.pts.length * r.step, 'уклон', worst.toFixed(2));
      expect(worst).toBeLessThan(0.35);
    }
    const c: Record<string, number> = {}; for (const p of t.props) c[p.kind] = (c[p.kind] ?? 0) + 1;
    console.log(JSON.stringify(c), t.n, CELL, t.half, t.heights.reduce((a, b) => Math.min(a, b)), t.heights.reduce((a, b) => Math.max(a, b)));
  });
});
