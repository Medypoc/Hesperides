import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame, newVehicle, trait, active } from '../src/sim/state';
import { BOSSES, FORTS, GUNNERS, NAMED, RIVALS, keys, type BossId, type RivalId } from '../src/sim/data';
import { idle, type Controls } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
import { planOf } from '../src/sim/terrain';
import { makeOffers, settle, switchVehicle, takeContract } from '../src/sim/economy';
import { Rng } from '../src/sim/rng';

beforeAll(async () => { await RAPIER.init(); });
function world(level = 12) {
  const s = newGame(1921); s.level = level; s.garage[0] = { ...newVehicle('medium', ['cannon']), hp: 5000 };
  const g = new Game(RAPIER, s, 7); g.player.spec.hp = 5000; g.player.state.hp = 5000; g.traffic.step = () => {}; g.director.step = () => {};
  const run = (sec: number, c: Partial<Controls> | (() => Partial<Controls>) = {}, pick = 0) => { for (let i = 0; i < sec * 60; i++) { if (g.mode === 'dialog') { g.answer(pick); continue; } if (g.mode === 'loot') g.closeLoot(); g.player.state.hp = Math.max(g.player.state.hp, 3000); g.step({ ...idle(), aim: { x: 0, y: 0, z: 0 }, handbrake: true, ...(typeof c === 'function' ? c() : c) }); } };
  return { g, s, run };
}
describe('1.0: крепости', () => {
  it.each(['home', 'high'] as const)('крепости: ворота, турели, охрана, вожак и склад: %s', (land) => {
    const { g, s, run } = world(); if (land === 'high') g.cross(g.terrain.gates[0]!); expect(FORTS).toHaveLength(8); expect(g.forts.list()).toHaveLength(land === 'home' ? 5 : 3);
    for (const b of g.forts.list()) {
      const n = b.fort!, out = g.forts.at(b, 0, 120), c = g.clearSpot(out.x, out.z, b.yaw + Math.PI, 1); g.player.place(c.x, c.z, b.yaw + Math.PI, g.terrain); run(0.5);
      const crew = g.forts.crew(n); expect(crew.filter((k) => k.v.rail).length, FORTS[n]!.name).toBe(1 + FORTS[n]!.turrets.length + (planOf(b)?.posts.length ?? 0)); expect(crew.some((k) => k.brain.name === FORTS[n]!.boss)).toBe(true);
      for (const k of crew) expect(g.terrain.props.some((p) => p.r > 1 && dist2(p, k.v.pos) < p.r * p.s * 0.8 + k.v.half[0] * 0.5 && p.kind !== 'palisade'), `${FORTS[n]!.name} ${k.brain.post}`).toBe(false);
      const near = g.forts.at(b, 0, 70); g.player.place(near.x, near.z, b.yaw + Math.PI, g.terrain); run(0.6); expect(g.forts.alarm).toBe(n); expect(crew.find((k) => k.brain.post === 'boss')!.brain.mood).toBe('parked');
      const store = g.things.find((t) => t.kind === 'store')!; store.use!(); expect(g.mode).toBe('drive');
      const gate = crew.find((k) => k.brain.post === 'gate')!; g.wound(gate.v, 5000, 'front', { x: 0, y: 0, z: 0 }, 1, g.player, gate.v.pos); run(0.6); const boss = crew.find((k) => k.brain.post === 'boss')!, lv = boss.brain.level! - s.level; expect(boss.brain.mood).toBe('parked'); expect(boss.v.cover).toBe(true); expect(lv).toBeGreaterThanOrEqual(1); expect(lv).toBeLessThanOrEqual(2); g.player.place(b.x, b.z, b.yaw + Math.PI, g.terrain); run(0.6); expect(boss.brain.mood).toBe('fight');
      for (const k of g.forts.crew(n)) g.wound(k.v, 9000, 'side', { x: 0, y: 0, z: 0 }, 1, g.player, k.v.pos); run(0.5); expect(s.marks).toContain(`fort:${n}`); store.use!(); expect(g.mode).toBe('loot'); expect(s.marks).toContain(`fort:${n}`); g.lootAll(); g.closeLoot(); for (const t of [...g.things]) if (t.kind !== 'poi') g.removeThing(t); s.trunk = [];
    }
    expect(s.deeds.forts).toBe(g.forts.list().length); if (land === 'home') expect(keys(NAMED).filter((k) => NAMED[k].from.startsWith('fort')).every((k) => s.found.includes(k))).toBe(true); const b = g.forts.list().at(-1)!; expect(g.forts.calm(b)).toBe(true);
  });
  it('в ворота можно въехать тараном', () => {
    const { g, run } = world(), b = g.forts.list()[1]!, p = g.forts.at(b, 0, 50); g.player.place(p.x, p.z, b.yaw + Math.PI, g.terrain); run(0.4); const gate = g.forts.crew(1).find((k) => k.brain.post === 'gate')!, hp = gate.v.state.hp;
    const f = g.player.forward; g.player.body.setLinvel({ x: f.x * 19, y: 0, z: f.z * 19 }, true); run(2.5, { throttle: 1, handbrake: false }); console.log('ворота после удара', Math.round(gate.v.state.hp), 'из', hp); expect(gate.v.state.hp).toBeLessThan(hp - 60);
  });
});
describe('1.0: громадины', () => {
  for (const id of keys(BOSSES) as BossId[]) it(`${BOSSES[id].name}: ездит, стреляет и разбирается по частям`, () => {
    const { g, s, run } = world(); const own = BOSSES[id].quest; if (own) { s.quests[own] = { stage: 0, n: 0 }; s.marks.push(`met:${id}`); } const at = g.giants.where(id), k = own ? -1 : 1, c = g.clearSpot(at.x + 45 * k, at.z + 30, 0, 1); g.player.place(c.x, c.z, 0, g.terrain); run(0.5); const cars = g.giants.cars(id); expect(cars).toHaveLength(BOSSES[id].cars.length);
    const p0 = { ...cars[0]!.v.pos }; g.giants.awake = null; g.giants.wake(id); g.drain(); let shots = 0, wasp = false; run(id === 'hive' ? 12 : 9, () => { wasp ||= g.npcs.some((n) => n.brain.tag === 'wasp'); shots += g.drain().filter((e) => e.type === 'shot').length; return {}; }); expect(shots).toBeGreaterThan(5); expect(dist2(cars[0]!.v.pos, p0)).toBeGreaterThan(1);
    if (id === 'hive') expect(wasp).toBe(true); if (id === 'train') { const [a, b2] = cars; expect(dist2(a!.v.pos, b2!.v.pos)).toBeLessThan(11); }
    // Корпус под защитой, пока цела хоть половина частей.
    const v = cars[0]!.v, h0 = v.state.hp; g.wound(v, 100, 'side', { x: 0, y: -5, z: 0 }, 1, g.player, v.pos); expect(h0 - v.state.hp).toBeLessThan(25);
    for (const n of cars) for (const seg of n.v.segs!) { g.wound(n.v, 2000, 'side', seg.at, 1, g.player, n.v.pos); } for (const n of [...cars].reverse()) if (!n.v.dead) for (let i = 0; i < 6 && !n.v.dead; i++) g.wound(n.v, 1500, 'side', { x: 0, y: -9, z: 0 }, 1, g.player, n.v.pos);
    expect(g.giants.done(id)).toBe(true); expect(g.giants.cars(id)).toHaveLength(0); expect(s.deeds.bosses).toBe(1); const loot = g.things.filter((t) => t.kind === 'wreck').flatMap((t) => t.items!); for (const k of keys(NAMED)) if (NAMED[k].from === `boss:${id}`) expect(loot.some((i) => i.trim?.named === k), k).toBe(true); run(1); expect(g.giants.cars(id)).toHaveLength(0);
  });
  it('на первых уровнях громадин на карте нет', () => { const { g, run } = world(1); const w = g.giants.where('whale'); g.player.place(w.x + 40, w.z, 0, g.terrain); run(0.6); expect(g.giants.cars()).toHaveLength(0); });
});
describe('1.0: соперники', () => {
  for (const id of keys(RIVALS) as RivalId[]) it(`${RIVALS[id].name}: уходит в первый раз и сдаётся во второй`, () => {
    const { g, s, run } = world(), r = g.terrain.roads[0]!.pts, put = () => { g.player.place(r[300]!.x, r[300]!.z, Math.atan2(r[301]!.x - r[300]!.x, r[301]!.z - r[300]!.z), g.terrain); return g.rivals.ride(id, { ...r[318]!, yaw: Math.atan2(r[319]!.x - r[318]!.x, r[319]!.z - r[318]!.z), dir: 1, i: 318, road: g.terrain.roads[0]! })!; };
    let n = put(); run(9); expect(g.rivals.of(id).met).toBe(1); expect(n.brain.mood).toBe('fight'); const hp1 = n.v.spec.hp; const m = s.money; g.wound(n.v, n.v.spec.hp * 0.8, 'side', { x: 0, y: 0, z: 0 }, 0, g.player, n.v.pos); expect(n.brain.mood).toBe('flee'); expect(s.money).toBeGreaterThan(m); expect(g.rivals.ready()).not.toContain(id);
    for (const k of [...g.npcs]) g.drop(k); s.day += 3; n = put(); expect(n.v.spec.hp).toBeGreaterThan(hp1); run(9); g.wound(n.v, n.v.spec.hp * 0.8, 'side', { x: 0, y: 0, z: 0 }, 0, g.player, n.v.pos); expect(n.brain.mood).toBe('surrender'); g.rivals.parley(n); g.answer(0);
    expect(g.rivals.done(id)).toBe(true); expect(s.marks).toContain(`friend:${id}`); expect(g.things.some((t) => t.items?.some((i) => i.trim?.named && NAMED[i.trim.named].from === `rival:${id}`))).toBe(true);
  });
  it('помнит, что победил', () => { const { g } = world(); const r = g.terrain.roads[0]!.pts; g.player.place(r[300]!.x, r[300]!.z, 0, g.terrain); const n = g.rivals.ride('tailor', { ...r[310]!, yaw: 0, dir: 1, i: 310, road: g.terrain.roads[0]! })!; g.rivals.fight(n); g.rivals.won(); expect(g.rivals.of('tailor').lost).toBe(1); });
});
describe('1.0: стрелок и работа под машину', () => {
  it('стрелок берёт плату и долю, помогает и говорит', () => {
    const { g, s, run } = world(); s.money = 500; expect(g.crew.inBar('port')).toContain('mila'); const d = trait(s, 'dmg'); expect(g.crew.hire('mila')).toBe(true); expect(s.money).toBe(500 - GUNNERS.mila.fee); expect(trait(s, 'dmg')).toBeCloseTo(d + 0.1); g.drain(); g.crew.say('start'); expect(g.drain().some((e) => e.type === 'say' && e.name === 'Мила Крамер')).toBe(true); run(0.1);
    s.contracts = [{ id: 1, type: 'hunt', from: 'port', to: 'wells', title: '', text: '', pay: 100, xp: 0, need: 1, progress: 1 }]; expect(settle(s, 'port').done[0]!.pay).toBe(94);
  });
  it('лёгкая работа не для «Хаулера», тяжёлая не для «Хоппера»', () => {
    const s = newGame(3); s.level = 6; s.garage.push(newVehicle('medium')); let light = 0, heavy = 0;
    for (let k = 0; k < 400; k++) { s.active = 0; s.contracts = []; s.trunk = []; s.offers.port = makeOffers(s, 'port', new Rng(k)); const c = s.offers.port.find((x) => x.cls); if (!c) continue; if (c.cls === 'light') { light++; expect(takeContract(s, 'port', c.id)).toBeNull(); expect(switchVehicle(s, 1)).toBe(false); } else { heavy++; expect(takeContract(s, 'port', c.id)).toContain('тяжёлая'); switchVehicle(s, 1); expect(takeContract(s, 'port', c.id)).toBeNull(); } }
    expect(light).toBeGreaterThan(3); expect(heavy).toBeGreaterThan(3); void active;
  });
});
describe('1.1: хрупкие предметы', () => {
  it('ящики и столбы ломаются, машина теряет ход, но едет', () => {
    const { g, run } = world(); let n = 0; for (const kind of ['crates', 'pole', 'fence', 'barrels'] as const) { const i = g.terrain.props.findIndex((p, k) => p.kind === kind && !g.brittle.broken.has(k) && !g.terrain.props.some((q) => q !== p && q.r > 0 && dist2(p, q) < 14)); if (i < 0) continue; const p = g.terrain.props[i]!; let a = 0; for (let k = 0; k < 8; k++) { const y = Math.abs(g.terrain.height(p.x - Math.sin(k * 0.785) * 12, p.z - Math.cos(k * 0.785) * 12) - p.y); if (y < 0.8) { a = k * 0.785; break; } }
      g.player.place(p.x - Math.sin(a) * 11, p.z - Math.cos(a) * 11, a, g.terrain); run(0.4); g.player.body.setLinvel({ x: Math.sin(a) * 14, y: 0, z: Math.cos(a) * 14 }, true); run(0.9, { throttle: 1, handbrake: false }); expect(g.brittle.broken.has(i), kind).toBe(true); expect(g.player.speed, kind).toBeGreaterThan(5); n++; }
    expect(n).toBeGreaterThan(1);
  });
});
