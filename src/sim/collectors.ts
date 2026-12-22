/** Сборы на дороге: откуп от бандитов посреди боя. */
import type { Game } from './game';
import { CFG } from './data';
import { has } from './state';
import { dist2 } from './math';

export class Collectors {
  constructor(private g: Game) {}
  /** Откупиться посреди боя: берут по машине, ближние первыми. */
  bribe() {
    const g = this.g, s = g.state; if (g.mode !== 'drive' || !has(s, 'bribe')) return;
    const list = g.hostiles().filter((n) => n.v.faction === 'bandits' && !n.v.rail && !n.v.segs && !n.brain.quest && !n.brain.rival && n.brain.fort === undefined && n.brain.tag !== 'wasp' && dist2(n.v.pos, g.player.pos) < CFG.bribe.reach);
    if (!list.length) return g.note(g.hostiles().length ? 'Эти денег не берут' : 'Подкупать некого'); const sum = list.reduce((n, k) => n + CFG.bribe.base + CFG.bribe.tier * (k.brain.tier ?? 0), 0); if (s.money < sum) return g.note(`Просят ${sum} $, у вас меньше`, 'bad');
    s.money -= sum; for (const n of list) { n.brain.mood = 'flee'; n.brain.provoked = false; n.brain.decided = true; } g.note(`${sum} $ через окно. Бандиты вспомнили о срочных делах.`, 'good'); g.emit({ type: 'sound', name: 'loot' }); g.deed('bribe');
  }
}
