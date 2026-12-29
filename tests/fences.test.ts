/** Заборчики у дорог, ферм и дворов: где стоят и как ломаются. */
import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { FENCE } from '../src/sim/fences';
import { Game } from '../src/sim/game';
import { newGame, newVehicle } from '../src/sim/state';
import { Terrain, type Prop } from '../src/sim/terrain';
import { idle } from '../src/sim/vehicle';

beforeAll(async () => { await RAPIER.init(); });
const LAND = { home: new Terrain(), high: new Terrain(1921, 'high') }, both = ['home', 'high'] as const;
const ends = (p: Prop) => [-1, -0.5, 0, 0.5, 1].map((k) => ({ x: p.x + (Math.cos(p.rot) * k * FENCE.long) / 2, z: p.z - (Math.sin(p.rot) * k * FENCE.long) / 2 }));
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('заборчики', () => {
  it.each(both)('есть у дорог и вокруг каждой фермы с полем, на дорогах и съездах не лежат: %s', (land) => {
    const t = LAND[land], all = t.props.filter((p) => p.kind === 'fence'), yards = [...t.farmland.map(([x, z]) => ({ x, z, r: 75 })), ...Object.values(t.spots).map((p) => ({ ...p, r: 45 }))];
    const side = all.filter((p) => !yards.some((y) => far(y, p) < y.r)); expect(side.length).toBeGreaterThan(80);
    for (const [x, z] of t.farmland) if (t.fields.some((f) => far(f, { x, z }) < 60)) expect(all.filter((p) => far(p, { x, z }) < 75).length, `ферма ${x},${z}`).toBeGreaterThan(25);
    for (const p of all) for (const e of ends(p)) for (const r of t.roads) for (const q of r.pts) { const d = far(q, e); if (d < 12) expect(d, `${r.id} ${Math.round(e.x)},${Math.round(e.z)}`).toBeGreaterThan(r.width / 2 + 1.5); }
  });
  it.each(both)('ряд у дороги не тянется через деревья: %s', (land) => {
    const t = LAND[land], trees = t.props.filter((p) => ['tree', 'pine', 'fir', 'oak', 'acacia', 'saguaro', 'palm', 'baobab'].includes(p.kind)); for (const p of t.props) if (p.kind === 'fence') for (const q of trees) if (Math.abs(q.x - p.x) < 8 && Math.abs(q.z - p.z) < 8) for (const e of ends(p)) expect(far(e, q)).toBeGreaterThan(1.2);
  });
  const make = () => { const s = newGame(1921); s.garage[0] = { ...newVehicle('light', ['lewis']), ram: 'none' }; const g = new Game(RAPIER, s, 5); g.traffic.step = () => {}; g.director.step = () => {}; return g; };
  /** Звено на ровном месте, к которому можно подъехать поперёк. */
  const pick = (g: Game) => { const T = g.terrain, i = T.props.findIndex((p) => p.kind === 'fence' && [-14, -7, 7].every((d) => { const x = p.x + Math.sin(p.rot) * d, z = p.z + Math.cos(p.rot) * d; return Math.abs(T.height(x, z) - p.y) < 0.5 && !T.props.some((q) => q !== p && q.r > 0 && far(q, { x, z }) < 6); })); return [i, T.props[i]!] as const; };
  it('машина игрока сбивает забор без урона и едет дальше', () => {
    const g = make(), [i, p] = pick(g), v = g.player; v.place(p.x - Math.sin(p.rot) * 12, p.z - Math.cos(p.rot) * 12, p.rot, g.terrain); for (let k = 0; k < 30; k++) g.step(idle()); v.state.hp = v.spec.hp; v.body.setLinvel({ x: Math.sin(p.rot) * 10, y: 0, z: Math.cos(p.rot) * 10 }, true); for (let k = 0; k < 90; k++) g.step({ ...idle(), throttle: 1 });
    expect(g.brittle.broken.has(i)).toBe(true); expect(v.state.hp).toBe(v.spec.hp); expect(v.speed).toBeGreaterThan(6);
  });
  it('выстрел ломает забор, но не гаснет на нём, а чужие машины забора не боятся', () => {
    const g = make(), [i, p] = pick(g), v = g.player; v.place(p.x - Math.sin(p.rot) * 12, p.z - Math.cos(p.rot) * 12, p.rot, g.terrain); for (let k = 0; k < 40; k++) g.step(idle());
    expect(g.obstacle(v, p.rot, 14)).toBe(1); const aim = { x: p.x, y: p.y + 0.7, z: p.z }; let past = false;
    for (let k = 0; k < 240; k++) { g.step({ ...idle(), fire: true, aim }); if (g.brittle.broken.has(i)) past ||= g.shots.some((b) => (b.pos.x - p.x) * Math.sin(p.rot) + (b.pos.z - p.z) * Math.cos(p.rot) > 0.2); }
    expect(g.brittle.broken.has(i)).toBe(true); expect(past).toBe(true);
  });
});
