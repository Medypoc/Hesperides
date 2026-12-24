import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { idle } from '../src/sim/vehicle';
import { CFG, WEAPONS, type GunId } from '../src/sim/data';
beforeAll(async () => { await RAPIER.init(); });

/** Ровный пустой участок дороги, игрок стоит, враг ездит поперёк прицела. */
function range(gun: GunId, seed = 4) {
  const g = new Game(RAPIER, newGame(1921), seed); g.bandits = false; const r = g.terrain.roads[0]!.pts, i = Math.floor(r.length / 2), a = r[i]!, b = r[i + 8]!, yaw = Math.atan2(b.x - a.x, b.z - a.z);
  g.player.place(a.x, a.z, yaw, g.terrain); g.player.state.guns[0] = gun; const foe = (d: number, side = 0) => { const q = g.player.toWorld({ x: side, y: 0, z: d }), n = g.spawnNpc('jackal', 'bandits', q.x, q.z, yaw, 'parked', 1); g.npcs = g.npcs.includes(n) ? g.npcs : [...g.npcs, n]; return n; };
  g.eye = { yaw, half: 0.9, far: 780 }; return { g, yaw, foe };
}
describe('захват цели', () => {
  it('берёт врага впереди, отпускает второй раз и сам бросает мёртвого, сдавшегося и далёкого', () => {
    const { g, yaw, foe } = range('lewis'), n = foe(30); expect(g.sight.toggle(yaw)).toBe(true); expect(g.sight.lock!.v).toBe(n.v); expect(g.sight.toggle(yaw)).toBe(false);
    g.sight.toggle(yaw); n.v.surrendered = true; g.sight.step(DT); expect(g.sight.lock).toBeNull(); n.v.surrendered = false;
    g.sight.toggle(yaw); const p = g.player.toWorld({ x: 0, y: 0, z: 400 }); n.v.pos = p; g.sight.step(DT); expect(g.sight.lock).toBeNull(); g.world.free();
  });
  it('стик переводит захват на соседнего врага', () => {
    const { g, yaw, foe } = range('lewis'), a = foe(34, 0), b = foe(34, 9); g.sight.toggle(yaw); expect(g.sight.lock!.v).toBe(a.v); g.sight.next(1); expect(g.sight.lock!.v).toBe(b.v); g.sight.next(-1); expect(g.sight.lock!.v).toBe(a.v); g.world.free();
  });
  it('мирных в захват не берёт', () => { const { g, yaw } = range('lewis'); const q = g.player.toWorld({ x: 0, y: 0, z: 25 }); g.spawnNpc('farmer', 'prospectors', q.x, q.z, yaw, 'travel', 1); expect(g.sight.toggle(yaw)).toBe(false); g.world.free(); });
  it('по захваченному врагу попадает примерно три четверти выстрелов', () => {
    let shots = 0, hits = 0; const by: string[] = [];
    for (const gun of ['lewis', 'mg', 'hmg', 'cannon'] as const) for (const d of [25, 50]) {
      const { g, yaw, foe } = range(gun), n = foe(d, 0); let s = 0, h = 0; g.sight.toggle(yaw); const hp = n.v.state.hp;
      for (let i = 0; i < 26 / DT; i++) {
        // Враг ездит вправо и влево, как в бою: 10 м/с, разворот раз в три секунды.
        const way = Math.floor(i * DT / 3) % 2 ? 1 : -1, k = ((i * DT) % 3) - 1.5, q = g.player.toWorld({ x: way * k * 7, y: 0, z: d }); n.v.place(q.x, q.z, yaw + (way * Math.PI) / 2, g.terrain); n.v.sync(DT); n.v.vel = { x: Math.sin(yaw + Math.PI / 2) * 7 * way, y: 0, z: Math.cos(yaw + Math.PI / 2) * 7 * way };
        n.v.state.hp = hp; g.player.state.hp = g.player.spec.hp; g.player.state.ammo[WEAPONS[gun].ammo] = 99; g.player.state.parts.gun = 1; g.player.heat[0] = 0; n.v.state.guns = []; g.step({ ...idle(), aim: g.aim, fire: i > 1 / DT });
        for (const e of g.drain()) { if (e.type === 'shot' && e.own) s++; if (e.type === 'hit' && !e.own && n.v.state.hp < hp) h++; }
      }
      by.push(`${gun} ${d} м: ${h}/${s}`); shots += s; hits += h; g.world.free();
    }
    console.log('Захват:', by.join(', '), `всего ${((hits / shots) * 100).toFixed(0)} %`); expect(hits / shots).toBeGreaterThan(0.68); expect(hits / shots).toBeLessThan(0.82);
  }, 60000);
  it('без захвата упреждение есть только на геймпаде и неполное', () => {
    const { g, foe } = range('lewis'), n = foe(40); n.v.vel = { x: 10, y: 0, z: 0 }; const p = n.v.pos, soft = g.sight.ease({ ...p }), full = g.sight.lead({ v: n.v }, g.player.pos, WEAPONS.lewis.speed); expect(soft.x - p.x).toBeCloseTo((full.x - p.x) * CFG.lock.ease, 2); expect(g.sight.ease({ x: p.x + 20, y: p.y, z: p.z }).x).toBe(p.x + 20); g.world.free();
  });
});
