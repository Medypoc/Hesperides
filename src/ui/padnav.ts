/** Меню с геймпада: рамка выбора ходит по кнопкам стиком или крестовиной, внизу строка с подсказками. */
import type { Btn, Pad } from '../input/pad';
import type { Game } from '../sim/game';
import type { Screens } from './screens';
import { caps, pad as key, type PadKey } from './keys';
import { FRAME } from './hud';

type Open = NonNullable<Screens['open']>;
/** Экраны, которые листают LB и RB: в дороге и в городе. */
const ROAD: Open[] = ['map', 'journal', 'trunk', 'skills', 'menu'], TOWN: Open[] = ['map', 'journal', 'skills', 'menu'];
/** Что выбрано, когда экран только открылся. */
const FIRST: Record<Open, string[]> = {
  title: ['[data-act=play]'], menu: ['.dials input', '.panel button', '[data-act=close]'], dialog: ['.opts button'], defeat: ['.opts button'], ending: ['[data-act=close]'], map: [], loot: ['[data-act=lootAll]', '[data-act=lootEnd]'],
  town: ['.chatwith .opts button', '.shelf .it', '.shelf .tile', '.shelf button', '.crowd button', '.pages .on', 'footer .main'], trunk: ['.cells .it', '[data-act=close]'], journal: ['.panel button', '[data-act=close]'], skills: ['.plan .next', '.plan button', '[data-act=close]'],
};
const SCROLLS = '.log,.shelf,.panel,.say,.legend,.finale', NOT_NOW = 0.28;
const box = () => document.getElementById('screen')!;
const key4 = (e: HTMLElement) => (e.matches('.it') ? `.it[data-uid="${e.dataset.uid}"]` : e.dataset.vol ? `[data-vol=${e.dataset.vol}]` : e.dataset.rule ? `[data-rule=${e.dataset.rule}]` : e.dataset.act ? `[data-act="${CSS.escape(e.dataset.act)}"]` : '');
const off = (e: HTMLElement) => (e as HTMLButtonElement).disabled || !e.offsetWidth;
interface Spot { key: string; /** Родня: вещи из той же сетки. */ kin: string; x: number; y: number }

export class PadNav {
  private cur: HTMLElement | null = null; private last: Spot | null = null; /** Куда вернёт B из карточки или разговора. */ private home: (Spot & { zone: string }) | null = null;
  private open: Open | null = null; private lock = 0; private dir = ''; private wait = 0; private aim = { x: 0.5, y: 0.5 }; /** Вещь в руке. */ private carry: { x: number; y: number; c: number } | null = null;
  private bar = document.createElement('div'); private cross = document.createElement('div');
  constructor(private pad: Pad, private screens: Screens, private g: Game, private spin: (a: number) => void) { this.bar.id = 'padbar'; this.bar.hidden = true; this.cross.id = 'padcross'; this.cross.hidden = true; document.body.append(this.bar, this.cross); }

  /** Геймпад отложили или экран закрыт. */
  rest() { this.drop(false); this.cur?.classList.remove('pf'); this.cur = this.last = this.home = this.open = null; this.bar.hidden = this.cross.hidden = true; }

  step(dt: number) {
    const o = this.screens.open; if (!o) { if (this.open) this.rest(); return; }
    if (o !== this.open) { const auto = this.open === null && ['dialog', 'loot', 'town', 'defeat', 'ending'].includes(o); this.rest(); this.open = o; if (auto) this.lock = NOT_NOW; if (o === 'map') this.start(); }
    if (this.carry && !this.screens.carrying) this.carry = null;
    this.lock -= dt; const p = this.pad, ready = this.lock <= 0, hit = (b: Btn) => ready && p.hit(b);
    this.cross.hidden = o !== 'map'; if (o !== 'map') this.settle();
    const step = this.steer(dt); if (this.carry) this.haul(this.carry, step, hit, dt); else if (o === 'map') this.chart(hit, dt); else { if (step && ready) this.go(step); this.buttons(o, hit); }
    if (!this.screens.open) { this.rest(); return; }
    if (!this.carry) { if (p.right.y) this.scroll(p.right.y * dt * 1100); if (p.right.x) this.spin(p.right.x * dt * 2.6); }
    this.legend(this.screens.open);
  }

  // ---------- выбор ----------
  private all() { return [...box().querySelectorAll<HTMLElement>('button,input[type=range]')].filter((e) => !off(e)); }
  private find(l: string[]) { for (const q of l) { const e = [...box().querySelectorAll<HTMLElement>(q)].find((k) => !off(k)); if (e) return e; } return null; }
  /** Экран рисуется заново после каждого нажатия: находим ту же кнопку или ближайшую к прежнему месту. */
  private settle() {
    if (this.cur?.isConnected && !off(this.cur)) return; const l = this.last; let e: HTMLElement | null = null;
    if (l && !/opt:|talk:/.test(l.key)) { e = l.key ? this.find([l.key]) : null; if (!e && this.home) { this.back(); if (this.cur?.isConnected) return; } if (!e) { let best = 1e9; const kin = l.kin ? this.all().filter((k) => k.matches(l.kin)) : []; for (const k of kin.length ? kin : this.all()) { const r = k.getBoundingClientRect(), d = Math.hypot(r.x + r.width / 2 - l.x, r.y + r.height / 2 - l.y); if (d < best && !clipped(k, null)) { best = d; e = k; } } } }
    this.focus(e ?? this.find(FIRST[this.open!]) ?? this.all()[0] ?? null);
  }
  private focus(e: HTMLElement | null) {
    this.cur?.classList.remove('pf'); this.cur = e; if (!e) return; e.classList.add('pf'); e.scrollIntoView({ block: 'nearest' }); e.focus({ preventScroll: true }); this.last = spot(e); if (this.home && !e.closest(this.home.zone)) this.home = null; this.screens.peek(e);
  }
  /** Одно движение из стика и крестовины, с повтором при удержании. */
  private steer(dt: number): string {
    const p = this.pad, { x, y } = p.left, d = p.held('Up') ? 'u' : p.held('Down') ? 'd' : p.held('Left') ? 'l' : p.held('Right') ? 'r' : Math.max(Math.abs(x), Math.abs(y)) < 0.5 ? '' : Math.abs(x) > Math.abs(y) ? (x < 0 ? 'l' : 'r') : y < 0 ? 'u' : 'd';
    if (d !== this.dir) { this.dir = d; this.wait = 0.36; return d; } if (!d || (this.wait -= dt) > 0) return ''; this.wait = 0.1; return d;
  }
  private go(d: string) {
    if (this.cur instanceof HTMLInputElement && (d === 'l' || d === 'r')) return this.slide(this.cur, d === 'r');
    const a = this.cur?.getBoundingClientRect(); if (!a) return; const wide = d === 'l' || d === 'r', here = this.cur!.closest(SCROLLS); let best = 1e9, to: HTMLElement | null = null;
    for (const e of this.all()) {
      if (e === this.cur || clipped(e, here)) continue; const b = e.getBoundingClientRect(), gap = d === 'r' ? b.left - a.right : d === 'l' ? a.left - b.right : d === 'd' ? b.top - a.bottom : a.top - b.bottom, mid = (wide ? b.left + b.width / 2 - a.left - a.width / 2 : b.top + b.height / 2 - a.top - a.height / 2) * (d === 'r' || d === 'd' ? 1 : -1);
      if (mid < 4 || gap < -Math.min(wide ? a.width : a.height, wide ? b.width : b.height) / 2) continue; const side = wide ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right), skew = Math.abs(wide ? b.top + b.height / 2 - a.top - a.height / 2 : b.left + b.width / 2 - a.left - a.width / 2);
      if (wide && side > Math.max(0, gap) * 2 + 60) continue; const n = Math.max(0, gap) + side * 2.5 + skew * 0.15 + (e.closest(SCROLLS) === here ? 0 : 40); if (n < best) { best = n; to = e; }
    }
    if (to) this.focus(to); else if (d === 'u' || d === 'd') this.scroll(d === 'u' ? -90 : 90);
  }
  /** Влево и вправо двигают сам ползунок, а не рамку. */
  private slide(e: HTMLInputElement, up: boolean) { const was = e.value; if (up) e.stepUp(); else e.stepDown(); if (e.value === was) return; for (const n of ['input', 'change']) e.dispatchEvent(new Event(n, { bubbles: true })); }
  private scroll(n: number) { for (const e of box().querySelectorAll<HTMLElement>(SCROLLS)) if (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible') { e.scrollTop += n; return; } }

  // ---------- кнопки ----------
  private buttons(o: Open, hit: (b: Btn) => boolean) {
    const e = this.cur, thing = e && (e.matches('.it') || e.dataset.grid);
    if (hit('A') && e) this.press(e);
    else if (hit('B')) this.leave(o);
    else if (hit('X') && e && this.screens.useName(e)) this.screens.use(e);
    else if (hit('X') && o === 'loot') this.find(['[data-act=lootAll]'])?.click();
    else if (hit('Y')) { if (thing) this.lift(e); else if (o === 'town') this.find(['[data-act=repair]', '[data-act=fuel]'])?.click(); }
    else if (hit('LB')) this.turn(o, -1); else if (hit('RB')) this.turn(o, 1); else if (hit('LT')) this.page(-1); else if (hit('RT')) this.page(1);
    else if (hit('View') && o !== 'title') this.jump(o, 'map'); else if (hit('Menu') && o !== 'title') this.jump(o, 'menu');
  }
  private press(e: HTMLElement) {
    const a = e.dataset.act ?? ''; if (e.matches('.it')) this.screens.pick(e); else e.click(); if (!this.screens.open) return;
    if (e.matches('.it') || a.startsWith('pick:')) this.enter(e, ['.look .acts']); else if (a.startsWith('perk:')) this.enter(e, ['.perk']); else if (a.startsWith('slot:')) this.enter(e, ['.look .acts', '.shelf']); else if (/^(person|gunner):/.test(a)) this.enter(e, ['.chatwith .opts']);
    else if (/^(tab|page|j):/.test(a)) this.home = null; else if (/^(shelf|job|stall|bin):/.test(a)) this.enter(e, ['.shelf .tiles', '.shelf .card', '.shelf .cells']);
  }
  /** После выбора рамка переходит к тому, что с этим можно сделать. */
  private enter(from: HTMLElement, zones: string[]) { const s = this.last ?? spot(from); for (const zone of zones) { const e = this.find([`${zone} button`]); if (e) { this.home = null; this.focus(e); this.home = { ...s, zone }; return; } } }
  private back() { const h = this.home; this.home = null; if (!h) return false; this.last = h; this.cur?.classList.remove('pf'); this.cur = null; this.settle(); return true; }
  private leave(o: Open) {
    if (this.back()) return; if (o === 'town') this.focus(this.find(['[data-act=leave]'])); else if (o === 'dialog') this.focus([...box().querySelectorAll<HTMLElement>('.opts button')].filter((k) => !off(k)).pop() ?? null); else if (o !== 'title') this.screens.escape();
  }
  private jump(o: Open, to: Open) { if (o === to) this.screens.escape(); else if (o === 'town' || ROAD.includes(o)) this.show(to); }
  private show(o: Open) { if (o === 'trunk') this.g.prologue.seen('trunk'); this.screens.show(o); }
  /** LB и RB: вкладки города или соседний экран. */
  private turn(o: Open, d: number) {
    if (o === 'town') return this.cycle('.city nav [data-act^="tab:"]', '[aria-pressed=true]', d); const l = this.g.mode === 'town' ? TOWN : ROAD, i = l.indexOf(o); if (i >= 0) this.show(l[(i + d + l.length) % l.length]!);
  }
  private page(d: number) { this.cycle('.pages [data-act^="page:"]', '.on', d) ; this.cycle('.book nav button', '[aria-pressed=true]', d); }
  private cycle(q: string, on: string, d: number) { const l = [...box().querySelectorAll<HTMLElement>(q)], i = l.findIndex((e) => e.matches(on)); if (l.length < 2) return; l[(i + d + l.length) % l.length]!.click(); this.home = this.last = null; this.cur = null; this.settle(); }

  // ---------- вещь в руке ----------
  private lift(e: HTMLElement) {
    const it = e.matches('.it') ? e : e.querySelector<HTMLElement>('.it'); if (!it) return; const g = it.closest<HTMLElement>('.cells') ?? box().querySelector<HTMLElement>('.cells'), c = g ? g.clientWidth / +g.style.getPropertyValue('--w') : 46, r = it.getBoundingClientRect(), slot = !it.closest('.cells'), x = r.left + (slot ? r.width : c) / 2, y = r.top + (slot ? r.height : c) / 2;
    fire(it, 'pointerdown', x, y); fire(window, 'pointermove', x + 12, y); fire(window, 'pointermove', x, y); this.carry = this.screens.carrying ? { x, y, c } : null; if (this.carry) this.screens.peek(null);
  }
  private haul(h: { x: number; y: number; c: number }, step: string, hit: (b: Btn) => boolean, dt: number) {
    if (hit('A')) return this.drop(true); if (hit('B')) return this.drop(false); if (hit('X') || hit('Y')) box().dispatchEvent(new WheelEvent('wheel', { deltaY: 1, cancelable: true }));
    // Крестовина несёт ровно по клетке, стик свободно.
    const l = this.pad.left, cell = this.pad.held('Up') || this.pad.held('Down') || this.pad.held('Left') || this.pad.held('Right'); if (cell) { h.x += step === 'l' ? -h.c : step === 'r' ? h.c : 0; h.y += step === 'u' ? -h.c : step === 'd' ? h.c : 0; } else { const v = dt * 950; h.x += l.x * Math.hypot(l.x, l.y) * v; h.y += l.y * Math.hypot(l.x, l.y) * v; }
    h.x = Math.max(4, Math.min(innerWidth - 4, h.x)); h.y = Math.max(4, Math.min(innerHeight - 4, h.y)); fire(window, 'pointermove', h.x, h.y);
  }
  private drop(put: boolean) { const h = this.carry; if (!h) return; this.carry = null; fire(window, put ? 'pointerup' : 'pointercancel', h.x, h.y); }

  // ---------- карта ----------
  private start() { const p = this.g.player.pos, T = this.g.terrain; this.aim = { x: (p.x - T.cx) / T.size / FRAME + 0.5, y: (p.z - T.cz) / T.size / FRAME + 0.5 }; }
  private chart(hit: (b: Btn) => boolean, dt: number) {
    const cv = box().querySelector('canvas'); if (!cv) return; const l = this.pad.left, P = this.pad, r = cv.getBoundingClientRect(), v = dt * 0.62, a = this.aim, k = Math.hypot(l.x, l.y);
    a.x = Math.max(0.005, Math.min(0.995, a.x + (l.x * k + (P.held('Right') ? 0.4 : 0) - (P.held('Left') ? 0.4 : 0)) * v)); a.y = Math.max(0.005, Math.min(0.995, a.y + (l.y * k + (P.held('Down') ? 0.4 : 0) - (P.held('Up') ? 0.4 : 0)) * v));
    const x = r.left + a.x * r.width, y = r.top + a.y * r.height; this.cross.style.transform = `translate(${x}px,${y}px)`;
    if (hit('A')) cv.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })); else this.buttons('map', (b) => b !== 'A' && b !== 'X' && b !== 'Y' && hit(b));
  }

  // ---------- подсказки ----------
  private legend(o: Open) {
    const l: [PadKey[], string][] = [], e = this.cur, has = (q: string) => !!box().querySelector(q), thing = e && (e.matches('.it') || e.dataset.grid), use = e && this.screens.useName(e);
    if (this.carry) l.push([['LS', 'Dpad'], 'нести'], [['A'], 'положить'], [['X'], 'повернуть'], [['B'], 'вернуть на место']);
    else if (o === 'map') l.push([['LS'], 'двигать прицел'], [['A'], 'поставить или убрать метку'], [['LB', 'RB'], 'другие экраны'], [['B'], 'закрыть']);
    else {
      l.push(e instanceof HTMLInputElement ? [['LS', 'Dpad'], 'тише или громче'] : [['A'], o === 'dialog' ? 'ответить' : 'выбрать']); if (use) l.push([['X'], use]); if (thing) l.push([['Y'], 'взять в руку']); else if (o === 'town' && has('[data-act=repair],[data-act=fuel]')) l.push([['Y'], has('[data-act=repair]') ? 'починить' : 'заправить']);
      if (o === 'town') { l.push([['LB', 'RB'], 'вкладки']); if (has('.pages')) l.push([['LT', 'RT'], 'страницы']); l.push([['View'], 'карта'], [['Menu'], 'меню']); } else if (ROAD.includes(o)) { l.push([['LB', 'RB'], 'другие экраны']); if (o === 'journal' || o === 'menu') l.push([['LT', 'RT'], 'страницы']); }
      const long = [...box().querySelectorAll<HTMLElement>(SCROLLS)].some((k) => k.scrollHeight > k.clientHeight + 4 && getComputedStyle(k).overflowY !== 'visible'), rig = has('#podium'); if (long || rig) l.push([['RS'], rig ? (long ? 'листать, крутить машину' : 'крутить машину') : 'листать']);
      if (this.home) l.push([['B'], 'назад']); else if (o === 'town') l.push([['B'], 'к выезду']); else if (o === 'loot') l.push([['B'], 'ехать дальше']); else if (o !== 'title' && o !== 'dialog') l.push([['B'], 'закрыть']);
    }
    const html = caps(l.map(([k, t]) => `<span>${k.map(key).join('')}${t}</span>`).join('')); if (this.bar.dataset.v !== html) { this.bar.dataset.v = html; this.bar.innerHTML = html; } this.bar.hidden = false;
  }
}
function spot(e: HTMLElement): Spot { const r = e.getBoundingClientRect(); const g = e.matches('.it') ? e.closest<HTMLElement>('.cells')?.dataset.grid : ''; return { key: key4(e), kin: g ? `.cells[data-grid="${g}"] .it` : '', x: r.x + r.width / 2, y: r.y + r.height / 2 }; }
/** Кнопка прокручена за край чужого списка: на неё не прыгаем. */
function clipped(e: HTMLElement, here: Element | null) { const s = e.closest(SCROLLS); if (!s || s === here) return false; const a = e.getBoundingClientRect(), b = s.getBoundingClientRect(); return a.bottom < b.top + 4 || a.top > b.bottom - 4; }
/** Перетаскивание уже умеет мышь, поэтому вещь в руке двигают такие же события. */
function fire(to: EventTarget, type: string, x: number, y: number) { to.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 77, button: 0 })); }
