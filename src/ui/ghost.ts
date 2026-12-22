/**
 * Дерево элементов без браузера, только для сборки Switch. Brewser после любой правки страницы заново верстает и рисует её целиком,
 * поэтому приборы на дороге живут в таком дереве, а на экран их переносит src/ui/glass.ts. Здесь ровно то, чем пользуется hud.ts.
 */
export type Leaf = Ghost | string;
const ONE = /<(\/?)([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/gi, VOID = new Set(['br']);
const plain = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(+n)).replace(/&(amp|lt|gt|quot|nbsp);/g, (_, n: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' })[n]!);

const memo = new Map<string, Ghost>();
export class Ghost {
  kids: Leaf[] = []; parent: Ghost | null = null; attrs: Record<string, string> = {}; dataset: Record<string, string> = {}; hidden = false; offsetWidth = 0; private names = new Set<string>(); private source: string | null = null;
  style: Record<string, string> & { setProperty(k: string, v: string): void };
  constructor(readonly tag = 'div') { const s = {} as Record<string, string>; Object.defineProperty(s, 'setProperty', { value: (k: string, v: string) => { s[k] = v; } }); this.style = s as Ghost['style']; }
  get id() { return this.attrs.id ?? ''; }
  get className() { return [...this.names].join(' '); }
  set className(v: string) { this.names = new Set(v.split(/\s+/).filter(Boolean)); }
  classList = { add: (n: string) => { this.names.add(n); }, remove: (n: string) => { this.names.delete(n); }, contains: (n: string) => this.names.has(n), toggle: (n: string, on = !this.names.has(n)) => { if (on) this.names.add(n); else this.names.delete(n); return on; } };
  is(n: string) { return this.names.has(n); }
  get children(): Ghost[] { return this.kids.filter((k): k is Ghost => typeof k !== 'string'); }
  get firstChild(): Ghost | null { return this.children[0] ?? null; } get firstElementChild(): Ghost | null { return this.children[0] ?? null; } get lastElementChild(): Ghost | null { return this.children.at(-1) ?? null; }
  append(...list: Leaf[]) { for (const k of list) { if (typeof k !== 'string') { k.remove(); k.parent = this; } this.kids.push(k); } }
  remove() { const p = this.parent; if (p) p.kids = p.kids.filter((k) => k !== this); this.parent = null; }
  get textContent(): string { return this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); }
  set textContent(v: string) { this.kids = v ? [v] : []; this.source = null; }
  set innerHTML(html: string) {
    if (html === this.source) return; this.source = html; for (const k of this.children) k.parent = null; this.kids = []; let at: Ghost = this;
    for (const m of html.matchAll(ONE)) {
      if (m[5] !== undefined) { if (at !== this || m[5].trim()) at.kids.push(plain(m[5])); continue; } const tag = m[2]!.toLowerCase(); if (m[1]) { if (at !== this) at = at.parent!; continue; }
      const e = new Ghost(tag); for (const a of m[3]!.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) { const k = a[1]!, v = plain(a[2] ?? ''); if (k === 'class') e.className = v; else if (k === 'hidden') e.hidden = true; else if (k === 'style') for (const r of v.split(';')) { const i = r.indexOf(':'); if (i > 0) e.style[r.slice(0, i).trim()] = r.slice(i + 1).trim(); } else e.attrs[k] = v; }
      at.append(e); if (!m[4] && !VOID.has(tag)) at = e;
    }
  }
  /** Поиск по имени с памятью: дерево приборов почти не меняется, а спрашивают его десятки раз за кадр. */
  static byId(root: Ghost, id: string): Ghost | null { const k = memo.get(id); if (k && k.within(root)) return k; const e = root.querySelector(`#${id}`); if (e) memo.set(id, e); return e; }
  static find(root: Ghost, name: string) { return root.querySelector(`.${name}`); }
  private within(root: Ghost) { for (let e: Ghost | null = this; e; e = e.parent) if (e === root) return true; return false; }
  /** Понимает только «.класс», «тег», «#имя» и вложенность через пробел. */
  querySelector(q: string): Ghost | null {
    const [head, ...rest] = q.trim().split(/\s+/), fit = (e: Ghost) => (head![0] === '.' ? e.is(head!.slice(1)) : head![0] === '#' ? e.id === head!.slice(1) : e.tag === head);
    for (const c of this.children) { if (fit(c)) { const r = rest.length ? c.querySelector(rest.join(' ')) : c; if (r) return r; } const r = c.querySelector(q); if (r) return r; } return null;
  }
}

/** Рисует простой рисунок SVG: фигуры, заливку, обводку и повороты групп. look переопределяет цвета там, где их задаёт таблица стилей. */
const paths = new Map<string, Path2D>();
const path = (d: string) => { let p = paths.get(d); if (!p) { p = new Path2D(d); paths.set(d, p); } return p; };
export interface Ink { fill?: string; stroke?: string; width?: number; round?: boolean }
export function svg(x: OffscreenCanvasRenderingContext2D, e: Ghost, look: (e: Ghost, ink: Ink) => void = () => {}, base: Ink = {}) {
  for (const k of e.children) {
    const a = k.attrs, ink: Ink = { ...base }; if (a.fill) ink.fill = a.fill; if (a.stroke) ink.stroke = a.stroke; if (a['stroke-width']) ink.width = +a['stroke-width']; look(k, ink);
    if (k.tag === 'g') { x.save(); for (const t of (a.transform ?? '').matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) { const [p = 0, q = 0] = t[2]!.split(/[\s,]+/).map(Number); if (t[1] === 'translate') x.translate(p, q); else if (t[1] === 'rotate') x.rotate((p * Math.PI) / 180); else x.scale(p, q || p); } svg(x, k, look, ink); x.restore(); continue; }
    let p: Path2D; if (k.tag === 'path') p = path(a.d!); else if (k.tag === 'circle') p = path(`M${+a.cx! - +a.r!} ${a.cy}a${a.r} ${a.r} 0 1 0 ${2 * +a.r!} 0a${a.r} ${a.r} 0 1 0 ${-2 * +a.r!} 0z`);
    else if (k.tag === 'rect') { const w = +a.width!, h = +a.height!, X = +(a.x ?? 0), Y = +(a.y ?? 0), r = Math.min(+(a.rx ?? 0), w / 2, h / 2); p = path(r ? `M${X + r} ${Y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}z` : `M${X} ${Y}h${w}v${h}h${-w}z`); } else continue;
    if (ink.fill !== 'none') { x.fillStyle = ink.fill ?? '#000'; x.fill(p); }
    if (ink.stroke && ink.stroke !== 'none') { x.strokeStyle = ink.stroke; x.lineWidth = ink.width ?? 1; x.lineCap = ink.round ? 'round' : 'butt'; const dash = a['stroke-dasharray']; if (dash) x.setLineDash(dash.split(/[\s,]+/).map(Number)); x.stroke(p); if (dash) x.setLineDash([]); }
  }
}
