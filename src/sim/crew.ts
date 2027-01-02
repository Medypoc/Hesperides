/** Стрелок из бара: едет в вашей машине, берёт долю, помогает и говорит. */
import type { Game } from './game';
import { GUNNERS, keys, type GunnerId, type TownId } from './data';

export type Cue = 'start' | 'kill' | 'hurt' | 'night' | 'idle' | 'boss';
export class Crew {
  private quiet = 12; private heard: string[] = []; private dark = false; private low = false;
  constructor(private g: Game) {}
  get id(): GunnerId | null { return this.g.state.gunner; }
  inBar(t: TownId): GunnerId[] { if (this.g.state.coast === 'new') return []; /* В барах только люди нового сюжета. */ return keys(GUNNERS).filter((k) => GUNNERS[k].town === t && this.g.state.level >= GUNNERS[k].level); }
  hire(id: GunnerId): boolean { const s = this.g.state, P = GUNNERS[id]; if (s.gunner === id || s.money < P.fee) return false; s.money -= P.fee; s.gunner = id; this.g.refit(); return true; }
  dismiss() { this.g.state.gunner = null; this.g.refit(); }
  /** Реплика к случаю. Молчит, если только что говорил. */
  say(cue: Cue) {
    const id = this.id; if (!id || (this.quiet > 0 && cue !== 'boss' && cue !== 'start')) return; const P = GUNNERS[id], all = P.lines[cue], fresh = all.filter((l) => !this.heard.includes(l)), text = this.g.rng.pick(fresh.length ? fresh : all);
    this.heard.push(text); if (this.heard.length > 6) this.heard.shift(); this.quiet = cue === 'idle' ? 60 : 14; this.g.emit({ type: 'say', id: this.g.player.id, name: P.name, faction: 'player', text });
  }
  step(dt: number) {
    if (!this.id) return; const g = this.g, p = g.player; this.quiet -= dt; const dark = g.isNight(), low = p.state.hp < p.spec.hp * 0.45;
    if (dark && !this.dark) this.say('night'); if (low && !this.low) this.say('hurt'); this.dark = dark; this.low = low;
    if (this.quiet <= -20 && !g.hostiles().length && Math.abs(p.speed) > 8) this.say('idle');
  }
}
