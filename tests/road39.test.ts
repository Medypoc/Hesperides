import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { OWN, MAKES, TOWNS, POIS } from '../src/sim/data';
import * as E from '../src/sim/economy';
import { Game } from '../src/sim/game';
import { dist2 } from '../src/sim/math';
import { Rng } from '../src/sim/rng';
import { active, admitted, loadGame, nearTown, newGame, newVehicle, specOf, within } from '../src/sim/state';
import { Terrain } from '../src/sim/terrain';
import { idle } from '../src/sim/vehicle';

const LAND = { home: new Terrain(), high: new Terrain(1921, 'high') }, both = ['home', 'high'] as const;
beforeAll(async () => { await RAPIER.init(); });
const make = (pass = false) => { const s = newGame(1921); s.pass = pass; const g = new Game(RAPIER, s, 5); g.bandits = false; return g; };
const run = (g: Game, sec: number) => { for (let i = 0; i < sec * 60; i++) g.step(idle()); };

describe('топливо', () => {
  it.each(both)('две заправки у дороги, но не на ней: %s', (land) => { const T = LAND[land]; expect(T.pumps).toHaveLength(2); for (const p of T.pumps) { const r = T.nearestRoad(p.x, p.z)!; expect(r.d).toBeLessThan(r.road.width / 2 + 4); } });
  it('в городе топливо втрое дороже, чем на заправке', () => { const s = newGame(1); expect(E.fuelPrice(s, 'port') / E.pumpPrice(s)).toBeCloseTo(3, 1); });
  it('на заправке бак заливают за деньги', () => {
    const g = make(), s = g.state, p = g.terrain.pumps[0]!; s.money = 200; active(s).fuel = 5; g.player.place(p.x, p.z, 0, g.terrain); run(g, 0.5); expect(g.near?.kind).toBe('pump'); expect(g.near!.label).toContain('$'); g.interact(); expect(active(s).fuel).toBeGreaterThan(specOf(s).tank - 1); expect(s.money).toBeLessThan(200); expect(s.money).toBeGreaterThan(170);
  });
  it('пустой бак без денег не запирает игрока: буксир везёт к заправке, и топлива хватает до города', () => {
    for (const kind of [...OWN, ...MAKES]) {
      const g = make(), s = g.state; s.garage[0] = newVehicle(kind); s.money = 0; g.refit(); active(s).fuel = 0; run(g, 2); expect(g.dialog?.title, kind).toBe('Бак пуст'); g.answer(0); expect(g.mode).toBe('drive'); expect(Math.min(...g.terrain.pumps.map((p) => dist2(p, g.player.pos)))).toBeLessThan(20); expect(s.money).toBe(0);
      const km = active(s).fuel / (specOf(s).burn * 1.05), to = Math.min(...g.terrain.towns.filter((t) => within(s, TOWNS[t])).map((t) => dist2(TOWNS[t], g.player.pos))); expect(km * 1000, kind).toBeGreaterThan(to * 1.5);
    }
  });
});
describe('двигатели', () => {
  const at = (kind: Parameters<typeof newVehicle>[0]) => { const s = newGame(1); s.garage[0] = newVehicle(kind); return s; };
  it('с завода паровой, дизель только на нагорье и не на «Хоппер», бензин машинам фракций', () => {
    expect(newVehicle('light').engine).toBe('steam'); expect(newVehicle('medium').engine).toBe('steam');
    expect(E.engineLock(at('light'), 'diesel', 'copper')).toBeTruthy(); expect(E.engineLock(at('medium'), 'diesel', 'port')).toBeTruthy(); expect(E.engineLock(at('medium'), 'diesel', 'copper')).toBeNull();
    for (const k of ['light', 'medium'] as const) expect(E.engineLock(at(k), 'petrol', 'copper')).toBeTruthy(); for (const k of MAKES) expect(E.engineLock(at(k), 'petrol', 'copper')).toBeNull();
  });
  it('старый бензиновый двигатель остаётся у владельца', () => { const s = newGame(1); s.garage[0]!.engine = 'petrol'; delete (s as { pass?: boolean }).pass; const t = loadGame(JSON.parse(JSON.stringify(s)))!; expect(t.pass).toBe(true); expect(t.garage[0]!.engine).toBe('petrol'); expect(E.ownsBody(t, 'engine', 'petrol')).toBe(true); });
});
describe('Форт-Виктория по пропуску', () => {
  it('до главы «Три свидетеля» в форт не пускают, не возят и не буксируют', () => {
    const g = make(), s = g.state; s.level = 6; expect(admitted(s)).toBe(false); expect(g.things.filter((t) => t.look === 'crown').length).toBeGreaterThan(1);
    g.mode = 'drive'; g.enterTown('crown'); expect(g.mode).toBe('drive'); expect(nearTown(s, TOWNS.crown)).not.toBe('crown');
    for (const t of ['port', 'wells'] as const) for (let i = 0; i < 80; i++) for (const c of E.makeOffers(s, t, new Rng(i))) expect(c.to).not.toBe('crown');
    expect(g.quests.status('school')).toBe('locked');
  });
  it('пропуск открывает дорогу', () => { const g = make(), s = g.state; s.quests.shards = { stage: 0, n: 0 }; run(g, 1); expect(g.things.some((t) => t.look === 'crown')).toBe(false); g.enterTown('crown'); expect(g.mode).toBe('town'); });
});
describe('обочины', () => {
  it.each(both)('посты и поля боя стоят у дороги и не лежат на ней: %s', (land) => {
    const T = LAND[land]; expect(T.posts.length).toBeGreaterThan(1); expect(T.battles.length).toBeGreaterThan(2);
    for (const p of T.props) if (['fuelpump', 'boom', 'sentry', 'crater', 'steamtank', 'sandbags', 'hulk'].includes(p.kind) && [...T.pumps, ...T.posts, ...T.battles].some((q) => dist2(q, p) < 24)) { const r = T.nearestRoad(p.x, p.z); if (r) expect(r.d, `${p.kind} ${Math.round(p.x)},${Math.round(p.z)}`).toBeGreaterThan(r.road.width / 2 + 0.8); }
  });
  it('на побережье просторно: лагеря не жмутся к местам и друг к другу', () => { const T = LAND.home, small = T.bases.filter((b) => b.fort === undefined && dist2(b, { x: 0, z: -390 }) > 1); for (const b of small) { for (const id of T.places) expect(dist2(POIS[id], b), id).toBeGreaterThan(385); for (const o of T.bases) if (o !== b) expect(dist2(o, b)).toBeGreaterThan(385); } });
  it('два чужих патруля дерутся друг с другом и не трогают игрока', () => {
    const g = make(), s = g.state, p = g.player.pos, a = g.spawnNpc('patrol', 'company', p.x + 40, p.z + 40, 0, 'fight', 1, { gun: 'mg' }), b = g.spawnNpc('patrol', 'british', p.x + 60, p.z + 60, 3, 'fight', -1, { gun: 'mg' }); a.brain.duel = b.v.id; b.brain.duel = a.v.id; const rep = { ...s.rep }, hp = g.player.state.hp;
    expect(g.pickFoe(a.v)).toBe(b.v); expect(g.pickFoe(b.v)).toBe(a.v); expect(g.hostiles()).toHaveLength(0); run(g, 12); expect(g.player.state.hp).toBeGreaterThan(hp * 0.8); expect(s.rep).toEqual(rep); expect(a.v.state.hp + b.v.state.hp).toBeLessThan(a.v.spec.hp + b.v.spec.hp);
  });
});
