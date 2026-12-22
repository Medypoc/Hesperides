/** Последствия: что поступки изменили в городах, у людей и на дорогах. Содержание лежит в src/data/echoes.json. */
import { CFG, ECHOES, FACTIONS, NAMED, keys, type Echo, type FactionId, type GoodId, type NamedId, type TownId } from './data';
import { changeRep, holds, keep, mark, type GameState } from './state';

/** Всё, что сейчас действует. Поздние записи важнее ранних. */
export const echoes = (s: GameState): Echo[] => ECHOES.filter((e) => holds(s, e.if));
type Flat = 'pay' | 'late' | 'lure' | 'smuggle' | 'repair' | 'due' | 'toll';
export const echo = (s: GameState, key: Flat) => echoes(s).reduce((n, e) => n + (e.fx?.[key] ?? 0), 0);
export const goodShift = (s: GameState, t: TownId, g: GoodId) => echoes(s).reduce((n, e) => n + (e.fx?.goods?.[t]?.[g] ?? 0), 0);
export const fuelShift = (s: GameState, t: TownId) => echoes(s).reduce((n, e) => n + (e.fx?.fuel?.[t] ?? 0), 0);
/** Во сколько раз чаще встречаются эти машины. */
export const crowd = (s: GameState, who: string) => echoes(s).reduce((n, e) => n * (e.fx?.mix?.[who] ?? 1), 1);

const HOME: Record<TownId, FactionId> = { port: 'company', wells: 'company', crown: 'british' };
/** Кто правит городом: меняется только в важных сценах. */
export const owner = (s: GameState, t: TownId): FactionId => echoes(s).findLast((e) => e.town === t && e.owner)?.owner ?? HOME[t];
/** Чья контора даёт работу. В форте контора всегда при Компании. */
export const office = (s: GameState, t: TownId): FactionId => (t === 'crown' ? 'company' : owner(s, t));
export const clerk = (s: GameState, t: TownId) => echoes(s).findLast((e) => e.town === t && e.clerk)?.clerk;
export const about = (s: GameState, t: TownId) => echoes(s).findLast((e) => e.town === t && e.about)?.about;

/** Долг погашен: Компания это запомнит и придумает новый способ вас удержать. */
export function clean(s: GameState): boolean { if (s.debt > 0 || s.marks.some((m) => m === 'debt:paid' || m.startsWith('end:'))) return false; mark(s, 'debt:paid'); s.dueDays = 0; s.overdue = false; return true; }
/** Помощь одним портит отношения с их врагами. spare: о ком уже сказано отдельно. */
export function favor(s: GameState, who: FactionId, n: number, spare: string[] = []) {
  changeRep(s, who, n); if (n < 3) return;
  for (const f of FACTIONS[who].foes) if (!spare.includes(f) && s.rep[f] > CFG.feud.floor) changeRep(s, f, -Math.min(s.rep[f] - CFG.feud.floor, Math.max(1, Math.round(n * CFG.feud.share))));
}

// ---------- техника фракций ----------
/** Что друзья продают в этом городе с репутацией «Свой». */
export const techOf = (s: GameState, t: TownId): NamedId[] => keys(NAMED).filter((k) => { const f = NAMED[k].from; if (!f.startsWith('tech:')) return false; const who = f.slice(5) as FactionId; return FACTIONS[who].shop === t && s.rep[who] >= CFG.feud.tech && !s.found.includes(k); });
export function buyTech(s: GameState, t: TownId, id: NamedId): boolean {
  const N = NAMED[id], p = N.price ?? 0; if (!techOf(s, t).includes(id) || s.money < p || !keep(s, N.item, { named: id })) return false;
  s.money -= p; s.found.push(id); return true;
}
