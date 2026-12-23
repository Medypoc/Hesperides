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

describe('1.13: журнал и пустой хутор', () => {
  it('без насоса на хуторе говорить не с кем, а контракт без груза ведёт к потерянному', () => {
    const g = new Game(RAPIER, newGame(1921), 3), s = g.state; expect(g.quests.empty('hamlet')).toBe(false); g.quests.visit('hamlet'); expect(g.dialog!.speaker).toContain('Ханна'); g.answer(g.dialog!.options.length - 1);
    s.marks.push('well:taken'); g.quests.visit('hamlet'); expect(g.dialog!.look).toBeUndefined(); expect(g.dialog!.speaker).toBe('Здесь никого нет'); expect(g.dialog!.options).toHaveLength(1); g.answer(0);
    const c = s.offers.port.find((k) => k.item)!; s.contracts.push({ ...c, lost: true }); expect(g.errands().some((e) => e.key === `c:${c.id}`)).toBe(false); s.pile = { x: 10, z: 20 } as NonNullable<typeof s.pile>; s.track = `c:${c.id}`; expect(g.goal()).toMatchObject({ x: 10, z: 20 });
  });
});
