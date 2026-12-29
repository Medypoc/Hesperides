/** Правки 0.41.4: огневые точки, навесной бак, торг, расход топлива, снимки. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { CFG, POIS, QUESTS, WEAPONS, type GunId } from '../src/sim/data';
import { usual } from '../src/sim/ai';
import { tankHit } from '../src/sim/combat';
import * as E from '../src/sim/economy';
import { active, buildSpec, loadGame, newGame, newVehicle, specOf, type VehicleState } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });
const O = { x: 0, y: 0, z: 0 };
const make = (level = 5) => { const s = newGame(1921); s.level = level; const g = new Game(RAPIER, s, 5); g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; return g; };

describe('огневая точка', () => {
  const base = (f: number) => {
    const g = make(6), b = g.forts.list()[0]!; g.bandits = true; g.camps.step = () => {}; g.rivals.step = () => {}; const go = (k: number) => { const p = g.forts.at(b, 0, k); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); for (let i = 0; i < 30; i++) { g.player.state.hp = g.player.spec.hp = 9e5; g.step({ ...idle(), handbrake: true }); } }; go(f);
    const guns = g.forts.crew(0).filter((k) => k.v.rail && k.v.state.guns[0]), hit = (n: number, k = guns[0]!) => { for (let i = 0; i < n; i++) { g.tick += 30; for (let p = 0; p < 9; p++) g.wound(k.v, 0.1, 'side', O, 1, g.player, k.v.pos); } }; return { g, go, guns, hit, far: (k: (typeof guns)[0]) => (k.brain.far ?? 0) > g.tick };
  };
  it('стреляет дальше обычного только после пяти попаданий издали, и только та, в которую попали', () => {
    const { guns, hit, far } = base(150); hit(4); expect(far(guns[0]!)).toBe(false); hit(1); expect(far(guns[0]!)).toBe(true); for (const k of guns.slice(1)) expect(far(k)).toBe(false);
  });
  it('счёт начинается заново, если игрок заехал в её обычную дальность', () => {
    const { g, go, guns, hit, far } = base(150), k = guns[0]!; hit(4); expect(k.brain.stung![0]).toBe(4); const r = usual(WEAPONS[k.v.state.guns[0]!]) - 15; g.player.place(k.v.pos.x + r, k.v.pos.z, 0, g.terrain); for (let i = 0; i < 25; i++) { g.player.state.hp = 9e5; g.step({ ...idle(), handbrake: true }); } expect(k.brain.stung).toBeUndefined(); go(150); hit(4); expect(far(k)).toBe(false); hit(1); expect(far(k)).toBe(true);
  });
});
describe('навесной бак', () => {
  const rate = (gun: GunId, kit: 'tank' | 'none') => {
    const g = make(), p = g.player, n = g.spawnNpc('jackal', 'bandits', p.pos.x + 30, p.pos.z, 0, 'parked', 1), h = n.v.half; n.v.state.kit = kit; n.v.state.frame = 'light'; let big = 0; const N = 600;
    for (let i = 0; i < N; i++) { n.v.state.hp = 9e5; const was = n.v.state.hp; g.wound(n.v, 40, 'side', { x: h[0]!, y: 0.56 - h[1]!, z: -0.1 }, 1, p, n.v.pos, 'shot', { gun, luck: {} } as never); if (was - n.v.state.hp > 40 * CFG.crit) big++; } g.world.free(); return big / N;
  };
  it('взрывается с шансом 25 % от скорострельного орудия и 50 % от медленного, а без бака никогда', () => { expect(rate('mg', 'tank')).toBeCloseTo(0.25, 1); expect(rate('cannon', 'tank')).toBeGreaterThan(0.44); expect(rate('cannon', 'tank')).toBeLessThan(0.56); expect(rate('cannon', 'none')).toBe(0); });
  it('у лёгкой машины бак слева, у средней с обеих сторон', () => { const h = [1, 0.65, 2]; expect(tankHit('side', 1, 0, 0, h, false)).toBe(true); expect(tankHit('side', -1, 0, 0, h, false)).toBe(false); expect(tankHit('side', -1, 0, 0, [1.25, 0.9, 3], true)).toBe(true); expect(tankHit('front', 0, 0, 2, h, true)).toBe(false); expect(tankHit('side', 1, 0, 1.5, h, false)).toBe(false); });
  it('бак носят и некоторые бандиты', () => { const g = make(); let n = 0; for (let i = 0; i < 300; i++) { const k = g.spawnNpc('jackal', 'bandits', g.player.pos.x + 40, g.player.pos.z, 0, 'parked', 1); n += +(k.v.state.kit === 'tank'); g.drop(k); } expect(n / 300).toBeGreaterThan(0.08); expect(n / 300).toBeLessThan(0.23); });
});
describe('торг', () => {
  it('даёт 5 % к ценам и не меняет багажник', () => {
    const s = newGame(5), was = specOf(s).grid, [b, c] = [E.buyPrice(s, 'port', 'copper' as never), E.sellPrice(s, 'port', 'copper' as never)]; s.skills.trade = 1; expect(specOf(s).grid).toEqual(was); expect(CFG.haggle).toBe(0.05); expect(E.buyPrice(s, 'port', 'copper' as never)).toBeLessThanOrEqual(b); expect(E.sellPrice(s, 'port', 'copper' as never)).toBeGreaterThanOrEqual(c);
  });
  it('старое сохранение с лишним рядом вещей не теряет', () => {
    const s = newGame(5), [w, h] = specOf(s).grid; s.skills.trade = 1; s.trunk = []; let uid = 900; for (let x = 0; x <= w; x++) for (let y = 0; y < h; y++) s.trunk.push({ uid: uid++, id: 'charm', x, y, rot: 0 } as never); const n = s.trunk.length;
    const t = loadGame(JSON.parse(JSON.stringify(s)))!; expect(t.trunk.every((i) => i.x < w)).toBe(true); expect(t.trunk.length + t.stash.length + Object.values(t.depots ?? {}).flat().length).toBe(n);
  });
});
describe('расход топлива', () => {
  const use = (v: Partial<VehicleState>) => buildSpec({ ...newVehicle('light'), ...v }).burn;
  it('растёт с бронёй, тяжёлой кабиной и скоростью', () => {
    const base = use({}); let was = base; for (let a = 1; a <= 5; a++) { const now = use({ upgrades: { engine: 0, armor: a } }); expect(now).toBeGreaterThan(was * 1.04); was = now; } expect(use({ cab: 'heavy' })).toBeGreaterThan(base * 1.05); expect(use({ upgrades: { engine: 3, armor: 0 } })).toBeGreaterThan(base * 1.08);
    console.log('расход, раз:', Object.entries({ 'броня 3': { upgrades: { engine: 0, armor: 3 } }, 'броня 5': { upgrades: { engine: 0, armor: 5 } }, 'двигатель 3': { upgrades: { engine: 3, armor: 0 } }, 'всё 3 и тяжёлая кабина': { cab: 'heavy' as const, upgrades: { engine: 3, armor: 3 } } }).map(([k, v]) => `${k} ×${(use(v) / base).toFixed(2)}`).join(', '));
  });
  it('на ускорителе топливо уходит быстрее', () => {
    const g = make(), burn = (g as unknown as { burnFuel(c: object, on: boolean): void }).burnFuel.bind(g), sp = specOf(g.state), at = (k: number, boost: number) => { Object.defineProperty(g.player, 'speed', { get: () => (sp.vmax / 3.6) * k, configurable: true }); g.player.boost = boost; const v = active(g.state); v.fuel = 20; for (let i = 0; i < 60; i++) burn({ throttle: 1 }, true); return 20 - v.fuel; };
    expect(at(1.25, 1)).toBeGreaterThan(at(1.25, 0) * 1.15); expect(at(1, 0)).toBeGreaterThan(at(0.6, 0) * 1.8);
  });
});
it('точки снимков стоят там же, где сами места', () => { for (const o of QUESTS.photos.stages[0]!.spots!) expect([o.x, o.z], o.name).toEqual([POIS[o.poi].x, POIS[o.poi].z]); });
