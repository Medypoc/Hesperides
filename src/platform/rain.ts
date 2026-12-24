/** Дождь: глухой шум вдали, тысячи отдельных капель по земле и гулкие удары по крыше машины. Кусок замкнут: конец переходит в начало без щелчка. */
import { Rng } from '../sim/rng';
/** Длина куска в секундах: повтор на слух не заметен. */
const LONG = 7;

export function makeRain(rate: number, seed = 7): [Float32Array, Float32Array] {
  const n = Math.round(rate * LONG), R = new Rng(seed), out: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)], TAU = Math.PI * 2;
  // Далёкий дождь: мягкий шум без верхов. Фильтр проходит круг дважды, чтобы края сошлись.
  for (const ch of out) {
    const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = R.next() * 2 - 1; let a = 0, b = 0, low = 0; const k = 1 - Math.exp((-TAU * 750) / rate), h = 1 - Math.exp((-TAU * 130) / rate);
    for (let i = 0; i < n * 2; i++) { const j = i % n; a += (w[j]! - a) * k; b += (a - b) * k; low += (b - low) * h; if (i >= n) ch[j] = (b - low) * 0.4; }
  }
  /** Одна капля: короткий затухающий звон, `slide` меняет высоту к концу. */
  const drop = (hz: number, sec: number, vol: number, pan: number, slide = 0) => {
    const from = Math.floor(R.next() * n), len = Math.floor(sec * 5 * rate), l = Math.sqrt(1 - pan) * vol, r = Math.sqrt(pan) * vol, rise = Math.max(8, rate * 0.0006); let ph = R.next() * TAU;
    for (let i = 0; i < len; i++) { const t = i / rate, e = Math.exp(-t / sec) * Math.min(1, i / rise), s = Math.sin(ph) * e, j = (from + i) % n; ph += (TAU * hz * (1 + (slide * i) / len)) / rate; out[0][j]! += s * l; out[1][j]! += s * r; }
  };
  // Громких капель мало, тихих много: из-за этого слышны отдельные удары, а не ровное шуршание.
  const loud = () => 0.02 + 0.2 * R.next() ** 5;
  for (let i = 0; i < 620 * LONG; i++) drop(R.range(900, 5600), R.range(0.0009, 0.0035), loud(), R.next());
  for (let i = 0; i < 46 * LONG; i++) drop(R.range(380, 900), R.range(0.008, 0.02), loud() * 0.9, R.next(), 0.7);
  for (let i = 0; i < 26 * LONG; i++) { const hz = R.range(170, 340), v = loud() * 1.3, p = R.range(0.25, 0.75); drop(hz, R.range(0.018, 0.04), v, p); drop(hz * 2.76, 0.012, v * 0.5, p); }
  // Порывы: дождь то гуще, то реже. Период укладывается в кусок целое число раз.
  let sum = 0; for (const ch of out) for (let i = 0; i < n; i++) { const t = i / n; ch[i]! *= 1 + 0.16 * Math.sin(TAU * t * 2) + 0.1 * Math.sin(TAU * t * 5 + 1); sum += ch[i]! ** 2; }
  const k = 0.16 / Math.sqrt(sum / (n * 2)); for (const ch of out) for (let i = 0; i < n; i++) ch[i] = Math.max(-1, Math.min(1, ch[i]! * k));
  return out;
}
