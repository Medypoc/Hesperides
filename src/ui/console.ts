/** Консоль с командами: открывается клавишей под Esc, разбирает строку src/sim/cheats.ts. Пока она открыта, игра стоит. */
import type { Game } from '../sim/game';
import { cheat, help } from '../sim/cheats';

/** Сколько строк помнит окно. */
const KEEP = 60;
export class Console {
  open = false; private box = document.createElement('div'); private log: HTMLElement; private line: HTMLInputElement; private past: string[] = []; private at = 0;
  constructor(private g: Game, /** Команда выполнена. */ private done: () => void) {
    this.box.id = 'console'; this.box.hidden = true; this.box.innerHTML = '<div role="log"></div><label><span>&gt;</span><input type="text" aria-label="Команда" placeholder="помощь" autocomplete="off" autocapitalize="off" spellcheck="false"></label>'; document.body.append(this.box);
    this.log = this.box.querySelector('div')!; this.line = this.box.querySelector('input')!; this.write(`Консоль. Команды по-русски или по-английски:\n${help()}`);
    this.line.addEventListener('keydown', (e) => {
      // Esc и клавишу консоли разбирает Input, остальное до игры дойти не должно.
      if (e.code === 'Escape' || e.code === 'Backquote') return; e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) this.run(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); this.at = Math.min(this.past.length, Math.max(0, this.at + (e.key === 'ArrowUp' ? -1 : 1))); this.line.value = this.past[this.at] ?? ''; } else if (e.key === 'Tab') e.preventDefault();
    });
    // Щелчок мимо строки не должен оставлять её без ввода.
    this.box.addEventListener('mouseup', () => { if (!getSelection()?.toString()) this.line.focus(); });
  }
  show() { this.open = true; this.box.hidden = false; this.line.value = ''; this.line.focus(); this.log.scrollTop = this.log.scrollHeight; }
  hide() { this.open = false; this.line.blur(); this.box.hidden = true; }
  private run() {
    const t = this.line.value.trim(); if (!t) return; this.line.value = ''; if (this.past.at(-1) !== t) this.past.push(t); this.at = this.past.length;
    this.write(`> ${t}`, 'dim'); const r = cheat(this.g, t); this.write(r.text, r.ok ? 'good' : 'bad'); if (r.ok) this.done();
  }
  private write(text: string, tone = '') { const p = document.createElement('p'); p.textContent = text; p.className = tone; this.log.append(p); while (this.log.childElementCount > KEEP) this.log.firstElementChild!.remove(); this.log.scrollTop = this.log.scrollHeight; }
}
