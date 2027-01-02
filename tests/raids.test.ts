/** Засады. Отдельный файл: физике не хватает памяти, если держать много игр сразу. */
import { beforeAll, describe, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { DT, Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Bot } from './bot';
beforeAll(async () => { await RAPIER.init(); });

describe('засады', () => {
  it('бандиты появляются только вне поля зрения и чаще всего из логова', () => {
    let raids = 0, seen = 0, home = 0;
    for (const seed of [2, 8]) {
      const g = new Game(RAPIER, newGame(1921), seed), bot = new Bot(g); g.traffic.step = () => {}; const spawn = g.spawnNpc.bind(g);
      g.spawnNpc = ((...a: Parameters<Game['spawnNpc']>) => { if (a[1] === 'bandits') { raids++; if (g.sees({ x: a[2], z: a[3] })) seen++; if (g.terrain.bases.some((b) => Math.hypot(b.x - a[2], b.z - a[3]) < 40)) home++; } return spawn(...a); }) as Game['spawnNpc'];
      for (let i = 0; i < 700 / DT; i++) bot.tick();
    }
    console.log({ raids, seen, home }); expect(raids).toBeGreaterThan(5); expect(seen).toBeLessThanOrEqual(raids * 0.1); expect(home).toBeGreaterThan(raids * 0.4);
  }, 90000);
});

