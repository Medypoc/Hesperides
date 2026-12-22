/** Свойства вещей: случайные, именные и доработки. Всё, что делает одну находку непохожей на другую. */
import { AFFIXES, NAMED, TUNES, WEAPONS, keys, type AffixId, type GunId, type NamedId, type TuneId, type Weapon } from './data';
import { ITEMS, type ItemId } from './trunk';

const ITEM_NAME = (id: ItemId) => ITEMS[id].name;
import type { Rng } from './rng';

export interface Trim { affix?: AffixId; named?: NamedId; tunes?: TuneId[] }
export type Fx = Record<string, number>;
export const trimFx = (t?: Trim | null): Fx => { const out: Fx = {}; if (!t) return out; for (const f of [t.affix && AFFIXES[t.affix].fx, t.named && NAMED[t.named].fx, ...(t.tunes ?? []).map((k) => TUNES[k].fx)]) if (f) for (const [k, n] of Object.entries(f)) out[k] = (out[k] ?? 0) + n; return out; };
const memo = new WeakMap<Trim, Weapon & Fx>();
/** Орудие с учётом свойств. Без свойств возвращает запись из данных. */
export function weaponOf(gun: GunId, t?: Trim | null): Weapon & { save?: number; tear?: number; fire?: number } {
  if (!t) return WEAPONS[gun]; const old = memo.get(t); if (old) return old;
  const w = { ...WEAPONS[gun] } as Weapon & Fx, f = trimFx(t); for (const [k, n] of Object.entries(f)) (w as Fx)[k] = k in WEAPONS[gun] ? (WEAPONS[gun] as unknown as Fx)[k]! * (1 + n) : n;
  memo.set(t, w); return w;
}
const pool = (kind: 'gun' | 'gizmo', gun?: ItemId) => keys(AFFIXES).filter((k) => AFFIXES[k].for === kind && (!AFFIXES[k].only || AFFIXES[k].only!.includes(gun as GunId)));
export const rollTrim = (id: ItemId, rng: Rng): Trim => ({ affix: rng.pick(pool(id === 'gizmo' ? 'gizmo' : 'gun', id)) });
export const itemName = (i: { id: ItemId; trim?: Trim }) => (i.trim?.named ? NAMED[i.trim.named].name : i.trim?.affix ? `${ITEM_NAME(i.id)} ${AFFIXES[i.trim.affix].tail}` : ITEM_NAME(i.id));
/** Строки о свойствах для карточки. */
export const trimText = (t?: Trim | null): string[] => (t ? [t.affix && AFFIXES[t.affix].text, t.named && NAMED[t.named].text, ...(t.tunes ?? []).map((k) => `${TUNES[k].name.toLowerCase()}: ${TUNES[k].text}`)].filter((x): x is string => !!x) : []);
export const trimWorth = (t?: Trim | null) => (t?.named ? 2.6 : t?.affix ? 1.4 : 1) + (t?.tunes?.length ?? 0) * 0.15;
