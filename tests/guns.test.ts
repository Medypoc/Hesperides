import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { newGame, newVehicle } from '../src/sim/state';
import { CFG, QUESTS, keys, type QuestId } from '../src/sim/data';
import { dist2, wrap } from '../src/sim/math';
import { idle, type Controls } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });

/** Ровное место на дороге, никого вокруг. */
function range(kind: 'medium' | 'inspector' = 'medium') {
  const s = newGame(1921); s.garage = [{ ...newVehicle(kind), guns: ['hmg', 'hmg'] }];
  const g = new Game(RAPIER, s, 3); g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; const r = g.terrain.roads[0]!.pts, a = r[Math.floor(r.length / 2)]!, b = r[Math.floor(r.length / 2) + 8]!;
  g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); const run = (sec: number, c: Partial<Controls>) => { for (let t = 0; t < sec; t += DT) g.step({ ...idle(), handbrake: true, aim: g.aim, ...c }); }; run(1, {}); return { g, run };
}

describe('орудия', () => {
  it('оба орудия смотрят в одну точку, где бы она ни была', () => {
    const { g, run } = range(), p = g.player;
    for (const [x, z] of [[14, 0], [-10, 9], [0, 40], [6, -20]] as const) {
      const aim = p.toWorld({ x, y: 0, z }); run(4, { aim });
      for (const i of [0, 1]) { const m = p.toWorld(p.gunMount(i)), e = p.muzzle(i), want = Math.atan2(aim.x - m.x, aim.z - m.z), is = Math.atan2(e.x - m.x, e.z - m.z); expect(Math.abs(wrap(want - is)), `орудие ${i}, точка ${x}:${z}`).toBeLessThan(0.02); }
    }
    // Точка сбоку: стволы сходятся, а не идут рядом.
    run(3, { aim: p.toWorld({ x: 14, y: 0, z: 0 }) }); expect(Math.abs(wrap(p.swing[0]! - p.swing[1]!))).toBeGreaterThan(0.08);
  });
  it('орудия стреляют по очереди: бьёт то, чью кнопку нажали последней, и переход занимает время', () => {
    const { g, run } = range(), p = g.player; run(1, { fire: true }); const one = p.spent[0]!; expect(one).toBeGreaterThan(2); expect(p.spent[1]).toBe(0);
    run(0.3, { fire: true, fire2: true }); expect(p.spent).toEqual([one, 0]); run(1, { fire: true, fire2: true }); expect(p.spent[0]).toBe(one); expect(p.spent[1]).toBeGreaterThan(2);
    const two = p.spent[1]!; run(1, { fire: true }); expect(p.spent[0]).toBeGreaterThan(one); expect(p.spent[1]).toBe(two);
  });
  it('мина взрывается от попадания и бьёт врага рядом', () => {
    const { g, run } = range(), p = g.player, at = p.toWorld({ x: 0, y: 0, z: 24 }); at.y = g.terrain.height(at.x, at.z); const q = p.toWorld({ x: 3.5, y: 0, z: 27 }), n = g.spawnNpc('hauler', 'bandits', q.x, q.z, p.yaw, 'parked', 1); run(1, {});
    g.layMine(n.v, at); const hp = n.v.state.hp; run(0.5, { aim: at }); expect(g.mines).toHaveLength(1); for (let i = 0; i < 240 && g.mines.length; i++) run(DT / 2, { aim: { ...at, y: at.y + 0.15 }, fire: true });
    expect(g.mines).toHaveLength(0); run(0.1, {}); expect(n.v.dead || n.v.state.hp < hp - 5).toBe(true);
  });
  it('взрыв рядом подрывает соседнюю мину', () => {
    const { g, run } = range(), a = g.player.toWorld({ x: 0, y: 0, z: 40 }); a.y = g.terrain.height(a.x, a.z); g.layMine(g.player, a); g.layMine(g.player, { ...a, x: a.x + 2.5 }); run(1.2, {}); expect(g.mines).toHaveLength(2);
    g.mines[0]!.lit = g.player; run(0.1, {}); expect(g.mines).toHaveLength(0);
  });
});

describe('погоня', () => {
  it('машина, которую физика выключила, снова едет', () => {
    const { g, run } = range(), q = g.player.toWorld({ x: 0, y: 0, z: 20 }), n = g.spawnNpc('farmer', 'company', q.x, q.z, g.player.yaw, 'parked', 1); n.brain.tag = 'chase'; run(0.5, {}); n.v.body.setEnabled(false); run(0.1, {}); expect(n.v.body.isEnabled()).toBe(true);
    const at = { ...n.v.pos }; n.brain.mood = 'travel'; run(3, {}); expect(dist2(n.v.pos, at)).toBeGreaterThan(4);
  });
  const chases = keys(QUESTS).flatMap((id) => QUESTS[id].stages.flatMap((st, i) => (st.type === 'chase' ? [[id, i] as [QuestId, number]] : [])));
  it.each(chases)('%s: беглец трогается издалека и сразу едет прочь', (id, i) => {
    const st = QUESTS[id].stages[i]!, s = newGame(1921), g = new Game(RAPIER, s, 5); s.level = 5; g.bandits = false; g.traffic.step = () => {}; g.director.step = () => {}; g.rivals.step = () => {}; g.camps.step = () => {}; if (st.x! > 5000) { s.high = true; g.cross(g.wayOut({ x: st.x!, z: st.z! })); }
    const road = g.terrain.nearestRoad(st.x!, st.z!, true)!, P = road.road.pts; s.quests[id] = { stage: i, n: 0 };
    for (const way of [1, -1]) {
      g.npcs = []; let k = road.i; while (P[k + way] && dist2(P[k]!, { x: st.x!, z: st.z! }) < CFG.runner.far + 60) k += way; if (dist2(P[k]!, { x: st.x!, z: st.z! }) < CFG.runner.far + 5) continue; const from = P[k]!, next = P[k - way]!;
      g.player.place(from.x, from.z, Math.atan2(next.x - from.x, next.z - from.z), g.terrain); for (let t = 0; t < 70; t++) g.step({ ...idle(), handbrake: true, aim: g.aim });
      let j = k; while (dist2(P[j]!, { x: st.x!, z: st.z! }) > CFG.runner.far - 8) j -= way; const o = P[j]!, on = P[j - way]!; g.player.place(o.x, o.z, Math.atan2(on.x - o.x, on.z - o.z), g.terrain); for (let t = 0; t < 3; t++) g.step({ ...idle(), handbrake: true, aim: g.aim });
      const n = g.npcs.find((q) => q.brain.quest === id)!; expect(n, id).toBeTruthy(); expect(n.brain.mood).toBe('travel'); const was = dist2(n.v.pos, o), at = { ...n.v.pos };
      for (let t = 0; t < 4 / DT; t++) g.step({ ...idle(), handbrake: true, aim: g.aim }); expect(dist2(n.v.pos, at), `${id}: стоит`).toBeGreaterThan(8); expect(dist2(n.v.pos, o), `${id}: едет навстречу`).toBeGreaterThan(was + 3); n.v.free();
    }
  });
});
