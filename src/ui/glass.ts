/**
 * Приборы на дороге для Switch. Смысл считает hud.ts, как и в браузере, но пишет его в дерево Ghost, а этот файл рисует дерево на одном холсте.
 * Редкое (таблички, шкалы, компас) лежит на готовых слоях, каждый кадр рисуются только прицел и подписи над машинами.
 */
import { Ghost, svg, type Leaf } from './ghost';
import { angle } from './dials';

type Ctx = OffscreenCanvasRenderingContext2D;
const NUM = '"PT Sans Narrow",sans-serif', BOLD = '"PT Sans Narrow Bold","PT Sans Narrow",sans-serif', TITLE = 'Oranienbaum,serif';
const BRASS = '#b98d3e', GOLD = '#f0c455', BONE = '#efe6cf', DIM = '#b3ab96', RED = '#d8452e', DARK = 'rgba(37,38,31,.9)', INK = '#2b2318';
const W = 1280, H = 720, DIAL = 184, px = (s: string | undefined) => parseFloat(s ?? '0') || 0, share = (s: string | undefined) => Math.max(0, Math.min(1, px(s)));
const TONE: Record<string, string> = { gold: GOLD, bad: '#ff9478', quest: '#9fe0d2' };
const LIFE: Record<string, string> = { ally: '#a9c46a', company: '#5fb0d0', british: '#c96a55', prospectors: '#d9b45a', civil: BONE };
const sheet = (w: number, h: number) => { const c = new OffscreenCanvas(w, h); return { c, x: c.getContext('2d') as Ctx }; };

interface Style { size: number; color: string; bold?: boolean; shade?: boolean }
interface Word { text: string; w: number; s: Style; key?: boolean }
interface Text { rows: { words: Word[]; w: number; h: number }[]; w: number; h: number }

export class Glass {
  private view: CanvasRenderingContext2D; private plate = sheet(W, H); private dial = sheet(DIAL, DIAL); private ring = sheet(DIAL, DIAL); private ringKey = ''; private sign = ''; private shown = false; private widths = new Map<string, number>(); private wait = 0;
  constructor(private el: HTMLCanvasElement, private hud: Ghost, private labels: Ghost, private toasts: Ghost, private map: OffscreenCanvas) { el.width = W; el.height = H; this.view = el.getContext('2d')!; el.style.display = 'none'; }

  /** Раз за кадр. Пока приборы не нужны, холста на странице нет. */
  frame(dt: number, on: boolean, aiming: boolean) {
    if (on !== this.shown) { this.shown = on; this.el.style.display = on ? 'block' : 'none'; this.sign = ''; } if (!on) return;
    if ((this.wait -= dt) <= 0) { this.wait = 0.08; this.panel(); this.compass(); }
    // Одна команда вместо очистки и рисования: Brewser после каждой команды холста делает свою работу.
    const top = this.live; top.x.clearRect(0, 0, W, H); top.x.drawImage(this.plate.c, 0, 0); top.x.drawImage(this.dial.c, W - DIAL - 4, 4); if (!this.labels.hidden) this.marks(top.x, aiming);
    this.view.globalCompositeOperation = 'copy'; this.view.drawImage(top.c, 0, 0);
  }
  private live = sheet(W, H);

  // ---------- текст ----------
  private font(x: Ctx, s: Style) { x.font = `${s.size}px ${s.bold ? BOLD : NUM}`; }
  private width(x: Ctx, t: string, s: Style) { const k = `${s.size}${s.bold ? 'b' : ''}${t}`; let w = this.widths.get(k); if (w === undefined) { if (this.widths.size > 900) this.widths.clear(); this.font(x, s); w = x.measureText(t).width; this.widths.set(k, w); } return w; }
  /** Разбивает содержимое элемента на строки. Знает жирный шрифт, мелкий, клавиши, переносы и блоки. */
  private lay(x: Ctx, e: Ghost, max: number, base: Style, lead: number): Text {
    const rows: Text['rows'] = [{ words: [], w: 0, h: lead }], next = (h = lead) => { if (rows.at(-1)!.words.length) rows.push({ words: [], w: 0, h }); else rows.at(-1)!.h = h; };
    const put = (word: Word) => { let r = rows.at(-1)!; if (r.w + word.w > max && r.words.length) { next(); r = rows.at(-1)!; if (word.text === ' ') return; } if (word.text === ' ' && !r.words.length) return; r.words.push(word); r.w += word.w; };
    const walk = (list: Leaf[], s: Style) => {
      for (const k of list) {
        if (typeof k === 'string') { for (const t of k.split(/([ \n]+)/)) if (t) { const v = /^[ \n]+$/.test(t) ? ' ' : t; put({ text: v, w: this.width(x, v, s), s }); } continue; }
        if (k.hidden || k.tag === 'i' || k.tag === 'svg') continue; if (k.tag === 'br') { next(); continue; }
        if (k.tag === 'kbd') { const q = { size: s.size - 1, color: INK, bold: true }, t = k.textContent; put({ text: t, w: this.width(x, t, q) + 18, s: q, key: true }); continue; }
        const q: Style = { ...s }; if (k.tag === 'b') q.bold = true; for (const c in TONE) if (k.is(c)) q.color = TONE[c]!; if (k.tag === 'small') { q.size = Math.round(s.size * 0.74); q.color = DIM; }
        const block = k.tag === 'div' || k.tag === 'p' || k.tag === 'small' || !!k.parent?.is('tag'); if (k.parent?.id === 'stock' && rows.at(-1)!.words.length) put({ text: ' ', w: 12, s }); if (block) next(); walk(k.kids, q); if (block) next();
      }
    };
    walk(e.kids, base); if (!rows.at(-1)!.words.length) rows.pop(); return { rows, w: Math.ceil(Math.max(0, ...rows.map((r) => r.w))), h: rows.reduce((n, r) => n + r.h, 0) };
  }
  /** Печатает строки: side 0 от левого края, 0.5 по центру, 1 от правого. */
  private print(x: Ctx, t: Text, left: number, top: number, room: number, side = 0) {
    x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    for (const r of t.rows) {
      let u = left + (room - r.w) * side; const y = top + r.h / 2;
      for (const w of r.words) {
        if (w.text !== ' ') { if (w.key) { x.fillStyle = BONE; x.beginPath(); x.roundRect(u + 2, y - w.s.size * 0.72, w.w - 4, w.s.size * 1.44, 3); x.fill(); } this.font(x, w.s); this.word(x, w.text, u + (w.key ? 9 : 0), y + w.s.size * 0.34, w.s.color, !w.key && w.s.shade !== false); } u += w.w;
      }
      top += r.h;
    }
  }
  private word(x: Ctx, t: string, u: number, v: number, color: string, shade = true) { if (shade) { x.fillStyle = 'rgba(0,0,0,.65)'; x.fillText(t, u, v + 1); } x.fillStyle = color; x.fillText(t, u, v); }
  private one(x: Ctx, t: string, s: Style, u: number, v: number, side = 0) { const w = this.width(x, t, s); this.font(x, s); x.textAlign = 'left'; this.word(x, t, u - w * side, v, s.color, s.shade !== false); }
  private card(x: Ctx, u: number, v: number, w: number, h: number, fill = DARK, edge = '') { x.fillStyle = fill; x.beginPath(); x.roundRect(u, v, w, h, 2); x.fill(); if (edge) { x.fillStyle = edge; x.fillRect(u, v, 4, h); } }
  private get(id: string) { return Ghost.byId(this.hud, id)!; }

  // ---------- редкое ----------
  private panel() {
    const hud = this.hud, tags = ['tMoney', 'tDay', 'tLvl', 'tStock', 'tJobs'].map((id) => this.get(id)).filter((e) => e.is('on')), k = (id: string) => share(this.get(id).style['--k'] ?? '1').toFixed(2), boss = this.get('boss'), car = Ghost.find(hud, 'car')!;
    const chat = this.get('chat').children.filter((e) => !e.is('old')), fix = this.get('prompt').querySelector('.fix'), xp = px(this.get('xp').style.width), part = (e: Ghost): string => `${e.style.fill ?? ''}${e.style.stroke ?? ''}${e.style.strokeWidth ?? ''}${e.children.map(part).join()}`, hurt = part(car);
    const guns = this.get('guns'), arms = guns.children.map((g) => `${g.className}${g.textContent}${g.querySelector('.ico i')?.style.height}${g.querySelector('u')?.style['--k']}`).join('|');
    const sign = [tags.map((e) => e.textContent).join('|'), xp.toFixed(0), k('hpBar'), k('fuelBar'), this.get('hpBar').className, this.get('fuelBar').className, this.get('hpn').textContent, this.get('fueln').textContent, hurt, arms, this.get('hint').textContent, this.get('prompt').textContent, fix?.style['--k'], this.get('goal').textContent, this.get('town').textContent, chat.map((e) => e.textContent).join('|'), this.toasts.children.map((e) => e.className + e.textContent).join('|'), boss.hidden ? '' : `${boss.className}${boss.textContent}${boss.querySelector('.bar i')?.style.width}`].join('¦');
    if (sign === this.sign) return; this.sign = sign; const x = this.plate.x; x.clearRect(0, 0, W, H);
    // Таблички слева сверху.
    let y = 10; for (const e of tags) { const t = this.lay(x, e, 206, { size: 14, color: BONE }, 19), bar = e.id === 'tLvl', h = t.h + 7 + (bar ? 9 : 0), big = e.id === 'tMoney'; if (big && t.rows[0]) for (const w of t.rows[0].words) if (w.s.bold) { w.s = { size: 20, color: GOLD, bold: true }; w.w = this.width(x, w.text, w.s); } this.card(x, 10, y, Math.max(big ? 100 : 0, bar ? 142 : 0, t.w + 24), h, DARK, BRASS); this.print(x, t, 24, y + 3, t.w); if (bar) { x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(24, y + t.h + 5, 120, 5); x.fillStyle = BONE; x.fillRect(24, y + t.h + 5, 1.2 * Math.min(100, xp), 5); } y += h + 4; }
    this.strip(x, car, +k('hpBar'), +k('fuelBar'));
    // Подсказка или полоса громадины.
    if (!boss.hidden) {
      const [name, bar, note] = boss.children; x.font = `21px ${TITLE}`; x.textAlign = 'center'; this.word(x, name!.textContent, W / 2, 70, BONE); x.textAlign = 'left'; x.fillStyle = '#14191a'; x.fillRect(384, 78, 512, 9); x.strokeStyle = BRASS; x.lineWidth = 2; x.strokeRect(384, 78, 512, 9); x.fillStyle = boss.is('bare') ? RED : '#6d6a60'; x.fillRect(385, 79, 5.1 * Math.min(100, px(bar!.querySelector('i')!.style.width)), 7); this.one(x, note!.textContent, { size: 14, color: '#ffe48a', bold: true }, W / 2, 104, 0.5);
    } else { const t = this.lay(x, this.get('hint'), 496, { size: 15, color: BONE }, 22); if (t.w) { this.card(x, W / 2 - t.w / 2 - 12, 54, t.w + 24, t.h + 8, 'rgba(37,38,31,.8)'); this.print(x, t, W / 2 - t.w / 2, 58, t.w, 0.5); } }
    const p = this.lay(x, this.get('prompt'), 900, { size: 18, color: BONE }, 26); if (p.w) { const w = p.w + 28, u = W / 2 - w / 2; this.card(x, u, 641, w, 39, 'rgba(37,38,31,.93)'); x.fillStyle = BRASS; x.fillRect(u, 677, w, 3); if (fix) { x.fillStyle = '#f6e6b4'; x.fillRect(u, 677, w * share(fix.style['--k']), 3); } this.print(x, p, u + 14, 645, p.w); }
    // Цель и ближайший город слева от компаса.
    const ends = [this.get('goal'), this.get('town')].filter((e) => e.kids.length); ends.forEach((e, i) => {
      const b = e.children[0]!.textContent, name = e.kids.filter((q) => typeof q === 'string').join(''), n: Style = { size: 13, color: DIM }, d: Style = { size: 16, color: e.id === 'town' ? '#8fd0e0' : GOLD, bold: true }, w = Math.max(this.width(x, name, n), this.width(x, b, d)) + 29, v = ends.length > 1 ? 63 + i * 60 : 79; x.fillStyle = 'rgba(28,29,24,.9)'; x.beginPath(); x.roundRect(1108 - w, v, w, 37, 3); x.fill(); x.strokeStyle = BRASS; x.lineWidth = 1; x.stroke(); this.one(x, b, d, 1088, v + 16, 1); this.one(x, name, n, 1088, v + 31, 1);
    });
    this.guns(x, guns);
    let low = 708; for (const e of [...chat].reverse()) { const t = this.lay(x, e, 252, { size: 14, color: BONE }, 18), b = e.children[0]; if (b && t.rows[0]) { let left = b.textContent.trim().split(/\s+/).length; for (const r of t.rows) for (const q of r.words) if (left > 0 && q.s.bold) { q.s = { ...q.s, color: b.style.color ?? BONE }; if (q.text !== ' ') left--; } } low -= t.h + 6; this.card(x, 1000, low, 270, t.h + 6, 'rgba(37,38,31,.85)'); this.print(x, t, 1009, low + 3, 252); low -= 3; }
    low = 706; for (const e of [...this.toasts.children].reverse()) { const t = this.lay(x, e, 306, { size: 14, color: BONE }, 19), bad = e.is('bad'), good = e.is('good'); low -= t.h + 8; this.card(x, 10, low, t.w + 24, t.h + 8, bad ? 'rgba(110,40,26,.95)' : good ? 'rgba(63,82,40,.95)' : 'rgba(37,38,31,.94)', bad ? RED : good ? '#a9c46a' : BRASS); this.print(x, t, 24, low + 4, t.w); low -= 6; }
  }
  /** Верхняя планка: прочность, машина сверху, топливо. */
  private strip(x: Ctx, car: Ghost, hp: number, fuel: number) {
    const g = x.createLinearGradient(0, 0, 0, 32); g.addColorStop(0, '#3b3225'); g.addColorStop(1, '#211c14'); x.fillStyle = g; x.strokeStyle = BRASS; x.lineWidth = 1; x.beginPath(); x.roundRect(441.5, -8, 397, 39, 7); x.fill(); x.stroke();
    const scale = (u: number, k: number, color: string, right: boolean) => { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(u, 10, 104, 13); x.fillStyle = color; for (let i = 0; i < 10; i++) { const n = right ? 9 - i : i, f = Math.min(1, k * 10 - i); if (f > 0) x.fillRect(u + 2 + n * 10 + (right ? 8 * (1 - f) : 0), 12, 8 * f, 9); } };
    scale(453, hp, this.get('hpBar').is('alarm') ? '#e5533a' : '#9ccf4a', true); scale(723, fuel, this.get('fuelBar').is('alarm') ? '#e5533a' : '#5fb0d0', false);
    this.one(x, this.get('hpn').textContent, { size: 20, color: '#b9dc78', bold: true }, 582, 24, 0.5); const f = this.get('fueln'), n = f.kids.filter((q) => typeof q === 'string').join(''), w = this.width(x, n, { size: 20, color: '', bold: true }), u = f.children[0]?.textContent ?? ''; this.one(x, n, { size: 20, color: '#8fd0e0', bold: true }, 698 - w / 2 - 4, 24); this.one(x, u, { size: 12, color: u.length > 1 ? '#e5533a' : '#8fd0e0', bold: true }, 698 + w / 2 - 2, 24);
    x.fillStyle = '#211c14'; x.beginPath(); x.roundRect(607.5, -8, 65, 51, 6); x.fill(); x.stroke(); x.save(); x.translate(613, 3); x.scale(54 / 116, 54 / 116); x.translate(0, -1); svg(x, car, (e, ink) => { if (e.tag === 'path') { ink.fill = 'none'; ink.round = true; } if (e.is('hull')) ink.fill = '#3a372e'; if (e.style.fill) ink.fill = e.style.fill; if (e.style.stroke) { ink.stroke = e.style.stroke; ink.width = px(e.style.strokeWidth); } }); x.restore();
  }
  /** Столбик орудий у правого края. */
  private guns(x: Ctx, list: Ghost) {
    const all = list.children, tall = (g: Ghost) => (g.is('rush') ? 36 : 48); let y = 360 - (all.reduce((n, g) => n + tall(g) + 4, -4)) / 2;
    for (const g of all) {
      const h = tall(g), rush = g.is('rush'), wide = rush ? 65 : 56, off = g.is('off'); x.globalAlpha = off ? 0.75 : 1; const bg = x.createLinearGradient(1208, 0, 1280, 0); bg.addColorStop(0, '#8d6630'); bg.addColorStop(1, '#3b2c17'); x.fillStyle = bg; x.beginPath(); x.roundRect(1208, y, 76, h, 4); x.fill();
      x.fillStyle = off ? '#5b5a50' : g.is('go') ? '#ffe08a' : '#d79a35'; x.fillRect(1212, y + 3, wide, h - 6); const pic = g.querySelector('svg'); if (pic) { const [, , vw = 60, vh = 40] = (pic.attrs.viewBox ?? '').split(' ').map(Number), k = Math.min(50 / vw, 32 / vh); x.save(); x.translate(1212 + (wide - vw * k) / 2, y + (h - vh * k) / 2); x.scale(k, k); svg(x, pic); x.restore(); }
      const heat = (px(g.querySelector('.ico i')?.style.height) / 100) * (h - 6); if (heat > 0) { x.fillStyle = 'rgba(168,40,28,.6)'; x.fillRect(1212, y + h - 3 - heat, wide, heat); }
      const key = g.querySelector('kbd')?.textContent ?? '', ks: Style = { size: 11, color: BONE, bold: true, shade: false }; x.fillStyle = 'rgba(28,29,24,.82)'; x.fillRect(1212, y + 3, this.width(x, key, ks) + 8, 14); this.one(x, key, ks, 1216, y + 14);
      const low = g.is('low'), n = g.querySelector('b'); if (n) this.one(x, n.textContent, { size: 16, color: low ? '#ffb09a' : '#fff', bold: true }, 1267, y + h - 7, 1); const u = g.querySelector('u'); if (u) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(1271, y + 3, 6, h - 6); const k = 40 * share(u.style['--k']); x.fillStyle = low ? RED : '#9ccf4a'; x.fillRect(1272, y + h - 4 - k, 4, k); }
      x.globalAlpha = 1; y += h + 4;
    }
  }
  /** Компас: обод рисуется один раз на машину, потом меняются карта, стрелка и число. */
  private compass() {
    const face = this.get('dSpeed').querySelector('svg'); if (!face) return; const spd = this.get('spd').textContent, turn = Ghost.byId(face, 'spdN')?.style.transform ?? '', key = `${face.children.length}${face.querySelector('.ticks')?.children.length}${face.children[4]?.attrs.d}`;
    const brass = (x: Ctx) => { const g = x.createLinearGradient(0, 0, 160, 160); g.addColorStop(0, '#e3c27a'); g.addColorStop(0.35, '#a87c38'); g.addColorStop(0.6, '#7a5626'); g.addColorStop(1, '#c29a52'); return g; }, part = (x: Ctx, only: (e: Ghost, i: number) => boolean) => { const g = new Ghost('g'); g.kids = face.children.filter(only); x.save(); x.scale(1.1, 1.1); const b = brass(x); svg(x, g, (e, ink) => { if (e.is('plate')) ink.fill = '#ddcfa9'; if (e.is('ticks')) ink.stroke = INK; if (e.id === 'spdN') ink.fill = '#9c2f1e'; if (ink.fill === 'url(#brass)') ink.fill = b as unknown as string; if (ink.stroke === 'url(#brass)') ink.stroke = b as unknown as string; }); x.restore(); };
    if (key !== this.ringKey) { this.ringKey = key; const r = this.ring.x; r.clearRect(0, 0, DIAL, DIAL); part(r, (e, i) => e.id !== 'spdN' && e.tag !== 'text' && i < face.children.findIndex((q) => q.id === 'spdN')); }
    const x = this.dial.x; x.clearRect(0, 0, DIAL, DIAL); x.drawImage(this.ring.c, 0, 0); x.save(); x.beginPath(); x.arc(88, 88, 60, 0, 7); x.clip(); x.drawImage(this.map, 28, 28, 120, 120); x.restore();
    x.save(); x.translate(88, 88); x.rotate(((px(turn.replace('rotate(', '')) || (turn ? 0 : angle(0))) * Math.PI) / 180); x.translate(-88, -88); part(x, (e) => e.id === 'spdN'); x.restore(); const at = face.children.findIndex((q) => q.id === 'spdN'); part(x, (e, i) => i > at && e.tag !== 'text'); this.one(x, spd, { size: 22, color: BONE, bold: true, shade: false }, 88, 168, 0.5);
  }

  // ---------- каждый кадр ----------
  private spot(e: Ghost) { const m = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(e.style.transform ?? ''); return m ? ([+m[1]!, +m[2]!] as const) : null; }
  private marks(x: Ctx, aiming: boolean) {
    const now = performance.now();
    for (const e of this.labels.children) {
      if (e.is('pop')) { const age = (now - +(e.dataset.born ?? -1e9)) / 800; if (age > 1 || !e.kids.length) continue; const s: Style = e.is('own') ? { size: 23, color: '#ff7a5e' } : e.is('crit') ? { size: 25, color: GOLD } : e.is('weak') ? { size: 15, color: '#d0c8b4' } : { size: 20, color: BONE }; x.globalAlpha = 1 - age; this.one(x, e.textContent, { ...s, bold: true }, px(e.style.left), px(e.style.top) + s.size - 46 * age, 0.5); x.globalAlpha = 1; continue; }
      if (e.hidden) continue; const at = this.spot(e); if (!at) continue; const [u, v] = at;
      if (e.is('foe')) {
        const hot = e.is('hot'), calm = e.is('calm'), name = e.querySelector('span')!.textContent, note = e.querySelector('small')!.textContent, bar = e.querySelector('.bar i'); let y = v; if (note) { this.edge(x, note, { size: 15, color: '#ffe48a', bold: true }, u, y - 4); y -= 17; }
        if (!calm && bar) { const h = hot ? 8 : 6; y -= h + 2; x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(u - 58, y, 116, h); x.fillStyle = Object.entries(LIFE).find(([n]) => e.is(n))?.[1] ?? RED; x.fillRect(u - 58, y, 1.16 * Math.min(100, px(bar.style.width)), h); y -= 2; } this.edge(x, name, { size: 16, color: hot ? '#ff8a70' : BONE }, u, y - 4);
      } else if (e.is('bubble')) { const t = this.lay(x, e, 246, { size: 17, color: INK, bold: true, shade: false }, 21), w = t.w + 24, h = t.h + 16; x.fillStyle = 'rgba(239,229,202,.95)'; x.beginPath(); x.roundRect(u - w / 2, v - h, w, h, 4); x.fill(); x.fillStyle = e.children[0]?.style.borderColor ?? BONE; x.fillRect(u - w / 2 + 2, v - 4, w - 4, 4); this.print(x, t, u - t.w / 2, v - h + 6, t.w, 0.5); }
      else if (e.is('seg')) { const on = e.is('on'), k = share(e.style['--k'] ?? '1'); x.lineWidth = 4; x.strokeStyle = 'rgba(20,25,26,.65)'; x.beginPath(); x.arc(u, v, on ? 13 : 10, 0, 7); x.stroke(); x.strokeStyle = '#ffcf5a'; x.beginPath(); x.arc(u, v, on ? 13 : 10, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.stroke(); x.fillStyle = '#ffcf5a'; x.fillRect(u - 2, v - 2, 4, 4); if (on) this.edge(x, e.textContent, { size: 16, color: '#ffe48a', bold: true }, u, v + 30); }
      else if (e.is('lead')) { x.beginPath(); x.arc(u, v, 6, 0, 7); x.fillStyle = 'rgba(229,83,58,.35)'; x.fill(); x.strokeStyle = RED; x.lineWidth = 2; x.stroke(); }
      else if (e.is('barrel')) { x.strokeStyle = GOLD; x.lineWidth = 2; x.strokeRect(u - 5, v - 5, 10, 10); }
      else if (e.is('ret') && aiming) { const heat = share(e.style['--heat']); x.lineWidth = 2; x.strokeStyle = e.is('hot') ? RED : e.is('on') ? GOLD : 'rgba(255,255,255,.65)'; x.beginPath(); x.arc(u, v, 14, 0, 7); x.stroke(); if (heat > 0.02) { x.strokeStyle = 'rgba(229,83,58,.85)'; x.lineWidth = 4; x.beginPath(); x.arc(u, v, 10, -Math.PI / 2, -Math.PI / 2 + heat * Math.PI * 2); x.stroke(); } x.fillStyle = '#fff'; x.fillRect(u - 2, v - 2, 4, 4); }
    }
  }
  /** Надпись с тёмным контуром: видна и на песке, и на небе. */
  private edge(x: Ctx, t: string, s: Style, u: number, v: number) { const w = this.width(x, t, s); this.font(x, s); x.textAlign = 'left'; x.fillStyle = '#1c1710'; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) x.fillText(t, u - w / 2 + a, v + b); x.fillStyle = s.color; x.fillText(t, u - w / 2, v); }
}
