/** Клавиатура, мышь и геймпад превращаются в одинаковые команды симуляции. */
import { clamp } from '../sim/math';
import type { V3 } from '../sim/math';
import type { Controls } from '../sim/vehicle';
export type Action = 'interact' | 'view' | 'map' | 'skills' | 'menu' | 'repair' | 'mute' | 'gun1' | 'gun2' | 'opt1' | 'opt2' | 'opt3' | 'opt4' | 'opt5' | 'opt6' | 'journal' | 'trunk' | 'lights' | 'bribe';
const KEYS: Record<string, Action> = { KeyE: 'interact', KeyV: 'view', KeyM: 'map', KeyK: 'skills', Escape: 'menu', KeyR: 'repair', KeyN: 'mute', KeyJ: 'journal', KeyI: 'trunk', KeyL: 'lights', KeyB: 'bribe' };
export class Input {
  nx = 0; ny = 0; /** Где курсор был при прошлом повороте взгляда. */ private old: number | null = null; wheel = 0; turnX = 0; turnY = 0; locked = false; private asked = false; /** Захвата ждём: его снял браузер или ещё нажат Esc. Вернём чуть позже или со следующей клавишей. */ private later = false; private hush = 0; pad = false; info = false; private down = new Set<string>(); private mouse = new Set<number>(); private prev: boolean[] = []; private stick = { x: 0, y: -0.4 }; private look = { x: 0, y: 0 };
  constructor(private canvas: HTMLElement, private act: (a: Action) => void, private lost: () => void, /** Захватить курсор снова, если игра идёт. */ private back: () => void) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.pad = false;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
      // Tab в дороге показывает все таблички, в меню работает как обычно.
      if (e.code === 'Tab' && document.body.classList.contains('driving')) { e.preventDefault(); this.info = true; }
      if (!e.repeat) { const a = KEYS[e.code]; if (e.code === 'Escape') this.down.add(e.code); if (a) act(a); const d = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (d) act(`opt${d[1]}` as Action); }
      this.down.add(e.code); if (this.later && e.code !== 'Escape' && !e.repeat) this.back();
    });
    canvas.addEventListener('pointerdown', () => { if (this.later) this.back(); });
    addEventListener('keyup', (e) => { this.down.delete(e.code); if (e.code === 'Tab') this.info = false; if (e.code === 'Escape' && this.later) setTimeout(() => { if (this.later) this.back(); }, 450); });
    addEventListener('blur', () => this.clear());
    addEventListener('pointermove', (e) => { this.pad = false; if (performance.now() > this.hush) { this.turnX += e.movementX; this.turnY += e.movementY; } this.nx = (e.clientX / innerWidth) * 2 - 1; this.ny = -(e.clientY / innerHeight) * 2 + 1; });
    canvas.addEventListener('pointerdown', (e) => { this.mouse.add(e.button); }); addEventListener('pointerup', (e) => this.mouse.delete(e.button));
    document.addEventListener('pointerlockchange', () => {
      const now = document.pointerLockElement === canvas, was = this.locked; this.locked = now; this.settle(); if (now) this.later = false;
      if (was && !now && this.asked) { this.asked = false; this.later = true; this.lost(); }
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
  }
  /** Захват курсора для вида от третьего лица. Если браузер откажет, поворот работает и без него. */
  lock() {
    if (this.locked || !this.canvas.requestPointerLock) return;
    // Пока Esc зажат, браузер тут же снимет захват, и игра приняла бы это за вызов меню. Ждём, когда клавишу отпустят.
    if (this.down.has('Escape')) { this.later = true; return; }
    this.asked = true; this.settle();
    try { void Promise.resolve(this.canvas.requestPointerLock()).catch(() => { this.asked = false; }); } catch { this.asked = false; }
  }
  /** Захват дёргает курсор: короткое время не считаем это поворотом. */
  private settle() { this.hush = performance.now() + 200; this.turnX = this.turnY = 0; }
  /** Игра встала: курсор отпускаем, даже если захват ещё только обещан. */
  halt() { this.unlock(); document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) document.exitPointerLock(); }); }
  unlock() { this.asked = this.later = false; if (document.pointerLockElement) document.exitPointerLock(); }
  /** Поворот взгляда в радианах, накопленный с прошлого кадра. Без захвата курсора взгляд привязан к его месту в окне: курсор стоит, и башня стоит. */
  turn(dt: number): { yaw: number; pitch: number } {
    const k = 0.0023, out = { yaw: -this.turnX * k, pitch: -this.turnY * k }; this.turnX = this.turnY = 0;
    if (this.pad) return { yaw: -this.look.x * dt * 2.6, pitch: -this.look.y * dt * 1.5 };
    // Полтора оборота на ширину окна: так за спину можно посмотреть, не доводя курсор до края.
    if (!this.locked) { out.yaw = this.old === null ? 0 : -(this.nx - this.old) * 4.7; this.old = this.nx; } else this.old = null;
    return out;
  }
  clear() { this.info = false; this.down.clear(); this.mouse.clear(); }
  private k(...c: string[]) { return c.some((x) => this.down.has(x)); }
  read(aim: (nx: number, ny: number) => V3): Controls {
    let throttle = (this.k('KeyW', 'ArrowUp') ? 1 : 0) - (this.k('KeyS', 'ArrowDown') ? 1 : 0), steer = (this.k('KeyA', 'ArrowLeft') ? 1 : 0) - (this.k('KeyD', 'ArrowRight') ? 1 : 0), hand = this.k('Space'), fire = this.mouse.has(0), fire2 = this.mouse.has(2), device = this.k('ShiftLeft', 'ShiftRight');
    const p = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard');
    if (p) {
      const b = p.buttons.map((x) => x.pressed), dz = (v: number) => (Math.abs(v) < 0.24 ? 0 : v), edge = (i: number) => b[i] && !this.prev[i];
      const lt = p.buttons[6]?.value ?? 0, rt = p.buttons[7]?.value ?? 0, sx = dz(p.axes[0] ?? 0), rx = dz(p.axes[2] ?? 0), ry = dz(p.axes[3] ?? 0);
      if (lt || rt || sx || rx || ry || b.some(Boolean)) this.pad = true;
      throttle = clamp(throttle + rt - lt, -1, 1); steer = clamp(steer - sx, -1, 1); hand ||= !!b[0]; fire ||= !!b[5]; fire2 ||= !!b[4]; device ||= !!b[12] || !!b[1];
      this.look = { x: rx, y: ry }; if (rx || ry) this.stick = { x: rx, y: ry }; if (this.pad) { this.nx = this.stick.x * 0.6; this.ny = -this.stick.y * 0.75; }
      if (edge(2)) this.act('interact'); if (edge(11)) this.act('view'); if (edge(8)) this.act('map'); if (edge(9)) this.act('menu'); if (edge(3)) this.act('repair');
      [12, 15, 13, 14].forEach((n, i) => { if (edge(n)) this.act(`opt${i + 1}` as Action); }); this.prev = b;
    }
    return { throttle, steer, handbrake: hand, fire, fire2, device, aim: aim(this.nx, this.ny) };
  }
}
