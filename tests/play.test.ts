import { beforeAll, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { newGame } from '../src/sim/state';
import { EVENT_IDS } from '../src/sim/events';
import { Bot } from './bot';
beforeAll(async () => { await RAPIER.init(); });

it('каждое событие запускается и закрывается любым ответом', () => {
  for (const id of EVENT_IDS) for (let opt = 0; opt < 3; opt++) {
    const g = new Game(RAPIER, newGame(1921), 7 + opt); g.bandits = false; g.state.money = 50; g.state.scrap = 3; g.state.rep.company = 20;
    g.player.place(95, 300, 0, g.terrain);
    g.director.fire(id);
    if (g.mode === 'drive') { const t = g.things.find((x) => x.event)!; expect(t).toBeTruthy(); t.use!(); }
    if (g.dialog) { const o = g.dialog.options; g.answer(Math.min(opt, o.length - 1)); }
    expect(g.mode).toBe('drive');
    const bot = new Bot(g); for (let i = 0; i < 600; i++) bot.tick();
  }
}, 60000);
