/** Правки 0.41.6: штурм любой базы, ворота Форт-Виктории, уровни врагов, команды. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { CFG, FORTS, TALES, TOWNS, VEHICLES } from '../src/sim/data';
import { PASS, WALL, passes } from '../src/sim/streets';
import { PLANS } from '../src/sim/yards';
import { dist2 } from '../src/sim/math';
import { newGame, newVehicle } from '../src/sim/state';
import { idle, type Controls } from '../src/sim/vehicle';
import * as E from '../src/sim/economy';
beforeAll(async () => { await RAPIER.init(); });
const O = { x: 0, y: 0, z: 0 };

/** Игрок у базы номер n, местная точка [вбок, вперёд]. */
function siege(n: number, high = false) {
  const s = newGame(1921); s.level = 6; s.high = true; s.time = 0.5; s.garage[0] = newVehicle('medium', ['cannon']); const g = new Game(RAPIER, s, 7); if (high) g.cross(g.terrain.gates[0]!); g.traffic.step = () => {}; g.director.step = () => {}; g.camps.step = () => {}; g.rivals.step = () => {};
  const b = g.forts.list().find((k) => k.fort === n)!, tough = () => { g.player.spec.hp = g.player.state.hp = 9e5; }, put = (a: number, f: number) => { const p = g.forts.at(b, a, f); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); }, run = (sec: number, c: Partial<Controls> = {}) => { for (let i = 0; i < sec * 60; i++) { if (g.mode === 'loot') g.closeLoot(); if (g.mode === 'dialog') g.answer(0); tough(); s.time = 0.5; g.step({ ...idle(), aim: O, handbrake: true, ...c }); } };
  const crew = (id: string) => g.forts.crew(n).find((k) => k.brain.post === id), kill = (id: string) => { const k = crew(id)!; g.wound(k.v, 9e4, 'side', O, 1, g.player, k.v.pos); }, cars = () => g.forts.crew(n).filter((k) => !k.v.rail && !k.brain.post!.startsWith('help')), sees = (kind: string) => g.things.some((t) => t.kind === kind && dist2(t, b) < 40);
  put(0, 90); run(0.6); return { g, s, b, put, run, crew, kill, cars, sees };
}
const win = (y: ReturnType<typeof siege>) => { for (const k of y.cars()) if (k.brain.post !== 'boss') y.kill(k.brain.post!); y.put(0, 5); y.run(0.7); y.kill('boss'); y.run(0.8); };

describe('штурм базы', () => {
  it('в планах баз нет генератора, цистерны, башни и вышек', () => { for (const p of Object.values(PLANS)) { expect(p.posts.map((k) => k.id).sort()).toEqual(['siren', 'weak']); expect(p.props.some(([k]) => ['lookout', 'tank'].includes(k))).toBe(false); } for (const k of ['generator', 'fueltank', 'feedtower']) expect(k in VEHICLES).toBe(false); });
  it.each([[0, false], [1, false], [3, false], [6, true]] as const)('база %i: подбиты все машины, и сразу появляется флаг, а вещи ждут на складе', (n, high) => {
    const y = siege(n, high), money = y.s.money; expect(y.sees('claim')).toBe(false); win(y); expect(y.g.forts.taken(n)).toBe(true); expect(y.sees('claim')).toBe(true); expect(y.g.forts.crew(n).filter((k) => k.v.state.guns[0] && k.v.rail)).toHaveLength(0); expect(y.s.money).toBeGreaterThanOrEqual(money + FORTS[n]!.money);
    // Уехали, не открыв склад: он ждёт, и второй раз ту же награду не даёт.
    y.g.enterTown(y.g.terrain.towns[0]!); y.g.leaveTown(); y.put(0, 20); y.run(0.8); expect(y.sees('claim')).toBe(true); const store = y.g.things.find((t) => t.kind === 'store')!; store.use!(); expect(store.items!.length).toBeGreaterThan(2); y.g.lootAll(); y.g.closeLoot(); expect(y.s.marks).not.toContain(`loot:${n}`); y.g.enterTown(y.g.terrain.towns[0]!); y.g.leaveTown(); y.put(0, 20); y.run(0.8); expect(y.sees('store')).toBe(false);
    // Отдаём её: посёлок стоит, внутрь пускают, работа не дальше своей местности.
    for (const f of ['company', 'prospectors'] as const) { delete y.s.holds[n]; y.g.forts.give(n, f); y.run(0.6); expect(y.sees('outpost')).toBe(true); expect(y.g.terrain.towns).toContain(E.seat(f, y.b)); y.s.tasks = {}; const c = E.postTask(y.s, n, y.b, y.g.rng)!; expect(y.g.terrain.towns).toContain(c.from); y.g.enterPost(n); expect(y.s.post).toBe(n); y.g.leaveTown(); expect(dist2(y.g.player.pos, y.b)).toBeLessThan(50); y.run(0.6); }
  }, 60000);
  it('погиб при штурме: бандиты возвращаются все, и со второго раза база берётся как обычно', () => {
    for (const n of [0, 2]) { const y = siege(n), all = y.g.forts.crew(n).map((k) => k.brain.post).sort(); y.kill('guard0'); y.kill('turret0'); y.put(0, 5); y.run(0.7); expect(y.g.forts.crew(n).length).toBeLessThan(all.length); y.g.player.state.hp = 1; y.g.wound(y.g.player, 9e6, 'side', O, 1, null, y.g.player.pos); for (let i = 0; i < 900 && !y.s.stats.defeats; i++) y.g.step(idle()); while (y.g.dialog) y.g.answer(0); if (y.g.mode === 'town') y.g.leaveTown(); expect(dist2(y.g.player.pos, y.b)).toBeGreaterThan(100); y.put(0, 90); y.run(0.6); expect(y.g.forts.crew(n).map((k) => k.brain.post).sort()).toEqual(all); win(y); expect(y.g.forts.taken(n)).toBe(true); expect(y.sees('claim')).toBe(true); }
  }, 60000);
});

describe('ворота Форт-Виктории', () => {
  const T0 = TOWNS.crown, make = (pass: boolean) => { const s = newGame(1921); s.pass = pass; const g = new Game(RAPIER, s, 5); g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; return g; };
  /** Сколько мест по кругу, где сквозь стену пройдёт машина: луч идёт снаружи внутрь на высоте бампера. */
  const holes = (g: Game) => { const l: number[] = []; for (let i = 0; i < 1440; i++) { const a = (i / 1440) * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), k = 1 / Math.max(Math.abs(sx), Math.abs(cz)), R = WALL * k + 6, x = T0.x + sx * R, z = T0.z + cz * R, y = g.terrain.height(T0.x + sx * WALL * k, T0.z + cz * WALL * k) + 0.9, hit = g.world.castRay(new RAPIER.Ray({ x, y, z }, { x: -sx, y: 0, z: -cz }), 12, true, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC); if (!hit) l.push(i / 4); } return l; };
  it('без пропуска в стене нет ни одной щели, с пропуском открыты только проезды', () => {
    const g = make(false); g.player.place(T0.x + 130, T0.z, 0, g.terrain); for (let i = 0; i < 60; i++) g.step(idle()); expect(g.things.filter((t) => t.kind === 'bar' && t.look?.startsWith('crown')).length).toBe(passes(g.terrain).length); expect(holes(g)).toEqual([]);
    const o = make(true); o.player.place(T0.x + 130, T0.z, 0, o.terrain); for (let i = 0; i < 60; i++) o.step(idle()); const ways = passes(o.terrain); expect(ways.length).toBeGreaterThan(2); const free = holes(o); expect(free.length).toBeGreaterThan(8); for (const d of free) { const a = (d * Math.PI) / 180, k = WALL / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))), p = { x: T0.x + Math.sin(a) * k, z: T0.z + Math.cos(a) * k }; expect(Math.min(...ways.map((w) => dist2(w, p))), `${d}°`).toBeLessThan(PASS + 1.5); }
  });
  it('шлагбаумы стоят в стене, а не на дороге вдали', () => { const g = make(false); g.player.place(T0.x + 130, T0.z, 0, g.terrain); for (let i = 0; i < 60; i++) g.step(idle()); for (const t of g.things.filter((k) => k.kind === 'bar' && k.look?.startsWith('crown'))) expect(Math.max(Math.abs(t.x - T0.x), Math.abs(t.z - T0.z))).toBeCloseTo(WALL, 0); });
});

describe('враги и команды', () => {
  it('ящика на дороге и бухгалтера больше нет', () => { for (const id of ['crate', 'case1', 'case2', 'case3']) expect(id in TALES).toBe(false); });
  it('бандиты того же уровня, что игрок, или чуть выше', () => {
    const s = newGame(1921); s.level = 6; const g = new Game(RAPIER, s, 5), l = Array.from({ length: 200 }, () => { const k = g.spawnNpc('jackal', 'bandits', g.player.pos.x + 40, g.player.pos.z, 0, 'parked', 1), v = k.brain.level!; g.drop(k); return v; }); expect(Math.min(...l)).toBe(6); expect(Math.max(...l)).toBe(8); expect(l.filter((v) => v > 6).length).toBeGreaterThan(80); expect(CFG.foe.buff).toEqual({ hp: 1.5, dmg: 1.3 });
  });
});
