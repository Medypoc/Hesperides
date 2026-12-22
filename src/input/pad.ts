/** Управление консоли: в дороге кнопки и стики, в окнах стрелка, которую ведут стиком или крестом. Подключается только в сборке для Switch. */
import { clamp } from '../sim/math';
import type { V3 } from '../sim/math';
import type { Controls } from '../sim/vehicle';
import type { Screens } from '../ui/screens';
import type { Action } from './input';

/** Номера стандартной раскладки, подписи как на корпусе Switch. */
const A = 0, B = 1, X = 2, Y = 3, L = 4, R = 5, ZL = 6, ZR = 7, MINUS = 8, PLUS = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const DEAD = 0.2, SPEED = 760, ID = 77, HOT = 'button:not(:disabled),.it,[data-slot],canvas';
const dead = (v: number) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD)) / (1 - DEAD));

export class Pad {
  private down: boolean[] = []; private hit: boolean[] = []; private prev: boolean[] = []; /** Зажатое при смене экрана не считается, пока не отпустят. */ private stale: boolean[] = [];
  private lx = 0; private ly = 0; private rx = 0; private ry = 0; private wasMenu = true; private aimX = 0; private aimY = -0.4;
  private x = 640; private y = 420; private el = document.createElement('div'); private over: HTMLElement | null = null; private grip: { el: HTMLElement; x: number; y: number } | null = null; private seen: string | null = null; private wait = 0; private lost = 0; private spot = ''; /** Кнопка, к которой надо подвести стрелку, как только станут известны размеры. */ private want = '';
  constructor(private act: (a: Action) => void, private screens: Screens) { this.el.id = 'cursor'; this.el.hidden = true; this.el.innerHTML = '<svg viewBox="0 0 28 36"><path d="M3 2l21 19-9 1 6 11-6 2-5-11-7 6z" fill="#f0c455" stroke="#1b1c19" stroke-width="3"/></svg>'; document.body.append(this.el); addEventListener('pointerdown', (e) => { if (e.pointerType !== 'pad') { this.x = e.clientX; this.y = e.clientY; this.el.hidden = true; } }); }
  get info() { return !this.wasMenu && !!this.down[UP]; }
  /** Раз за кадр, до всего остального. */
  poll(menu: boolean) {
    const p = navigator.getGamepads?.().find((g) => g?.connected), raw = Array.from({ length: 16 }, (_, i) => !!p?.buttons[i]?.pressed);
    if (menu !== this.wasMenu) { this.wasMenu = menu; this.stale = raw.slice(); this.drop(); }
    raw.forEach((on, i) => { if (!on) this.stale[i] = false; this.down[i] = on && !this.stale[i]; this.hit[i] = this.down[i]! && !this.prev[i]; this.prev[i] = this.down[i]!; });
    this.lx = dead(p?.axes[0] ?? 0); this.ly = dead(p?.axes[1] ?? 0); this.rx = dead(p?.axes[2] ?? 0); this.ry = dead(p?.axes[3] ?? 0);
  }

  // ---------- дорога ----------
  /** Поворот взгляда. Рядом с центром стик ведёт прицел медленно, у края быстро. */
  turn(dt: number) { const k = (v: number) => Math.sign(v) * Math.abs(v) ** 1.7; return { yaw: -k(this.rx) * dt * 2.9, pitch: -k(this.ry) * dt * 1.6 }; }
  drive(aim: (nx: number, ny: number) => V3): Controls {
    const d = this.down, on = (i: number, a: Action) => { if (this.hit[i]) this.act(a); };
    on(A, 'interact'); on(X, 'repair'); on(RS, 'view'); on(LS, 'bribe'); on(MINUS, 'map'); on(PLUS, 'menu'); on(RIGHT, 'trunk'); on(LEFT, 'journal'); on(DOWN, 'lights');
    if (this.rx || this.ry) { this.aimX = this.rx; this.aimY = this.ry; }
    // Газ полный уже при наклоне вбок-вперёд: иначе в поворотах машина теряла бы ход.
    return { throttle: clamp(-this.ly * 1.6, -1, 1), steer: clamp(-this.lx * 1.15, -1, 1), handbrake: !!d[L] || !!d[B], boost: !!d[ZL], fire: !!d[ZR], fire2: !!d[R], device: !!d[Y], aim: aim(this.aimX * 0.6, -this.aimY * 0.75) };
  }

  // ---------- окна ----------
  menu(dt: number) {
    const box = document.getElementById('screen')!, open = this.screens.open; if (!open) { this.hide(); return; }
    this.screens.settle(); if (this.seen !== open) { this.seen = open; this.drop(); this.lost = 1; this.want = ''; }
    // Brewser считает размеры не сразу после смены окна: ждём, пока первая кнопка появится и перестанет сдвигаться.
    if (this.lost > 0) { this.lost -= dt; const first = this.visible(this.want ? box.querySelector<HTMLElement>(this.want) : null) ?? this.visible(box.querySelector<HTMLElement>('.opts button:not(:disabled)')) ?? this.visible(box.querySelector<HTMLElement>('.main:not(:disabled)')); const r = first?.getBoundingClientRect(), spot = r ? `${r.left},${r.top},${r.height}` : ''; if (first && spot === this.spot) { this.lost = 0; this.onto(first); } this.spot = spot; }
    if (this.hit[PLUS] || this.hit[B] || (this.hit[MINUS] && open === 'map')) { if (this.grip) this.drop(); else if (open !== 'title' && open !== 'dialog') this.screens.escape(); return; }
    if (this.hit[L]) this.cycle(box, 'nav [data-act^="tab:"]', -1); if (this.hit[R]) this.cycle(box, 'nav [data-act^="tab:"]', 1); if (this.hit[ZL]) this.cycle(box, '.pages button', -1); if (this.hit[ZR]) this.cycle(box, '.pages button', 1);
    const v = Math.hypot(this.lx, this.ly); if (v) this.lost = 0; if (v) this.go(this.x + this.lx * (0.35 + v * 0.65) * SPEED * dt, this.y + this.ly * (0.35 + v * 0.65) * SPEED * dt);
    const dx = (this.down[RIGHT] ? 1 : 0) - (this.down[LEFT] ? 1 : 0), dy = (this.down[DOWN] ? 1 : 0) - (this.down[UP] ? 1 : 0), fresh = this.hit[RIGHT] || this.hit[LEFT] || this.hit[DOWN] || this.hit[UP]; this.wait -= dt;
    if ((dx || dy) && (fresh || this.wait <= 0)) { this.wait = fresh ? 0.34 : 0.11; this.el.hidden = false; this.step(box, dx, dx ? 0 : dy); }
    if (this.ry) { const s = this.scroller(box); if (s) s.scrollTop += this.ry * 900 * dt; }
    if (this.hit[A]) { this.el.hidden = false; const el = this.at(box) ?? box; this.grip = { el, x: this.x, y: this.y }; this.fire(el, 'pointerdown'); }
    if (this.hit[X]) this.fire(this.grip?.el ?? this.at(box) ?? box, 'pointerdown', { button: 2 });
    if (this.grip && !this.down[A]) this.release(box);
    if (this.hit[Y] && !this.grip) this.quick(box);
  }
  private hide() { if (!this.el.hidden) this.el.hidden = true; this.seen = null; this.enter(null); }
  /** Отпустить без последствий: предмет возвращается на место. */
  private drop() { if (!this.grip) return; const el = this.grip.el; this.grip = null; this.fire(el, 'pointercancel'); }
  private release(box: HTMLElement) {
    const g = this.grip!, same = Math.hypot(this.x - g.x, this.y - g.y) < 6, el = this.at(box) ?? box; this.grip = null; this.fire(g.el.tagName === 'CANVAS' ? g.el : el, 'pointerup'); if (same && g.el.isConnected) this.fire(g.el, 'click');
  }
  /** Y: вещь сразу уходит на другую сторону, деталь ставится на машину. */
  private quick(box: HTMLElement) {
    const el = this.at(box); if (!el) return; const tile = el.closest('[data-part]');
    for (let i = 0; i < (tile ? 2 : 1); i++) { this.fire(el, 'pointerdown', { shiftKey: true }); this.fire(el, 'pointerup', { shiftKey: true }); }
  }
  /** Событие указателя. Классов PointerEvent и MouseEvent в Brewser нет, а до window события сами не всплывают. */
  private fire(el: HTMLElement, type: string, more: PointerEventInit = {}) {
    const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: this.x, clientY: this.y, button: 0, pointerId: ID, pointerType: 'pad', shiftKey: false, movementX: 0, movementY: 0, ...more }); el.dispatchEvent(e); if (type !== 'click') window.dispatchEvent(e);
  }
  private go(x: number, y: number) {
    const mx = Math.min(innerWidth - 2, Math.max(1, x)) - this.x, my = Math.min(innerHeight - 2, Math.max(1, y)) - this.y; this.x += mx; this.y += my; this.el.hidden = false; this.el.style.transform = `translate(${Math.round(this.x) - 3}px,${Math.round(this.y) - 2}px)`;
    const box = document.getElementById('screen')!, el = this.at(box); this.enter(el); this.fire(this.grip?.el.tagName === 'CANVAS' ? this.grip.el : el ?? box, 'pointermove', { movementX: Math.round(mx), movementY: Math.round(my) });
  }
  private enter(el: HTMLElement | null) { if (el === this.over) return; this.over?.classList.remove('hov'); this.over = el; if (!el) return; el.classList.add('hov'); this.fire(el, 'pointerover'); }
  private onto(el: HTMLElement) { const r = el.getBoundingClientRect(); this.go(r.left + Math.min(r.width / 2, 120), r.top + r.height * 0.6); }
  /** Видимая часть элемента: списки обрезают то, что прокручено. */
  private rect(el: HTMLElement) {
    const r = el.getBoundingClientRect(), c = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (const q of ['.shelf', '.panel']) { const s = el.closest<HTMLElement>(q); if (s && s !== el) { const k = s.getBoundingClientRect(); c.l = Math.max(c.l, k.left); c.t = Math.max(c.t, k.top); c.r = Math.min(c.r, k.right); c.b = Math.min(c.b, k.bottom); } } return c;
  }
  private visible(el: HTMLElement | null) { if (!el) return null; const r = this.rect(el); return r.r > r.l && r.b > r.t ? el : null; }
  /** Что под стрелкой: самый маленький из подходящих, он лежит сверху. */
  private at(box: HTMLElement): HTMLElement | null {
    let best: HTMLElement | null = null, size = Infinity;
    for (const el of box.querySelectorAll<HTMLElement>(HOT)) { const r = this.rect(el); if (this.x < r.l || this.x > r.r || this.y < r.t || this.y > r.b) continue; const a = (r.r - r.l) * (r.b - r.t); if (a < size) { size = a; best = el; } }
    return best;
  }
  private scroller(box: HTMLElement) { for (const e of box.querySelectorAll<HTMLElement>('.shelf,.say,.panel,.mapbox,.finale')) if (e.scrollHeight > e.clientHeight + 2) { const r = e.getBoundingClientRect(); if (this.x >= r.left - 40 && this.x <= r.right + 40) return e; } return null; }
  /** Шаг крестом: к ближайшей кнопке в эту сторону, а с вещью в руке на одну клетку. */
  private step(box: HTMLElement, dx: number, dy: number) {
    if (this.grip) { const cells = this.grip.el.closest<HTMLElement>('.cells') ?? box.querySelector<HTMLElement>('.cells'), c = cells ? cells.clientWidth / +cells.dataset.w! : 30; this.go(this.x + dx * c, this.y + dy * c); return; }
    let best: HTMLElement | null = null, cost = Infinity;
    for (const el of box.querySelectorAll<HTMLElement>('button:not(:disabled),.it')) {
      if (el === this.over || el.contains(this.over)) continue; const r = el.getBoundingClientRect(); if (!r.width) continue; const nx = clamp(this.x, r.left, r.right), ny = clamp(this.y, r.top, r.bottom), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const along = dx ? (cx - this.x) * dx : (cy - this.y) * dy, edge = dx ? (nx - this.x) * dx : (ny - this.y) * dy, off = dx ? Math.abs(ny - this.y) : Math.abs(nx - this.x); if (along < 6 || edge < 0) continue;
      const k = edge + along * 0.15 + off * 2.4; if (k < cost) { cost = k; best = el; }
    }
    if (!best) { const s = this.scroller(box); if (s && dy) s.scrollTop += dy * 90; return; }
    const s = best.closest<HTMLElement>('.shelf') ?? best.closest<HTMLElement>('.say,.panel'); if (s) { const r = best.getBoundingClientRect(), k = s.getBoundingClientRect(); if (r.bottom > k.bottom - 6) s.scrollTop += r.bottom - k.bottom + 14; else if (r.top < k.top + 6) s.scrollTop -= k.top - r.top + 14; }
    this.onto(best);
  }
  private cycle(box: HTMLElement, what: string, by: number) {
    const l = [...box.querySelectorAll<HTMLElement>(what)]; if (l.length < 2) return; const i = l.findIndex((e) => e.getAttribute('aria-pressed') === 'true' || e.classList.contains('on')), to = l[(i + by + l.length) % l.length]!; this.drop(); this.fire(to, 'click');
    this.want = `[data-act="${to.dataset.act}"]`; this.lost = 1;
  }
}
