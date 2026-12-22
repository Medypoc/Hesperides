/** Клетки багажника на экране: рисунки предметов и перетаскивание мышью. Правила лежат в src/sim/trunk.ts. */
import { itemName } from '../sim/gear';
import { SWITCH } from '../platform/switch';
import { ITEMS, box, cells, fits, qty, spin, turns, under, type Item, type ItemId, type Size } from '../sim/trunk';

const U = 40, ink = '#1d1a14';
/** Рисунок поверх формы. Координаты даны для неповёрнутого предмета, клетка 40 × 40. */
const ART: Record<ItemId, string> = {
  tins: [12, 32, 52].map((x) => `<rect x="${x}" y="11" width="15" height="19" rx="2" fill="#dfe6df"/><rect x="${x}" y="16" width="15" height="7" fill="#a8432e"/>`).join(''),
  tools: `<rect x="8" y="14" width="104" height="19" rx="2" fill="#3f646d"/><path d="M44 14c0-8 32-8 32 0" fill="none" stroke="#c9cfca" stroke-width="4"/><path d="M16 21h52" stroke="#d9dfdc" stroke-width="5"/><path d="M64 16h9v10h-9z" fill="#c9cfca"/><path d="M82 27h22" stroke="#7a4a2a" stroke-width="5"/><path d="M82 20h22" stroke="#d9a441" stroke-width="4"/>`,
  oil: `<rect x="9" y="9" width="62" height="22" rx="9" fill="#23211d"/><path d="M26 9v22M54 9v22" stroke="#8b8375" stroke-width="4"/><circle cx="40" cy="20" r="5" fill="#d9a441"/>`,
  copper: [10, 47, 84].map((x) => `<path d="M${x} 29l5-17h16l5 17z" fill="#e39a6c"/><path d="M${x + 5} 12h16l-3 6h-10z" fill="#f6c39b"/>`).join(''),
  whiskey: [13, 33, 53].map((x) => `<path d="M${x + 4} 12h6v14l4 7v33H${x}V33l4-7z" fill="#d08a35"/><rect x="${x}" y="42" width="14" height="13" fill="#efe5ca"/>`).join(''),
  part: `<circle cx="20" cy="20" r="11" fill="none" stroke="#4b3512" stroke-width="7" stroke-dasharray="5.8 5.7"/><circle cx="20" cy="20" r="7" fill="none" stroke="#4b3512" stroke-width="5"/>`,
  mg: `<path d="M36 20H112" stroke="${ink}" stroke-width="6"/><path d="M62 20h40" stroke="#c4cbb2" stroke-width="2" stroke-dasharray="4 4"/><rect x="12" y="12" width="34" height="16" rx="2" fill="${ink}"/><circle cx="32" cy="20" r="7" fill="#b98d3e"/>`,
  hmg: `<path d="M44 20H153" stroke="${ink}" stroke-width="11"/><path d="M62 20h78" stroke="#c4cbb2" stroke-width="4" stroke-dasharray="6 5"/><rect x="9" y="9" width="42" height="22" rx="2" fill="${ink}"/><rect x="17" y="13" width="20" height="14" fill="#b98d3e"/>`,
  shotgun: `<path d="M62 15H150M62 25H150" stroke="${ink}" stroke-width="7"/><rect x="48" y="10" width="26" height="20" fill="#c79a4a"/><path d="M84 20h34" stroke="#4a2c1c" stroke-width="8"/><path d="M9 12l40 2v13L14 32H9z" fill="#4a2c1c"/>`,
  cannon: `<path d="M50 30H100" stroke="${ink}" stroke-width="15"/><path d="M98 19h12v22H98z" fill="${ink}"/><path d="M10 14h52v30H10z" fill="#2e3638"/><path d="M18 44h40l10 14H12z" fill="#3e484b"/><circle cx="28" cy="56" r="15" fill="#23292b"/><circle cx="28" cy="56" r="5" fill="#b98d3e"/><circle cx="66" cy="58" r="11" fill="#23292b"/><circle cx="66" cy="58" r="4" fill="#b98d3e"/>`,
  rocket: [17, 40, 63].map((y) => `<path d="M12 ${y}h80" stroke="${ink}" stroke-width="15"/><path d="M92 ${y - 7}l16 7-16 7z" fill="#e9c46a"/><path d="M20 ${y}h50" stroke="#c98a6a" stroke-width="3"/>`).join(''),
  harpoon: `<path d="M10 20H112" stroke="${ink}" stroke-width="9"/><path d="M112 20h26" stroke="#c9cfca" stroke-width="4"/><path d="M134 10l18 10-18 10 5-10z" fill="#e0dccb"/><circle cx="38" cy="20" r="13" fill="#b79a63"/><circle cx="38" cy="20" r="5" fill="#5a4022"/><path d="M8 14h14v14H8z" fill="#4a2c1c"/>`,
  flamer: `<rect x="8" y="12" width="48" height="22" rx="9" fill="#c2492c"/><rect x="8" y="42" width="48" height="22" rx="9" fill="#c2492c"/><path d="M22 10v56M42 10v56" stroke="#d9a441" stroke-width="4"/><path d="M56 38H92" stroke="${ink}" stroke-width="10"/><path d="M90 28l16-4v28l-16-4z" fill="#b98d3e"/><path d="M106 30l10-6-3 10 5 4-6 4 3 9-9-5z" fill="#ffb03a"/>`,
  gizmo: `<circle cx="20" cy="20" r="14" fill="#b98d3e"/><circle cx="20" cy="20" r="10" fill="#efe5cf"/><path d="M20 20l6-7" stroke="#b3402a" stroke-width="3"/><path d="M12 24a9 9 0 0 1 2-10" stroke="${ink}" stroke-width="2" fill="none"/><circle cx="20" cy="20" r="2.5" fill="${ink}"/>`,
  charm: `<path d="M20 4v7" stroke="#d9a441" stroke-width="3"/><path d="M20 10l11 9-4 14H13L9 19z" fill="#efe5cf"/><path d="M20 15l6 5-2 8h-8l-2-8z" fill="#b3402a"/><circle cx="20" cy="22" r="3" fill="#f3cf4a"/>`,
  packet: `<path d="M8 11h24v18H8z" fill="#f4ead0"/><path d="M8 11l12 10 12-10" fill="none" stroke="#8c3a22" stroke-width="2"/><circle cx="20" cy="23" r="4" fill="#a8281c"/>`,
  sack: `<path d="M14 30c-6-8 0-18 12-18h30c10 0 16 10 10 18z" fill="#a58a56"/><path d="M52 10l10 4-8 6z" fill="#7a5626"/><path d="M26 22h20" stroke="#5c4420" stroke-width="3"/>`,
  crate: `<path d="M9 9h62v62H9z" fill="#dcb673"/><path d="M9 29h62M9 50h62M9 9l62 62" stroke="#8a6534" stroke-width="4"/>`,
  long: `<path d="M9 9h102v62H9z" fill="#cda463"/><path d="M9 29h102M9 50h102M28 9v62M92 9v62" stroke="#7a5626" stroke-width="4"/>`,
  bulky: `<path d="M8 8h184v64H8z" fill="#bb9156"/><path d="M8 40h184M48 8v64M100 8v64M152 8v64" stroke="#6d4a20" stroke-width="4"/><path d="M22 26h12M170 56h12" stroke="#6d4a20" stroke-width="3"/>`,
};
/** Контур из клеток: соседние клетки сливаются в одну фигуру. */
function body(id: ItemId): string {
  const list = cells(id, 0), has = (x: number, y: number) => list.some(([a, b]) => a === x && b === y);
  return list.map(([x, y]) => { const l = has(x - 1, y) ? 0 : 2, t = has(x, y - 1) ? 0 : 2, r = has(x + 1, y) ? 0 : 2, b = has(x, y + 1) ? 0 : 2; return `M${x * U + l} ${y * U + t}H${(x + 1) * U - r}V${(y + 1) * U - b}H${x * U + l}Z`; }).join('');
}
export function art(id: ItemId, rot = 0): string {
  const [w, h] = box(id, 0), [W, H] = box(id, rot), turn = [`` , `translate(${h * U} 0) rotate(90)`, `translate(${w * U} ${h * U}) rotate(180)`, `translate(0 ${w * U}) rotate(270)`][rot & 3];
  return `<svg viewBox="0 0 ${W * U} ${H * U}" aria-hidden="true"><g transform="${turn}"><path d="${body(id)}" fill="${ITEMS[id].color}"/>${ART[id]}</g></svg>`;
}
export interface Mark { price?: string; off?: boolean }
const at = (i: { x: number; y: number }, [w, h]: Size) => `left:calc(var(--c)*${i.x});top:calc(var(--c)*${i.y});width:calc(var(--c)*${w});height:calc(var(--c)*${h})`;
/** Brewser не видит переменных, заданных прямо на элементе: на Switch считаем пиксели сами. */
const baked = (css: string, c: number) => css.replace(/calc\(var\(--c\)\*(-?[\d.]+)(?: \+ (\d+)px)?\)/g, (_, n: string, more = '0') => `${Math.round(+n * c) + +more}px`);
export function bake(cells: HTMLElement, c: number) {
  const n = (k: string) => +cells.dataset[k]!; cells.dataset.c = String(c); cells.style.width = `${n('w') * c}px`; cells.style.height = `${n('h') * c}px`; cells.style.backgroundSize = `${c}px ${c}px`;
  for (const e of cells.querySelectorAll<HTMLElement>('.it,.it em')) { const s = (e.dataset.css ??= e.getAttribute('style') ?? ''); const t = baked(s, c); e.setAttribute('style', t); e.querySelector('svg')?.setAttribute('style', t.replace(/^.*?(?=width:)/, '')); }
}
/** Сетка с предметами. name говорит, чья она: trunk, goods, guns, stash или loot. */
export function grid(name: string, list: Item[], size: Size, chosen: number | null, note: (i: Item) => Mark = () => ({})): string {
  return `<div class="cells" data-grid="${name}" data-w="${size[0]}" data-h="${size[1]}" style="--w:${size[0]};--h:${size[1]}">${list.map((i) => { const m = note(i), b = box(i.id, i.rot), tag = cells(i.id, i.rot).reduce((a, c) => (c[1] > a[1] || (c[1] === a[1] && c[0] > a[0]) ? c : a), [0, 0]), own = i.contract !== undefined || i.quest !== undefined; return `<button class="it${chosen === i.uid ? ' sel' : ''}${m.off ? ' poor' : ''}${own ? ' tied' : ''}${i.trim?.named ? ' rare' : i.trim ? ' fine' : ''}" data-uid="${i.uid}" style="${at(i, b)}" aria-label="${itemName(i)}${qty(i) > 1 ? `, ${qty(i)} шт.` : ''}">${art(i.id, i.rot)}${qty(i) > 1 ? `<b class="pile">${qty(i)}</b>` : ''}${m.price ? `<em style="right:calc(var(--c)*${b[0] - 1 - tag[0]} + 3px);bottom:calc(var(--c)*${b[1] - 1 - tag[1]} + 3px)">${m.price}</em>` : ''}</button>`; }).join('')}</div>`;
}

export interface Held { from: string; item: Item }
/** Перетаскивание между клетками и слотами машины. Прямоугольный предмет стоит или лежит, квадратный не вращается. Правая кнопка, колесо и R поворачивают то, что в руке. */
export class Drag {
  private held: (Held & { ghost: HTMLElement; dx: number; dy: number; sx: number; sy: number; moved: boolean; id: number; c: number }) | null = null; private mx = 0; private my = 0; private last = { uid: -1, t: 0 }; private lastPart = { key: '', t: 0 };
  constructor(private root: HTMLElement, private cb: { find: (grid: string, uid: number) => Item | undefined; look: (grid: string) => { list: Item[]; size: Size } | null; pick: (h: Held) => void; quick: (h: Held) => void; drop: (h: Held, to: string, at?: { x: number; y: number; rot: number }) => void; /** Подходит ли предмет к слоту. */ suits: (id: ItemId, slot: string) => boolean; /** Деталь бросили на машину или выбрали двойным щелчком. */ part: (key: string) => void }) {
    root.addEventListener('dragstart', (e) => e.preventDefault());
    root.addEventListener('pointerdown', (e) => {
      if (this.held) { if (e.button === 2) { e.preventDefault(); this.turn(); } return; }
      const tile = (e.target as HTMLElement).closest<HTMLElement>('[data-part]'); if (tile && !e.button) { this.lift(tile, e); return; }
      const el = (e.target as HTMLElement).closest<HTMLElement>('.it'), from = el?.closest<HTMLElement>('[data-grid]')?.dataset.grid; if (!el || !from) return;
      const item = this.cb.find(from, +el.dataset.uid!); if (!item) return; e.preventDefault();
      if (e.button === 2) { if (from.startsWith('slot:')) return; this.cb.drop({ from, item }, from, { x: item.x, y: item.y, rot: spin(item.id, item.rot + 1) }); return; }
      if (e.button) return;
      const slot = !el.closest('.cells'), c = slot ? 42 : this.size(el), r = el.getBoundingClientRect(), ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.style.setProperty('--c', `${c}px`); this.mx = e.clientX; this.my = e.clientY;
      this.held = { from, item: { ...item }, ghost, dx: slot ? box(item.id, 0)[0] / 2 : (e.clientX - r.left) / c, dy: slot ? box(item.id, 0)[1] / 2 : (e.clientY - r.top) / c, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId, c };
    });
    addEventListener('pointermove', (e) => { const h = this.held; if (!h || e.pointerId !== h.id) return; this.mx = e.clientX; this.my = e.clientY; if (!h.moved && Math.hypot(e.clientX - h.sx, e.clientY - h.sy) > 5) { h.moved = true; document.body.append(h.ghost); this.paint(); this.mark((s) => this.cb.suits(h.item.id, s)); } if (h.moved) this.show(); });
    addEventListener('pointerup', (e) => {
      const h = this.held; if (!h || e.pointerId !== h.id || e.button) return; const spot = h.moved ? this.over() : null; this.stop();
      if (h.moved) { if (spot) this.cb.drop(h, spot.name, spot.at); return; }
      const now = performance.now(), twice = this.last.uid === h.item.uid && now - this.last.t < 380; this.last = { uid: h.item.uid, t: now }; if (twice || e.shiftKey) this.cb.quick(h); else this.cb.pick(h);
    });
    addEventListener('pointercancel', () => this.stop());
    root.addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).closest('.cells') || this.held) e.preventDefault(); });
    root.addEventListener('wheel', (e) => { if (this.held?.moved) { e.preventDefault(); this.turn(); } }, { passive: false });
    addEventListener('keydown', (e) => { if (this.held?.moved && e.code === 'KeyR') this.turn(); });
  }
  get busy() { return !!this.held?.moved || this.part; }
  private part = false;
  /** Подсвечивает слоты, куда это можно бросить. */
  private mark(ok: (slot: string) => boolean) { for (const e of this.root.querySelectorAll<HTMLElement>('[data-slot]')) e.classList.toggle('ready', ok(e.dataset.slot!)); }
  private slotAt(ok: (slot: string) => boolean) { for (const e of this.root.querySelectorAll<HTMLElement>('[data-slot]')) { const r = e.getBoundingClientRect(); if (this.mx >= r.left && this.mx <= r.right && this.my >= r.top && this.my <= r.bottom && ok(e.dataset.slot!)) return e.dataset.slot!; } return null; }
  /** Деталь из каталога: её можно бросить на свой слот или прямо на машину. */
  private lift(tile: HTMLElement, e: PointerEvent) {
    const key = tile.dataset.part!, kind = key.split(':')[0]!, sx = e.clientX, sy = e.clientY, ghost = document.createElement('div'), ok = (s: string) => s === 'car' || s === kind; ghost.className = 'ghost tilelet'; ghost.innerHTML = tile.querySelector('.pic')!.innerHTML;
    const move = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; this.mx = m.clientX; this.my = m.clientY; if (!this.part && Math.hypot(m.clientX - sx, m.clientY - sy) > 6) { this.part = true; document.body.append(ghost); this.mark(ok); } if (this.part) ghost.style.transform = `translate(${m.clientX - 55}px,${m.clientY - 38}px)`; };
    const end = (m: PointerEvent) => { if (m.pointerId !== e.pointerId) return; removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); ghost.remove(); const was = this.part; this.part = false; this.mark(() => false); if (m.type !== 'pointerup') return; if (was) { if (this.slotAt(ok)) this.cb.part(key); return; }
      // Экран после щелчка рисуется заново, поэтому двойной щелчок считаем сами.
      const now = performance.now(), twice = this.lastPart.key === key && now - this.lastPart.t < 380; this.lastPart = { key, t: now }; if (twice) setTimeout(() => this.cb.part(key)); };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }
  stop() { this.held?.ghost.remove(); this.held = null; this.clear(); this.mark(() => false); }
  private size(el: HTMLElement) { return el.closest<HTMLElement>('.cells')!.clientWidth / +el.closest<HTMLElement>('.cells')!.dataset.w!; }
  private turn() { const h = this.held; if (!h?.moved || turns(h.item.id) < 2) return; h.item.rot = spin(h.item.id, h.item.rot + 1); [h.dx, h.dy] = [h.dy, h.dx]; this.paint(); this.show(); }
  /** Сторона клетки у сетки. */
  private unit(el: HTMLElement) { return el.getBoundingClientRect().width / +el.dataset.w!; }
  private paint() { const h = this.held!, [w, b] = box(h.item.id, h.item.rot); const c = h.c; h.ghost.style.width = SWITCH ? `${w * c}px` : `calc(var(--c)*${w})`; h.ghost.style.height = SWITCH ? `${b * c}px` : `calc(var(--c)*${b})`; h.ghost.innerHTML = art(h.item.id, h.item.rot) + (qty(h.item) > 1 ? `<b class="pile">${qty(h.item)}</b>` : ''); }
  private over(): { name: string; at?: { el: HTMLElement; x: number; y: number; rot: number } } | null {
    const h = this.held!, slot = this.slotAt((s) => this.cb.suits(h.item.id, s)); if (slot) return { name: slot === 'car' ? 'car' : `slot:${slot}` };
    for (const el of this.root.querySelectorAll<HTMLElement>('.cells')) {
      const r = el.getBoundingClientRect(); if (this.mx < r.left - 8 || this.mx > r.right + 8 || this.my < r.top - 8 || this.my > r.bottom + 8) continue;
      const c = r.width / +el.dataset.w!; return { name: el.dataset.grid!, at: { el, x: Math.round((this.mx - r.left) / c - h.dx), y: Math.round((this.my - r.top) / c - h.dy), rot: h.item.rot } };
    }
    return null;
  }
  private clear() { this.root.querySelectorAll('.spot').forEach((e) => e.remove()); }
  private show() {
    const h = this.held!, c = h.c; h.ghost.style.transform = `translate(${this.mx - h.dx * c}px,${this.my - h.dy * c}px)`; this.clear();
    const to = this.over(), o = to?.at; if (!to || !o) return; const look = this.cb.look(to.name); if (!look) { const s = document.createElement('i'); s.className = 'spot all'; o.el.append(s); return; }
    const ok = fits(look.list, look.size, h.item.id, o.x, o.y, o.rot, to.name === h.from ? h.item.uid : -1);
    // Такой же предмет ложится в стопку: подсвечиваем её целиком.
    const pile = ok ? undefined : under(look.list, h.item, o.x, o.y, o.rot); if (pile) { const s = document.createElement('i'); s.className = 'spot onto'; s.style.cssText = SWITCH ? baked(at(pile, box(pile.id, pile.rot)), this.unit(o.el)) : at(pile, box(pile.id, pile.rot)); o.el.append(s); return; }
    for (const [x, y] of cells(h.item.id, o.rot)) { const u = x + o.x, v = y + o.y; if (u < 0 || v < 0 || u >= look.size[0] || v >= look.size[1]) continue; const s = document.createElement('i'); s.className = `spot${ok ? '' : ' no'}`; s.style.cssText = SWITCH ? baked(at({ x: u, y: v }, [1, 1]), this.unit(o.el)) : at({ x: u, y: v }, [1, 1]); o.el.append(s); }
  }
}
