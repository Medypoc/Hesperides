/** Деньги сверх обычного: новости и цены, особые сделки и заём у Братства. */
import { CFG, GOODS, GUNS, NAMED, NEWS, TOWNS, WEAPONS, keys, type GoodId, type TownId } from './data';
import { rollArm, rollGizmo, trimWorth, type Trim } from './gear';
import type { Rng } from './rng';
import { changeRep, count, deed, has, keep, take, type GameState } from './state';
import { ITEMS, type ItemId } from './trunk';
import { askPrice, midPrice } from './economy';

export interface NewsState { id: number; from: number; until: number; /** Слышали заранее. */ heard?: boolean }
export interface Order { good: GoodId; n: number; pay: number; until: number }
export interface Rarity { id: ItemId; trim: Trim; price: number }
export interface Loan { left: number; until: number; /** День, когда приезжали сборщики. */ sent: number }

// ---------- новости ----------
/** Новости, которые сейчас двигают цены. */
export const running = (s: GameState) => s.news.filter((n) => n.from <= s.day && s.day < n.until);
/** Об этом пока только говорят. */
export const coming = (s: GameState) => s.news.filter((n) => n.from > s.day);
/** Следующий ещё не слышанный слух о ценах. */
export function hearNews(s: GameState): string | null { const n = coming(s).find((k) => !k.heard); if (!n) return null; n.heard = true; return NEWS[n.id]!.rumor; }

/** Раз в день: старые новости уходят, новая может зародиться, рынок обновляет заказы и редкости. */
export function turnPage(s: GameState, rng: Rng) {
  s.news = s.news.filter((n) => s.day < n.until);
  if (s.news.length < 3 && rng.chance(CFG.news.chance)) {
    const busy = new Set(s.news.map((n) => NEWS[n.id]!.town)), pool = NEWS.map((_, i) => i).filter((i) => !s.news.some((n) => n.id === i) && !busy.has(NEWS[i]!.town)); if (pool.length) { const id = rng.pick(pool), from = s.day + rng.int(CFG.news.lead[0]!, CFG.news.lead[1]!); s.news.push({ id, from, until: from + NEWS[id]!.days }); }
  }
  for (const t of keys(TOWNS)) {
    const o = s.orders[t]; if (o && o.until < s.day) delete s.orders[t];
    if (!s.orders[t] && has(s, 'orders') && rng.chance(0.75)) { const good = rng.pick(keys(GOODS)), n = rng.int(3, 5); s.orders[t] = { good, n, pay: Math.round(midPrice(s, t, good) * n * CFG.order.pay), until: s.day + CFG.order.days }; }
    s.rare[t] = has(s, 'rare') ? oddity(s, rng) : undefined;
  }
  s.arms = {};
}
function oddity(s: GameState, rng: Rng): Rarity {
  const left = keys(NAMED).filter((k) => NAMED[k].from === 'loot' && !s.found.includes(k)), name = left.length && rng.chance(0.2) ? rng.pick(left) : null;
  const gun = GUNS.filter((g) => WEAPONS[g].lvl <= s.level + 2), it = name ? { id: NAMED[name].item, trim: { named: name } } : rng.chance(0.25) ? { id: 'gizmo' as ItemId, trim: rollGizmo(rng) } : rollArm(rng.pick(gun), rng, [0, 0, 1, 0], s.found), id = it.id, trim: Trim = it.trim!;
  return { id, trim, price: Math.round((ITEMS[id].kind === 'gear' ? 75 : askPrice(s, 'port', id) * trimWorth(trim)) * (name ? 1.25 : 1)) };
}
export function fillOrder(s: GameState, t: TownId): boolean {
  const o = s.orders[t]; if (!o || count(s, o.good) < o.n) return false;
  take(s, o.good, o.n); s.money += o.pay; s.stats.earned += o.pay; delete s.orders[t]; deed(s, 'trade'); return true;
}
export function buyRare(s: GameState, t: TownId): boolean {
  const r = s.rare[t]; if (!r || s.money < r.price || !keep(s, r.id, r.trim)) return false;
  s.money -= r.price; if (r.trim.named) s.found.push(r.trim.named); s.rare[t] = undefined; return true;
}

// ---------- заём у Братства ----------
export const loanTerms = (n: number) => ({ back: Math.round(n * CFG.loan.over), days: CFG.loan.days });
export function takeLoan(s: GameState, n: number): boolean { if (s.loan || s.level < CFG.loan.level) return false; s.loan = { left: loanTerms(n).back, until: s.day + CFG.loan.days, sent: 0 }; s.money += n; return true; }
export function payLoan(s: GameState, n: number): boolean { const l = s.loan; if (!l) return false; n = Math.min(n, l.left); if (s.money < n || n <= 0) return false; s.money -= n; l.left -= n; if (l.left <= 0) { s.loan = null; changeRep(s, 'bandits', 6); } return true; }
export const loanLate = (s: GameState) => !!s.loan && s.day > s.loan.until;

/** Просроченный заём растёт каждый день. */
export function creditDay(s: GameState) { if (s.loan && s.day > s.loan.until) s.loan.left = Math.round(s.loan.left * (1 + CFG.loan.grow)); }
