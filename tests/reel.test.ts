import { beforeAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { gateOf } from '../src/sim/lands';
import { newGame } from '../src/sim/state';
import { dist2 } from '../src/sim/math';
import { Reel, SHOTS, clear, type Bulk } from '../src/render/reel';

beforeAll(async () => { await RAPIER.init(); });
/** Грубые размеры предметов: в игре их берут у самих моделей. */
const bulky = (g: Game): Bulk[] => g.terrain.props.filter((p) => p.kind !== 'person' && p.kind !== 'flowers').flatMap((p) => (p.kind === 'fence' ? [-2, 0, 2].map((k) => ({ x: p.x + Math.cos(p.rot) * k, z: p.z - Math.sin(p.rot) * k, r: 1.1, top: 1.4 })) : [{ x: p.x, z: p.z, r: 3 * p.s, top: 7 * p.s }]));
const rnd = () => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };

describe('заставка в меню', () => {
  it('камера не заходит в предметы и землю и всегда видит машину', () => {
    const s = newGame(1921); s.high = true; const g = new Game(RAPIER, s, 11);
    for (const land of ['home', 'high']) {
      if (land === 'high') g.cross({ id: 'north', name: '', to: 'high', ...gateOf('home', 'north') } as never);
      const bulk = bulky(g), h = (x: number, z: number) => g.terrain.height(x, z), reel = new Reel(g, bulk, h, rnd()), used = new Set<string>();
      // Вид вдоль борта требует много места и выпадает редко, поэтому дорог до 80.
      for (let leg = 0; leg < 12 || (leg < 80 && used.size < Object.keys(SHOTS).length); leg++) {
        expect(reel.empty).toBe(false);
        for (const f of reel.survey()) { used.add(f.name); expect(f.eye.y - h(f.eye.x, f.eye.z)).toBeGreaterThan(0.6); expect(bulk.some((b) => dist2(b, f.eye) < b.r && f.eye.y < h(b.x, b.z) + b.top)).toBe(false); expect(clear(f.eye, { ...f.car, y: f.car.y + 0.3 }, bulk.filter((b) => dist2(b, f.car) < 40), h)).toBe(true); }
        reel.skip();
      }
      expect(used.size).toBe(Object.keys(SHOTS).length);
    }
  }, 60000);
  it('не трогает настоящую игру', () => {
    const g = new Game(RAPIER, newGame(1921), 11), was = JSON.stringify([g.state, g.player.pos]), reel = new Reel(g, [], (x, z) => g.terrain.height(x, z), rnd());
    const cam = new PerspectiveCamera(); for (let i = 0; i < 200; i++) reel.step(0.2, cam);
    expect(JSON.stringify([g.state, g.player.pos])).toBe(was); expect(reel.g.player.state).toBe(g.player.state);
  });
});
