import { afterEach, describe, expect, it, vi } from 'vitest';
import { BTN, Pad, type Btn } from '../src/input/pad';
import { caps, device } from '../src/ui/keys';
import { PROLOGUE } from '../src/sim/data';

const fake = () => ({ index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const plug = (g: unknown) => vi.stubGlobal('navigator', { getGamepads: () => [null, g] });
const press = (g: ReturnType<typeof fake>, b: Btn, v = 1) => { g.buttons[BTN[b]] = { pressed: v > 0, value: v }; };
afterEach(() => { vi.unstubAllGlobals(); device.pad = false; });

describe('геймпад', () => {
  it('нажатие считается один раз, удержание длится', () => {
    const g = fake(), p = new Pad(); plug(g); expect(p.poll()).toBe(false); press(g, 'A'); expect(p.poll()).toBe(true); expect(p.hit('A')).toBe(true); p.poll(); expect(p.hit('A')).toBe(false); expect(p.held('A')).toBe(true);
  });
  it('кнопка, зажатая до смены экрана, молчит, пока её не отпустят', () => {
    const g = fake(), p = new Pad(); plug(g); press(g, 'B'); press(g, 'RT', 0.7); p.poll(); expect(p.rt).toBeGreaterThan(0.5); p.swallow(); expect(p.held('B')).toBe(false); expect(p.rt).toBe(0); p.poll(); expect(p.held('B')).toBe(false); expect(p.rt).toBe(0);
    press(g, 'B', 0); press(g, 'RT', 0); p.poll(); press(g, 'B'); p.poll(); expect(p.hit('B')).toBe(true);
  });
  it('дрожь стика не двигает машину, полный ход даёт единицу', () => {
    const g = fake(), p = new Pad(); plug(g); g.axes = [0.12, -0.1, 0, 0]; expect(p.poll()).toBe(false); expect(p.left).toEqual({ x: 0, y: 0 }); g.axes = [-1, 0, 0, 0]; p.poll(); expect(p.left.x).toBeCloseTo(-1);
  });
  it('без доступа к геймпаду игра не падает', () => { vi.stubGlobal('navigator', { getGamepads: () => { throw new Error('SecurityError'); } }); const p = new Pad(); expect(p.poll()).toBe(false); expect(p.live).toBe(false); });
  it('подсказки показывают кнопки того, чем играют', () => {
    expect(caps('нажмите [E]')).toBe('нажмите <kbd>E</kbd>'); device.pad = true; expect(caps('нажмите [E]')).toContain('pX'); expect(caps('<kbd>ЛКМ</kbd>')).toContain('pRB'); expect(caps('<kbd>1</kbd>Да')).toBe('Да');
  });
  it('в уроках с геймпадом не остаётся клавиш', () => { device.pad = true; for (const s of PROLOGUE.steps) expect(caps('pad' in s ? s.pad! : s.goal)).not.toContain('<kbd>'); });
});
