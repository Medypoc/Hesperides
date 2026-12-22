import { beforeAll, expect, it } from 'vitest';
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from '../src/sim/game';
import { give, newGame } from '../src/sim/state';
import { EVENT_IDS } from '../src/sim/events';
import { Bot } from './bot';
import { idle } from '../src/sim/vehicle';
beforeAll(async () => { await RAPIER.init(); });

it('каждое событие запускается и закрывается любым ответом', () => {
  for (const id of EVENT_IDS) for (let opt = 0; opt < 3; opt++) {
    const g = new Game(RAPIER, newGame(1921), 7 + opt); g.bandits = false; g.state.money = 50; for (let i = 0; i < 2; i++) give(g.state, 'part'); g.state.rep.company = 20;
    { const q = g.terrain.roads[0]!.pts[180]!; g.player.place(q.x, q.z, 0, g.terrain); }
    // Пост бывает только на мосту, поэтому для него встаём перед мостом.
    if (id === 'checkpoint') { const r = g.terrain.roads[0]!, m = g.terrain.bridges[0]!, k = r.pts.findIndex((q) => Math.hypot(q.x - m.x, q.z - m.z) < 1), a = r.pts[k - Math.round(150 / r.step)]!, b = r.pts[k - Math.round(150 / r.step) + 1]!; g.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z), g.terrain); }
    g.director.fire(id);
    // Караван ждёт за поворотом: подъезжаем к нему.
    const c = g.director.convoy; if (c) { const t = g.npcs.find((n) => n.v.id === c.truck)!; g.player.place(t.v.pos.x + 60, t.v.pos.z, 0, g.terrain); g.bandits = true; g.step({ ...idle(), aim: g.aim }); g.bandits = false; expect(g.mode).toBe('dialog'); }
    if (g.mode === 'drive') { const t = g.things.find((x) => x.event)!; expect(t).toBeTruthy(); t.use!(); }
    if (g.mode === 'loot') g.closeLoot();
    if (g.dialog) { const o = g.dialog.options; g.answer(Math.min(opt, o.length - 1)); }
    if (g.mode === 'loot') g.closeLoot();
    expect(g.mode).toBe('drive');
    const bot = new Bot(g); for (let i = 0; i < 600; i++) bot.tick();
  }
}, 60000);
