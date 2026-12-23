import RAPIER from '@dimforge/rapier3d-compat';
import { expect } from 'vitest';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { Bot } from './bot';
/** Полчаса игры ботом. Каждое зерно лежит в своём файле, чтобы vitest считал их параллельно. */
export async function session(seed: number) {
  await RAPIER.init();
  const start = newGame(1921); start.high = !!process.env.HIGH; // HIGH=1: тоннели открыты с начала, бот ездит и на нагорье.
  const g = new Game(RAPIER, start, seed), bot = new Bot(g), t0 = performance.now();
  while (g.state.stats.seconds < +(process.env.SEC ?? 1800)) {
    bot.tick();
    if (!Number.isFinite(g.player.pos.x + g.player.pos.y)) throw new Error('физика развалилась');
  }
  const s = g.state;
  console.log(JSON.stringify({ seed, рейсы: s.stats.trips, бои: s.stats.kills, поражения: s.stats.defeats, минДоГрузовика: +(s.stats.secondsToMule / 60).toFixed(1), деньги: s.money, ур: s.level, средБойСек: Math.round(bot.fights.reduce((a, b) => a + b, 0) / (bot.fights.length || 1)), урон: Object.values(bot.by).map(Math.round), нанёс: Math.round(bot.hits.dealt), мс: Math.round(performance.now() - t0) }));
  if (process.env.LOG) console.log(bot.log.join('\n'));
  expect(s.stats.trips).toBeGreaterThan(5);
}
