/** Поверхности: рисунок кирпича, досок, земли и дороги. Картинки считает сама игра при запуске, отдельных файлов нет:
 *  страница, открытая с диска двойным щелчком, файлы картинок загрузить не может. */
import * as THREE from 'three';

/** Слои общей картинки. Нулевой слой это облачный узор: из него берём пятна на земле и облака. */
export const S = { none: 0, grass: 1, soil: 2, gravel: 3, sand: 4, rock: 5, brick: 6, siding: 7, plaster: 8, tiles: 9, stone: 10, cobble: 11, wood: 12, woodh: 13 } as const;
/** Сколько метров накрывает картинка каждого слоя. */
const SPAN = [40, 5, 5, 4, 5, 7, 2.4, 2.4, 5, 2.4, 4, 3.2, 1.6, 1.6], N = 512, LAYERS = SPAN.length;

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
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Spot = [light: number, height: number, warm: number];
function layers(): ((x: number, y: number, k: number) => Spot)[] {
  const big = cloud(4, 6, 1), mid = cloud(16, 5, 2), fine = cloud(64, 3, 3, 0.7), [ge, gi] = pebbles(44, 5, 0.95), [ce, ci] = pebbles(9, 9, 0.6), [re, ri] = pebbles(5, 12, 1);
  const wrap = (v: number) => ((v % N) + N) % N, at = (f: Float32Array, x: number, y: number) => f[wrap(y | 0) * N + wrap(x | 0)]!;
  /** Кладка: ряды высотой h точек, камень длиной w, шов t. Возвращает глубину от шва и номер камня. */
  const course = (x: number, y: number, w: number, h: number, t: number): [number, number] => { const wob = (at(mid, x, y) - 0.5) * 5, r = Math.floor(y / h), X = wrap(x + (r % 2) * (w / 2)), c = Math.floor(X / w), dx = Math.min(X - c * w, (c + 1) * w - X) + wob * 0.5, dy = Math.min(y - r * h, (r + 1) * h - y) + wob * 0.4; return [step(t * 0.4, t * 1.7, Math.min(dx, dy)), hash(c, r, 40)]; };
  const grain = (x: number, y: number): Spot => { const g = at(fine, x * 3, y / 6 + at(mid, x, y) * 14), b = at(big, x * 2, y / 3), crack = step(0.7, 0.76, at(mid, x * 4, y / 7)); return [0.72 + g * 0.4 + (b - 0.5) * 0.3 - crack * 0.24, g * 0.5 - crack * 0.6, b]; };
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
    (x, y, k) => { const run = at(mid, x * 1.5, y / 9), chip = step(0.66, 0.7, big[k]!); return [0.86 + (big[k]! - 0.5) * 0.36 + (run - 0.5) * 0.22 + (fine[k]! - 0.5) * 0.14 - chip * 0.14, mid[k]! * 0.6 + fine[k]! * 0.2 - chip * 0.4, big[k]!]; },
    // Черепица и дранка: ряд ложится на ряд.
    (x, y, k) => { const h = N / 7, w = N / 8, r = Math.floor(y / h), f = (y - r * h) / h, X = wrap(x + (r % 2) * (w / 2)), c = Math.floor(X / w), e = Math.min(X - c * w, (c + 1) * w - X), id = hash(c, r, 21), gap = step(0.5, 3.5, e), lip = step(0, 0.13, f - id * 0.05); return [(0.45 + 0.55 * lip) * (0.6 + 0.4 * gap) * (0.76 + id * 0.44 + (fine[k]! - 0.5) * 0.3), (1 - f) * 1.8 * lip + gap * 0.4 + id * 0.25, 0.3 + id * 0.5]; },
    // Тёсаный камень.
    (x, y, k) => { const [d, r] = course(x, y, N / 4, N / 8, 5); return [d * (0.8 + r * 0.26 + (mid[k]! - 0.5) * 0.4) + (1 - d) * 0.56, d * 0.95 + mid[k]! * 0.6 + r * 0.1, 0.3 + r * 0.4]; },
    // Булыжник.
    (_x, _y, k) => { const d = step(0.03, 0.26, ce[k]!); return [0.48 + d * (0.36 + ci[k]! * 0.28) + (fine[k]! - 0.5) * 0.22, d * 1.7 + mid[k]! * 0.2, 0.3 + ci[k]! * 0.4]; },
    // Дерево: волокно стоймя и лёжа.
    (x, y) => grain(x, y),
    (x, y) => grain(y, x),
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
const float SPAN[${LAYERS}] = float[${LAYERS}](${SPAN.map((v) => v.toFixed(1)).join(',')});
vec3 tilt(vec3 n, vec3 p, vec2 uv, vec2 t) { vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 a = dFdx(uv), b = dFdy(uv); vec3 q1p = cross(q1, n), q0p = cross(n, q0), T = q1p * a.x + q0p * b.x, B = q1p * a.y + q0p * b.y; float d = max(dot(T, T), dot(B, B)); return d == 0. ? n : normalize(n + (T * t.x + B * t.y) * inversesqrt(d)); }
vec3 warmth(float w) { return 1. + (w - .5) * vec3(.22, .02, -.2); }
`;
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const wire = (s: Shader, vert: string, vmain: string, frag: string, color: string, normal: string) => {
  Object.assign(s.uniforms, SKIN);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vmain}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}${frag}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`);
};
/** Постройки: слой лежит в вершинах (`mat`), картинка ложится по стене или по скату в метрах модели. */
function clad(side: THREE.Side): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side });
  m.onBeforeCompile = (s) => wire(s, 'attribute float mat; flat varying float vMat; varying vec3 vAt, vUp;', 'vMat = mat; vAt = position; vUp = normal;', 'flat varying float vMat; varying vec3 vAt, vUp;', `
int lay = int(vMat + .5); vec3 face = abs(vUp); vec2 suv = face.y > face.x && face.y > face.z ? (face.x > face.z ? vec2(vAt.z, -sign(vUp.x) * vAt.x) : vec2(vAt.x, -sign(vUp.z) * vAt.z)) / vec2(1., max(.6, face.y)) : vec2(face.x > face.z ? vAt.z : vAt.x, vAt.y);
suv /= SPAN[lay]; vec4 skin = lay > 0 && detail > 0. ? textureGrad(surf, vec3(suv, float(lay)), dFdx(suv), dFdy(suv)) : vec4(.5);
if (lay > 0 && detail > 0.) { diffuseColor.rgb *= mix(1., skin.r * 2., .85) * warmth(skin.g); }
if (lay > 0) { float low = vAt.y + (skin.r - .5) * .8; diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.6, .54, .47), vec3(1.), smoothstep(-.1, 1.5, low)), soft); }`, `
if (lay > 0 && detail > 0.) normal = tilt(normal, -vViewPosition, suv, (skin.ba - .5) * 1.5);`);
  m.customProgramCacheKey = () => 'clad'; return m;
}
export const cladding = clad(THREE.FrontSide), cliffs = clad(THREE.DoubleSide);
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
