/** Деньги сверх обычного: новости и цены, особые сделки, кредит Компании и заём у Братства. */
import { CFG, GOODS, NAMED, NEWS, TOWNS, keys, type GoodId, type TownId } from './data';
import { rollTrim, trimWorth, type Trim } from './gear';
import type { Rng } from './rng';
import { changeRep, count, deed, has, keep, take, type GameState } from './state';
import { ITEMS, type ItemId } from './trunk';
import { addVehicle, askPrice, midPrice, switchVehicle, vehiclePrice } from './economy';

export interface NewsState { id: number; from: number; until: number; /** Слышали заранее. */ heard?: boolean }
export interface Order { good: GoodId; n: number; pay: number; until: number }
export interface Rarity { id: ItemId; trim: Trim; price: number }
export interface Lease { left: number; due: number; missed: number }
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
}
function oddity(s: GameState, rng: Rng): Rarity {
  const left = keys(NAMED).filter((k) => NAMED[k].from === 'loot' && !s.found.includes(k)), name = left.length && rng.chance(0.2) ? rng.pick(left) : null;
  const id = name ? NAMED[name].item : rng.pick(['gizmo', 'gizmo', 'mg', 'hmg', 'shotgun', 'cannon', 'harpoon', 'rocket'] as ItemId[]), trim: Trim = name ? { named: name } : rollTrim(id, rng);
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

// ---------- грузовик в кредит ----------
export const leaseSum = (s: GameState) => Math.round(vehiclePrice(s, 'medium') * CFG.credit.over);
/** Почему Компания не даст грузовик, или null. */
export function leaseRefuse(s: GameState): string | null {
  if (s.garage.some((v) => v.kind === 'medium')) return 'Грузовик у вас уже есть';
  if (s.stats.trips < CFG.credit.trips) return `Сначала выполните контракты: ${s.stats.trips} из ${CFG.credit.trips}`;
  if (s.overdue) return 'Сначала закройте просрочку'; return s.lapsed ? 'Второй раз в кредит не дадут' : null;
}
export function takeLease(s: GameState): boolean {
  if (leaseRefuse(s)) return false; s.lease = { left: leaseSum(s), due: 0, missed: 0 }; addVehicle(s, 'medium'); return true;
}
/** Платёж за грузовик при въезде. После третьего пропуска его забирают. */
export function collectLease(s: GameState): { result: 'none' | 'paid' | 'late' | 'taken' | 'closed'; sum: number } {
  const l = s.lease; if (!l || !l.due) return { result: 'none', sum: 0 }; const sum = Math.min(l.left, l.due * CFG.credit.daily); l.due = 0;
  if (s.money >= sum) { s.money -= sum; l.left -= sum; if (l.left <= 0) { s.lease = null; return { result: 'closed', sum }; } return { result: 'paid', sum }; }
  l.missed++; l.left += CFG.lateFee * 2; changeRep(s, 'company', -5); if (l.missed < CFG.credit.misses) return { result: 'late', sum };
  // Забирают вместе с тем, что привинчено. Груз и личные вещи отдают.
  const i = s.garage.findIndex((v) => v.kind === 'medium'); s.lease = null; s.lapsed = true; if (i < 0) return { result: 'late', sum };
  if (s.active === i) { const j = s.garage.findIndex((_, k) => k !== i); s.contracts = s.contracts.filter((c) => c.cls !== 'heavy'); if (!switchVehicle(s, j)) { for (const it of s.trunk.filter((x) => x.contract === undefined && x.quest === undefined)) keep(s, it.id, it.trim); s.trunk = []; s.contracts = s.contracts.filter((c) => !c.item); s.active = j; } }
  const now = s.garage[s.active]!; s.garage.splice(i, 1); s.active = s.garage.indexOf(now); return { result: 'taken', sum };
}
export function payLease(s: GameState, sum: number): boolean { const l = s.lease; if (!l) return false; sum = Math.min(sum, l.left); if (s.money < sum) return false; s.money -= sum; l.left -= sum; l.due = Math.max(0, l.due - Math.floor(sum / CFG.credit.daily)); if (l.left <= 0) s.lease = null; return true; }

// ---------- заём у Братства ----------
export const loanTerms = (n: number) => ({ back: Math.round(n * CFG.loan.over), days: CFG.loan.days });
export function takeLoan(s: GameState, n: number): boolean { if (s.loan || s.level < CFG.loan.level) return false; s.loan = { left: loanTerms(n).back, until: s.day + CFG.loan.days, sent: 0 }; s.money += n; return true; }
export function payLoan(s: GameState, n: number): boolean { const l = s.loan; if (!l) return false; n = Math.min(n, l.left); if (s.money < n || n <= 0) return false; s.money -= n; l.left -= n; if (l.left <= 0) { s.loan = null; changeRep(s, 'bandits', 6); } return true; }
export const loanLate = (s: GameState) => !!s.loan && s.day > s.loan.until;

/** Смена дня для кредиторов. */
export function creditDay(s: GameState) { if (s.lease) s.lease.due++; if (s.loan && s.day > s.loan.until) s.loan.left = Math.round(s.loan.left * (1 + CFG.loan.grow)); }
