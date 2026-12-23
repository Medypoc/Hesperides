/** Клетки багажника на экране: рисунки предметов и перетаскивание мышью. Правила лежат в src/sim/trunk.ts. */
import { itemName, quality } from '../sim/gear';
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
  lewis: `<path d="M44 21H112" stroke="${ink}" stroke-width="13"/><path d="M50 21h56" stroke="#8d9a9c" stroke-width="3"/><path d="M8 16l22-3v14l-22 5z" fill="#4a2c1c"/><rect x="28" y="13" width="22" height="14" fill="${ink}"/><circle cx="42" cy="17" r="12" fill="#b98d3e"/><circle cx="42" cy="17" r="7" fill="none" stroke="#5d4520" stroke-width="3"/>`,
  madsen: `<path d="M44 22H114" stroke="${ink}" stroke-width="7"/><path d="M58 22h38" stroke="#c4cbb2" stroke-width="2" stroke-dasharray="3 5"/><path d="M8 18l26-4v14L8 33z" fill="#6d3f22"/><rect x="30" y="15" width="24" height="13" fill="${ink}"/><path d="M40 16c0-10 6-12 14-11l-3 12z" fill="#b98d3e"/><path d="M92 25l-7 11M92 25l7 11" stroke="${ink}" stroke-width="3"/>`,
  vickers: `<rect x="50" y="9" width="84" height="22" rx="9" fill="${ink}"/><path d="M62 10v20M76 10v20M90 10v20M104 10v20M118 10v20" stroke="#8d9a9c" stroke-width="3"/><path d="M134 20h18" stroke="${ink}" stroke-width="7"/><rect x="10" y="10" width="42" height="20" rx="2" fill="#2e3638"/><path d="M96 31c0 6-20 6-40 4" stroke="#b98d3e" stroke-width="3" fill="none"/>`,
  gatling: `<path d="M56 11h92M56 17h92M56 23h92M56 29h92" stroke="${ink}" stroke-width="4"/><path d="M84 7h8v26h-8zM132 7h8v26h-8z" fill="#b98d3e"/><rect x="22" y="7" width="36" height="26" rx="8" fill="#b98d3e"/><rect x="30" y="7" width="20" height="26" fill="${ink}"/><path d="M22 20H10v12" stroke="#d9dfdc" stroke-width="4" fill="none"/>`,
  broom: `<path d="M56 14H152" stroke="${ink}" stroke-width="7"/><path d="M56 24H132" stroke="${ink}" stroke-width="5"/><rect x="88" y="19" width="30" height="11" rx="3" fill="#8a5a32"/><path d="M42 9h20v20H42z" fill="${ink}"/><path d="M8 13l36-1v14L14 33H8z" fill="#8a5a32"/><path d="M96 9h44" stroke="#c9cfca" stroke-width="2" stroke-dasharray="4 4"/>`,
  unicorn: `<path d="M42 10h70l34-5v30l-34-5H42z" fill="#b98d3e"/><path d="M146 5h7v30h-7zM62 9h6v22h-6zM92 9h6v22h-6z" fill="#7a5626"/><path d="M8 11h38v18H8z" fill="#4a2c1c"/><circle cx="30" cy="29" r="9" fill="${ink}"/><circle cx="30" cy="29" r="3" fill="#b98d3e"/>`,
  pompom: `<path d="M50 34h52" stroke="${ink}" stroke-width="20"/><path d="M58 27h40" stroke="#8d9a9c" stroke-width="3"/><path d="M100 34h14" stroke="#b98d3e" stroke-width="12"/><rect x="12" y="20" width="42" height="28" rx="3" fill="#2e3638"/><path d="M20 20c-4-12 18-14 24-6l-2 8z" fill="#c79a4a"/><path d="M34 48L18 72M38 48l16 24" stroke="#2e3638" stroke-width="6"/><path d="M24 12h4M32 11h4" stroke="#5d4520" stroke-width="5"/>`,
  field: `<path d="M44 24H114" stroke="${ink}" stroke-width="12"/><path d="M106 16h9v16h-9z" fill="#b98d3e"/><path d="M42 34h50" stroke="#5a6468" stroke-width="6"/><path d="M40 8l10 2v46l-12 6z" fill="#5c6b4a"/><path d="M40 48L6 70" stroke="#5c6b4a" stroke-width="7"/><circle cx="48" cy="56" r="18" fill="none" stroke="#6d4a20" stroke-width="5"/><path d="M48 40v32M32 56h32M37 45l22 22M59 45L37 67" stroke="#6d4a20" stroke-width="3"/>`,
  salvo: `<path d="M12 12h80v56H12z" fill="#3a2230"/>${[22, 40, 58].map((y) => `<path d="M10 ${y}h76" stroke="#e39a6c" stroke-width="11"/><path d="M86 ${y - 6}l22 6-22 6z" fill="#f3cf4a"/><path d="M18 ${y}h52" stroke="#a8432e" stroke-width="4" stroke-dasharray="7 6"/>`).join('')}`,
  comet: `<path d="M8 40h76" stroke="${ink}" stroke-width="32"/><path d="M22 26v28M56 26v28" stroke="#b98d3e" stroke-width="6"/><path d="M78 24c18 2 30 8 34 16-4 8-16 14-34 16z" fill="#d8452e"/><circle cx="92" cy="40" r="6" fill="#f3cf4a"/><path d="M10 40h60" stroke="#6b78b8" stroke-width="5"/>`,
  leviathan: `<path d="M56 16H128" stroke="${ink}" stroke-width="12"/><path d="M122 16h18" stroke="#c9cfca" stroke-width="5"/><path d="M134 4l21 12-21 12 6-12z" fill="#e0dccb"/><circle cx="38" cy="21" r="16" fill="#8a5a32"/><circle cx="38" cy="21" r="11" fill="none" stroke="#e2d5b3" stroke-width="3"/><circle cx="38" cy="21" r="4" fill="${ink}"/><rect x="62" y="24" width="38" height="11" rx="5" fill="#b5673a"/>`,
  gorynych: `<rect x="7" y="9" width="44" height="28" rx="11" fill="#5e7a3c"/><rect x="7" y="43" width="44" height="28" rx="11" fill="#5e7a3c"/><path d="M20 9v62M38 9v62" stroke="#d9a441" stroke-width="4"/><path d="M50 24h38M50 56h38" stroke="${ink}" stroke-width="8"/><path d="M86 17l14-3v20l-14-3zM86 49l14-3v20l-14-3z" fill="#b98d3e"/><path d="M100 24l14-9-3 9 5 5-9 4zM100 56l14-9-3 9 5 5-9 4z" fill="#ffb03a"/>`,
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
/** Рамка редкости. */
export const shade = (i: Item) => (ITEMS[i.id].kind === 'gun' ? ` r${quality(i.trim)}` : i.trim?.named ? ' rare' : '');
/** Замок на вещи, которую пока не продают. */
export const PADLOCK = '<svg viewBox="0 0 16 16"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg>';
export interface Mark { price?: string; off?: boolean; /** Сколько очков репутации не хватает. */ lock?: number }
const at = (i: { x: number; y: number }, [w, h]: Size) => `left:calc(var(--c)*${i.x});top:calc(var(--c)*${i.y});width:calc(var(--c)*${w});height:calc(var(--c)*${h})`;
/** Сетка с предметами. name говорит, чья она: trunk, goods, guns, stash или loot. */
export function grid(name: string, list: Item[], size: Size, chosen: number | null, note: (i: Item) => Mark = () => ({})): string {
  return `<div class="cells" data-grid="${name}" style="--w:${size[0]};--h:${size[1]}">${list.map((i) => { const m = note(i), b = box(i.id, i.rot), tag = cells(i.id, i.rot).reduce((a, c) => (c[1] > a[1] || (c[1] === a[1] && c[0] > a[0]) ? c : a), [0, 0]), own = i.contract !== undefined || i.quest !== undefined; return `<button class="it${chosen === i.uid ? ' sel' : ''}${m.off ? ' poor' : ''}${m.lock ? ' shut' : ''}${own ? ' tied' : ''}${shade(i)}" data-uid="${i.uid}" style="${at(i, b)}" aria-label="${itemName(i)}${qty(i) > 1 ? `, ${qty(i)} шт.` : ''}">${art(i.id, i.rot)}${qty(i) > 1 ? `<b class="pile">${qty(i)}</b>` : ''}${m.lock ? `<i class="lock">${PADLOCK}ещё ${m.lock}</i>` : ''}${m.price ? `<em style="right:calc(var(--c)*${b[0] - 1 - tag[0]} + 3px);bottom:calc(var(--c)*${b[1] - 1 - tag[1]} + 3px)">${m.price}</em>` : ''}</button>`; }).join('')}</div>`;
}

export interface Held { from: string; item: Item }
/** Перетаскивание между клетками и слотами машины. Прямоугольный предмет стоит или лежит, квадратный не вращается. Колесо и R поворачивают то, что в руке, правая кнопка ставит, покупает или перекладывает вещь сразу. */
export class Drag {
  private held: (Held & { ghost: HTMLElement; dx: number; dy: number; sx: number; sy: number; moved: boolean; id: number }) | null = null; private mx = 0; private my = 0; private last = { uid: -1, t: 0 }; private lastPart = { key: '', t: 0 };
  constructor(private root: HTMLElement, private cb: { find: (grid: string, uid: number) => Item | undefined; look: (grid: string) => { list: Item[]; size: Size } | null; pick: (h: Held) => void; quick: (h: Held) => void; /** Правая кнопка. */ use: (h: Held) => void; drop: (h: Held, to: string, at?: { x: number; y: number; rot: number }) => void; /** Подходит ли предмет к слоту. */ suits: (id: ItemId, slot: string) => boolean; /** Деталь бросили на машину или выбрали двойным щелчком. */ part: (key: string) => void }) {
    root.addEventListener('dragstart', (e) => e.preventDefault());
    root.addEventListener('pointerdown', (e) => {
      if (this.held) return;
      const tile = (e.target as HTMLElement).closest<HTMLElement>('[data-part]'); if (tile && !e.button) { this.lift(tile, e); return; } if (tile && e.button === 2) { e.preventDefault(); const key = tile.dataset.part!; setTimeout(() => this.cb.part(key)); return; }
      const el = (e.target as HTMLElement).closest<HTMLElement>('.it'), from = el?.closest<HTMLElement>('[data-grid]')?.dataset.grid; if (!el || !from) return;
      const item = this.cb.find(from, +el.dataset.uid!); if (!item) return; e.preventDefault();
      if (e.button === 2) { this.cb.use({ from, item: { ...item } }); return; }
      if (e.button) return;
      const slot = !el.closest('.cells'), c = slot ? 42 : this.size(el), r = el.getBoundingClientRect(), ghost = document.createElement('div'); ghost.className = 'ghost'; ghost.style.setProperty('--c', `${c}px`); this.mx = e.clientX; this.my = e.clientY;
      this.held = { from, item: { ...item }, ghost, dx: slot ? box(item.id, 0)[0] / 2 : (e.clientX - r.left) / c, dy: slot ? box(item.id, 0)[1] / 2 : (e.clientY - r.top) / c, sx: e.clientX, sy: e.clientY, moved: false, id: e.pointerId };
    });
    addEventListener('pointermove', (e) => { const h = this.held; if (!h || e.pointerId !== h.id) return; this.mx = e.clientX; this.my = e.clientY; if (!h.moved && Math.hypot(e.clientX - h.sx, e.clientY - h.sy) > 5) { h.moved = true; document.body.append(h.ghost); this.paint(); this.mark((s) => this.cb.suits(h.item.id, s)); } if (h.moved) this.show(); });
    addEventListener('pointerup', (e) => {
      const h = this.held; if (!h || e.pointerId !== h.id || e.button) return; const spot = h.moved ? this.over() : null; this.stop();
      if (h.moved) { if (spot) this.cb.drop(h, spot.name, spot.at); return; }
      const now = performance.now(), twice = this.last.uid === h.item.uid && now - this.last.t < 380; this.last = { uid: h.item.uid, t: now }; if (twice || e.shiftKey) this.cb.quick(h); else this.cb.pick(h);
    });
    addEventListener('pointercancel', () => this.stop());
    root.addEventListener('contextmenu', (e) => e.preventDefault());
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
  private size(el: HTMLElement) { return el.closest<HTMLElement>('.cells')!.clientWidth / +el.closest<HTMLElement>('.cells')!.style.getPropertyValue('--w'); }
  private turn() { const h = this.held; if (!h?.moved || turns(h.item.id) < 2) return; h.item.rot = spin(h.item.id, h.item.rot + 1); [h.dx, h.dy] = [h.dy, h.dx]; this.paint(); this.show(); }
  private paint() { const h = this.held!, [w, b] = box(h.item.id, h.item.rot); h.ghost.style.width = `calc(var(--c)*${w})`; h.ghost.style.height = `calc(var(--c)*${b})`; h.ghost.innerHTML = art(h.item.id, h.item.rot) + (qty(h.item) > 1 ? `<b class="pile">${qty(h.item)}</b>` : ''); }
  private over(): { name: string; at?: { el: HTMLElement; x: number; y: number; rot: number } } | null {
    const h = this.held!, slot = this.slotAt((s) => this.cb.suits(h.item.id, s)); if (slot) return { name: slot === 'car' ? 'car' : `slot:${slot}` };
    for (const el of this.root.querySelectorAll<HTMLElement>('.cells')) {
      const r = el.getBoundingClientRect(); if (this.mx < r.left - 8 || this.mx > r.right + 8 || this.my < r.top - 8 || this.my > r.bottom + 8) continue;
      const c = r.width / +el.style.getPropertyValue('--w'); return { name: el.dataset.grid!, at: { el, x: Math.round((this.mx - r.left) / c - h.dx), y: Math.round((this.my - r.top) / c - h.dy), rot: h.item.rot } };
    }
    return null;
  }
  private clear() { this.root.querySelectorAll('.spot').forEach((e) => e.remove()); }
  private show() {
    const h = this.held!, c = parseFloat(h.ghost.style.getPropertyValue('--c')); h.ghost.style.transform = `translate(${this.mx - h.dx * c}px,${this.my - h.dy * c}px)`; this.clear();
    const to = this.over(), o = to?.at; if (!to || !o) return; const look = this.cb.look(to.name); if (!look) { const s = document.createElement('i'); s.className = 'spot all'; o.el.append(s); return; }
    const ok = fits(look.list, look.size, h.item.id, o.x, o.y, o.rot, to.name === h.from ? h.item.uid : -1);
    // Такой же предмет ложится в стопку: подсвечиваем её целиком.
    const pile = ok ? undefined : under(look.list, h.item, o.x, o.y, o.rot); if (pile) { const s = document.createElement('i'); s.className = 'spot onto'; s.style.cssText = at(pile, box(pile.id, pile.rot)); o.el.append(s); return; }
    for (const [x, y] of cells(h.item.id, o.rot)) { const u = x + o.x, v = y + o.y; if (u < 0 || v < 0 || u >= look.size[0] || v >= look.size[1]) continue; const s = document.createElement('i'); s.className = `spot${ok ? '' : ' no'}`; s.style.cssText = at({ x: u, y: v }, [1, 1]); o.el.append(s); }
  }
}
