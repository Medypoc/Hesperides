/** Переход между локациями: тоннель, сохранение по обе стороны, контракт через гору и заезд по пути. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { CFG, NEWS, POIS, TOWNS, WEAPONS, keys } from '../src/sim/data';
import { damage } from '../src/sim/combat';
import { landAt } from '../src/sim/lands';
import { makeOffers } from '../src/sim/economy';
import { turnPage } from '../src/sim/ledger';
import { Rng } from '../src/sim/rng';
import { count, give, loadGame, newGame, opened, within, type Contract, type GameState } from '../src/sim/state';
import { followRoad, newBrain } from '../src/sim/ai';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });
const free = () => { const s = newGame(1921); s.high = true; return s; };
const make = (s = free()) => { const g = new Game(RAPIER, s, 5); g.bandits = false; return g; };
/** Доезжает до тоннеля по дороге и проходит его, как это делает точка входа. */
function drive(g: Game, id: 'north' | 'south') {
  const gate = g.terrain.gates.find((k) => k.id === id)!, r = g.terrain.nearestRoad(gate.x, gate.z)!, end = r.i > r.road.pts.length / 2, k = end ? r.road.pts.length - 40 : 40, a = r.road.pts[k]!, dir = end ? 1 : -1, b = r.road.pts[k + dir]!;
  g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); const brain = newBrain('travel'); Object.assign(brain, { road: r.road, roadI: k + dir * 2, roadDir: dir });
  for (let i = 0; i < 40 / DT && !g.leaving; i++) g.step(followRoad(g, g.player, brain, 16, DT)); expect(g.leaving?.id, `до тоннеля «${gate.name}» не доехали`).toBe(id); expect(g.drain().some((e) => e.type === 'gate')).toBe(true); g.cross(g.leaving!);
}
describe('въезд на нагорье по сюжету', () => {
  const shut = () => make(newGame(1921));
  it('до разговора с Амосом тоннели закрыты, контракты и новости только на побережье', () => {
    const g = shut(), s = g.state; s.level = 9; expect(g.things.filter((t) => t.kind === 'bar' && !t.look)).toHaveLength(2); for (const gate of g.terrain.gates) { g.player.place(gate.x, gate.z, 0, g.terrain); for (let i = 0; i < 40; i++) g.step(idle()); expect(g.leaving).toBeNull(); }
    for (const t of ['port', 'wells', 'crown'] as const) for (let i = 0; i < 60; i++) for (const c of makeOffers(s, t, new Rng(i))) { expect(landAt(TOWNS[c.to].x, TOWNS[c.to].z)).toBe('home'); if (c.via) expect(landAt(POIS[c.via].x, POIS[c.via].z)).toBe('home'); }
    for (let i = 0; i < 200; i++) { s.news = []; turnPage(s, new Rng(i)); for (const n of s.news) expect(within(s, TOWNS[NEWS[n.id]!.town])).toBe(true); } expect(g.quests.status('strike')).toBe('locked');
  });
  it('к шлагбауму подъезжают и упираются в него', () => {
    const g = shut(), gate = g.terrain.gates.find((k) => k.id === 'north')!, r = g.terrain.nearestRoad(gate.x, gate.z)!, k = r.road.pts.length - 40, a = r.road.pts[k]!, b = r.road.pts[k + 1]!, brain = newBrain('travel'); g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); Object.assign(brain, { road: r.road, roadI: k + 2, roadDir: 1 });
    const go = (sec: number) => { for (let i = 0; i < sec / DT; i++) g.step(followRoad(g, g.player, brain, 16, DT)); }; go(14); const d = dist2(g.player.pos, gate); expect(d).toBeGreaterThan(20); expect(d).toBeLessThan(45);
    // Объехать шлагбаум по обочине можно, но закрытый тоннель всё равно не пустит.
    go(30); expect(g.leaving).toBeNull(); expect(g.terrain.land).toBe('home'); expect(g.drain().filter((e) => e.type === 'toast' && e.text.includes('закрыт'))).toHaveLength(1);
  });
  it('разговор с Амосом открывает оба тоннеля', () => {
    const g = shut(), s = g.state; s.quests.passage = { stage: 1, n: 0 }; expect(opened(s)).toBe(false); s.quests.passage.stage = 2; expect(opened(s)).toBe(true); for (let i = 0; i < 40; i++) g.step(idle()); expect(g.things.some((t) => t.kind === 'bar' && !t.look)).toBe(false); drive(g, 'south'); expect(g.terrain.land).toBe('high');
  });
  it('после разговора с Амосом игрока сразу увозит на нагорье, машина, груз и контракты с ним', () => {
    const g = shut(), s = g.state, end = () => { for (let i = 0; g.mode === 'dialog' && i < 60; i++) { const o = g.dialog!.options, k = o.findIndex((x) => x.kind === 'skip'); g.answer(k >= 0 ? k : o.length - 1); } }; s.level = 4; s.quests.passage = { stage: 1, n: 0 }; s.trunk = []; give(s, 'copper'); s.garage[0]!.upgrades.armor = 2; s.money = 321;
    s.contracts = [{ id: 900, type: 'delivery', from: 'wells', to: 'port', title: 'Проба', text: '', item: 'crate', pay: 100, xp: 10 }]; g.player.place(1430, -917, 1.5, g.terrain); for (let i = 0; i < 30 && g.mode === 'drive'; i++) g.step(idle()); expect(g.dialog?.title).toBe('Признание Амоса'); const mid = JSON.stringify(s); end(); const after = JSON.stringify(s); expect(s.quests.passage!.stage).toBe(2);
    const ride = (h: Game) => { h.step(idle()); expect(h.leaving?.id).toBe('north'); expect(h.drain().some((e) => e.type === 'gate')).toBe(true); expect(h.dark).toHaveLength(2); h.cross(h.leaving!); expect(h.terrain.land).toBe('high'); h.step(idle()); expect(h.dialog?.title).toBe('На другой стороне'); }; ride(g); end(); expect(s.quests.passage!.stage).toBe(3); expect(count(s, 'copper')).toBe(1); expect(s.garage[0]!.upgrades.armor).toBe(2); expect(s.contracts).toHaveLength(1);
    drive(g, 'north'); expect(g.terrain.land).toBe('home'); g.world.free();
    // Сохранения: до разговора, сразу после него и давнее, когда игрок уже уехал от тоннеля.
    const a = make(loadGame(JSON.parse(mid))!); for (let i = 0; i < 30 && a.mode === 'drive'; i++) a.step(idle()); expect(a.dialog?.title).toBe('Признание Амоса'); a.world.free(); const b = make(loadGame(JSON.parse(after))!); ride(b); b.world.free();
    const far = JSON.parse(after) as GameState; far.pos = { x: -700, z: 600, yaw: 0 }; const c = make(loadGame(far)!); for (let i = 0; i < 90; i++) c.step(idle()); expect(c.leaving).toBeNull(); expect(c.terrain.land).toBe('home'); drive(c, 'south'); c.step(idle()); expect(c.dialog?.title).toBe('На другой стороне'); c.world.free();
  });
  it('старое сохранение: кто уже ездил на нагорье, тому тоннели открыты', () => {
    const old = (f: (s: GameState) => void) => { const s = JSON.parse(JSON.stringify(newGame(1921))); delete s.high; f(s); return loadGame(s)!.high; };
    expect(old(() => {})).toBe(false); expect(old((s) => { s.pos = { x: TOWNS.copper.x, z: TOWNS.copper.z, yaw: 0 }; })).toBe(true); expect(old((s) => { s.trail = ['port', 'copper', 'port']; })).toBe(true); expect(old((s) => { s.quests.strike = { stage: 0, n: 0 }; })).toBe(true); expect(old((s) => { s.pois = ['hotel']; })).toBe(true); expect(old((s) => { s.trail = ['port', 'wells']; s.pois = ['mine']; })).toBe(false);
  });
  it('на нагорье бандит не гибнет от одного выстрела «Биг-Бена», а засады и лагеря встречаются реже', () => {
    const s = free(); s.level = 7; s.garage[0]!.guns = ['cannon']; s.garage[0]!.trims = [{ named: 'bigben' }]; const g = make(s), ben = WEAPONS.cannon.power * 1.37, p = g.player.pos, L = CFG.grade.land;
    const shots = (kind: 'jackal' | 'bull') => { let n = 0; for (let i = 0; i < 80; i++) { const e = g.spawnNpc(kind, 'bandits', p.x + 30, p.z, 0, 'fight', 1); n += Math.ceil(e.v.spec.hp / damage(ben, e.v.spec.armor)); g.drop(e); } return n / 80; }, days = () => { let n = 0; for (let d = 1; d <= 40; d++) { s.day = d; n += g.camps.live().length / g.camps.list().length; } return n / 40; };
    const coast = [shots('jackal'), shots('bull'), days()]; g.cross(g.terrain.gates[0]!); const high = [shots('jackal'), shots('bull'), days()]; console.log('выстрелов «Биг-Бена» и доля живых лагерей', coast, high);
    expect(high[0]!).toBeGreaterThanOrEqual(2); expect(high[0]!).toBeLessThan(5.5); expect(high[1]!).toBeLessThan(13); expect(high[2]!).toBeLessThan(coast[2]! * 0.8); expect(L.high.gap).toBeGreaterThanOrEqual(1.5); g.world.free();
  });
  it('на нагорье бандиты сильнее, а внутри локации место ничего не решает', () => {
    const s = free(); s.level = 6; const g = make(s), mean = (x: number, z: number) => { let n = 0; for (let i = 0; i < 4000; i++) n += g.grade({ x, z }); return n / 4000; }, coast = mean(-800, 700), hp = () => { const p = g.player.pos, n = g.spawnNpc('jackal', 'bandits', p.x + 30, p.z, 0, 'fight', 1, { tier: 1, role: 'flank' }), h = n.v.spec.hp; g.drop(n); return h; }, some = () => { const lv = s.level; s.level = 1; let n = 0; for (let i = 0; i < 80; i++) n += hp(); s.level = lv; return n; }, soft = some();
    g.cross(g.terrain.gates[0]!); expect(mean(8800, -900)).toBeGreaterThan(coast + 0.4); expect(Math.abs(mean(8800, -900) - mean(10400, 1400))).toBeLessThan(0.1); expect(some() / soft).toBeGreaterThan(1.3);
  });
});
describe('тоннели', () => {
  it('туда через один тоннель, обратно через другой', () => {
    const g = make(); drive(g, 'north'); expect(g.terrain.land).toBe('high'); for (let i = 0; i < 2 / DT; i++) g.step(idle()); expect(g.leaving).toBeNull(); expect(g.player.pos.y).toBeGreaterThan(g.terrain.height(g.player.pos.x, g.player.pos.z) - 0.5);
    expect(g.things.filter((t) => t.kind === 'poi')).toHaveLength(10); expect(g.forts.list()).toHaveLength(3); expect(g.giants.known('train' as never)).toBe(false);
    drive(g, 'south'); expect(g.terrain.land).toBe('home'); expect(dist2(g.player.pos, TOWNS.crown)).toBeLessThan(700); expect(g.things.filter((t) => t.kind === 'poi')).toHaveLength(13);
  });
  it('сохранение открывается там, где стояла машина, а старое сохранение без новых полей живёт', () => {
    const g = make(); g.cross(g.terrain.gates[0]!); g.enterTown('copper'); const s = loadGame(JSON.parse(JSON.stringify(g.state)))!, h = make(s); expect(h.terrain.land).toBe('high'); h.enterTown('copper'); expect(h.state.offers.copper.length).toBeGreaterThan(1);
    const old = JSON.parse(JSON.stringify(newGame(3))); delete old.trail; delete old.offers.copper; delete old.offers.evergreen; delete old.market.copper; delete old.market.evergreen; const o = make(loadGame(old)!); o.enterTown('wells'); expect(o.state.trail.at(-1)).toBe('wells'); expect(o.state.market.evergreen).toEqual({});
  });
  it('цель за горой ведёт к тоннелю, а груз принимают на той стороне', () => {
    const g = make(), s = g.state, c: Contract = { id: 900, type: 'delivery', from: 'wells', to: 'copper', title: 'Проба', text: '', item: 'crate', pay: 100, xp: 10, via: 'semaphore' }; s.contracts = [c]; s.track = 'cargo'; const at = g.goal()!; expect(g.terrain.gates.some((k) => dist2(k, at) < 1)).toBe(true); expect(at.name).toContain(POIS.semaphore.name);
    g.cross(g.wayOut(POIS.semaphore)); expect(dist2(g.goal()!, POIS.semaphore)).toBeLessThan(1); g.enterTown('copper'); expect(s.contracts).toHaveLength(1); g.leaveTown();
    g.player.place(POIS.semaphore.x, POIS.semaphore.z, 0, g.terrain); for (let i = 0; i < 30; i++) g.step(idle()); expect(c.seen).toBe(true); expect(dist2(g.goal()!, TOWNS.copper)).toBeLessThan(1); if (g.dialog) g.answer(g.dialog.options.length - 1); g.enterTown('copper'); expect(s.contracts).toHaveLength(1); g.quests.hand(c.id); expect(s.contracts).toHaveLength(0);
  });
  it('на нагорье стреляют, проигрывают и возвращаются в ближний город', () => {
    const g = make(); g.cross(g.terrain.gates[1]!); g.player.place(TOWNS.evergreen.x + 300, TOWNS.evergreen.z + 300, 0, g.terrain); g.player.state.hp = 0; g.step(idle()); expect(g.mode).toBe('town'); expect(g.town).toBe('evergreen'); expect(keys(TOWNS)).toContain(g.state.lastTown);
  });
});
