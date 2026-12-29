/** Свойства вещей: приставки и окончания орудий, именные вещи и доработки. Всё, что делает одну находку непохожей на другую. */
import { AFFIXES, CFG, NAMED, TUNES, WEAPONS, famOf, keys, stepOf, type AffixId, type GunId, type NamedId, type TuneId, type Weapon } from './data';
import { ITEMS, type ItemId } from './trunk';
import type { Rng } from './rng';

/** affix это свойство прибора. У орудий mods: приставка и окончание, у каждого свой бросок от 0 до 1. */
export interface Trim { affix?: AffixId; named?: NamedId; tunes?: TuneId[]; mods?: [AffixId, number][] }
export type Fx = Record<string, number>;
const round = (n: number) => Math.round(n * 100) / 100;
const modFx = ([id, r]: [AffixId, number]): Fx => Object.fromEntries(Object.entries(AFFIXES[id].fx).map(([k, v]) => [k, typeof v === 'number' ? v : round(v[0]! + (v[1]! - v[0]!) * r)]));
/** Сумма всех прибавок. */
const total = (list: (Fx | undefined)[]): Fx => { const out: Fx = {}; for (const f of list) if (f) for (const [k, n] of Object.entries(f)) out[k] = (out[k] ?? 0) + n; return out; };
export const trimFx = (t?: Trim | null): Fx => (t ? total([t.affix && modFx([t.affix, 1]), t.named && NAMED[t.named].fx, ...(t.mods ?? []).map(modFx), ...(t.tunes ?? []).map((k) => TUNES[k].fx)] as (Fx | undefined)[]) : {});
const memo = new WeakMap<Trim, Weapon & Fx>();
/** Орудие с учётом свойств. Без свойств возвращает запись из данных. */
export function weaponOf(gun: GunId, t?: Trim | null): Weapon {
  if (!t) return WEAPONS[gun]; const old = memo.get(t); if (old) return old;
  const w = { ...WEAPONS[gun] } as Weapon & Fx, f = trimFx(t); for (const [k, n] of Object.entries(f)) (w as Fx)[k] = k in WEAPONS[gun] ? (WEAPONS[gun] as unknown as Fx)[k]! * (1 + n) : n;
  if (w.mag) w.mag = Math.round(w.mag); else if (f.load) w.interval *= 1 + f.load; /* Орудие на один выстрел: зарядка и есть промежуток между выстрелами. */ memo.set(t, w); return w;
}

// ---------- редкость ----------
/** 0 обычное, 1 необычное, 2 редкое, 3 легендарное. Порченое орудие тоже обычное. */
export type Quality = 0 | 1 | 2 | 3;
export const flawed = (t?: Trim | null) => !!t?.mods?.length && t.mods.every(([k]) => AFFIXES[k].bad);
export const quality = (t?: Trim | null): Quality => (!t ? 0 : t.named ? 3 : flawed(t) ? 0 : (Math.min(2, t.mods?.length ?? 0) as Quality));
/** Шансы на каждую из четырёх редкостей. */
export type Odds = number[];
const fit = (gun: GunId, slot: 'pre' | 'suf', bad = false) => keys(AFFIXES).filter((k) => { const a = AFFIXES[k]; return a.for === 'gun' && a.slot === slot && !!a.bad === bad && (!a.only || a.only.includes(famOf(gun))); });
/** Свойства под заданную редкость. У редких броски выше. */
export function rollMods(gun: GunId, q: Quality, rng: Rng): Trim | undefined {
  const r = () => round(q > 1 ? 0.4 + rng.next() * 0.6 : rng.next()); if (!q) return undefined;
  if (q === 1) return { mods: [[rng.pick(fit(gun, rng.chance(0.6) ? 'pre' : 'suf')), r()]] };
  const a = rng.pick(fit(gun, 'pre')), main = Object.keys(AFFIXES[a].fx)[0]; return { mods: [[a, r()], [rng.pick(fit(gun, 'suf').filter((k) => Object.keys(AFFIXES[k].fx)[0] !== main)), r()]] };
}
/** Шансы до уровня `legend`: легендарное становится редким. */
export const gated = (o: Odds, level: number): Odds => (level >= CFG.arms.legend ? o : [o[0]!, o[1]!, o[2]! + o[3]!, 0]);
/** Бросает редкость орудия. Легендарное берётся из ещё не найденных именных и может оказаться другой моделью. Кончились именные: выпадет редкое. */
export function rollArm(gun: GunId, rng: Rng, odds: Odds, found: NamedId[], flaw = 0, cap = 3): { id: ItemId; trim?: Trim } {
  let r = rng.next(), q = 0; while (q < 3 && (r -= odds[q]!) >= 0) q++;
  if (q === 3) { const left = keys(NAMED).filter((k) => NAMED[k].from === 'loot' && ITEMS[NAMED[k].item].kind === 'gun' && stepOf(NAMED[k].item as GunId) <= cap && !found.includes(k)), own = left.filter((k) => famOf(NAMED[k].item as GunId) === famOf(gun)), k = left.length ? rng.pick(own.length ? own : left) : null; if (k) { found.push(k); return { id: NAMED[k].item, trim: { named: k } }; } q = 2; }
  const trim = !q && rng.chance(flaw) ? { mods: [[rng.pick(fit(gun, 'pre', true)), round(rng.next())]] as [AffixId, number][] } : rollMods(gun, q as Quality, rng); return trim ? { id: gun, trim } : { id: gun };
}
/** Свойство прибора. */
export const rollGizmo = (rng: Rng): Trim => ({ affix: rng.pick(keys(AFFIXES).filter((k) => AFFIXES[k].for === 'gizmo')) });

export function itemName(i: { id: ItemId; trim?: Trim }): string {
  const t = i.trim, name = ITEMS[i.id].name; if (t?.named) return NAMED[t.named].name; if (t?.affix) return `${name} ${AFFIXES[t.affix].tail}`; if (!t?.mods) return name;
  const of = (slot: string) => t.mods!.map(([k]) => AFFIXES[k]).find((a) => a.slot === slot), a = of('pre'), b = of('suf'), fem = WEAPONS[i.id as GunId].fem; return `${a ? `${fem ? a.f : a.m} ` : ''}${name}${b ? ` ${b.tail}` : ''}`;
}
/** Свойства орудия словами. Знак плюс не всегда хорош, поэтому рядом лежит, к добру ли это. */
const WORDS: Record<string, [string, 1 | -1]> = { power: ['урон', 1], spread: ['разброс', -1], range: ['дальность', 1], speed: ['скорость снаряда', 1], mag: ['магазин', 1], partMul: ['урон деталям', 1], tear: ['сила рывка троса', 1], fire: ['сила огня', 1] };
export function gunText(t?: Trim | null): { text: string; good: boolean }[] {
  if (!t) return []; const { tunes: _, ...bare } = t, out = Object.entries(trimFx(bare)).map(([k, n]) => { const p = Math.round(Math.abs(n) * 100), s = n > 0 ? '+' : '−'; if (k === 'interval') return { text: `стреляет на ${p} % ${n < 0 ? 'чаще' : 'реже'}`, good: n < 0 }; if (k === 'load') return { text: `заряжается на ${p} % ${n < 0 ? 'быстрее' : 'медленнее'}`, good: n < 0 }; const w = WORDS[k]!; return { text: `${w[0]} ${s}${p} %`, good: n * w[1] > 0 }; });
  return [...out, ...(t.tunes ?? []).map((k) => ({ text: `${TUNES[k].name.toLowerCase()}: ${TUNES[k].text}`, good: true }))];
}
/** Строки о свойствах для карточки прибора. */
export const trimText = (t?: Trim | null): string[] => (t ? [t.affix && AFFIXES[t.affix].text, t.named && NAMED[t.named].text].filter((x): x is string => !!x) : []);
/** Во сколько раз вещь дороже обычной. */
export const trimWorth = (t?: Trim | null) => (t?.affix ? 1.4 : flawed(t) ? CFG.arms.worth[0]! : CFG.arms.worth[quality(t) + 1]!) + (t?.tunes?.length ?? 0) * 0.15;
/** Старые сохранения: у орудия было одно свойство без броска. */
export function renew(t?: Trim | null) { if (t?.affix && AFFIXES[t.affix].for === 'gun') { t.mods = [[t.affix, 0.5]]; delete t.affix; } }
