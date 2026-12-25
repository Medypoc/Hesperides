/** Веточки, трава и цветы с прозрачным фоном: одна общая картинка. Её, как и поверхности, рисует сама игра. */
import * as THREE from 'three';
import { Rng } from '../sim/rng';

/** Клетки общей картинки: 4 в ряд. */
export const L = { oak: 0, birch: 1, needle: 2, palm: 3, grass: 4, seed: 5, poppy: 6, bell: 7, reed: 8, wheat: 9, acacia: 10, twig: 11 } as const;
export const COLS = 4, ROWS = 3; const CELL = 512;
/** Серое на картинке красит вершина, насыщенный цвет (лепестки, початки) остаётся своим. */
const gray = (v: number) => `rgb(${Math.round(v * 1.02)},${Math.round(v)},${Math.round(v * 0.93)})`;
type Ctx = CanvasRenderingContext2D;

/** Лист одним ударом кисти: рваный прямоугольник в два тона. */
function leaf(c: Ctx, x: number, y: number, len: number, w: number, a: number, v: number) {
  const W = Math.max(w * 0.95, 5), L2 = len * 1.05, q = (n: number) => Math.sin(x * 12.9 + y * 7.3 + n * 4.1) * W * 0.28, tone = 70 + Math.round((v - 78) / 28) * 32; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = gray(tone); c.beginPath(); c.moveTo(-W + q(1), 0); c.lineTo(W + q(2), -L2 * 0.06); c.lineTo(W * 0.9 + q(3), -L2 * 0.94); c.lineTo(-W * 0.85 + q(4), -L2); c.closePath(); c.fill();
  c.fillStyle = gray(tone * 1.12); c.beginPath(); c.moveTo(W + q(2), -L2 * 0.06); c.lineTo(W * 0.9 + q(3), -L2 * 0.94); c.lineTo(W * 0.5 + q(3), -L2 * 0.94); c.lineTo(W * 0.62 + q(2), -L2 * 0.06); c.fill(); c.restore();
}
function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, color: string, bow = 0) { c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + bow, (y0 + y1) / 2, x1, y1); c.stroke(); }
/** Стебель травы: сужается к концу и гнётся в сторону. Корни на разной высоте, иначе пучок стоит на земле ровной линейкой. */
function blade(c: Ctx, x: number, h: number, w: number, lean: number, v: number) { const y = CELL - 2 - Math.abs(Math.sin(x * 57.3)) * 54, X = x + lean, Y = CELL - 2 - h; c.fillStyle = gray(v); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - w * 1.5, y - h * 0.4, X, Y); c.quadraticCurveTo(x + w * 1.5, y - h * 0.36, x, y); c.fill(); }
/** Веточка с листьями: стебель снизу вверх, от него побеги, на них листья. */
function sprig(c: Ctx, r: Rng, shoots: number, per: number, len: number, wide: number) {
  const at = (k: number) => [CELL / 2 + Math.sin(k * 3) * 14, CELL - 6 - k * 400] as const; for (let i = 0; i < 6; i++) { const p = at(i / 6), q = at((i + 1) / 6); line(c, ...p, ...q, 9 - i * 1.2, gray(74)); }
  const all: [number, number, number, number][] = [];
  for (let s = 0; s < shoots; s++) {
    const k = 0.12 + (s / shoots) * 0.88, [x, y] = at(k), side = s % 2 ? 1 : -1, a = side * r.range(0.5, 1.15) * (1.1 - k * 0.6), far = (1 - Math.abs(k - 0.45) * 0.9) * 205; const X = x + Math.sin(a) * far, Y = y - Math.cos(a) * far * 0.62; line(c, x, y, X, Y, 4, gray(80), side * 8);
    for (let i = 0; i < per; i++) { const t = 0.18 + (i / (per - 1)) * 0.82; all.push([x + (X - x) * t + r.range(-20, 20), y + (Y - y) * t + r.range(-18, 18), a + r.range(-1.25, 1.25), len * r.range(0.75, 1.2)]); }
  }
  all.forEach(([x, y, a, l], i) => { const m = l + 6; leaf(c, Math.min(CELL - m, Math.max(m, x)), Math.max(m, y), l, l * wide, a, 78 + (i / all.length) * 38 + r.range(0, 42)); });
}
function flower(c: Ctx, x: number, y: number, r: number, petals: number, color: string, dark: string, heart: string, squash: number) {
  c.save(); c.translate(x, y); c.scale(1, squash); for (let i = 0; i < petals; i++) { const a = (i / petals) * 6.283; c.fillStyle = i % 2 ? color : dark; c.beginPath(); c.ellipse(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, r * 0.52, r * (petals > 6 ? 0.2 : 0.42), a, 0, 6.283); c.fill(); }
  c.fillStyle = heart; c.beginPath(); c.arc(0, 0, r * 0.27, 0, 6.283); c.fill(); c.restore();
}
/** Луговые цветы: стебли разной высоты, пара листьев и венчики, повёрнутые к небу. */
function bunch(c: Ctx, r: Rng, kinds: [petals: number, size: number, color: string, dark: string, heart: string][]) {
  for (let i = 0; i < 34; i++) blade(c, r.range(70, 442), r.range(120, 270), r.range(4, 8), r.range(-60, 60), r.range(80, 140));
  for (let i = 0; i < 15; i++) { const k = kinds[i % kinds.length]!, x = 80 + ((i * 7) % 15) * 24, h = r.range(230, 440), X = Math.min(460, Math.max(52, x + r.range(-44, 44))), y = CELL - h; line(c, x, CELL - 2, X, y, 4.5, gray(108), r.range(-20, 20)); leaf(c, (x + X) / 2, CELL - h * 0.45, 52, 9, r.range(-1, 1), 125); flower(c, X, y, k[1], k[0], k[2], k[3], k[4], r.range(0.62, 0.92)); }
}
const DRAW: ((c: Ctx, r: Rng) => void)[] = [
  (c, r) => sprig(c, r, 11, 9, 62, 0.42), (c, r) => sprig(c, r, 13, 9, 44, 0.36),
  // Еловая лапа: побеги ёлочкой, на каждом хвоя.
  (c, r) => { line(c, 256, 510, 256, 26, 9, gray(70)); for (let s = 0; s < 24; s++) { const k = s / 24, y = 486 - k * 440, side = s % 2 ? 1 : -1, far = (1 - k) * 205 + 26, a = 0.95 - k * 0.35, X = 256 + side * Math.sin(a) * far, Y = y - Math.cos(a) * far * 0.7; line(c, 256, y, X, Y, 4, gray(76)); const n = Math.ceil(far / 7); for (let i = 0; i <= n; i++) { const t = i / n, x = 256 + (X - 256) * t, z = y + (Y - y) * t; for (const u of [-1, 1]) { const b = side * a + u * r.range(0.6, 1), l = r.range(13, 21); line(c, x, z, x + Math.sin(b) * l, z - Math.cos(b) * l, 3, gray(r.range(84, 168))); } } } },
  // Пальмовый лист.
  (c, r) => { for (let i = 0; i < 44; i++) { const k = i / 44, y = 500 - k * 440, side = i % 2 ? 1 : -1, l = (0.35 + Math.sin(Math.min(1, k * 1.25 + 0.12) * Math.PI) * 0.75) * 205; leaf(c, 256, y, l, 11, side * (1.25 - k * 0.75), r.range(92, 150)); } line(c, 256, 510, 256, 30, 9, gray(128)); },
  (c, r) => { for (let i = 0; i < 64; i++) blade(c, r.range(60, 452), (0.45 + (i / 64) * 0.2 + r.range(0, 0.33)) * CELL, r.range(5, 9.5), r.range(-1, 1) * 78, 86 + (1 - i / 64) * 20 + r.range(0, 56)); },
  // Высокая трава с метёлками.
  (c, r) => { for (let i = 0; i < 34; i++) blade(c, r.range(80, 432), r.range(170, 330), r.range(4, 7), r.range(-70, 70), r.range(82, 135)); for (let i = 0; i < 20; i++) { const x = r.range(110, 402), h = r.range(330, 470), X = Math.min(486, Math.max(26, x + r.range(-66, 66))), y = CELL - h; line(c, x, CELL - 2, X, y, 3.6, gray(130)); const a = Math.atan2(X - x, h) * 1.6; for (let j = 0; j < 13; j++) { const q = j * 6.5; leaf(c, X - Math.sin(a) * q, y + Math.cos(a) * q, 19, 5, a + (j % 2 ? 0.55 : -0.55), r.range(116, 158)); } } },
  (c, r) => bunch(c, r, [[5, 36, '#c9462f', '#a93424', '#2f2030'], [11, 30, '#fff0c4', '#eadba8', '#e0a01c'], [5, 30, '#d0583e', '#b03e2c', '#3a2630']]),
  (c, r) => bunch(c, r, [[9, 28, '#6179c4', '#4a5fa8', '#2c2a70'], [6, 27, '#e8bc3c', '#cf9f2c', '#a86a10'], [5, 26, '#a470b4', '#875898', '#f0cc50']]),
  // Камыш с початками.
  (c, r) => { for (let i = 0; i < 26; i++) blade(c, r.range(110, 402), r.range(280, 490), r.range(7, 11), r.range(-90, 90), r.range(85, 145)); for (let i = 0; i < 6; i++) { const x = 130 + i * 48 + r.range(-10, 10), h = r.range(350, 450), X = x + r.range(-26, 26), y = CELL - h; line(c, x, CELL - 2, X, y - 34, 4, gray(120)); line(c, X, y, X, y + 62, 17, '#5e3a22'); line(c, X - 4, y + 4, X - 4, y + 56, 4, '#7a5030'); } },
  // Колосья.
  (c, r) => { for (let i = 0; i < 40; i++) { const x = 16 + i * 12.3, h = r.range(330, 440), X = x + r.range(-20, 20), y = CELL - h, v = r.range(90, 135); line(c, x, CELL - 2, X, y, 4.5, gray(v)); if (i % 3 === 0) blade(c, x, h * 0.7, 6, r.range(-50, 50), v); const X2 = Math.min(496, Math.max(16, X)); for (let j = 0; j < 9; j++) { leaf(c, X2, y + 48 - j * 9, 24, 7, j % 2 ? 0.45 : -0.45, r.range(140, 195)); } line(c, X2, y - 30, X2 + 4, y - 58, 2, gray(170)); } },
  // Акация: перистая листва пластом.
  (c, r) => { for (let i = 0; i < 9; i++) line(c, 256, 506, 60 + i * 49, 170 + Math.abs(i - 4) * 26, 5, gray(72)); for (let i = 0; i < 300; i++) { const u = r.range(-1, 1), x = 256 + u * 222, y = 215 + u * u * 62 + r.range(-1, 1) * 118 * (1 - Math.abs(u) * 0.55); const a = r.range(-1.4, 1.4); leaf(c, x, y, r.range(22, 34), 7, a, r.range(84, 128) + (1 - y / CELL) * 55); } },
  (c, r) => { const grow = (x: number, y: number, a: number, l: number, w: number, d: number) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l; line(c, x, y, X, Y, w, gray(r.range(95, 150))); if (d) for (let i = 0; i < 3; i++) grow(x + (X - x) * (0.5 + i * 0.25), y + (Y - y) * (0.5 + i * 0.25), a + r.range(-0.75, 0.75), l * r.range(0.5, 0.74), w * 0.62, d - 1); }; for (let i = 0; i < 5; i++) grow(256 + (i - 2) * 12, 510, (i - 2) * 0.33, 160, 9, 3); },
];
/** Общая картинка веточек. Прозрачность домножена на цвет, поэтому вдали у листьев нет тёмной каймы. */
function paint(): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = COLS * CELL; cv.height = ROWS * CELL; const c = cv.getContext('2d')!;
  DRAW.forEach((draw, i) => { c.save(); c.beginPath(); c.translate((i % COLS) * CELL, Math.floor(i / COLS) * CELL); c.rect(3, 3, CELL - 6, CELL - 3); c.clip(); draw(c, new Rng(400 + i)); c.restore(); });
  const t = new THREE.CanvasTexture(cv); t.premultiplyAlpha = true; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
let sheet: THREE.Texture | null = null;
/** Картинка и ветер, общие для деревьев и травы. */
export const LEAVES = { sprigs: { get value() { return (sheet ??= paint()); } }, wind: { value: 0 } };
/** Чтение веточки: край листа не тает вдали, лепестки сохраняют свой цвет. */
export const LEAF_GLSL = `uniform sampler2D sprigs;
vec4 sprig(vec2 uv, vec3 tint) { vec2 px = uv * vec2(${COLS * CELL}., ${ROWS * CELL}.); float lod = max(0., .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); vec4 s = texture(sprigs, uv, lod > 5. ? 5. - lod : 0.); vec3 c = s.rgb / max(s.a, 1e-3);
  float own = smoothstep(.12, .24, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))); return vec4(mix(tint * c * 2., pow(c, vec3(2.2)), own), s.a * (1. + lod * .22)); }
`;
