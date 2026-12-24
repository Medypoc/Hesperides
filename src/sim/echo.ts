/** Последствия: что поступки изменили в городах, у людей и на дорогах. Содержание лежит в src/data/echoes.json. */
import { CFG, ECHOES, FACTIONS, NAMED, keys, type Echo, type FactionId, type GoodId, type NamedId, type TownId } from './data';
import { changeRep, holds, keep, type GameState } from './state';

/** Всё, что сейчас действует. Поздние записи важнее ранних. */
export const echoes = (s: GameState): Echo[] => ECHOES.filter((e) => holds(s, e.if));
type Flat = 'pay' | 'lure' | 'smuggle' | 'repair' | 'toll';
export const echo = (s: GameState, key: Flat) => echoes(s).reduce((n, e) => n + (e.fx?.[key] ?? 0), 0);
export const goodShift = (s: GameState, t: TownId, g: GoodId) => echoes(s).reduce((n, e) => n + (e.fx?.goods?.[t]?.[g] ?? 0), 0);
export const fuelShift = (s: GameState, t: TownId) => echoes(s).reduce((n, e) => n + (e.fx?.fuel?.[t] ?? 0), 0);
/** Во сколько раз чаще встречаются эти машины. */
export const crowd = (s: GameState, who: string) => echoes(s).reduce((n, e) => n * (e.fx?.mix?.[who] ?? 1), 1);

const HOME: Record<TownId, FactionId> = { port: 'company', wells: 'prospectors', crown: 'british', copper: 'company', evergreen: 'company' };
/** Кто правит городом: меняется только в важных сценах. */
export const owner = (s: GameState, t: TownId): FactionId => echoes(s).findLast((e) => e.town === t && e.owner)?.owner ?? HOME[t];
/** Чья база, если вы стоите на посту фракции, и её скидка. */
export const holder = (s: GameState): FactionId | null => (s.post === null ? null : s.holds[s.post] ?? null);
export const bonus = (s: GameState, what: string): number => { const f = holder(s); return f ? (CFG.hold.perk[f] as Record<string, number>)[what] ?? 1 : 1; };
/** Чья контора даёт работу. В форте контора всегда при Компании. */
export const office = (s: GameState, t: TownId): FactionId => (t === 'crown' ? 'company' : owner(s, t));
export const about = (s: GameState, t: TownId) => echoes(s).findLast((e) => e.town === t && e.about)?.about;

/** Помощь одним портит отношения с их врагами. spare: о ком уже сказано отдельно. */
export function favor(s: GameState, who: FactionId, n: number, spare: string[] = [], share = CFG.feud.share) {
  changeRep(s, who, n); if (n < 3) return;
  for (const f of FACTIONS[who].foes) if (!spare.includes(f) && s.rep[f] > CFG.feud.floor) changeRep(s, f, -Math.min(s.rep[f] - CFG.feud.floor, Math.max(1, Math.round(n * share))));
}

// ---------- техника фракций ----------
/** Чья это техника. */
export const makerOf = (id: NamedId) => NAMED[id].from.slice(5) as FactionId;
/** Вся техника фракций, которая стоит в этом городе. Купить её можно с репутацией «Свой». */
export const techAt = (s: GameState, t: TownId): NamedId[] => keys(NAMED).filter((k) => NAMED[k].from.startsWith('tech:') && FACTIONS[makerOf(k)].shop === t && !s.found.includes(k));
/** Что из неё вам уже продадут. */
export const techOf = (s: GameState, t: TownId): NamedId[] => techAt(s, t).filter((k) => s.rep[makerOf(k)] >= CFG.feud.tech);
export function buyTech(s: GameState, t: TownId, id: NamedId): boolean {
  const N = NAMED[id], p = N.price ?? 0; if (!techOf(s, t).includes(id) || s.money < p || !keep(s, N.item, { named: id })) return false;
  s.money -= p; s.found.push(id); return true;
}
