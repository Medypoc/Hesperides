/** Клавиатура, мышь и геймпад превращаются в одинаковые команды симуляции. */
import { clamp } from '../sim/math';
import type { V3 } from '../sim/math';
import type { Controls } from '../sim/vehicle';
import { device } from '../ui/keys';
import { Pad } from './pad';
export type Action = 'interact' | 'view' | 'map' | 'skills' | 'menu' | 'repair' | 'reload' | 'mute' | 'gun1' | 'gun2' | 'opt1' | 'opt2' | 'opt3' | 'opt4' | 'opt5' | 'opt6' | 'journal' | 'trunk' | 'lights' | 'bribe' | 'console';
const KEYS: Record<string, Action> = { KeyE: 'interact', KeyV: 'view', KeyM: 'map', KeyK: 'skills', Escape: 'menu', KeyQ: 'repair', KeyR: 'reload', KeyN: 'mute', KeyJ: 'journal', KeyI: 'trunk', KeyL: 'lights', KeyB: 'bribe', Backquote: 'console' };
export class Input {
  nx = 0; ny = 0; /** Где курсор был при прошлом повороте взгляда. */ private old: number | null = null; wheel = 0; turnX = 0; turnY = 0; locked = false; private asked = false; /** Захвата ждём: его снял браузер или ещё нажат Esc. Вернём чуть позже или со следующей клавишей. */ private later = false; private hush = 0; /** Состояние геймпада. */ readonly gp = new Pad(); /** Игрок сменил клавиатуру на геймпад или обратно. */ flip = () => {}; private nudge = 0; info = false; private down = new Set<string>(); private mouse = new Set<number>(); private stick = { x: 0, y: -0.4 };
  constructor(private canvas: HTMLElement, act: (a: Action) => void, private lost: () => void, /** Захватить курсор снова, если игра идёт. */ private back: () => void) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.use(false);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) e.preventDefault();
      // Клавиша консоли не должна напечатать в ней свою букву.
      if (e.code === 'Backquote') e.preventDefault();
      // Tab в дороге показывает все таблички, в меню работает как обычно.
      if (e.code === 'Tab' && document.body.classList.contains('driving')) { e.preventDefault(); this.info = true; }
      if (!e.repeat) { const a = KEYS[e.code]; if (e.code === 'Escape') this.down.add(e.code); if (a) act(a); const d = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (d) act(`opt${d[1]}` as Action); }
      this.down.add(e.code); if (this.later && e.code !== 'Escape' && !e.repeat) this.back();
    });
    canvas.addEventListener('pointerdown', () => { if (this.later) this.back(); });
    addEventListener('keyup', (e) => { this.down.delete(e.code); if (e.code === 'Tab') this.info = false; if (e.code === 'Escape' && this.later) setTimeout(() => { if (this.later) this.back(); }, 450); });
    addEventListener('blur', () => this.clear());
    addEventListener('pointermove', (e) => { if (e.isTrusted && this.pad) { this.nudge += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.nudge > 24) this.use(false); return; } if (performance.now() > this.hush) { this.turnX += e.movementX; this.turnY += e.movementY; } this.nx = (e.clientX / innerWidth) * 2 - 1; this.ny = -(e.clientY / innerHeight) * 2 + 1; });
    // Именно mousedown и mouseup: событие pointerdown браузер шлёт только для первой зажатой кнопки, поэтому два орудия разом не стреляли.
    canvas.addEventListener('mousedown', (e) => { this.mouse.add(e.button); }); addEventListener('mouseup', (e) => this.mouse.delete(e.button));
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
    if (this.pad) { this.old = null; const { x, y } = this.gp.right, k = Math.hypot(x, y) ** 0.8; return { yaw: -x * k * dt * 2.9, pitch: -y * k * dt * 1.6 }; }
    // Полтора оборота на ширину окна: так за спину можно посмотреть, не доводя курсор до края.
    if (!this.locked) { out.yaw = this.old === null ? 0 : -(this.nx - this.old) * 4.7; this.old = this.nx; } else this.old = null;
    return out;
  }
  get pad() { return device.pad; }
  private use(v: boolean) { this.nudge = 0; if (device.pad === v) return; device.pad = v; this.old = null; document.body.classList.toggle('pad', v); this.flip(); }
  /** Раз в кадр читает геймпад. Правда, если игрок только что за него взялся: первое нажатие лишь переключает подсказки. */
  poll(): boolean { const busy = this.gp.poll(), was = device.pad; if (busy) { this.nudge = 0; this.use(true); } return !was && device.pad; }
  /** Геймпад отключили. */
  drop() { this.use(false); }
  clear() { this.info = false; this.down.clear(); this.mouse.clear(); }
  private k(...c: string[]) { return c.some((x) => this.down.has(x)); }
  read(aim: (nx: number, ny: number) => V3): Controls {
    let throttle = (this.k('KeyW', 'ArrowUp') ? 1 : 0) - (this.k('KeyS', 'ArrowDown') ? 1 : 0), steer = (this.k('KeyA', 'ArrowLeft') ? 1 : 0) - (this.k('KeyD', 'ArrowRight') ? 1 : 0), hand = this.k('Space'), fire = this.mouse.has(0), fire2 = this.mouse.has(2), tool = this.k('ShiftLeft', 'ShiftRight');
    if (this.pad) {
      const p = this.gp, sx = Math.sign(p.left.x) * Math.abs(p.left.x) ** 1.35; throttle = clamp(throttle + p.rt - p.lt, -1, 1); steer = clamp(steer - sx, -1, 1); hand ||= p.held('A'); fire ||= p.held('RB'); fire2 ||= p.held('LB'); tool ||= p.held('B');
      // Вид сверху: прицел стоит там, куда отклонили стик, и остаётся там, когда его отпустили.
      if (Math.hypot(p.right.x, p.right.y) > 0.45) this.stick = { x: p.right.x, y: p.right.y }; this.nx = this.stick.x * 0.6; this.ny = -this.stick.y * 0.75;
    }
    return { throttle, steer, handbrake: hand, fire, fire2, device: tool, aim: aim(this.nx, this.ny), pad: this.pad };
  }
}
