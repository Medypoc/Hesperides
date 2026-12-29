/** Служебная страница пробы: снимки, сравнение и замер. В игру не входит. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './sim/game'; import { newGame } from './sim/state'; import { View } from './render/view'; import { Quality } from './render/quality'; import { Bot } from '../tests/bot'; import { gateOf } from './sim/lands'; import * as THREE from 'three';
(globalThis as any).process = { env: {} };
import { GROVES } from './sim/decor';
(async () => { const q = new URLSearchParams(location.search); GROVES.on = q.get('new') === '1'; await RAPIER.init(); const s = newGame(1921); s.high = true; const g = new Game(RAPIER, s, 11), view = new View(document.getElementById('view') as HTMLCanvasElement, g, new Quality('high', false, null, () => {})), R = view.renderer; const bot = new Bot(g); if (GROVES.on) view.air(true);
  const fit = (w: number, h: number) => { R.setPixelRatio(1); R.setSize(w, h, false); view.cam.aspect = w / h; };
  (window as any).P = { THREE, g, s, view, bot, R, fit, high: () => { g.cross({ id: 'north', name: '', to: 'high', ...gateOf('home', 'north') } as any); view.move(); bot.head('copper' as any); }, run: (sec: number) => { for (const e = s.stats.seconds + sec; s.stats.seconds < e;) bot.tick(); } }; document.title = 'READY'; })().catch((e) => { document.title = 'ERR'; console.error(e); });
