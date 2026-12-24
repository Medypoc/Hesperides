/** Геймпад со стандартной раскладкой браузера: Xbox и всё, что им притворяется. */
import { clamp } from '../sim/math';
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15 } as const;
export type Btn = keyof typeof BTN;
/** Мёртвая зона стика. За ней ход начинается с нуля, без рывка. */
const DEAD = 0.18;
const soft = (x: number, y: number) => { const m = Math.hypot(x, y); if (m < DEAD) return { x: 0, y: 0 }; const k = Math.min(1, (m - DEAD) / (0.95 - DEAD)) / m; return { x: x * k, y: y * k }; };
const list = (): (Gamepad | null)[] => { try { return navigator.getGamepads?.() ?? []; } catch { return []; } /* Страница внутри чужой рамки: браузер геймпад не отдаёт. */ };

export class Pad {
  left = { x: 0, y: 0 }; right = { x: 0, y: 0 }; lt = 0; rt = 0; live = false;
  private now: boolean[] = []; private was: boolean[] = []; /** Зажаты ещё с прошлого экрана: молчат, пока их не отпустят. */ private stale = new Set<number>(); private id = -1;
  /** Читает состояние. Правда, если игрок сейчас что-то нажимает или двигает. */
  poll(): boolean {
    const all = list().filter((g): g is Gamepad => !!g?.connected && (g.mapping === 'standard' || g.buttons.length >= 16)), busy = (g: Gamepad) => g.buttons.some((b) => b.pressed) || g.axes.slice(0, 4).some((a) => Math.abs(a) > 0.4);
    const g = all.find((k) => k.index === this.id && busy(k)) ?? all.find(busy) ?? all.find((k) => k.index === this.id) ?? all[0]; this.was = this.now; this.live = !!g;
    if (!g) { this.now = []; this.left = this.right = { x: 0, y: 0 }; this.lt = this.rt = 0; return false; }
    this.id = g.index; this.now = g.buttons.map((b, i) => (i === 6 || i === 7 ? b.value > 0.4 : b.pressed)); for (const i of this.stale) if (!this.now[i] && (g.buttons[i]?.value ?? 0) < 0.1) this.stale.delete(i);
    const pull = (i: number) => (this.stale.has(i) ? 0 : clamp(((g.buttons[i]?.value ?? 0) - 0.05) / 0.95, 0, 1));
    this.lt = pull(6); this.rt = pull(7); this.left = soft(g.axes[0] ?? 0, g.axes[1] ?? 0); this.right = soft(g.axes[2] ?? 0, g.axes[3] ?? 0); return busy(g);
  }
  /** Нажали только что. */
  hit(b: Btn) { const i = BTN[b]; return !!this.now[i] && !this.was[i] && !this.stale.has(i); }
  held(b: Btn) { const i = BTN[b]; return !!this.now[i] && !this.stale.has(i); }
  get any() { return this.now.some((v, i) => v && !this.was[i]); }
  /** Экран сменился: то, что зажато сейчас, к новому экрану не относится. */
  swallow() { this.now.forEach((v, i) => { if (v) this.stale.add(i); }); if (this.lt) this.stale.add(6); if (this.rt) this.stale.add(7); this.lt = this.rt = 0; }
}
