/** Какое побережье сейчас в игре. Играют только на новом, прежняя карта со своим сюжетом осталась в файлах. Обе карты это одна и та же локация `home`, поэтому города, лавки и тоннели работают на обеих одинаково. */
import { ARENAS } from './arenas';
import { ACT1, CAST, CHARS, CHATTER, POIS, QUESTS, TOWNS, WILDS, keys, type PoiId } from './data';
import { LANDS, type LandId, type Layout } from './lands';
import { DORA, NEW, NEW_DIGS, NEW_POIS, NEW_TOWNS } from './newcoast';

export type Coast = 'old' | 'new';
/** Сюда уходит всё, чему на пробной карте места нет: локация такую точку не видит. */
const FAR = -30000, NOWHERE = 'none' as LandId;
type At = { x: number; z: number };
const at = (p: At): At => ({ x: p.x, z: p.z }), home = (p: At) => Math.abs(p.x) < 4000, L = LANDS.home;
const OLD = {
  lay: { shape: undefined, zones: undefined, sites: undefined, ...L } as Layout, towns: keys(TOWNS).filter((t) => home(TOWNS[t])).map((t) => [t, at(TOWNS[t])] as const), pois: keys(POIS).filter((p) => home(POIS[p])).map((p) => [p, at(POIS[p])] as const),
  digs: WILDS.digs.map((d, i) => [i, d.x, d.z, d.up] as const).filter((d) => Math.abs(d[1]) < 4000), arenas: ARENAS.filter((a) => a.land === 'home'),
};
/** Содержание, которое меняется вместе с картой: задания, люди баров, участники сцен и фразы в дороге. */
const STORY = [[QUESTS, ACT1.quests], [CHARS, ACT1.chars], [CAST, ACT1.cast], [CHATTER, ACT1.chatter]].map(([live, next]) => ({ live: live as object, old: { ...live }, next: next as object }));
const WORDS = Object.entries(ACT1.pois).map(([k, p]) => ({ live: POIS[k as PoiId] as object, old: { ...POIS[k as PoiId] }, next: p }));
/** Меняет содержимое, не трогая сам объект: на него смотрит весь код. */
const fill = (live: object, next: object) => { for (const k of Object.keys(live)) delete (live as Record<string, unknown>)[k]; Object.assign(live, next); };
let now: Coast = 'old';
/** Переставляет города, места и жилы. Землю после этого надо строить заново. */
export function useCoast(c: Coast = 'old') {
  if (c === now) return; now = c; const fresh = c === 'new';
  for (const s of [...STORY, ...WORDS]) fill(s.live, fresh ? s.next : s.old);
  Object.assign(L, OLD.lay, fresh ? NEW : {});
  if (fresh) TOWNS.dora = { ...DORA }; else delete (TOWNS as Partial<typeof TOWNS>).dora;
  for (const [t, p] of OLD.towns) Object.assign(TOWNS[t], fresh ? NEW_TOWNS[t as keyof typeof NEW_TOWNS] : p);
  for (const [k, p] of OLD.pois) Object.assign(POIS[k], fresh ? (NEW_POIS as Partial<Record<PoiId, At>>)[k] ?? { x: FAR, z: FAR } : p);
  for (const [n, [i, x, z, up]] of OLD.digs.entries()) Object.assign(WILDS.digs[i]!, fresh ? NEW_DIGS[n]! : { x, z, up });
  for (const a of OLD.arenas) a.land = fresh ? NOWHERE : 'home';
}
