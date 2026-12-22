/** Путь на карте идёт по дорогам, а метки не путают сюжет с остальным. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Terrain } from '../src/sim/terrain';
import { Route, length } from '../src/sim/route';
import { dist2 } from '../src/sim/math';
import { TOWNS } from '../src/sim/data';

beforeAll(() => RAPIER.init());
describe('путь по дорогам', () => {
  for (const land of ['home', 'high'] as const) it(`${land}: между всеми городами и до каждого места путь не сходит с дороги надолго`, () => {
    const T = new Terrain(1921, land), R = new Route(), road = T.roads.flatMap((r) => r.pts), off = (p: { x: number; z: number }) => road.every((q) => dist2(p, q) > 12);
    for (const a of T.towns) for (const b of T.towns) if (a !== b) {
      const w = R.find(T, TOWNS[a], TOWNS[b]), straight = dist2(TOWNS[a], TOWNS[b]);
      expect(length(w)).toBeGreaterThanOrEqual(straight - 1); expect(length(w)).toBeLessThan(straight * 2.2);
      const wild = w.slice(1).reduce((n, p, i) => n + (dist2(w[i]!, p) > 14 && (off(p) || off(w[i]!)) ? dist2(w[i]!, p) : 0), 0); expect(wild, `${a} ${b}`).toBeLessThan(90);
      for (let i = 2; i < w.length - 1; i++) expect(dist2(w[i - 1]!, w[i]!)).toBeLessThan(14);
    }
  });
  it('рядом с целью путь прямой', () => { const T = new Terrain(), p = TOWNS.port; expect(new Route().find(T, p, { x: p.x + 40, z: p.z })).toHaveLength(2); });
});
describe('метки', () => {
  it('жёлтый только основной сюжет, контракт ведёт в город и к заказчику', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 7), c = s.offers.port.find((k) => k.item)!; s.contracts.push(c, { id: 900, type: 'hunt', from: 'port', to: 'port', title: 'Охота', text: '', pay: 1, xp: 1, need: 1, progress: 0 });
    const e = g.errands(); for (const m of e) expect(m.story).toBe(m.key.startsWith('q:') && g.quests.targets().find((t) => `q:${t.id}` === m.key)!.story);
    expect(e.find((m) => m.key === `c:${c.id}`)).toBeTruthy(); expect(e.some((m) => m.key === 'c:900')).toBe(false);
    s.contracts[1]!.progress = 1; expect(g.errands().some((m) => m.key === 'c:900')).toBe(true);
  });
  it('своя метка ведёт к точке и снимается по приезде', () => {
    const s = newGame(1921), g = new Game(RAPIER, s, 7), p = g.player.pos; s.track = `m:${Math.round(p.x + 200)}:${Math.round(p.z)}`; expect(g.goal()!.name).toBe('Ваша метка');
    const idle = { throttle: 0, steer: 0, handbrake: true, boost: false, fire: false, fire2: false, device: false, aim: { x: 0, y: 0, z: 0 } }; g.step(idle); expect(s.track).toBeTruthy();
    s.track = `m:${Math.round(p.x)}:${Math.round(p.z)}`; g.step(idle); expect(s.track).toBeNull();
  });
});
