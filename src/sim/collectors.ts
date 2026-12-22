/** Сборщики Братства и взятки на дороге. */
import type { Game, Npc } from './game';
import { CFG, TOWNS, keys } from './data';
import { has } from './state';
import { loanLate, payLoan } from './ledger';
import { dist2 } from './math';

export class Collectors {
  constructor(private g: Game) {}
  private crew() { return this.g.npcs.filter((n) => n.brain.tag === 'collector'); }
  step() {
    const g = this.g, l = g.state.loan, p = g.player; if (g.tick % 30) return; const crew = this.crew();
    if (crew.length) { const n = crew.find((k) => !k.brain.met && dist2(k.v.pos, p.pos) < 34); if (n && l) this.talk(crew); else if (!l) for (const k of crew) k.brain.mood = 'flee'; return; }
    if (!l || !loanLate(g.state) || l.sent === g.state.day || Math.abs(p.speed) < 4 || g.director.busy() || g.quests.racing() || keys(TOWNS).some((t) => dist2(TOWNS[t], p.pos) < 200)) return;
    const a = g.hide(p.pos.x, p.pos.z, 80, 200); if (!a) return; l.sent = g.state.day;
    for (let i = 0; i < 2; i++) { const s = i ? g.clearSpot(a.x + 7, a.z + 5, a.yaw, 1) : a, n = g.spawnNpc(i ? 'jackal' : 'bull', 'bandits', s.x, s.z, s.yaw, 'fight', i ? 1 : -1, { tough: 1.25, tier: Math.max(1, Math.min(2, g.danger(p.pos.x, p.pos.z))), role: i ? 'flank' : 'ram' }); Object.assign(n.brain, { tag: 'collector', name: i ? 'Младший сборщик' : 'Сборщик Братства', provoked: true, decided: true }); }
    g.note('За вами едут сборщики Братства', 'bad'); g.emit({ type: 'sound', name: 'alarm' });
  }
  private talk(crew: Npc[]) {
    const g = this.g, s = g.state, l = s.loan!, part = Math.ceil(l.left / 2); for (const n of crew) n.brain.met = true;
    g.ask({ title: 'Сборщики Братства', speaker: 'Человек с тетрадкой', face: 'bandit', text: `«Мориц передаёт привет и цифру: ${l.left}. Привет бесплатный». Он листает тетрадку. Ваша страница заложена гильзой.`, options: [
      { label: 'Отдать всё', hint: `−${l.left} $`, disabled: s.money < l.left, run: () => { payLoan(s, l.left); this.off(); g.note('Страницу вырвали и отдали вам на память.', 'good'); } },
      { label: 'Отдать половину и попросить отсрочку', hint: `−${part} $, ещё три дня`, disabled: s.money < part, run: () => { payLoan(s, part); if (s.loan) s.loan.until = s.day + 3; this.off(); g.note('«Три дня. Я записал карандашом, но нажимал сильно».'); } },
      { label: 'Послать их', hint: 'Будет бой, долг останется', run: () => { for (const n of this.crew()) n.brain.age = 0; g.note('Тетрадку убрали, достали остальное.', 'bad'); } },
    ] });
  }
  private off() { for (const n of this.crew()) { n.brain.mood = 'flee'; n.brain.provoked = false; } }

  /** Откупиться посреди боя: берут по машине, ближние первыми. */
  bribe() {
    const g = this.g, s = g.state; if (g.mode !== 'drive' || !has(s, 'bribe')) return;
    const list = g.hostiles().filter((n) => n.v.faction === 'bandits' && !n.v.rail && !n.v.segs && !n.brain.quest && !n.brain.rival && n.brain.fort === undefined && !['collector', 'wasp'].includes(n.brain.tag ?? '') && dist2(n.v.pos, g.player.pos) < CFG.bribe.reach);
    if (!list.length) return g.note(g.hostiles().length ? 'Эти денег не берут' : 'Подкупать некого'); const sum = list.reduce((n, k) => n + CFG.bribe.base + CFG.bribe.tier * (k.brain.tier ?? 0), 0); if (s.money < sum) return g.note(`Просят ${sum} $, у вас меньше`, 'bad');
    s.money -= sum; for (const n of list) { n.brain.mood = 'flee'; n.brain.provoked = false; n.brain.decided = true; } g.note(`${sum} $ через окно. Бандиты вспомнили о срочных делах.`, 'good'); g.emit({ type: 'sound', name: 'loot' }); g.deed('bribe');
  }
}
