/** Радио в кабине: станция, объявления между песнями и то, что диктор знает о ваших делах. Музыку играет src/platform/music.ts. */
import type { Game } from './game';
import { NEWS, RADIO } from './data';
import { running } from './ledger';
import { holds } from './state';

export class Radio {
  private left = 14; private said: string[] = [];
  constructor(private g: Game) {}
  /** 0 означает, что приёмник выключен. */
  get on() { return RADIO.stations[this.g.state.station - 1] ?? null; }
  /** Следующая станция по кругу, потом тишина. */
  tune() {
    const s = this.g.state; s.station = (s.station + 1) % (RADIO.stations.length + 1); this.left = 9; const S = this.on;
    this.g.emit({ type: 'sound', name: 'switch' }); this.g.note(S ? `Радио: «${S.name}», ${S.about}` : 'Радио выключено');
  }
  /** Новое о вас важнее новостей, новости важнее болтовни. */
  line(): string | null {
    const g = this.g, s = g.state, S = this.on; if (!S) return null; const fresh = (l: string[]) => l.filter((t) => !this.said.includes(t));
    const mine = fresh(S.lines.filter((l) => l.if && holds(s, l.if)).map((l) => l.text)), now = fresh([...running(s).map((n) => NEWS[n.id]!.text), ...(s.sky === 'clear' ? [] : [RADIO.sky[s.sky]]), ...(g.isNight() ? [RADIO.night] : [])]), idle = S.lines.filter((l) => !l.if).map((l) => l.text);
    const pool = mine.length && g.rng.chance(0.6) ? mine : now.length && g.rng.chance(0.5) ? now : fresh(idle).length ? fresh(idle) : idle, t = g.rng.pick(pool); this.said = [...this.said.slice(-9), t]; return t;
  }
  step(dt: number) {
    const g = this.g, S = this.on; if (!S || g.prologue.on || g.hostiles().length || (this.left -= dt) > 0) return; this.left = g.rng.range(RADIO.gap[0]!, RADIO.gap[1]!);
    const text = this.line(); if (text) g.emit({ type: 'say', id: g.player.id, name: `${S.voice}, «${S.name}»`, faction: 'player', text });
  }
}
