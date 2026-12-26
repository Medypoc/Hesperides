import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame, newVehicle } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { TOWNS } from '../src/sim/data';
import type { PropKind } from '../src/sim/terrain';

beforeAll(async () => { await RAPIER.init(); });
const make = () => { const s = newGame(1921); s.garage[0] = { ...newVehicle('light', ['mg']), ram: 'none' }; const g = new Game(RAPIER, s, 5); g.traffic.step = () => {}; g.director.step = () => {}; return g; };
/** Всё, что ломается выстрелом, и ещё столб с тележкой: их пуля не берёт, а машина сбивает. */
const KINDS: PropKind[] = ['crates', 'barrels', 'tent', 'stall', 'cart', 'pole', 'lamp', 'fence', 'hay', 'trough', 'sentry', 'planter', 'bench', 'pen', 'sign', 'hedge', 'laundry', 'picket'];

describe('хрупкое сбивают без урона', () => {
  it('на любом ходу, носом, углом и боком', () => {
    const g = make(), T = g.terrain, r = T.roads.find((k) => k.id === 'main')!.pts, seen = new Set<PropKind>();
    // Ровное чистое место: ставим туда каждый предмет по очереди.
    const rough = (p: { x: number; z: number }) => { let m = 0; const y = T.height(p.x, p.z); for (let d = -30; d <= 30; d += 6) m = Math.max(m, Math.abs(T.height(p.x + Math.sin(0.3) * d, p.z + Math.cos(0.3) * d) - y)); return m; };
    const at = r.slice(60, -60).filter((p) => !T.towns.some((id) => Math.hypot(TOWNS[id].x - p.x, TOWNS[id].z - p.z) < 200)).sort((a, b) => rough(a) - rough(b))[0]!;
    g.brittle.clear(at, 60, [...new Set(T.props.map((p) => p.kind))]);
    for (const kind of KINDS) for (const [kmh, off, turn] of [[4, 0, 0], [12, 0.7, 0.5], [25, -0.8, 1], [50, 0, 0.8], [90, 0.8, 0]] as const) {
      const yaw = 0.3, fx = Math.sin(yaw), fz = Math.cos(yaw), i = T.props.length, p = { kind, x: at.x + fz * off, z: at.z - fx * off, y: T.height(at.x + fz * off, at.z - fx * off), rot: yaw + turn, s: 1, r: 1, v: 0 } as (typeof T.props)[number];
      T.props.push(p); g.place(i); const back = 6 + g.player.half[2]; g.player.place(at.x - fx * back, at.z - fz * back, yaw, T); for (let k = 0; k < 40; k++) g.step(idle());
      g.player.state.hp = g.player.spec.hp; const parts = { ...g.player.state.parts }, v = kmh / 3.6; g.player.grace = 0.1; // Рывок с места сам похож на удар.
      for (let k = 0; k < Math.min(900, ((back * 2) / v) * 60); k++) { const y = g.player.body.linvel().y; g.player.body.setLinvel({ x: fx * v, y, z: fz * v }, true); g.step({ ...idle(), throttle: 0.2 }); }
      expect(g.brittle.broken.has(i), `${kind} ${kmh}: сбит`).toBe(true); expect(g.player.state.hp, `${kind} ${kmh}: цел`).toBe(g.player.spec.hp); expect(g.player.state.parts, `${kind} ${kmh}: детали`).toEqual(parts); seen.add(kind);
    }
    expect(seen.size).toBe(KINDS.length);
  });
});
describe('перезарядка вручную', () => {
  it('меняет начатый магазин и не трогает полный', () => {
    const g = make(), v = g.player; g.swapNow(); expect(v.swap[0] ?? 0).toBe(0); v.spent[0] = 5; g.swapNow(); expect(v.swap[0]).toBeGreaterThan(1); for (let k = 0; k < 400; k++) g.step(idle()); expect(v.spent[0]).toBe(0); expect(v.swap[0]).toBe(0);
  });
});
describe('потерянный груз на карте', () => {
  it('одна метка с черепком, даже если контракта на груз нет', () => {
    const g = make(); expect(g.errands().some((e) => e.lost)).toBe(false); g.state.pile = { x: 10, z: 20, items: [], hours: 9 }; const l = g.errands().filter((e) => e.lost); expect(l.length).toBe(1); expect(l[0]).toMatchObject({ x: 10, z: 20, story: false });
  });
});
