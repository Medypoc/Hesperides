import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { active, loadGame, newGame, newVehicle, type VehicleState } from '../src/sim/state';
import { type OwnKind, type VehicleKind } from '../src/sim/data';
import { idle, type Controls } from '../src/sim/vehicle';
import type { Role } from '../src/sim/gang';

beforeAll(async () => { await RAPIER.init(); });
/** Поле у большой дороги: игрок и один соперник в d метрах впереди. */
function arena(car: Partial<VehicleState> & { kind?: OwnKind }, foe: VehicleKind, d: number, o: { role?: Role; mood?: 'fight' | 'parked' | 'travel'; faction?: 'bandits' | 'company' } = {}) {
  const s = newGame(5); s.garage[0] = { ...newVehicle(car.kind ?? 'light'), ...car }; for (const k of Object.keys(s.garage[0].ammo) as (keyof VehicleState['ammo'])[]) s.garage[0].ammo[k] = 200;
  const g = new Game(RAPIER, s, 7); g.bandits = false; const r = g.terrain.roads[0]!.pts, a = r[300]!, b = r[300 + Math.round(d / 4)]!, yaw = Math.atan2(b.x - a.x, b.z - a.z); g.player.place(a.x, a.z, yaw, g.terrain);
  const n = g.spawnNpc(foe, o.faction ?? 'bandits', a.x + Math.sin(yaw) * d, a.z + Math.cos(yaw) * d, yaw, o.mood ?? 'parked', 1, { tier: 0, role: o.role });
  const run = (sec: number, c: Partial<Controls> | (() => Partial<Controls>)) => { for (let i = 0; i < sec * 60; i++) { if (g.dialog) g.answer(g.dialog.options.length - 1); g.step({ ...idle(), aim: { ...n.v.pos }, ...(typeof c === 'function' ? c() : c) }); } };
  // Площадка без леса: тут меряют машины и орудия, а не объезд деревьев.
  g.terrain.props.forEach((p, i) => { if (Math.hypot(p.x - a.x, p.z - a.z) < 170) g.brittle.smash(i, { x: 0, y: 0, z: 0 }); }); g.drain();
  run(0.5, { handbrake: true }); return { g, n, run };
}

describe('0.11: новые орудия', () => {
  it('гарпун цепляет, тянет и срывает деталь', () => {
    const { g, n, run } = arena({ guns: ['harpoon'], kind: 'medium' }, 'jackal', 22); g.drain();
    for (let i = 0; i < 180 && !g.field.ropes.length; i++) run(1 / 60, { fire: true, handbrake: true }); expect(g.field.ropes).toHaveLength(1);
    const whole = () => Object.values(n.v.state.parts).reduce((a, b) => a + b, 0), p0 = whole(); run(6, { throttle: -1 }); expect(whole()).toBeLessThan(p0); expect(g.field.ropes).toHaveLength(0); expect(g.drain().some((e) => e.type === 'toast' && e.text.startsWith('Сорвано'))).toBe(true);
  });
  it('огнемёт поджигает, а добыча обгорает', () => {
    const { g, n, run } = arena({ guns: ['flamer'] }, 'bull', 11); run(1.5, { fire: true, handbrake: true }); expect(n.v.fire).toBeGreaterThan(1); const hp = n.v.state.hp; run(2, { handbrake: true }); expect(n.v.state.hp).toBeLessThan(hp - 10);
    n.v.state.hp = 1; n.v.fire = 3; run(1, { handbrake: true }); expect(g.things.some((t) => t.label.startsWith('Обгоревшие'))).toBe(true);
  });
  it('таран: шипы и отвал бьют больнее, а свой нос берегут', () => {
    const hit = (ram: VehicleState['ram']) => { const { n, g, run } = arena({ ram }, 'jackal', 40), a = n.v.state.hp, b = g.player.state.hp; g.player.body.setLinvel({ x: g.player.forward.x * 18, y: 0, z: g.player.forward.z * 18 }, true); run(2.6, { throttle: 1 }); return { dealt: a - n.v.state.hp, got: b - g.player.state.hp }; };
    const bare = hit('none'), spikes = hit('spikes'), plow = hit('plow'); console.log('таран', bare, spikes, plow); expect(bare.dealt).toBeGreaterThan(5); expect(spikes.dealt).toBeGreaterThan(bare.dealt * 1.4); expect(plow.dealt).toBeGreaterThan(bare.dealt); expect(plow.got).toBeLessThan(bare.got * 0.7);
  });
});

describe('1.5.4: у каждого орудия свой спуск', () => {
  it('ЛКМ стреляет из первого, ПКМ из второго, а бандит из всех сразу', () => {
    const { g, run } = arena({ guns: ['mg', 'shotgun'], kind: 'medium' }, 'jackal', 24), a = active(g.state).ammo, spent = (c: Partial<Controls>) => { const was = { ...a }; run(1.2, { handbrake: true, ...c }); return [was.mg - a.mg, was.shotgun - a.shotgun]; };
    let [one, two] = spent({ fire: true }); expect(one).toBeGreaterThan(0); expect(two).toBe(0); [one, two] = spent({ fire2: true }); expect(one).toBe(0); expect(two).toBeGreaterThan(0); [one, two] = spent({ fire: true, fire2: true }); expect(one).toBeGreaterThan(0); expect(two).toBeGreaterThan(0);
const E = arena({}, 'jackal', 24, { mood: 'fight' }), seen = new Set<string>(); E.n.v.state.guns = ['mg', 'shotgun']; E.n.v.state.ammo.mg = E.n.v.state.ammo.shotgun = 200;
    for (let i = 0; i < 900; i++) { E.g.player.state.hp = E.g.player.spec.hp; E.run(1 / 60, { handbrake: true }); for (const s of E.g.shots) if (s.owner === E.n.v) seen.add(s.gun); } expect([...seen].sort()).toEqual(['mg', 'shotgun']);
  });
});

describe('0.11: оснастка', () => {
  it('в дыму бандиты теряют цель', () => {
    const { g, n, run } = arena({ gadget: 'smoke' }, 'jackal', 26, { mood: 'fight', role: 'flank' }); run(1 / 60, { device: true, handbrake: true }); expect(g.field.spills.length).toBeGreaterThan(2); run(0.6, { handbrake: true }); expect(g.field.smoked(n.v.pos, g.player.pos)).toBe(true); const hp = g.player.state.hp; g.shots = []; run(3, { handbrake: true }); expect(g.player.state.hp).toBeGreaterThan(hp - 8); run(9, { handbrake: true }); expect(g.field.spills).toHaveLength(0);
  });
  it('масло лишает сцепления и загорается', () => {
    const { g, n, run } = arena({ gadget: 'oil' }, 'jackal', 26); run(1 / 60, { device: true }); expect(active(g.state).ammo.oil).toBe(199); const s = g.field.spills[0]!; s.pos = { ...n.v.pos, y: s.pos.y }; run(1.2, { handbrake: true }); expect(n.v.slick).toBeGreaterThan(0); g.field.spark(s.pos); run(1, { handbrake: true }); expect(n.v.fire).toBeGreaterThan(0);
  });
  it('ремкомплект чинит на ходу и тушит', () => { const { g, run } = arena({ gadget: 'patch' }, 'jackal', 60); g.player.state.hp = 60; g.player.fire = 5; g.player.state.parts.wheelL = 0.2; run(1 / 60, { device: true, throttle: 1 }); expect(g.player.state.hp).toBeGreaterThan(80); expect(g.player.fire).toBe(0); expect(g.player.state.parts.wheelL).toBeGreaterThan(0.5); });
  it('старый миноукладчик из сохранения переезжает в новое гнездо', async () => { const { loadGame } = await import('../src/sim/state'); const s = JSON.parse(JSON.stringify(newGame(1))); s.garage[0].kit = 'mines'; delete s.garage[0].gadget; const l = loadGame(s)!; expect(active(l).gadget).toBe('mines'); expect(active(l).kit).toBe('none'); });
});

describe('0.11: роли в банде', () => {
  it('стрелок держит дистанцию, таран лезет вплотную', () => {
    const track = (role: Role) => { const { g, n, run } = arena({}, 'jackal', 45, { mood: 'fight', role }); let sum = 0, min = 1e9, k = 0; for (let i = 0; i < 24; i++) { g.player.state.hp = 200; n.v.state.hp = n.v.spec.hp; run(0.5, { handbrake: true }); const d = Math.hypot(n.v.pos.x - g.player.pos.x, n.v.pos.z - g.player.pos.z); if (i > 5) { sum += d; k++; } min = Math.min(min, d); } return { mean: sum / k, min }; };
    const far = track('far'), ram = track('ram'); console.log('дистанция', { far, ram }); expect(far.mean).toBeGreaterThan(33); expect(ram.min).toBeLessThan(9);
  });
  it('в банде из трёх машин роли не повторяются', () => { const { g } = arena({}, 'jackal', 80); g.npcs[0]!.v.free(); g.npcs = []; expect(g.director.ambush(3)).toBe(true); expect(new Set(g.npcs.map((n) => n.brain.role)).size).toBe(g.npcs.length); });
});

describe('ускоритель', () => {
  it('без него Q молчит, с ним машина резко прибавляет, и только раз в 30 секунд', () => {
    const go = (gadget: 'none' | 'boost', kind: OwnKind) => { const { g, run } = arena({ kind, gadget }, 'jackal', 900); run(1, { throttle: 1 }); const a = g.player.speed; g.drain(); run(1.2, { throttle: 1, device: true }); const gain = (g.player.speed - a) * 3.6, out = g.drain(); return { g, run, gain, out }; };
    for (const kind of ['light', 'medium', 'buggy'] as const) { const no = go('none', kind), yes = go('boost', kind); expect(yes.gain, kind).toBeGreaterThan(no.gain + 25); expect(yes.out.filter((e) => e.type === 'sound' && e.name === 'boost')).toHaveLength(1); yes.run(2, { throttle: 1, device: true }); expect(yes.g.player.boost).toBe(0); yes.run(20, { device: true }); expect(yes.g.player.boost).toBe(0); expect(yes.g.player.boostCool).toBeGreaterThan(4); }
  });
  it('на тормозе заряд не тратится', () => { const { g, run } = arena({ gadget: 'boost' }, 'jackal', 900); run(0.5, { handbrake: true, device: true }); expect(g.player.boostCool).toBe(0); });
  it('кто изучил прежний «Рывок», получает ускоритель на все машины', () => {
    const old = JSON.parse(JSON.stringify(newGame(1))); delete old.rush; old.skills.drive = 3; old.garage.push({ ...newVehicle('medium'), gadget: 'mines' }); const s = loadGame(old)!; expect(s.garage.map((v) => v.gadget)).toEqual(['boost', 'mines']); expect(s.owned).toContain('medium:gadget:boost');
    s.garage[0]!.gadget = 'none'; expect(loadGame(JSON.parse(JSON.stringify(s)))!.garage[0]!.gadget).toBe('none'); const fresh = JSON.parse(JSON.stringify(newGame(1))); delete fresh.rush; expect(loadGame(fresh)!.garage[0]!.gadget).toBe('none');
  });
});
