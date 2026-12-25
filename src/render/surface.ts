/** Поверхности: рисунок кирпича, досок, земли и дороги. Картинки считает сама игра при запуске, отдельных файлов нет:
 *  страница, открытая с диска двойным щелчком, файлы картинок загрузить не может. */
import * as THREE from 'three';
import { LEAF_GLSL, LEAVES } from './sprigs';

/** Слои общей картинки. Нулевой слой это облачный узор: из него берём пятна на земле и облака. */
export const S = { none: 0, grass: 1, soil: 2, gravel: 3, sand: 4, rock: 5, brick: 6, siding: 7, plaster: 8, tiles: 9, stone: 10, cobble: 11, wood: 12, woodh: 13, paint: 14, plate: 15, iron: 16, brass: 17, rubber: 18, cloth: 19, leaves: 20, bark: 21, ribs: 22, glass: 23 } as const;
/** Сколько метров накрывает картинка каждого слоя. */
const SPAN = [40, 5, 5, 4, 5, 7, 2.4, 2.4, 5, 2.4, 4, 3.2, 1.6, 1.6, 2.2, 2.8, 1.6, 1.2, 0.9, 0.8, 3.4, 2.4, 1.2, 1.8], N = 512, LAYERS = SPAN.length;

/** Блеск слоя: металл ловит небо и солнце, дерево и ткань нет. */
const GLOSS = SPAN.map((_, i) => ({ [S.paint]: 0.55, [S.plate]: 0.4, [S.iron]: 0.6, [S.brass]: 1.2, [S.rubber]: 0.12, [S.glass]: 1.3 } as Record<number, number>)[i] ?? 0);
/** Слои, которые ржавеют. */
const RUSTY = SPAN.map((_, i) => ({ [S.paint]: 1, [S.plate]: 1, [S.iron]: 0.8 } as Record<number, number>)[i] ?? 0);
/** Полная потёртость: дробная часть номера слоя в вершине. */
export const WEAR = 0.45;
/** Номер вместо слоя у веточек с прозрачным фоном: их картинка в sprigs.ts. */
export const LEAF = 40;

/** Повторяемый случайный узор и его сумма по нескольким частотам. */
const hash = (i: number, j: number, k: number) => { let h = (i * 374761393 + j * 668265263 + k * 974634777) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function cloud(first: number, octaves: number, seed: number, fade = 0.55): Float32Array {
  const out = new Float32Array(N * N); let total = 0;
  for (let o = 0, p = first, a = 1; o < octaves; o++, p *= 2, a *= fade) {
    total += a; const g = new Float32Array(p * p); for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) g[j * p + i] = hash(i, j, seed + o * 17);
    const at = new Int32Array(N), w = new Float32Array(N); for (let i = 0; i < N; i++) { const u = (i * p) / N; at[i] = u | 0; const f = u - at[i]!; w[i] = f * f * (3 - 2 * f); }
    for (let y = 0; y < N; y++) { const j = at[y]! * p, J = ((at[y]! + 1) % p) * p, v = w[y]!; for (let x = 0; x < N; x++) { const i = at[x]!, I = (i + 1) % p, u = w[x]!, m = g[j + i]! + (g[j + I]! - g[j + i]!) * u, n = g[J + i]! + (g[J + I]! - g[J + i]!) * u; out[y * N + x]! += (m + (n - m) * v) * a; } }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total; return out;
}
/** Камешки: до края своего камня и номер камня. */
function pebbles(p: number, seed: number, jitter: number): [edge: Float32Array, id: Float32Array] {
  const edge = new Float32Array(N * N), id = new Float32Array(N * N), px = new Float32Array(p * p), py = new Float32Array(p * p); for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) { px[j * p + i] = 0.5 + (hash(i, j, seed) - 0.5) * jitter; py[j * p + i] = 0.5 + (hash(i, j, seed + 1) - 0.5) * jitter; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x * p) / N, v = (y * p) / N, i = u | 0, j = v | 0; let a = 9, b = 9, who = 0;
    for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) { const I = (i + r + p) % p, J = (j + q + p) % p, k = J * p + I, dx = i + r + px[k]! - u, dy = j + q + py[k]! - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; who = k; } else if (d < b) b = d; }
    edge[y * N + x] = Math.sqrt(b) - Math.sqrt(a); id[y * N + x] = hash(who, 3, seed);
  }
  return [edge, id];
}
/** Листья: каждый это вытянутое пятно с прожилкой, верхние светлее. */
function foliage(): [light: Float32Array, height: Float32Array] {
  const L = new Float32Array(N * N).fill(0.16), H = new Float32Array(N * N), many = 2600;
  for (let i = 0; i < many; i++) {
    const top = i / many, x = hash(i, 1, 50) * N, y = hash(i, 2, 50) * N, a = hash(i, 3, 50) * 6.283, len = 13 + hash(i, 4, 50) * 9, w = len * 0.42, c = Math.cos(a), s = Math.sin(a), light = 0.26 + top * 0.5 + hash(i, 5, 50) * 0.3, R = Math.ceil(len);
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const p = (u * c + v * s) / len, q = (v * c - u * s) / w, in2 = Math.abs(q) + p * p; if (in2 > 1) continue; const k = (((y + v) & (N - 1)) * N) + ((x + u) & (N - 1)); L[k] = light * (0.8 + 0.2 * (1 - in2)) * (Math.abs(q) < 0.12 ? 0.86 : 1); H[k] = top * 1.4 + (1 - in2) * 0.45; }
  }
  return [L, H];
}
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Spot = [light: number, height: number, warm: number];
function layers(): ((x: number, y: number, k: number) => Spot)[] {
  const big = cloud(4, 6, 1), mid = cloud(16, 5, 2), fine = cloud(64, 3, 3, 0.7), [ge, gi] = pebbles(44, 5, 0.95), [ce, ci] = pebbles(9, 9, 0.6), [re, ri] = pebbles(5, 12, 1), [lf, lh] = foliage();
  /** Где краска облезла: крупные пятна с рваным краем. */
  const rust = (k: number) => big[k]! * 0.55 + mid[k]! * 0.35 + fine[k]! * 0.1;
  const wrap = (v: number) => ((v % N) + N) % N, at = (f: Float32Array, x: number, y: number) => f[wrap(y | 0) * N + wrap(x | 0)]!;
  /** Узор, вытянутый в s раз вдоль along. К краю картинки он переходит в своё начало, иначе на стволе видно кольцо. */
  const long = (f: Float32Array, cross: number, along: number, s: number) => { const v = wrap(along), t = step(N * 0.7, N, v), a = at(f, cross, v / s + N); return t ? a + (at(f, cross, (v - N) / s + N) - a) * t : a; };
  /** Кладка: ряды высотой h точек, камень длиной w, шов t. Возвращает глубину от шва и номер камня. */
  const course = (x: number, y: number, w: number, h: number, t: number): [number, number] => { const wob = (at(mid, x, y) - 0.5) * 5, r = Math.floor(y / h), X = wrap(x + (r % 2) * (w / 2)), c = Math.floor(X / w), dx = Math.min(X - c * w, (c + 1) * w - X) + wob * 0.5, dy = Math.min(y - r * h, (r + 1) * h - y) + wob * 0.4; return [step(t * 0.4, t * 1.7, Math.min(dx, dy)), hash(c, r, 40)]; };
  const grain = (x: number, y: number): Spot => { const g = long(fine, x * 3 + at(mid, x, y) * 8, y, 6), b = long(big, x * 2, y, 3), crack = step(0.7, 0.76, long(mid, x * 4, y, 7)); return [0.72 + g * 0.4 + (b - 0.5) * 0.3 - crack * 0.24, g * 0.5 - crack * 0.6, b]; };
  return [
    (_x, _y, k) => [big[k]!, 0, mid[k]!],
    // Трава: короткие штрихи стеблей и проплешины.
    (x, y, k) => { const s = at(fine, x * 2 + y * 0.35, y * 0.5), t = at(fine, x * 1.6 - y * 0.4 + 90, y * 0.45 + 70), h = Math.max(s, t), b = big[k]!; return [0.42 + h * 0.75 + (b - 0.5) * 0.35, h * 1.1, 0.5 + (mid[k]! - 0.5) * 1.5]; },
    // Земля: комья, редкие камешки и трещины.
    (_x, _y, k) => { const st = gi[k]! > 0.86 ? step(0.12, 0.3, ge[k]!) : 0; return [0.55 + mid[k]! * 0.5 + (fine[k]! - 0.5) * 0.35 + st * 0.22, mid[k]! * 1.3 + fine[k]! * 0.35 + st * 0.5, big[k]!]; },
    // Гравий укатанной дороги.
    (_x, _y, k) => { const on = step(0.05, 0.4, ge[k]!), some = step(0.5, 0.62, gi[k]! * 0.6 + big[k]! * 0.55); return [0.66 + on * some * (0.1 + (gi[k]! - 0.6) * 0.5) + (mid[k]! - 0.5) * 0.55 + (fine[k]! - 0.5) * 0.3, on * some * 0.4 + mid[k]! * 0.9 + fine[k]! * 0.15, big[k]!]; },
    // Песок: рябь.
    (x, y, k) => { const w = Math.sin((y / N) * Math.PI * 2 * 14 + (big[k]! - 0.5) * 16) * 0.5 + 0.5; return [0.84 + w * 0.12 + (fine[k]! - 0.5) * 0.28, w * 0.7 + fine[k]! * 0.16 + x * 0, mid[k]!]; },
    // Скала: сколы и пласты.
    (x, y, k) => { const j = wrap(Math.floor(y + (big[k]! - 0.5) * 190)) * N + x, c = step(0, 0.13, re[j]! + (fine[k]! - 0.5) * 0.12), f = Math.abs(mid[k]! - 0.5) * 2, lay = at(mid, x * 0.5, y * 3 + big[k]! * 120); return [0.62 + c * 0.07 + (ri[j]! - 0.5) * 0.16 + f * 0.4 + (lay - 0.5) * 0.7 + (fine[k]! - 0.5) * 0.2, c * 0.2 + ri[j]! * 0.5 + mid[k]! * 1.2 + lay * 1.4, big[k]!]; },
    // Кирпич.
    (x, y, k) => { const [d, r] = course(x, y, N / 5, N / 12, 4); return [d * (0.72 + r * 0.42 + (fine[k]! - 0.5) * 0.34) + (1 - d) * 1.18, d * (0.85 + r * 0.2) + fine[k]! * 0.18, 0.35 + r * 0.4]; },
    // Обшивка доской внахлёст.
    (x, y, k) => { const h = N / 8, r = Math.floor(y / h), f = (y - r * h) / h, [g, gh] = grain(y * 1.1 + r * 61, x + r * 133), X = wrap(x + r * 190), j = step(0, 3, Math.min(X, N - X)), sh = step(0, 0.1, f); return [(0.5 + sh * 0.5) * (0.3 + g * 0.72 + (hash(r, 1, 7) - 0.5) * 0.14) * (0.7 + 0.3 * j), (1 - f) * 1.6 * sh + gh * 0.16 + j * 0.3, mid[k]!]; },
    // Штукатурка с потёками.
    (x, y, k) => { const run = long(mid, x * 2, y, 9), chip = step(0.66, 0.7, big[k]!); return [0.86 + (big[k]! - 0.5) * 0.36 + (run - 0.5) * 0.22 + (fine[k]! - 0.5) * 0.14 - chip * 0.14, mid[k]! * 0.6 + fine[k]! * 0.2 - chip * 0.4, big[k]!]; },
    // Черепица и дранка: ряд ложится на ряд.
    (x, y, k) => { const h = N / 7, w = N / 8, r = Math.floor(y / h), f = (y - r * h) / h, X = wrap(x + (r % 2) * (w / 2)), c = Math.floor(X / w), e = Math.min(X - c * w, (c + 1) * w - X), id = hash(c, r, 21), gap = step(0.5, 3.5, e), lip = step(0, 0.13, f - id * 0.05); return [(0.45 + 0.55 * lip) * (0.6 + 0.4 * gap) * (0.76 + id * 0.44 + (fine[k]! - 0.5) * 0.3), (1 - f) * 1.8 * lip + gap * 0.4 + id * 0.25, 0.3 + id * 0.5]; },
    // Тёсаный камень.
    (x, y, k) => { const [d, r] = course(x, y, N / 4, N / 8, 5); return [d * (0.8 + r * 0.26 + (mid[k]! - 0.5) * 0.4) + (1 - d) * 0.56, d * 0.95 + mid[k]! * 0.6 + r * 0.1, 0.3 + r * 0.4]; },
    // Булыжник.
    (_x, _y, k) => { const d = step(0.03, 0.26, ce[k]!); return [0.48 + d * (0.36 + ci[k]! * 0.28) + (fine[k]! - 0.5) * 0.22, d * 1.7 + mid[k]! * 0.2, 0.3 + ci[k]! * 0.4]; },
    // Дерево: волокно стоймя и лёжа.
    (x, y) => grain(x, y),
    (x, y) => grain(y, x),
    // Крашеный лист: царапины, сколы, потёки. Третье число у железа это рельеф ржавчины.
    (x, y, k) => { const chip = rust(k), scr = step(0.8, 0.86, long(fine, y * 3 + 40, x, 1.4)) * step(0.5, 0.7, at(mid, x + 60, y)), run = long(mid, x * 2, y, 7); return [0.9 + (big[k]! - 0.5) * 0.44 + (run - 0.5) * 0.5 + (fine[k]! - 0.5) * 0.14 + scr * 0.34 - step(0.545, 0.57, chip) * 0.16, 0.4 + mid[k]! * 0.18 - step(0.66, 0.72, chip) * 0.18 - scr * 0.1, chip]; },
    // Обшивка листами: швы и заклёпки.
    (x, y, k) => { const w = N / 2, h = N / 4, r = Math.floor(y / h), X = wrap(x + (r % 2) * (w / 2)), c = Math.floor(X / w), u = X - c * w, v = y - r * h, e = Math.min(u, w - u, v, h - v), seam = step(0.5, 3.5, e), p = 32, a = Math.min(u, w - u), b = Math.min(v, h - v), du = a < b ? a - 11 : (u % p) - p / 2, dv = a < b ? (v % p) - p / 2 : b - 11, knob = 1 - step(3, 5.5, Math.hypot(du, dv)), chip = rust(k) + (1 - step(2, 16, e)) * 0.05; return [(0.45 + seam * 0.55) * (0.84 + hash(c, r, 71) * 0.14 + (big[k]! - 0.5) * 0.24 + (long(mid, x * 2, y, 7) - 0.5) * 0.3 + (fine[k]! - 0.5) * 0.1 + knob * 0.14), seam * 0.8 + knob * 0.9 + mid[k]! * 0.25, chip]; },
    // Голое железо: окалина и следы обработки.
    (x, y, k) => { const br = long(fine, y * 2, x, 5), pit = step(0.68, 0.75, mid[k]!); return [0.8 + (br - 0.5) * 0.34 + (big[k]! - 0.5) * 0.4 + (fine[k]! - 0.5) * 0.24 - pit * 0.16, fine[k]! * 0.35 - pit * 0.35 + br * 0.12, rust(k)]; },
    // Латунь и медь: тёмный налёт в пятнах, светлые потёртости.
    (x, y, k) => { const br = long(fine, y * 2, x, 6), dull = step(0.5, 0.72, big[k]! * 0.6 + mid[k]! * 0.45); return [1 - dull * 0.34 + (br - 0.5) * 0.24 + (mid[k]! - 0.5) * 0.24, br * 0.12 + mid[k]! * 0.22, 0.7 - dull * 0.5]; },
    // Резина: пыль в мелких бороздах.
    (x, y, k) => { const g = step(0.1, 0.3, Math.abs(((y / N) * 12) % 1 - 0.5)); return [0.8 + g * 0.08 + (fine[k]! - 0.5) * 0.4 + (big[k]! - 0.5) * 0.5 + x * 0, g * 0.2 + fine[k]! * 0.3, big[k]!]; },
    // Ткань и кожа: плетение и складки.
    (x, y, k) => { const f = (Math.PI * 2 * 48) / N, q = Math.sin(x * f) * Math.sin(y * f), fold = at(mid, x + big[k]! * 60, y); return [0.82 + q * 0.1 + (fold - 0.5) * 0.5 + (fine[k]! - 0.5) * 0.12, fold * 2.2 + q * 0.12, big[k]!]; },
    // Листва: слои листьев, в просветах темно.
    (_x, _y, k) => [lf[k]! + (big[k]! - 0.5) * 0.3, lh[k]!, 0.3 + lf[k]! * 0.4 + (mid[k]! - 0.5) * 0.5],
    // Кора: глубокие продольные трещины.
    (x, y, k) => { const v = Math.abs(long(mid, x * 2 + (big[k]! - 0.5) * 50, y, 4) - 0.5) * 2, d = step(0.03, 0.3, v); return [0.42 + d * 0.5 + (fine[k]! - 0.5) * 0.3 + (big[k]! - 0.5) * 0.2, d * 1.6 + fine[k]! * 0.2, big[k]!]; },
    // Рёбра кактуса с колючками.
    (x, y, k) => { const u = ((x / N) * 6) % 1, rib = Math.sin(u * Math.PI), thorn = 1 - step(1.5, 4, Math.hypot((u - 0.5) * 85, (y % 32) - 16)); return [0.55 + rib * 0.42 + thorn * 0.5 + (mid[k]! - 0.5) * 0.24, rib * 2, 0.4 + thorn * 0.4]; },
    // Стекло: пыль и разводы.
    (_x, _y, k) => [0.9 + (big[k]! - 0.5) * 0.35 + (mid[k]! - 0.5) * 0.12, 0, 0.5],
  ];
}

/** Общая картинка всех слоёв: яркость, теплота оттенка и наклон поверхности. Средняя яркость слоя ровная, поэтому вдали цвета остаются прежними. */
function paint(): THREE.DataArrayTexture {
  const data = new Uint8Array(N * N * 4 * LAYERS), L = new Float32Array(N * N), H = new Float32Array(N * N), W = new Float32Array(N * N);
  layers().forEach((f, n) => {
    let sum = 0, warm = 0; for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const s = f(x, y, k); L[k] = s[0]; H[k] = s[1]; W[k] = s[2]; sum += s[0]; warm += s[2]; } sum /= N * N; warm /= N * N;
    for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
      const o = (n * N * N + k) * 4, dx = H[y * N + ((x + 1) % N)]! - H[y * N + ((x + N - 1) % N)]!, dy = H[((y + 1) % N) * N + x]! - H[((y + N - 1) % N) * N + x]!;
      data[o] = Math.min(255, Math.max(0, (L[k]! / sum) * 127.5)); data[o + 1] = Math.min(255, Math.max(0, 127.5 + (W[k]! - warm) * 255)); data[o + 2] = Math.min(255, Math.max(0, 127.5 - dx * 210)); data[o + 3] = Math.min(255, Math.max(0, 127.5 - dy * 210));
    }
  });
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
let sheet: THREE.DataArrayTexture | null = null;
/** detail: 1 поверхности видны, 0 простая заливка. */
export const SKIN = { surf: { get value() { return (sheet ??= paint()); } }, detail: { value: 1 }, /** Мягкий свет: затемнение у земли. */ soft: { value: 1 } };

const HEAD = `uniform highp sampler2DArray surf; uniform float detail, soft;
const float SPAN[${LAYERS}] = float[${LAYERS}](${SPAN.map((v) => v.toFixed(1)).join(',')}), GLOSS[${LAYERS}] = float[${LAYERS}](${GLOSS.map((v) => v.toFixed(2)).join(',')}), RUSTY[${LAYERS}] = float[${LAYERS}](${RUSTY.map((v) => v.toFixed(2)).join(',')});
vec3 tilt(vec3 n, vec3 p, vec2 uv, vec2 t) { vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 a = dFdx(uv), b = dFdy(uv); vec3 q1p = cross(q1, n), q0p = cross(n, q0), T = q1p * a.x + q0p * b.x, B = q1p * a.y + q0p * b.y; float d = max(dot(T, T), dot(B, B)); return d == 0. ? n : normalize(n + (T * t.x + B * t.y) * inversesqrt(d)); }
vec3 warmth(float w) { return 1. + (w - .5) * vec3(.22, .02, -.2); }
`;
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const wire = (s: Shader, vert: string, vmain: string, frag: string, color: string, normal: string) => {
  Object.assign(s.uniforms, SKIN);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vmain}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}${frag}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`);
};
/** Крона между камерой и машиной редеет точками, чтобы лес не прятал игрока. eye и car двигает View. */
export const CANOPY = { eye: { value: new THREE.Vector3() }, car: { value: new THREE.Vector3() } };
/** Листья чуть качает ветер, чем дальше от земли, тем сильнее. */
const SWAY = `
attribute vec2 leaf; varying vec2 vLeaf; uniform float wind;
void sway(inout vec3 p) { vLeaf = leaf; if (leaf.x <= 0.) return; float at = wind * 1.5 + p.x * .8 + p.z * .7;
#ifdef USE_INSTANCING
  at += instanceMatrix[3].x * .13 + instanceMatrix[3].z * .11;
#endif
  p += vec3(sin(at), sin(at * 1.7) * .4, cos(at * .83)) * min(.09, .02 + p.y * .012); }`;
/** Тень от листвы тоже с просветами. */
function lace(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, LEAVES);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${SWAY}`).replace('#include <project_vertex>', 'sway(transformed);\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; uniform sampler2D sprigs;').replace('void main() {', 'void main() {\nif (vLeaf.x > 0. && texture2D(sprigs, vLeaf).a < .4) discard;'); }; return m;
}
/** Модели: слой лежит в вершинах (`mat`), картинка ложится по грани в метрах модели. grime темнит у земли, crown это деревья. */
function clad(o: { side?: THREE.Side; grime?: boolean; crown?: boolean; color?: number } = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide, alphaToCoverage: !!o.crown, color: o.color ?? 0xffffff });
  m.onBeforeCompile = (s) => {
    wire(s, 'attribute float mat; flat varying float vMat; varying vec3 vAt, vUp;', 'vMat = mat; vAt = position; vUp = normal;', 'flat varying float vMat; varying vec3 vAt, vUp;', `
${o.crown ? `bool leafy = vMat > ${LEAF - 1}.; int lay = leafy ? 0 : int(vMat + .02);` : 'int lay = int(vMat + .02);'} vec3 face = abs(normalize(cross(dFdx(vAt), dFdy(vAt)))); bool wide = face.x > face.z * 1.03 + .02; vec2 suv = face.y > max(face.x, face.z) * 1.02 + .01 ? (wide ? vec2(vAt.z, vUp.x < 0. ? vAt.x : -vAt.x) : vec2(vAt.x, vUp.z < 0. ? vAt.z : -vAt.z)) / vec2(1., max(.6, face.y)) : vec2(wide ? vAt.z : vAt.x, vAt.y);
suv /= SPAN[lay]; vec4 skin = lay > 0 && detail > 0. ? textureGrad(surf, vec3(suv, float(lay)), dFdx(suv), dFdy(suv)) : vec4(.5); float gloss = GLOSS[lay] * detail;
if (lay > 0 && detail > 0.) { diffuseColor.rgb *= mix(1., skin.r * 2., .85) * (RUSTY[lay] > 0. ? vec3(1.) : warmth(skin.g));
  /* Крупные пятна из нулевого слоя прячут повтор картинки на больших бортах. */ if (RUSTY[lay] > 0.) { vec2 broad = suv * .31; float t = .66 - (vMat - float(lay)) * .34 + (.5 - textureGrad(surf, vec3(broad, 0.), dFdx(broad), dFdy(broad)).r) * .55, red = smoothstep(t, t + .07, skin.g) * RUSTY[lay]; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.14, .056, .026) * (.4 + skin.r * 1.3), red * .85); gloss *= 1. - red; } }
${o.grime ? 'if (lay > 0) { float low = vAt.y + (skin.r - .5) * .8; diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.6, .54, .47), vec3(1.), smoothstep(-.1, 1.5, low)), soft); }' : ''}`, `
if (lay > 0 && detail > 0.) normal = tilt(normal, -vViewPosition, suv, (skin.ba - .5) * 1.5);`);
    // Блеск без отражений: металл светлеет там, где отразил бы небо, и ловит солнце, если грань не в тени.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0
if (gloss > 0.) { vec3 eyeward = normalize(vViewPosition), back = reflect(-eyeward, normal), sun = directionalLights[0].color; float sky = dot(back, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), rim = pow(1. - max(dot(eyeward, normal), 0.), 3.);
  outgoingLight *= 1. + gloss * (smoothstep(-.3, .8, sky) * .85 - .32 + rim * .5);
  float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb * sun, vec3(1.)) * .2 + 1e-3), 0., 1.);
  outgoingLight += gloss * lit * pow(max(dot(back, directionalLights[0].direction), 0.), 22.) * sun * .16 * (diffuseColor.rgb * 1.6 + .2); }
#endif
#include <opaque_fragment>`);
    if (!o.crown) return;
    Object.assign(s.uniforms, CANOPY);
    Object.assign(s.uniforms, LEAVES); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot;${SWAY}`).replace('#include <project_vertex>', 'sway(transformed);\n#include <project_vertex>\nvec4 spot = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nspot = instanceMatrix * spot;\n#endif\nvSpot = (modelMatrix * spot).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; varying vec2 vLeaf;\nuniform vec3 eye;\nuniform vec3 car;\n${LEAF_GLSL}`).replace('void main() {', 'void main() {\nvec3 ray = car - eye; float along = clamp(dot(vSpot - eye, ray) / dot(ray, ray), 0.0, 0.94), off = distance(vSpot, eye + ray * along);\nif (off < 4.2 && off < 1.4 + 2.8 * fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.00584))))) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vMat > 39.) { vec4 s = sprig(vLeaf, diffuseColor.rgb); if (s.a < .3) discard; diffuseColor = vec4(s.rgb, clamp((s.a - .5) / max(fwidth(s.a), 1e-3) + .5, 0., 1.)); }')
      // Лист светится одинаково с обеих сторон: нормаль у него от всей кроны.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (leafy) normal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => `clad${o.grime ? 'g' : ''}${o.crown ? 'c' : ''}`; return m;
}
/** cladding постройки, cliffs обрывы, hull машины и вещи, crown деревья, char сгоревшие машины. */
export const cladding = clad({ grime: true }), cliffs = clad({ grime: true, side: THREE.DoubleSide }), hull = clad(), crown = clad({ grime: true, crown: true, side: THREE.DoubleSide }), char = clad({ color: 0x6b645d });
crown.userData.depth = lace();
/** Земля: четыре доли (трава, почва, песок, скала), остаток гравий. Вторая, крупная выборка прячет повтор картинки. */
export const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
ground.onBeforeCompile = (s) => wire(s, 'attribute vec4 kind; varying vec4 vKind; varying vec3 vAt;', 'vKind = kind; vAt = position;', 'varying vec4 vKind; varying vec3 vAt;', `
vec2 tn = vec2(0.); vec3 tone = vec3(0.); vec2 flatAt = vAt.xz, gx = dFdx(flatAt), gy = dFdy(flatAt), wallAt = vec2(vAt.x + vAt.z, vAt.y * 1.4), wx = dFdx(wallAt), wy = dFdy(wallAt); vec4 far = detail > 0. ? texture(surf, vec3(flatAt / 57., 0.)) : vec4(.5);
if (detail > 0.) {
  float w[5] = float[5](vKind.x, vKind.y, vKind.z, vKind.w, max(0., 1. - dot(vKind, vec4(1.)))); int lays[5] = int[5](${S.grass}, ${S.soil}, ${S.sand}, ${S.rock}, ${S.gravel}); float sum = 0.; diffuseColor.rgb *= mix(vec3(1.), vec3(.84, .92, .7), vKind.x * smoothstep(-.03, .04, diffuseColor.g - diffuseColor.r));
  for (int i = 0; i < 5; i++) { if (w[i] < .02) continue; int l = lays[i]; float k = 1. / SPAN[l]; vec4 a = l == ${S.rock} ? textureGrad(surf, vec3(wallAt * k, float(l)), wx * k, wy * k) : textureGrad(surf, vec3(flatAt * k, float(l)), gx * k, gy * k), b = textureGrad(surf, vec3(flatAt.yx * k * .23, float(l)), gx.yx * k * .23, gy.yx * k * .23);
    float r = mix(a.r, b.r, .3), q = w[i] * (.25 + r); q *= q; sum += q; tone += q * mix(1., r * 2., .8) * warmth(a.g); tn += q * (a.ba - .5); }
  diffuseColor.rgb *= tone / max(sum, 1e-4) * (.7 + far.r * .6) * warmth(far.g); tn /= max(sum, 1e-4);
}`, 'if (detail > 0.) normal = tilt(normal, -vViewPosition, vAt.xz, tn * 1.3);');
/** Дороги: слой и место поперёк полотна. Край осыпается неровно, а не обрывается по линейке. */
export const paving = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
paving.onBeforeCompile = (s) => wire(s, 'attribute vec2 bed; flat varying float vMat; varying float vRim; varying vec3 vAt;', 'vMat = bed.x; vRim = bed.y; vAt = position;', 'flat varying float vMat; varying float vRim; varying vec3 vAt;', `
int lay = int(vMat + .5); vec2 suv = vAt.xz / SPAN[lay]; vec4 skin = detail > 0. ? texture(surf, vec3(suv, float(lay))) : vec4(.5), far = detail > 0. ? texture(surf, vec3(vAt.xz / 23., 0.)) : vec4(.5);
if (detail > 0.) { if (vRim > .02 && vRim + (skin.r - .5) * .9 + (far.r - .5) * 1.1 > .62) discard; diffuseColor.rgb *= mix(1., skin.r * 2., .85) * warmth(skin.g) * (.86 + far.r * .28); }`, 'if (detail > 0.) normal = tilt(normal, -vViewPosition, suv, (skin.ba - .5) * 1.3);');
