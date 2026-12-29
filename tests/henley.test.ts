import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame, newVehicle } from '../src/sim/state';
import { CFG, FACTIONS, FORTS, GOODS, NAMED, POSTS, keys, type FactionId } from '../src/sim/data';
import { idle, type Controls } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
import { newBrain, steerTo } from '../src/sim/ai';
import { planOf } from '../src/sim/terrain';
import { zoneOf } from '../src/sim/yards';
import * as E from '../src/sim/economy';

beforeAll(async () => { await RAPIER.init(); });
const O = { x: 0, y: 0, z: 0 };
/** Игрок стоит у Хенли-Поста в местной точке [вбок, вперёд]. */
function yard(a = 0, f = 120, time = 0.5, luck = 7) {
  const s = newGame(1921); s.level = 5; s.time = time; s.garage[0] = { ...newVehicle('medium', ['cannon']), hp: 5000 }; const g = new Game(RAPIER, s, luck); g.player.spec.hp = 5000; g.player.state.hp = 5000; g.traffic.step = () => {}; g.director.step = () => {};
  const b = g.forts.list()[0]!, put = (x: number, z: number, turn = Math.PI) => { const p = g.forts.at(b, x, z); g.player.place(p.x, p.z, b.yaw + turn, g.terrain); }, crew = (id: string) => g.forts.crew(0).find((k) => k.brain.post === id);
  const run = (sec: number, c: Partial<Controls> = {}) => { for (let i = 0; i < sec * 60; i++) { if (g.mode === 'loot') g.closeLoot(); s.time = time; s.sky = 'clear'; g.player.state.hp = 5000; g.step({ ...idle(), aim: O, handbrake: true, ...c }); } };
  const kill = (id: string) => { const k = crew(id)!; g.wound(k.v, 9000, 'side', O, 1, g.player, k.v.pos); }, cars = () => g.forts.crew(0).filter((k) => !k.v.rail);
  put(a, f); run(0.5); return { g, s, b, put, run, crew, kill, cars };
}
const take = (y: ReturnType<typeof yard>) => { for (const id of ['guard0', 'guard1', 'guard2', 'turret0', 'turret1']) if (y.crew(id)) y.kill(id); y.put(3, -22); y.run(0.7); if (y.crew('boss')) y.kill('boss'); y.put(3, -22); y.g.things.find((t) => t.kind === 'store')!.use!(); };

describe('0.22: штурм Хенли-Поста', () => {
  it('база строится один раз, все постройки на месте', () => { const y = yard(); y.run(3); const ids = y.g.forts.crew(0).map((k) => k.brain.post); expect(new Set(ids).size).toBe(ids.length); for (const p of planOf(y.b)!.posts) expect(ids).toContain(p.id); });
  it('после тревоги сирена зовёт подмогу, и две машины доезжают до базы', () => {
    const y = yard(0, 80); y.run(0.6); expect(y.g.forts.alarm).toBe(0); y.run(CFG.raid.help - 4); expect(y.crew('help0')).toBeUndefined(); y.run(4.5); expect(y.crew('help0')).toBeDefined(); expect(y.crew('help1')).toBeDefined(); const far = dist2(y.crew('help0')!.v.pos, y.b); expect(far).toBeGreaterThan(110);
    // Лес у базы густой, и изредка машина разбивается о дерево. Поэтому заездов четыре: из восьми машин доезжают хотя бы семь.
    let came = 0; for (const luck of [7, 8, 9, 10]) { const z = yard(0, 80, 0.5, luck), near = new Set<string>(); z.run(CFG.raid.help + 1.2); for (let i = 0; i < 40 && near.size < 2; i++) { z.run(1); for (const k of z.cars()) if (k.brain.post?.startsWith('help') && dist2(k.v.pos, z.b) < 90) near.add(k.brain.post); } came += near.size; } expect(came).toBeGreaterThanOrEqual(7);
  });
  it('без сирены подмоги нет', () => { const y = yard(0, 120); y.kill('siren'); y.put(0, 80); y.run(0.6); expect(y.g.forts.alarm).toBe(0); y.run(CFG.raid.wind + CFG.raid.help + 25); expect(y.crew('help0')).toBeUndefined(); });
  it('сломали генератор: огневые точки молчат и победе не мешают', () => {
    const y = yard(0, 80); y.run(0.6); expect(y.crew('turret0')!.brain.mood).toBe('fight'); y.kill('power'); for (const id of ['turret0', 'turret1']) expect(y.crew(id)!.brain.mood).toBe('parked');
    for (const k of y.cars()) y.g.wound(k.v, 9000, 'side', O, 1, y.g.player, k.v.pos); y.put(3, -22); y.run(0.7); y.kill('boss'); y.put(3, -22); y.g.things.find((t) => t.kind === 'store')!.use!(); expect(y.g.forts.taken(0)).toBe(true); expect(y.g.forts.crew(0)).toHaveLength(0);
  });
  it('цистерна взрывается, ранит тех, кто рядом, и горит', () => {
    const y = yard(), v = y.crew('guard1')!.v, p = y.g.forts.at(y.b, -4.6, -17); v.place(p.x, p.z, 0, y.g.terrain); const h = v.state.hp; y.kill('fuel'); y.run(0.2); expect(v.dead || v.state.hp < h - 30).toBe(true); expect(y.g.field.spills.filter((s) => s.kind === 'fire').length).toBeGreaterThan(3);
  });
  it('башня заваливает правый проход: дорога остаётся одна', () => {
    const y = yard(), from = y.g.forts.at(y.b, 14.6, -14), to = y.g.forts.at(y.b, 12, 20), local = (p: { x: number; z: number } | null) => p && y.g.forts.local(y.b, p); expect(local(y.g.forts.way(y.b, from, to))!.a).toBeGreaterThan(5); y.kill('tower'); expect(local(y.g.forts.way(y.b, from, to))!.a).toBeLessThan(-5); expect(y.g.things.some((t) => t.kind === 'debris')).toBe(true);
  });
  it('днём часовые видят дальше, чем ночью и в дыму', () => {
    const seen = (time: number, f: number, smoke = false) => { const y = yard(0, 140, time); y.g.forts.crew(0).filter((k) => k.brain.beat === 'lane').forEach((k) => y.g.drop(k)); y.put(0, 34 + f); if (smoke) { const p = y.g.forts.at(y.b, 0, 34 + f / 2); y.g.field.spill('smoke', { ...p, y: y.g.terrain.height(p.x, p.z) }, 9, 30); y.g.field.spills.at(-1)!.life = 28; } y.run(0.7); return y.g.forts.alarm === 0; };
    expect(seen(0.5, 60)).toBe(true); expect(seen(0, 60)).toBe(false); expect(seen(0, 25)).toBe(true); expect(seen(0.5, 60, true)).toBe(false);
  });
  it('сзади можно заехать незамеченным и сломать сирену до тревоги', () => { const y = yard(-13, -60, 0); for (const id of ['guard1', 'guard2', 'boss']) { const v = y.crew(id)!.v, p = y.g.forts.at(y.b, 10, -14); v.place(p.x, p.z, 0, y.g.terrain); } y.put(-13.5, -42, 0); y.run(0.4); expect(y.g.forts.alarm).toBeNull(); y.kill('siren'); y.put(0, 80); y.run(60); expect(y.crew('help0')).toBeUndefined(); });
  it.each([['ворота', 'gate', 0, 60], ['гнилой забор', 'weak', 55, -20], ['пролом', null, -20, -60]] as const)('на базу можно въехать: %s', (_, need, a, f) => {
    const y = yard(a, f), g = y.g, plan = planOf(y.b)!; for (const k of y.cars()) g.drop(k); y.put(a, f, Math.atan2(-a, -f)); if (need) y.kill(need); const br = newBrain('travel'), goal = g.forts.at(y.b, plan.store[0], plan.store[1] + 9); let i = 0;
    for (; i < 60 * 45 && dist2(g.player.pos, goal) > 6; i++) { const w = g.forts.way(y.b, g.player.pos, goal) ?? goal; g.player.state.hp = 5000; g.step(steerTo(g, g.player, br, w.x, w.z, 9, 1 / 60)); } console.log(_, 'секунд до склада', Math.round(i / 60)); expect(zoneOf(g.forts.local(y.b, g.player.pos))).toBe('back');
  });
  it('гнилой забор пробивают тараном', () => { const y = yard(60, -21); for (const k of y.cars()) y.g.drop(k); y.put(58, -19, 1.885 + Math.PI); const f = y.g.player.forward, q = y.g.forts.local(y.b, { x: y.g.player.pos.x + f.x * 20, z: y.g.player.pos.z + f.z * 20 }); expect(Math.hypot(q.a, q.f)).toBeLessThan(50); y.g.player.body.setLinvel({ x: f.x * 17, y: 0, z: f.z * 17 }, true); y.run(3, { throttle: 1, handbrake: false }); expect(y.crew('weak')).toBeUndefined(); });
  it('охрана выезжает со двора через проходы к игроку, а вожак ждёт под навесом, пока игрок не въедет', () => { const y = yard(0, 80); y.run(0.6); y.kill('gate'); let near = 999; for (let i = 0; i < 40; i++) { y.run(1); for (const k of y.cars()) if (['guard1', 'guard2'].includes(k.brain.post!)) near = Math.min(near, dist2(k.v.pos, y.g.player.pos)); } expect(near).toBeLessThan(35); const boss = y.crew('boss')!, hp = boss.v.state.hp; y.kill('boss'); expect(boss.v.state.hp).toBe(hp); expect(boss.brain.mood).toBe('parked'); y.put(0, 12); y.run(0.7); expect(boss.brain.mood).toBe('fight'); y.kill('boss'); expect(y.crew('boss')).toBeUndefined(); }, 60000);
  it('с точки обзора база отмечается на карте', () => { const y = yard(), w = y.b.watch!; expect(dist2(w, y.b)).toBeGreaterThan(80); expect(y.g.forts.spied(0)).toBe(false); y.g.player.place(w.x, w.z, w.yaw, y.g.terrain); y.run(1); expect(y.g.forts.spied(0)).toBe(true); expect(y.g.forts.alarm).toBeNull(); expect(y.g.player.pos.y).toBeGreaterThan(y.g.terrain.height(y.b.x, y.b.z) + 6); });
  it('помочь может только проезжий друг, и только сам', () => {
    const go = (rep: number, will: number) => { const y = yard(0, 80); y.s.rep.british = rep; y.run(0.6); y.g.rng.chance = (p: number) => will < p; const p = y.g.forts.at(y.b, 20, 130), n = y.g.spawnNpc('jackal', 'british', p.x, p.z, 0, 'travel', 1, { gun: 'mg' }); n.brain.tag = 'traffic'; y.run(1.2); return n.v.ally; };
    expect(go(60, 0)).toBe(true); expect(go(60, 0.99)).toBe(false); expect(go(0, 0)).toBe(false); const y = yard(0, 80); y.s.rep.british = 60; y.run(30); expect(y.g.npcs.some((n) => n.v.ally)).toBe(false);
  });
  it('трофей Рустера лежит на складе и не продаётся', () => { const y = yard(); y.s.level = 10; y.run(0.6); y.kill('gate'); take(y); expect(NAMED.cockerel.from).toBe('fort:0'); expect(y.g.things.flatMap((t) => t.items ?? []).some((i) => i.trim?.named === 'cockerel')).toBe(true); });
});

describe('0.22: взятую базу отдают фракции', () => {
  const FS = keys(POSTS) as FactionId[];
  it.each(FS)('%s: репутация, свой посёлок, своя польза и контракт', (f) => {
    const y = yard(), { g, s } = y; y.kill('gate'); take(y); g.lootAll(); g.closeLoot(); for (const n of [...g.npcs]) g.drop(n); y.put(0, 10); y.run(0.6); const claim = g.things.find((t) => t.kind === 'claim')!; expect(claim).toBeDefined(); const old = { ...s.rep }; claim.use!(); expect(g.mode).toBe('dialog'); g.answer(FS.indexOf(f));
    expect(s.holds[0]).toBe(f); expect(s.rep[f]).toBe(old[f] + CFG.hold.rep); for (const x of FACTIONS[f].foes) expect(s.rep[x]).toBeLessThan(old[x]); g.forts.give(0, FS.find((x) => x !== f)!); expect(s.holds[0]).toBe(f);
    const fuel = E.fuelPrice(s, FACTIONS[f].shop as never); y.run(0.6); const post = g.things.find((t) => t.kind === 'outpost')!; expect(post.look).toBe(f); expect(g.things.some((t) => t.kind === 'claim')).toBe(false); g.player.body.setLinvel(O, true); post.use!(); expect(g.mode).toBe('town'); expect(s.post).toBe(0); if (f === 'company') expect(E.fuelPrice(s, g.town)).toBeLessThan(fuel);
    for (const id of keys(GOODS)) expect(E.buyPrice(s, g.town, id), id).toBeGreaterThanOrEqual(E.sellPrice(s, g.town, id));
    const c = E.postTask(s, 0, y.b, g.rng)!; expect(c.faction).toBe(f); expect(E.postTask(s, 0, y.b, g.rng)).toBe(c); expect(E.takeTask(s, 0)).toBeNull(); expect(s.contracts).toContain(c); expect(E.postTask(s, 0, y.b, g.rng)).toBeNull(); g.refit(); g.leaveTown(); expect(s.post).toBeNull(); expect(g.mode).toBe('drive'); expect(dist2(g.player.pos, y.b)).toBeLessThan(50);
    expect(g.forts.truce(y.b)).toBe(f === 'bandits');
  });
  it('решение можно отложить, а старое сохранение получает его при следующем приезде', () => { const s = newGame(1921); s.marks.push('fort:0'); delete (s as Partial<typeof s>).holds; const g = new Game(RAPIER, { ...newGame(1921), ...s, holds: {} }, 7); const b = g.forts.list()[0]!, p = g.forts.at(b, 0, 10); g.player.place(p.x, p.z, 0, g.terrain); for (let i = 0; i < 30; i++) g.step(idle()); expect(g.things.some((t) => t.kind === 'claim')).toBe(true); g.forts.claim(0); g.answer(4); expect(s.holds?.[0]).toBeUndefined(); expect(FORTS[0]!.plan).toBe('coop'); });
});
