/** Клавиатура, мышь и геймпад превращаются в одинаковые команды симуляции. */
import { clamp } from '../sim/math';
import type { V3 } from '../sim/math';
import type { Controls } from '../sim/vehicle';
export type Action = 'interact' | 'view' | 'map' | 'skills' | 'menu' | 'repair' | 'mute' | 'gun1' | 'gun2' | 'apple' | 'opt1' | 'opt2' | 'opt3' | 'opt4';
const KEYS: Record<string, Action> = { KeyE: 'interact', KeyV: 'view', KeyM: 'map', KeyK: 'skills', Escape: 'menu', KeyR: 'repair', KeyN: 'mute', KeyF: 'apple' };
export class Input {
  nx = 0; ny = 0; wheel = 0; pad = false; private down = new Set<string>(); private mouse = new Set<number>(); private prev: boolean[] = []; private stick = { x: 0, y: -0.4 };
  constructor(canvas: HTMLElement, private act: (a: Action) => void) {
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.pad = false;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
      if (!e.repeat) { const a = KEYS[e.code]; if (a) act(a); const d = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); if (d) act(`opt${d[1]}` as Action); }
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    addEventListener('pointermove', (e) => { this.pad = false; this.nx = (e.clientX / innerWidth) * 2 - 1; this.ny = -(e.clientY / innerHeight) * 2 + 1; });
    canvas.addEventListener('pointerdown', (e) => { this.mouse.add(e.button); }); addEventListener('pointerup', (e) => this.mouse.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
  }
  clear() { this.down.clear(); this.mouse.clear(); }
  private k(...c: string[]) { return c.some((x) => this.down.has(x)); }
  read(aim: (nx: number, ny: number) => V3): Controls {
    let throttle = (this.k('KeyW', 'ArrowUp') ? 1 : 0) - (this.k('KeyS', 'ArrowDown') ? 1 : 0), steer = (this.k('KeyA', 'ArrowLeft') ? 1 : 0) - (this.k('KeyD', 'ArrowRight') ? 1 : 0), hand = this.k('Space'), boost = this.k('ShiftLeft', 'ShiftRight'), fire = this.mouse.has(0), device = this.mouse.has(2) || this.k('KeyQ');
    const p = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard');
    if (p) {
      const b = p.buttons.map((x) => x.pressed), dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : v), edge = (i: number) => b[i] && !this.prev[i];
      const lt = p.buttons[6]?.value ?? 0, rt = p.buttons[7]?.value ?? 0, sx = dz(p.axes[0] ?? 0), rx = dz(p.axes[2] ?? 0), ry = dz(p.axes[3] ?? 0);
      if (lt || rt || sx || rx || ry || b.some(Boolean)) this.pad = true;
      throttle = clamp(throttle + rt - lt, -1, 1); steer = clamp(steer - sx, -1, 1); hand ||= !!b[0]; boost ||= !!b[1]; fire ||= !!b[5]; device ||= !!b[4];
      if (rx || ry) this.stick = { x: rx, y: ry }; if (this.pad) { this.nx = this.stick.x * 0.6; this.ny = -this.stick.y * 0.75; }
      if (edge(2)) this.act('interact'); if (edge(11)) this.act('view'); if (edge(8)) this.act('map'); if (edge(9)) this.act('menu'); if (edge(3)) this.act('repair');
      [12, 15, 13, 14].forEach((n, i) => { if (edge(n)) this.act(`opt${i + 1}` as Action); }); this.prev = b;
    }
    return { throttle, steer, handbrake: hand, boost, fire, device, aim: aim(this.nx, this.ny) };
  }
}
