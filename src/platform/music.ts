/** Музыка сочиняется на месте: три станции радио и отдельная тема боя. Записей нет. */
import { RADIO, type Station } from '../sim/data';


export type Heat = 'calm' | 'war' | 'boss';
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** Простой повторяемый генератор: у песни есть тема, и она возвращается. */
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const note = (S: { root: number; scale: number[] }, deg: number, up = 0) => { const n = S.scale.length, o = Math.floor(deg / n); return S.root + S.scale[((deg % n) + n) % n]! + 12 * (o + up); };

export class Music {
  volume = 1; private air: GainNode; private radio: GainNode; private war: GainNode; private hum: GainNode;
  private song: { S: Station; tune: (number | null)[][]; beat: number; next: number; bars: number } | null = null; private rest = 0; private count = 1;
  private fight = { beat: 0, next: 0, heat: 'calm' as Heat, riff: [] as number[] }; private quiet = 0;
  constructor(private c: BaseAudioContext, out: AudioNode, private noise: AudioBuffer) {
    const c0 = this.c, gain = (v: number, to: AudioNode) => { const g = c0.createGain(); g.gain.value = v; g.connect(to); return g; };
    // Приёмник слышен как приёмник: узкая полоса и лёгкий треск.
    this.radio = gain(0, out); const lo = c0.createBiquadFilter(), hi = c0.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 3400; hi.type = 'highpass'; hi.frequency.value = 260; hi.connect(lo).connect(this.radio); this.air = gain(1, hi);
    this.hum = gain(0, out); const n = c0.createBufferSource(), nf = c0.createBiquadFilter(); n.buffer = noise; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.8; n.connect(nf).connect(this.hum); n.start();
    this.war = gain(0, out);
  }
  /** Зовётся каждый кадр: раскладывает ноты на четверть секунды вперёд. */
  step(station: number, heat: Heat, near = 1) {
    const t = this.c.currentTime, S = RADIO.stations[station - 1] ?? null, V = this.volume; this.quiet = heat === 'calm' ? this.quiet : t + 4;
    const battle = this.quiet > t; this.radio.gain.setTargetAtTime(S && !battle ? 0.5 * V : 0, t, battle ? 0.25 : 1.1); this.hum.gain.setTargetAtTime(S && !battle ? 0.006 * V : 0, t, 0.3); this.war.gain.setTargetAtTime(battle ? (heat === 'calm' ? 0 : 0.42 + 0.14 * near) * V : 0, t, heat === 'calm' ? 1.4 : 0.35);
    if (!S || this.song?.S !== S) { this.song = null; if (S) this.start(S, t + 0.3); } if (this.song) this.play(t); if (battle) this.drum(t, heat === 'calm' ? this.fight.heat : heat); else this.fight.next = 0;
  }
  private start(S: Station, at: number) {
    // Тема из двух тактов, ответ и мостик: А А Б А.
    const r = dice(977 * this.count++ + S.bpm * 31 + Math.floor(at * 7)), bars = S.chords.length, line = (hi: boolean) => { let d = hi ? 4 : 2; return Array.from({ length: S.beats * 2 }, (_, i) => { if (i % 2 ? r() < 0.55 : r() < 0.16 && i > 0) return null; d = Math.max(-1, Math.min(9, d + Math.round((r() - 0.5) * 5))); return i ? d : hi ? 4 : 2; }); };
    const a = [line(false), line(true)], b = [line(true), line(false)], tune = Array.from({ length: bars }, (_, i) => (Math.floor((i / bars) * 4) === 2 ? b : a)[i % 2]!); this.song = { S, tune, beat: 0, next: at, bars };
  }
  private play(t: number) {
    const q = this.song!, S = q.S, half = 30 / S.bpm; if (q.next < t - 0.5) q.next = t + 0.05; if (this.rest > t) return;
    while (q.next < t + 0.25) {
      const n = q.beat, per = S.beats * 2, bar = Math.floor(n / per), i = n % per, round = Math.floor(bar / q.bars), at = q.next + (i % 2 ? half * S.swing : 0), ch = S.chords[bar % q.bars]!;
      if (round >= 3) { this.rest = t + 5; this.start(S, t + 5.2); return; }
      this.under(S, ch, i, at, half); const m = q.tune[bar % q.bars]![i]; if (m !== null && m !== undefined && !(round === 0 && bar < 2)) this.lead(S.lead, note(S, m + ch, 2), at, half * (i % 2 ? 0.9 : 1.7), 0.15);
      q.beat++; q.next += half;
    }
  }
  /** Бас и аккомпанемент. */
  private under(S: Station, ch: number, i: number, at: number, half: number) {
    const chord = (v: number, len: number) => { for (const k of [0, 2, 4]) this.voice(hz(note(S, ch + k, 1)), at, len, v, 'triangle', 1400, this.air); }, bass = (d: number, v = 0.24) => this.voice(hz(note(S, ch + d, 0)), at, half * 1.6, v, 'triangle', 700, this.air);
    if (S.bass === 'march') { if (i % 4 === 0) bass(i ? 4 : 0); else if (i % 4 === 2) chord(0.05, half); if (i === 6 || i === 7 || i % 2 === 0) this.tick(at, i % 4 === 2 ? 0.09 : 0.04, 1900, this.air); }
    else if (S.bass === 'waltz') { if (i === 0) bass(0, 0.26); else if (i % 2 === 0) chord(0.06, half * 0.9); }
    else { if (i % 2 === 0) bass([0, 1, 2, 3][i / 2]!, 0.22); if (i % 4 === 2) { chord(0.05, half * 0.7); this.tick(at, 0.06, 2600, this.air); } }
  }
  private lead(kind: string, m: number, at: number, len: number, v: number) {
    const f = hz(m > 84 ? m - 12 : m);
    if (kind === 'pluck') { this.voice(f, at, Math.min(0.5, len), v * 1.5, 'sawtooth', 2400, this.air, 0.004); this.voice(f * 2, at, 0.12, v * 0.35, 'square', 3000, this.air, 0.003); }
    else if (kind === 'brass') { this.voice(f, at, len, v * 0.7, 'sawtooth', 1500, this.air, 0.045); this.voice(f * 1.004, at, len, v * 0.4, 'sawtooth', 1300, this.air, 0.05); }
    else { this.voice(f, at, len, v * 0.7, 'square', 1700, this.air, 0.03); this.voice(f * 0.5, at, len, v * 0.4, 'triangle', 1200, this.air, 0.03); }
  }
  /** Бой: барабан, низкая фигура и медь. У громадин медленнее и ниже. */
  private drum(t: number, heat: Heat) {
    const F = this.fight, S = heat === 'boss' ? RADIO.boss : RADIO.war, step = 15 / S.bpm; if (F.next < t - 0.3 || F.heat !== heat || !F.riff.length) { const r = dice(Math.floor(t * 1000) + 7); F.heat = heat; F.beat = 0; F.next = t + 0.06; F.riff = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 0 : r() < 0.4 ? Math.floor(r() * 5) : -9)); }
    while (F.next < t + 0.25) {
      const i = F.beat % 16, bar = Math.floor(F.beat / 16), at = F.next, big = heat === 'boss', out = this.war, move = [0, 0, 1, 0, 3, 3, 1, 0][bar % 8]!;
      if (i === 0 || i === 10 || (!big && i === 6)) this.voice(big ? 52 : 62, at, 0.24, 0.75, 'sine', 400, out, 0.002, 34); if (i === 4 || i === 12) this.tick(at, big ? 0.4 : 0.32, big ? 900 : 1500, out, big ? 0.3 : 0.15); if (i % 2 === 0) this.tick(at, 0.06, 5200, out, 0.04);
      const d = F.riff[i]!; if (d > -9) this.voice(hz(note(S, d + move)), at, step * 1.7, 0.3, 'sawtooth', big ? 420 : 620, out, 0.006);
      if (bar % 4 >= 2 && (i === 0 || i === 6)) for (const k of [0, 2, 4]) this.voice(hz(note(S, move + k, 2)), at, step * (big ? 5 : 2.6), 0.075, 'sawtooth', 1500, out, 0.02);
      if (bar % 8 >= 4 && i % 4 === 0) this.voice(hz(note(S, [4, 5, 7, 5][i / 4]! + move, 2)), at, step * 3.6, 0.1, 'square', 1300, out, 0.02);
      F.beat++; F.next += step;
    }
  }
  private voice(f: number, at: number, len: number, v: number, type: OscillatorType, cut: number, to: AudioNode, rise = 0.012, end = f) {
    const c = this.c, o = c.createOscillator(), q = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (end !== f) o.frequency.exponentialRampToValueAtTime(end, at + len); q.type = 'lowpass'; q.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + rise); g.gain.exponentialRampToValueAtTime(0.0008, at + rise + len); o.connect(q).connect(g).connect(to); o.start(at); o.stop(at + rise + len + 0.02);
  }
  private tick(at: number, v: number, f: number, to: AudioNode, len = 0.07) { const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 0.7; g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0008, at + len); s.connect(q).connect(g).connect(to); s.start(at, (at * 7) % 1.5); s.stop(at + len + 0.02); }
}
