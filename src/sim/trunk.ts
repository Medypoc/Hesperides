/** Багажник из клеток: формы предметов, поиск места и перекладывание. Чистые функции без игры и графики. */
import items from '../data/items.json';
import type { Trim } from './gear';

export type ItemId = keyof typeof items;
export interface ItemDef { name: string; shape: string[]; color: string; kind: 'good' | 'part' | 'gun' | 'gear' | 'job'; price?: number }
export const ITEMS = items as unknown as Record<ItemId, ItemDef>;
/** contract и quest привязывают ящик к заданию: его нельзя продать или выбросить. */
export interface Item { uid: number; id: ItemId; x: number; y: number; rot: number; contract?: number; quest?: string; /** Свойства: случайные, именные и доработки. */ trim?: Trim }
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
/** Сохранение могло помнить старые формы: выправляет повороты и разнимает то, что легло внахлёст. Лишнее возвращает. */
export function mend(list: Item[], size: Size): Item[] {
  for (const i of list) i.rot = spin(i.id, i.rot);
  if (list.every((i) => fits(list, size, i.id, i.x, i.y, i.rot, i.uid))) return [];
  const all = repack(list, size); if (all) { list.splice(0, list.length, ...all); return []; }
  const out: Item[] = [], rest: Item[] = []; for (const i of list) { const p = spot(out, size, i.id); if (p) out.push({ ...i, ...p }); else rest.push(i); }
  list.splice(0, list.length, ...out); return rest;
}
/** Кладёт предмет, а если места в обрез, переукладывает остальные. */
export function stow(list: Item[], size: Size, item: Item): boolean {
  const p = spot(list, size, item.id); if (p) { list.push({ ...item, ...p }); return true; }
  const all = repack([...list, item], size); if (!all) return false;
  list.splice(0, list.length, ...all); return true;
}
export const canStow = (list: Item[], size: Size, id: ItemId) => !!spot(list, size, id) || !!repack([...list, { uid: -2, id, x: 0, y: 0, rot: 0 }], size);
export const used = (list: Item[]) => list.reduce((n, i) => n + area(i.id), 0);
