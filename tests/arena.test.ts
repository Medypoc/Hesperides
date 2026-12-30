/** Арена «Хорнета»: двор можно осмотреть заранее, бой начинает только задание, босса можно победить на обычной машине четвёртого уровня. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { BOSSES, type GunId } from '../src/sim/data';
import { ARENAS, covers, postOf } from '../src/sim/arenas';
import { newBrain, steerTo } from '../src/sim/ai';
import { loadGame, newGame, newVehicle, opened, type GameState } from '../src/sim/state';
import { dist2 } from '../src/sim/math';
import { idle, type Vehicle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });
const A = ARENAS[0]!, P = postOf(A), id = 'hive' as const;
const start = (guns: GunId[] = ['lewis'], kind: 'light' | 'medium' = 'light'): GameState => { const s = newGame(1921); s.level = 4; s.garage[0] = { ...newVehicle(kind, guns), hp: 9999 }; s.garage[0].fuel = 25; s.pos = { x: 1200, z: -864, yaw: 1.6 }; return s; };
const make = (s: GameState) => { const g = new Game(RAPIER, s, 5); g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; g.player.state.hp = g.player.spec.hp; return g; };
const run = (g: Game, sec: number) => { for (let i = 0; i < sec * 60; i++) g.step({ ...idle(), handbrake: true }); };
const call = (s: GameState) => { s.quests.passage = { stage: 0, n: 0 }; return s; };

/** Кружит по двору и стреляет в части по очереди с ошибкой прицела, как бот. */
function duel(guns: GunId[], kind: 'light' | 'medium', sec = 400, A = ARENAS[0]!, level = 4, tune: (v: GameState['garage'][0]) => void = () => {}) {
  const id = A.boss, s0 = start(guns, kind); s0.level = level; tune(s0.garage[0]!); s0.quests[BOSSES[id].quest!] = { stage: 0, n: 0 }; const g = make(s0); const T = g.terrain; g.player.place(A.x - 50, A.z + 4, 1.5, T); run(g, 0.5); const full = g.player.spec.hp; let got = 0, t = 0, turn = 0; const b = newBrain('travel');
  for (; t < sec * 60 && !g.giants.done(id); t++) {
    if (g.mode === 'dialog') { g.answer(0); continue; } if (g.mode === 'loot') { g.closeLoot(); continue; }
    g.player.state.hp = full; Object.assign(g.player.state.parts, { engine: 1, wheelL: 1, wheelR: 1, gun: 1 }); const v = g.giants.cars(id)[0]?.v, wasp = g.npcs.find((n) => n.brain.tag === 'wasp' && dist2(n.v.pos, g.player.pos) < 45)?.v; if (!v) { g.step(idle()); continue; }
    const p = g.player, a = Math.atan2(p.pos.x - v.pos.x, p.pos.z - v.pos.z) + 0.7, c = steerTo(g, p, b, v.pos.x + Math.sin(a) * 34, v.pos.z + Math.cos(a) * 34, 13, DT), seg = v.segs!.filter((s) => s.hp > 0).map((s) => v.toWorld(s.at)).sort((m, n) => dist2(m, p.pos) - dist2(n, p.pos))[0] ?? v.pos, e = Math.sin(g.tick / 23) * 0.9 + Math.sin(g.tick / 71);
    const aim = wasp ? wasp.pos : seg; c.aim = { x: aim.x + e, y: aim.y, z: aim.z - e }; const busy = (i: number) => p.cool[i]! > 0.5 || p.swap[i]! > 0, two = !!p.state.guns[1]; if (two && busy(turn) && !busy(1 - turn)) turn = 1 - turn; c.fire = turn === 0; c.fire2 = turn === 1; g.step(c); for (const k of g.drain()) if (k.type === 'hit' && k.own) got += k.dmg;
  }
  return { done: g.giants.done(id), sec: t / 60, taken: got / full, g };
}

describe('арена у тоннеля', () => {
  it('двор ровный, дорога свободна, укрытия на месте', () => {
    const g = make(start()), T = g.terrain, road = T.roads.filter((r) => r.id === 'main').flatMap((r) => r.pts).filter((p) => dist2(p, A) < A.r); expect(road.length).toBeGreaterThan(20);
    for (const p of road) expect(T.props.some((q) => q.r > 0 && dist2(q, p) < q.r * q.s + 2), `${p.x}`).toBe(false);
    expect(covers(T, A).filter((p) => p.kind === 'blocks' || p.kind === 'spoil')).toHaveLength(8); expect(T.props.filter((p) => p.kind === 'barrels' && dist2(p, A) < A.r)).toHaveLength(6);
    for (let a = 0; a < 6.28; a += 0.3) for (const r of [20, 40, 58]) { const x = A.x + Math.cos(a) * r, z = A.z + Math.sin(a) * r; expect(Math.hypot(T.height(x + 3, z) - T.height(x - 3, z), T.height(x, z + 3) - T.height(x, z - 3)) / 6, `${a} ${r}`).toBeLessThan(0.3); }
  });
  it('до задания двор пуст, его можно осмотреть', () => {
    const g = make(start()); g.player.place(A.x, A.z, 1, g.terrain); run(g, 1); expect(g.giants.cars(id)).toHaveLength(0); expect(g.giants.known(id)).toBe(false); expect(g.mode).toBe('drive');
    g.quests.visit('yard'); expect(g.dialog!.text).toContain('каменные блоки'); g.answer(0); g.state.quests.passage = { stage: 0, n: 0 }; g.quests.visit('yard'); expect(g.dialog!.text).toContain('стоит «Хорнет»');
  });
  it('перед боем разговор, бой можно отложить', () => {
    const g = make(call(start())); g.player.place(A.x - 100, A.z + 25, 1.5, g.terrain); run(g, 1); expect(g.giants.cars(id)).toHaveLength(1); expect(g.mode).toBe('drive'); expect(g.giants.awake).toBeNull(); expect(dist2(g.giants.where(id), P)).toBeLessThan(2);
    const talk = (what: string) => { for (let k = 0; g.dialog && k < 40; k++) { const o = g.dialog.options, i = o.findIndex((x) => x.label.includes(what)), s = o.findIndex((x) => x.kind === 'skip'); g.answer(i >= 0 ? i : s >= 0 ? s : o.length - 1); } };
    const enter = () => { g.player.place(A.x - 62, A.z + 4, 1.5, g.terrain); run(g, 0.4); }; enter(); expect(g.dialog?.title).toBe('«Хорнет»'); talk('Отъехать'); expect(g.mode).toBe('drive'); run(g, 3); expect(g.dialog).toBeNull(); expect(g.giants.awake).toBeNull();
    g.player.place(1200, -864, 1.5, g.terrain); run(g, 0.4); enter(); expect(g.dialog).toBeTruthy(); talk('силой'); run(g, 0.2); expect(g.giants.awake).toBe(id);
    // После поражения второй раз не уговаривают.
    g.giants.awake = null; run(g, 0.4); expect(g.dialog).toBeNull(); expect(g.giants.awake).toBe(id);
  });
  it('за каменными блоками башни не достают', () => {
    const g = make(call(start())), v = () => g.giants.cars(id)[0]!.v, c = covers(g.terrain, A).find((p) => p.kind === 'blocks' && p.x < A.x - 30)!; g.state.marks.push('met:hive'); g.player.place(A.x - 50, A.z, 1.5, g.terrain); run(g, 0.5);
    const a = Math.atan2(c.x - v().pos.x, c.z - v().pos.z); g.player.place(c.x + Math.sin(a) * 5.5, c.z + Math.cos(a) * 5.5, a + 1.57, g.terrain); g.drain(); let shots = 0, got = 0; for (let i = 0; i < 8 * 60; i++) { g.step({ ...idle(), handbrake: true }); for (const e of g.drain()) { if (e.type === 'shot') shots++; if (e.type === 'hit' && e.own) got++; } } expect(shots).toBeGreaterThan(8); expect(got).toBeLessThan(shots * 0.25);
  });
  it('«Хорнет» опасен полностью прокачанной стартовой машине, но она и грузовик его побеждают', () => {
    for (const [l, k, sec, low, hulls] of [[['hmg', 'cannon'], 'light', 210, 0.8, 4.2], [['hmg', 'cannon'], 'medium', 220, 0.5, 3.6]] as [GunId[], 'light' | 'medium', number, number, number][]) { const r = duel(l, k, 300, ARENAS[0]!, 4, k === 'light' ? (v) => Object.assign(v, { cab: 'heavy', bed: 'war', upgrades: { engine: 3, armor: 3 } }) : undefined); console.log(k, l.join('+'), r.done, r.sec.toFixed(0), 'с, получено корпусов', r.taken.toFixed(2)); expect(r.done).toBe(true); expect(r.sec).toBeGreaterThan(40); expect(r.sec).toBeLessThan(sec); expect(r.taken).toBeGreaterThan(low); expect(r.taken).toBeLessThan(hulls); const s = r.g.state; run(r.g, 0.5); expect(s.quests.passage!.stage).toBe(1); expect(opened(s)).toBe(false); expect(s.marks).toContain('boss:hive'); expect(r.g.giants.cars(id)).toHaveLength(0); }
  }, 60000);
  it('снаряды «Хорнета» пробивают броню, и полная прокачка стартовой машины не спасает', () => {
    const s = call(start()); Object.assign(s.garage[0]!, { cab: 'heavy', bed: 'war', upgrades: { engine: 3, armor: 3 } }); s.marks.push('met:hive'); const g = make(s), hit = (by: Vehicle | null) => { g.player.state.hp = 500; g.wound(g.player, 10, 'side', { x: 1, y: 0, z: 0 }, 1, by, g.player.pos); return 500 - g.player.state.hp; }; g.player.place(A.x - 50, A.z, 1.5, g.terrain); run(g, 0.5); expect(g.player.spec.armor).toBe(3); expect(hit(g.giants.cars(id)[0]!.v)).toBeGreaterThan(hit(null) * 1.25);
  });
  it('осы бегут к игроку и взрываются рядом, подбитая вдали безвредна, добычи и опыта нет', () => {
    const s = call(start()); s.marks.push('met:hive'); const g = make(s), W = g.giants.wasps; g.player.place(A.x - 50, A.z, 1.5, g.terrain); run(g, 0.5); g.giants.wake(id); const boss = g.giants.cars(id)[0]!.v; boss.state.guns = [null, null]; let i = 0; while (!W.list().length && i++ < 600) g.step({ ...idle(), handbrake: true }); expect(W.list()).toHaveLength(2);
    const was = { xp: s.xp, money: s.money, kills: s.stats.kills, wrecks: g.things.filter((t) => t.kind === 'wreck').length }, far = W.list()[0]!; expect(dist2(far.v.pos, g.player.pos)).toBeGreaterThan(15); const hp = (g.player.state.hp = g.player.spec.hp); g.wound(far.v, 60, 'side', { x: 0, y: 0, z: 0 }, 1, g.player, far.v.pos); expect(g.npcs).not.toContain(far); expect(g.player.state.hp).toBe(hp);
    g.drain(); let boom = 0; for (i = 0; i < 15 * 60 && !boom; i++) { g.step({ ...idle(), handbrake: true }); for (const e of g.drain()) if (e.type === 'hit' && e.own && e.cause === 'mine') boom = e.dmg; } expect(boom).toBeGreaterThan(20);
    expect({ xp: s.xp, money: s.money, kills: s.stats.kills, wrecks: g.things.filter((t) => t.kind === 'wreck').length }).toEqual(was); g.giants.clear(); run(g, 0.2);
  });
  it('старые сохранения: побеждённый раньше «Хорнет» пропускает, а в пройденной главе он первым не нападает', () => {
    const a = call(start()); a.marks.push('boss:hive'); const g = make(loadGame(JSON.parse(JSON.stringify(a)))!); run(g, 0.3); expect(g.state.quests.passage!.stage).toBe(1);
    const b = start(); b.level = 11; b.quests.passage = { stage: 3, n: 0, done: true }; const h = make(loadGame(JSON.parse(JSON.stringify(b)))!); h.player.place(A.x - 40, A.z + 2, 1.5, h.terrain); run(h, 3); expect(h.giants.cars(id)).toHaveLength(1); expect(h.giants.awake).toBeNull(); const v = h.giants.cars(id)[0]!.v; h.wound(v, 20, 'front', { x: 0, y: 0, z: 0 }, 1, h.player, v.pos); expect(h.giants.awake).toBe(id);
  });
});
describe('карьер «Олд Моби»', () => {
  const B = ARENAS[1]!;
  it('карьер ровный, укрытия на месте, без задания босса нет', () => {
    const g = make({ ...start(), level: 9 }), T = g.terrain; expect(covers(T, B).filter((p) => p.kind === 'blocks' || p.kind === 'spoil')).toHaveLength(9); g.player.place(B.x, B.z, 1, T); run(g, 1); expect(g.giants.known('whale')).toBe(false); expect(g.giants.cars('whale')).toHaveLength(0);
    for (let a = 0; a < 6.28; a += 0.3) for (const r of [20, 40, 58]) { const x = B.x + Math.cos(a) * r, z = B.z + Math.sin(a) * r; expect(Math.hypot(T.height(x + 3, z) - T.height(x - 3, z), T.height(x, z + 3) - T.height(x, z - 3)) / 6, `${a} ${r}`).toBeLessThan(0.3); }
  });
  it('«Олд Моби» сильнее «Хорнета», но грузовик с двумя орудиями его побеждает', () => {
    for (const [l, k, lv] of [[['hmg', 'cannon'], 'medium', 6], [['lewis'], 'light', 6]] as [GunId[], 'light' | 'medium', number][]) { const r = duel(l, k, 400, B, lv); console.log('кит', k, l.join('+'), r.done, r.sec.toFixed(0), 'с, получено корпусов', r.taken.toFixed(2)); if (k === 'light') continue; expect(r.done).toBe(true); expect(r.taken).toBeGreaterThan(0.4); expect(r.taken).toBeLessThan(1.6); run(r.g, 0.5); expect(r.g.state.quests.whale!.stage).toBe(1); }
  }, 60000);
});
