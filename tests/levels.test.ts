/** Уровни врагов, добыча по уровню, обломки, грязь и трофейные машины (0.32). */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { FIRST, CFG, RIVALS, TOWNS, VEHICLES, WEAPONS, keys, type GunId, type RivalId } from '../src/sim/data';
import { damage } from '../src/sim/combat';
import { active, give, has, loadGame, newGame } from '../src/sim/state';
import * as E from '../src/sim/economy';
import { idle } from '../src/sim/vehicle';
import { dist2 } from '../src/sim/math';
beforeAll(async () => { await RAPIER.init(); });

const make = (level: number, high = false) => { const s = newGame(1921); s.level = level; s.high = true; const g = new Game(RAPIER, s, 5); g.bandits = false; if (high) g.cross(g.terrain.gates[0]!); return g; };
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
/** Бандиты, каких игрок этого уровня встретит в дороге. */
const crowd = <T>(g: Game, n: number, f: (e: ReturnType<Game['spawnNpc']>) => T): T[] => Array.from({ length: n }, () => { const p = g.player.pos, e = g.spawnNpc('jackal', 'bandits', p.x + 30, p.z, 0, 'fight', 1), r = f(e); g.drop(e); return r; });

describe('уровни врагов', () => {
  it('враги на уровне игрока или на 1–2 выше, но не выходят за предел локации', () => {
    for (const [high, lo, hi] of [[false, 1, 10], [true, 5, 14]] as const) {
      const g = make(1, high); let was = 0;
      for (const lv of [1, 4, 7, 10, 13, 16]) { g.state.level = lv; const l = crowd(g, 120, (e) => e.brain.level!); expect(Math.min(...l)).toBeGreaterThanOrEqual(lo); expect(Math.max(...l)).toBeLessThanOrEqual(Math.max(lo, Math.min(lv + 2, hi))); expect(mean(l)).toBeGreaterThanOrEqual(was); was = mean(l); }
      expect(was).toBeGreaterThan(hi - 1); g.world.free();
    }
  });
  it('прокачка чувствуется: новое орудие и новый уровень убивают быстрее, чем раньше', () => {
    const g = make(1), ttk = (lv: number, gun: GunId) => { g.state.level = lv; const W = WEAPONS[gun]; return mean(crowd(g, 200, (e) => (Math.ceil(e.v.spec.hp / (damage(W.power, e.v.spec.armor) * W.pellets)) - 1) * W.interval)); };
    const start = ttk(1, FIRST), l = [ttk(3, 'mg'), ttk(5, 'madsen'), ttk(7, 'hmg'), ttk(10, 'cannon')]; console.log('секунд непрерывного огня на бандита', start.toFixed(1), l.map((x) => x.toFixed(1)));
    // Враги бывают выше уровнем, поэтому со своим новым орудием бой не длиннее первого больше чем на десятую.
    for (const t of l) expect(t).toBeLessThan(start * 1.1);
    // На одном уровне покупка всегда ускоряет бой, а сам уровень врага прибавляет меньше, чем она даёт.
    for (const lv of [5, 8, 10]) expect(ttk(lv, 'hmg')).toBeLessThan(ttk(lv - 3, 'mg') * 1.1); g.world.free();
  });
  it('сильный игрок возвращается на побережье, и там ему легче', () => { const g = make(10), hp = () => mean(crowd(g, 200, (e) => e.v.spec.hp)), a = hp(); g.state.level = 16; expect(hp() / a).toBeLessThan(1.15); g.world.free(); });
  it('именные враги выше игрока на один или два уровня и крепче обычных', () => {
    for (const [lv, high, one, two] of [[4, false, 5, 6], [16, false, 11, 12], [8, true, 9, 10], [16, true, 15, 16]] as const) {
      const g = make(lv, high), r = g.terrain.roads[0]!, at = { ...r.pts[120]!, yaw: 0, dir: 1, i: 120, road: r }, usual = mean(crowd(g, 100, (e) => e.v.spec.hp));
      for (const id of keys(RIVALS) as RivalId[]) { const n = g.rivals.ride(id, at)!; expect(n.brain.level).toBe(one); expect(n.v.spec.hp, `${id} ${lv}`).toBeGreaterThan(usual * 1.4); g.drop(n); g.rivals.of(id).beat = 1; const m = g.rivals.ride(id, at)!; expect(m.brain.level).toBe(two); g.drop(m); }
      const b = g.spawnNpc('bull', 'bandits', g.player.pos.x + 30, g.player.pos.z, 0, 'fight', 1, { elite: true, tier: 0 }); expect(b.brain.level).toBe(one); g.world.free();
    }
  });
});
describe('добыча по уровню', () => {
  const ransom = (g: Game) => mean(crowd(g, 80, (e) => { e.v.surrendered = true; e.brain.mood = 'surrender'; const m = g.state.money; (g as unknown as { parley(n: typeof e): void }).parley(e); g.answer(0); return g.state.money - m; }));
  it('откуп растёт с уровнем, а на нагорье он заметно больше', () => {
    const a = make(1), b = make(9), c = make(9, true), l = [a, b, c].map(ransom); console.log('откуп: побережье 1 и 9, нагорье 9', l.map(Math.round)); expect(l[1]!).toBeGreaterThan(l[0]! * 1.4); expect(l[2]!).toBeGreaterThan(l[1]! * 1.6); for (const g of [a, b, c]) g.world.free();
  });
  it('с уровнем у бандитов попадаются орудия дороже', () => { const g = make(3), cost = () => mean(crowd(g, 300, (e) => WEAPONS[e.v.state.guns[0]!].price)), a = cost(); g.state.level = 10; expect(cost()).toBeGreaterThan(a * 1.2); g.world.free(); });
});
describe('обломки', () => {
  it('подбитая машина с добычей ждёт, пока игрок съездит в город', () => {
    const g = make(4), p = g.player.pos, e = g.spawnNpc('jackal', 'bandits', p.x + 90, p.z, 0, 'fight', 1); g.wound(e.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, e.v.pos);
    const t = g.things.find((k) => k.kind === 'wreck')!; g.enterTown('port'); g.leaveTown(); for (let i = 0; i < 60 * 420; i++) { t.life! -= 1 / 60; } g.step(idle()); expect(g.things).toContain(t); const m = g.state.money; t.use!(); expect(g.state.money).toBeGreaterThan(m); g.world.free();
  });
  it('обломков в мире не больше предела', () => { const g = make(4), p = g.player.pos; for (let i = 0; i < 40; i++) { const e = g.spawnNpc('jackal', 'bandits', p.x + 90 + i, p.z, 0, 'fight', 1); g.wound(e.v, 9999, 'rear', { x: 0, y: 0, z: -1 }, 1, g.player, e.v.pos); } expect(g.things.filter((k) => k.kind === 'wreck').length).toBeLessThanOrEqual(CFG.loot.most + 1); g.world.free(); });
});
describe('грязь', () => {
  it.each([false, true])('лежит вдали от дорог, городов, лагерей и находок, но она есть: нагорье %s', (high) => {
    const g = make(4, high), T = g.terrain; let mud = 0, all = 0;
    for (let x = T.x0; x < T.x0 + T.size; x += 24) for (let z = T.z0; z < T.z0 + T.size; z += 24) {
      const k = T.surface(x, z); if (k !== 'mud' && k !== 'grass') continue; all++; if (k !== 'mud') continue; mud++; const r = T.nearestRoad(x, z); if (r) expect(r.d).toBeGreaterThan(80);
      for (const t of T.towns) expect(dist2(TOWNS[t], { x, z })).toBeGreaterThan(200); for (const b of [...T.bases, ...T.finds]) expect(dist2(b, { x, z })).toBeGreaterThan(90);
    }
    console.log('доля грязи', (mud / all).toFixed(3)); expect(mud / all).toBeGreaterThan(0.01); expect(mud / all).toBeLessThan(0.2); g.world.free();
  });
});
describe('контрабанда и трофейные машины', () => {
  it('бандиты чуют виски, а после поражения остаются запчасти и инструменты', () => {
    const g = make(4), s = g.state; s.trunk = []; expect(g.director.scent()).toBe(false); for (const id of ['whiskey', 'part', 'tools'] as const) give(s, id); expect(g.director.scent()).toBe(true); expect(E.defeat(s, 0, 0).lostGoods).toBe(1); expect(s.trunk.map((i) => i.id)).toEqual(['part', 'tools']); g.world.free();
  });
  it('«Двойное дно» из старого сохранения становится «Старателем»', () => { const s = JSON.parse(JSON.stringify(newGame(1))); s.skills.trade = 2; s.picks = ['bottom']; const l = loadGame(s)!; expect(l.picks).toEqual(['miner']); expect(has(l, 'miner')).toBe(true); });
  it('машины бандитов продают только на взятой базе, кому бы её ни отдали', () => {
    for (const f of ['company', 'bandits', 'british', 'prospectors'] as const) {
      const s = newGame(1); s.money = 9999; s.marks.push('high:in'); s.rep.bandits = s.rep[f] = 80; for (const t of keys(TOWNS)) { expect(E.makesAt(s, t).some((k) => VEHICLES[k].maker === 'bandits')).toBe(false); expect(E.buyVehicle(s, 'viper', t)).toBe(false); }
      s.holds[0] = f; s.post = 0; expect(E.makesAt(s, 'port').sort()).toEqual(['juggernaut', 'viper']); s.rep[f] = 20; expect(E.carLock(s, 'viper')).toMatchObject({ who: f, left: 30 }); s.rep[f] = 60; expect(E.buyVehicle(s, 'viper', 'port')).toBe(true); expect(active(s).kind).toBe('viper');
    }
  });
  it('старое сохранение открывается', () => { const s = newGame(3); expect(loadGame(JSON.parse(JSON.stringify(s)))).toBeTruthy(); });
});
