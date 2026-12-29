/** Багажник из клеток: формы предметов, поиск места и перекладывание. Чистые функции без игры и графики. */
import items from '../data/items.json';
import type { Trim } from './gear';

export type ItemId = keyof typeof items;
export interface ItemDef { name: string; shape: string[]; color: string; kind: 'good' | 'part' | 'gun' | 'gear' | 'job'; price?: number; /** Сколько штук ложится в одну стопку. */ stack?: number }
export const ITEMS = items as unknown as Record<ItemId, ItemDef>;
/** contract и quest привязывают ящик к заданию: его нельзя продать или выбросить. */
export interface Item { uid: number; id: ItemId; x: number; y: number; rot: number; /** Штук в стопке, без поля одна. */ n?: number; contract?: number; quest?: string; /** Свойства: случайные, именные и доработки. */ trim?: Trim }
export type Size = readonly [number, number];
/** Квадрат не вращается, у прямоугольника два положения: лёжа и стоя. */
export const turns = (id: ItemId) => (ITEMS[id].shape.length === ITEMS[id].shape[0]!.length ? 1 : 2);
export const spin = (id: ItemId, rot: number) => (rot & 1) % turns(id);

const memo = new Map<string, [number, number][]>();
/** Занятые клетки предмета после поворота на rot четвертей. */
export function cells(id: ItemId, rot: number): [number, number][] {
  const key = `${id}${rot & 3}`, old = memo.get(key); if (old) return old;
  const shape = ITEMS[id].shape; let list: [number, number][] = [], h = shape.length, w = shape[0]!.length;
  shape.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') list.push([x, y]); }));
  for (let i = 0; i < (rot & 3); i++) { list = list.map(([x, y]) => [h - 1 - y, x]); [w, h] = [h, w]; }
  memo.set(key, list); return list;
}
export const area = (id: ItemId) => cells(id, 0).length;
export function box(id: ItemId, rot: number): Size { const s = ITEMS[id].shape, w = s[0]!.length, h = s.length; return rot & 1 ? [h, w] : [w, h]; }

export function fits(list: Item[], [w, h]: Size, id: ItemId, x: number, y: number, rot: number, skip = -1): boolean {
  const mine = cells(id, rot).map(([a, b]) => [a + x, b + y] as const);
  if (mine.some(([a, b]) => a < 0 || b < 0 || a >= w || b >= h)) return false;
  return !list.some((i) => i.uid !== skip && cells(i.id, i.rot).some(([a, b]) => mine.some(([c, d]) => a + i.x === c && b + i.y === d)));
}
export function spot(list: Item[], size: Size, id: ItemId, skip = -1): { x: number; y: number; rot: number } | null {
  for (let rot = 0; rot < turns(id); rot++) for (let y = 0; y < size[1]; y++) for (let x = 0; x < size[0]; x++) if (fits(list, size, id, x, y, rot, skip)) return { x, y, rot };
  return null;
}
/** Перекладывает всё заново, крупное вперёд. Вернёт null, если не помещается. */
export function repack(list: Item[], size: Size): Item[] | null {
  const span = (i: Item) => Math.max(...box(i.id, 0)) + area(i.id) * 2, out: Item[] = [];
  for (const i of [...list].sort((a, b) => span(b) - span(a) || a.uid - b.uid)) { const p = spot(out, size, i.id); if (!p) return null; out.push({ ...i, ...p }); }
  return out;
}
const own = (i: Item) => i.contract !== undefined || i.quest !== undefined;
/** Сохранение могло помнить старые формы: выправляет повороты и разнимает то, что легло внахлёст. Лишнее возвращает. */
export function mend(list: Item[], size: Size): Item[] {
  for (const i of list) i.rot = spin(i.id, i.rot);
  if (list.every((i) => fits(list, size, i.id, i.x, i.y, i.rot, i.uid))) return [];
  const all = repack(list, size); if (all) { list.splice(0, list.length, ...all); return []; }
  const out: Item[] = [], rest: Item[] = []; /* Груз по заданию укладываем первым: остальное можно отдать на склад. */ for (const i of [...list].sort((a, b) => +own(b) - +own(a))) { const p = spot(out, size, i.id); if (p) out.push({ ...i, ...p }); else rest.push(i); }
  list.splice(0, list.length, ...out); return rest;
}
// ---------- стопки ----------
export const qty = (i: Item) => i.n ?? 1;
/** Складывается ли предмет в стопку. Орудия, приборы и всё, что везут по заданию, лежат отдельно. */
export const loose = (i: Item) => (ITEMS[i.id].stack ?? 1) > 1 && i.contract === undefined && i.quest === undefined && !i.trim;
/** Сколько штук ещё войдёт в эту стопку. */
const gap = (to: Item, i: Item) => (to.uid !== i.uid && to.id === i.id && loose(to) && loose(i) ? Math.max(0, ITEMS[i.id].stack! - qty(to)) : 0);
/** Докладывает предмет в начатые стопки. Вернёт, сколько штук осталось в руке. */
export function pour(list: Item[], item: Item): number {
  let left = qty(item); for (const to of list) { const k = Math.min(left, gap(to, item)); if (k > 0) { to.n = qty(to) + k; left -= k; } }
  return left;
}
/** Стопка под рукой: на неё можно бросить такой же предмет. */
export function under(list: Item[], item: Item, x: number, y: number, rot: number): Item | undefined {
  const mine = cells(item.id, rot), over = (i: Item) => cells(i.id, i.rot).filter(([a, b]) => mine.some(([c, d]) => a + i.x === c + x && b + i.y === d + y)).length;
  return list.filter((i) => gap(i, item) > 0 && over(i) > 0).sort((a, b) => over(b) - over(a))[0];
}
/** Собирает неполные стопки в полные, места не меняет. */
export function gather(list: Item[]): Item[] {
  const out: Item[] = []; for (const i of list) { const left = pour(out, i); if (left) out.push(left === qty(i) ? { ...i } : { ...i, n: left }); }
  return out;
}
/** Кладёт предмет целиком: сначала в начатые стопки, остаток на свободное место, а если места в обрез, переукладывает остальные. */
export function stow(list: Item[], size: Size, item: Item): boolean {
  const rest = qty(item) - list.reduce((n, i) => n + gap(i, item), 0);
  if (rest > 0) {
    const part = rest === qty(item) ? item : { ...item, n: rest }, p = spot(list, size, item.id);
    if (p) list.push({ ...part, ...p }); else { const all = repack([...list, part], size); if (!all) return false; list.splice(0, list.length, ...all); }
  }
  const poured = Math.min(qty(item), qty(item) - rest); if (poured > 0) pour(list, { ...item, n: poured });
  return true;
}
/** Войдёт ли ещё одна штука. whole: вещь по заданию, в стопку её не положишь. */
export const canStow = (list: Item[], size: Size, id: ItemId, whole = false) => { const one: Item = { uid: -2, id, x: 0, y: 0, rot: 0, ...(whole ? { quest: '' } : {}) }; return list.some((i) => gap(i, one) > 0) || !!spot(list, size, id) || !!repack([...list, one], size); };
export const used = (list: Item[]) => list.reduce((n, i) => n + area(i.id), 0);
/** Груз в клетках по весу: вторая и следующие штуки в стопке легче первой, extra говорит насколько. */
export const heft = (list: Item[], extra: number) => list.reduce((n, i) => n + area(i.id) * (1 + (qty(i) - 1) * extra), 0);
