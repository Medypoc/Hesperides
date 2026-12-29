/** Звук синтезируется на месте: двигатель, выстрелы, удары. Файлами приходят музыка и дождь (`music.ts`). */
import { famOf } from '../sim/data';
import type { Game, Out } from '../sim/game';
import { MUSIC, Music, fetchTrack, gainOf, type Dial } from './music';
import { clamp, dist2, type V3 } from '../sim/math';
export class Sound {
  muted = false; private ctx: AudioContext | null = null; private out!: GainNode; private eng!: { a: OscillatorNode; b: OscillatorNode; f: BiquadFilterNode; g: GainNode }; private rain!: GainNode; private noise!: AudioBuffer; private lastShot = 0; music: Music | null = null; private vol: Record<Dial, number> = { ...MUSIC.volume }; private fx!: GainNode;
  /** Браузер мог усыпить звук, если игру начали с геймпада: будим при каждом нажатии. */
  wake() { if (this.ctx?.state === 'suspended') void this.ctx.resume(); }
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.full; this.out.connect(c.destination); this.fx = c.createGain(); this.fx.gain.value = gainOf(this.vol.fx); this.fx.connect(this.out);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const g = c.createGain(), f = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 260; a.type = 'sawtooth'; b.type = 'square'; a.connect(f); b.connect(f); f.connect(g).connect(this.fx); a.start(); b.start(); this.eng = { a, b, f, g };
      this.rain = c.createGain(); this.rain.gain.value = 0; this.rain.connect(this.fx); this.pour(); this.music = new Music(c, this.out); this.music.tune(this.vol.music, false);
    } catch { this.ctx = null; }
  }
  /** Запись дождя грузится на заставке и крутится всё время, громкость ей даёт погода. */
  private pour() {
    const c = this.ctx!, T = MUSIC.tracks['rain']!; void fetchTrack(c, 'rain').then((b) => { const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.loopStart = T.loop[0]!; n.loopEnd = T.loop[1]!; n.connect(this.rain); n.start(); }).catch((e) => console.warn('Дождь не загрузился', e));
  }
  /** Громкость всей игры с учётом выключателя. */
  private get full() { return this.muted ? 0 : 0.5 * gainOf(this.vol.all); }
  /** Ползунок громкости: спросить или сдвинуть, 0–100. Сдвинули при выключенном звуке, значит звук нужен. */
  tune(d: Dial, v?: number) {
    if (v === undefined) return this.vol[d]; this.vol[d] = v = Math.max(0, Math.min(100, Math.round(v))); if (!this.ctx) return v; const t = this.ctx.currentTime;
    if (this.muted) this.toggle(); if (d === 'all') this.out.gain.setTargetAtTime(this.full, t, 0.03); else if (d === 'fx') this.fx.gain.setTargetAtTime(gainOf(v), t, 0.03); else this.music?.tune(v, true); return v;
  }
  /** Вкладку спрятали: игра стоит, и звук тоже. */
  sleep(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }
  /** Тишина после взрыва: звук уходит за секунду и возвращается, когда снова видно дорогу. */
  hush(on: boolean) { if (this.ctx) this.out.gain.setTargetAtTime(on ? 0 : this.full, this.ctx.currentTime + (on ? 0.7 : 0), on ? 0.3 : 0.6); }
  toggle() { this.muted = !this.muted; if (this.ctx) this.out.gain.setTargetAtTime(this.full, this.ctx.currentTime, 0.05); return this.muted; }
  step(g: Game, throttle: number) {
    if (!this.ctx) return; this.rain.gain.setTargetAtTime(g.mode === 'drive' ? g.weather.rain * MUSIC.tracks['rain']!.gain : 0, this.ctx.currentTime, 0.4); const t = this.ctx.currentTime, v = g.player, k = clamp(Math.abs(v.speed) / (v.spec.vmax / 3.6), 0, 1), on = g.mode === 'drive' && v.state.fuel > 0, gear = (k * 3.2) % 1, big = v.state.kind === 'medium' ? 0.68 : 1;
    const hz = (34 + k * 34 + gear * 26 + Math.abs(throttle) * 9) * big; this.eng.a.frequency.setTargetAtTime(hz, t, 0.06); this.eng.b.frequency.setTargetAtTime(hz * 0.5, t, 0.06); this.eng.f.frequency.setTargetAtTime(220 + k * 480 + Math.abs(throttle) * 260, t, 0.08); this.eng.g.gain.setTargetAtTime(on ? 0.1 + Math.abs(throttle) * 0.07 : 0, t, 0.1);
  }
  private hiss(vol: number, len: number, freq: number, type: BiquadFilterType = 'lowpass', to = freq * 0.3) {
    const c = this.ctx!; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(f).connect(g).connect(this.fx); s.start(t, Math.random()); s.stop(t + len);
  }
  private tone(vol: number, len: number, a: number, b: number, type: OscillatorType = 'triangle', wait = 0) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + wait; o.type = type; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(this.fx); o.start(t); o.stop(t + len);
  }
  /** Гром доходит через секунду с лишним после вспышки: чем дальше ударило, тем позже и глуше. */
  thunder(far: number) { setTimeout(() => { if (!this.ctx || this.ctx.state !== 'running') return; const k = clamp(1.25 - far / 620, 0.3, 0.8); this.hiss(0.8 * k, 3.4, 420 * k + 120, 'lowpass', 45); this.tone(0.45 * k, 1.8, 62, 24); setTimeout(() => this.ctx && this.hiss(0.4 * k, 2.6, 240, 'lowpass', 40), 700); }, (far / 340) * 1000); }
  ui(name: 'click' | 'coin' | 'no') { if (!this.ctx) return; if (name === 'coin') { this.tone(0.16, 0.12, 1250, 1250); this.tone(0.14, 0.2, 1700, 1650, 'triangle', 0.07); } else if (name === 'no') this.tone(0.14, 0.16, 170, 120, 'square'); else this.tone(0.1, 0.05, 620, 480); }
  play(e: Out, ear: V3) {
    if (!this.ctx) return; const near = (p: V3) => clamp(1 - dist2(p, ear) / 130, 0.05, 1);
    switch (e.type) {
      case 'shot': {
        const k = near(e.pos), t = this.ctx.currentTime, fam = famOf(e.gun);
        if (fam === 'mg' || fam === 'hmg') { if (t - this.lastShot < 0.04) return; this.lastShot = t; if (fam === 'mg') { this.hiss(0.32 * k, 0.09, 2600); this.tone(0.2 * k, 0.07, 190, 70, 'square'); } else { this.hiss(0.5 * k, 0.15, 1500); this.tone(0.42 * k, 0.13, 120, 44, 'square'); } }
        else if (fam === 'shotgun') { this.hiss(0.9 * k, 0.26, 2200); this.tone(0.55 * k, 0.2, 150, 40, 'square'); this.tone(0.1 * k, 0.07, 700, 420, 'square', 0.42); }
        else if (fam === 'rocket') { this.hiss(0.55 * k, 1.1, 900, 'bandpass', 2600); this.tone(0.3 * k, 0.5, 240, 620, 'sawtooth'); }
        else if (fam === 'harpoon') { this.hiss(0.5 * k, 0.2, 1800); this.tone(0.4 * k, 0.25, 300, 90, 'square'); this.tone(0.08 * k, 0.6, 900, 500, 'sawtooth', 0.05); }
        else if (fam === 'flamer') { if (t - this.lastShot < 0.12) return; this.lastShot = t; this.hiss(0.32 * k, 0.32, 700, 'bandpass', 400); }
        else { this.hiss(0.8 * k, 0.5, 1100); this.tone(0.7 * k, 0.4, 120, 34); } break;
      }
      case 'hit': { const k = near(e.pos); if (e.crit) { this.tone(0.2 * k, 0.12, 1500, 700); this.tone(0.24 * k, 0.12, 380, 90, 'square'); this.hiss(0.22 * k, 0.12, 2400); } else if (e.weak) this.tone(0.12 * k, 0.16, 1900, 900); else { this.tone(0.22 * k, 0.1, 420, 130, 'square'); this.hiss(0.16 * k, 0.08, 1800); } break; }
      case 'boom': { const k = near(e.pos); this.hiss(1.1 * k, 1.1, 900, 'lowpass', 60); this.tone(0.9 * k, 0.7, 90, 26); break; }
      case 'stomp': { const k = near(e.pos); this.tone(1.1 * k, 0.55, 58, 22); this.hiss(0.7 * k, 0.5, 260, 'lowpass', 50); break; }
      case 'crash': { const k = near(e.pos) * clamp(e.power / 12, 0.15, 1); this.hiss(0.6 * k, 0.25, 700); this.tone(0.4 * k, 0.2, 160, 50, 'square'); break; }
      case 'dirt': if (e.big) this.hiss(0.4 * near(e.pos), 0.4, 500); break;
      case 'break': { const k = near(e.pos); this.hiss(0.3 * k, 0.16, e.kind === 'bush' ? 3200 : 1500); if (e.kind !== 'bush') this.tone(0.16 * k, 0.09, 260, 110, 'square'); break; }
      case 'say': this.tone(0.05, 0.05, 520, 430); this.tone(0.05, 0.06, 610, 500, 'triangle', 0.07); break;
      case 'level': [523, 659, 784].forEach((f, i) => this.tone(0.16, 0.3, f, f, 'triangle', i * 0.1)); break;
      case 'sound': if (e.name === 'wasp') { for (let i = 0; i < 6; i++) this.tone(0.06, 0.05, 1500 + (i % 2) * 500, 1200, 'square', i * 0.07); this.tone(0.1, 0.6, 180, 260, 'sawtooth'); } else if (e.name === 'alarm') { this.tone(0.2, 0.25, 330, 330, 'sawtooth'); this.tone(0.2, 0.35, 262, 262, 'sawtooth', 0.22); } else if (e.name === 'siren') { this.tone(0.24, 1, 280, 620, 'sawtooth'); this.tone(0.24, 0.95, 620, 280, 'sawtooth', 1); } else if (e.name === 'jam') { this.tone(0.14, 0.06, 900, 300, 'square'); this.tone(0.1, 0.08, 420, 260, 'square', 0.22); } else if (e.name === 'ready') { this.tone(0.12, 0.05, 500, 900, 'square'); this.tone(0.14, 0.05, 900, 700, 'square', 0.09); } else if (e.name === 'repair') { this.tone(0.2, 0.1, 1100, 700); this.tone(0.2, 0.1, 1200, 720, 'triangle', 0.16); } else if (e.name === 'quest') [392, 523, 659, 784].forEach((f, i) => this.tone(0.14, 0.34, f, f, 'triangle', i * 0.12)); else if (e.name === 'loot') this.ui('coin'); else if (e.name === 'smoke') this.hiss(0.5, 0.9, 1600, 'bandpass', 500); else if (e.name === 'oil') this.hiss(0.35, 0.5, 380); else if (e.name === 'hook') { this.tone(0.3, 0.12, 700, 260, 'square'); this.tone(0.12, 0.5, 180, 240, 'sawtooth', 0.1); } else if (e.name === 'tear') { this.hiss(0.6, 0.35, 2400); this.tone(0.4, 0.3, 240, 60, 'square'); } else if (e.name === 'horn') { this.tone(0.5, 1.6, 98, 92, 'sawtooth'); this.tone(0.4, 1.6, 147, 138, 'sawtooth'); this.hiss(0.3, 1.4, 500); } else if (e.name === 'boost') { this.hiss(0.6, 1.3, 1500, 'bandpass', 420); this.tone(0.35, 1.2, 62, 150, 'sawtooth'); } else if (e.name === 'pump') { this.tone(0.22, 0.16, 110, 60, 'square'); this.hiss(0.2, 0.3, 900, 'bandpass', 300); } else if (e.name === 'switch') this.tone(0.12, 0.05, 900, 500, 'square'); else if (e.name === 'fail') { this.tone(0.2, 0.22, 220, 160, 'triangle'); this.tone(0.2, 0.4, 165, 110, 'triangle', 0.16); } else if (e.name === 'mine') this.tone(0.2, 0.12, 240, 110, 'square'); break;
    }
  }
}
