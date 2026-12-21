/** Портреты из треугольников: фигуры разбиваются на грани, каждая грань красится по свету слева сверху. */
export type P = [number, number];
export type RGB = [number, number, number];
export type Look = string[]; // [фон, кожа, тень, одежда, волосы, приметы через пробел]
export const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const css = (c: RGB) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
/** Свет тёплый, тень уходит в холодный тон: так грани читаются даже на маленькой карточке. */
export const lit = (c: RGB, k: number): RGB => (k >= 0 ? mix(c, [255, 238, 205], Math.min(0.75, k)) : mix(c, [24, 26, 48], Math.min(0.8, -k)));

export function random(seed: string) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const inside = (x: number, y: number, poly: P[]) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i]!, b = poly[j]!; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) r = !r; } return r; };

/** Триангуляция Делоне методом Боуэра и Уотсона. Точек мало, скорости хватает с запасом. */
function delaunay(pts: P[]): [number, number, number][] {
  const n = pts.length, all: P[] = [...pts, [-2000, -2000], [2400, -2000], [80, 3600]]; let tris: [number, number, number][] = [[n, n + 1, n + 2]];
  const holds = (t: [number, number, number], p: P) => {
    const [a, b, c] = t.map((i) => all[i]!) as [P, P, P], d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(d) < 1e-9) return true;
    const A = a[0] ** 2 + a[1] ** 2, B = b[0] ** 2 + b[1] ** 2, C = c[0] ** 2 + c[1] ** 2, x = (A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / d, y = (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / d;
    return (p[0] - x) ** 2 + (p[1] - y) ** 2 < (a[0] - x) ** 2 + (a[1] - y) ** 2;
  };
  for (let i = 0; i < n; i++) {
    const bad = tris.filter((t) => holds(t, all[i]!)), edges = new Map<string, [number, number]>();
    for (const t of bad) for (const [a, b] of [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]] as [number, number][]) { const k = a < b ? `${a},${b}` : `${b},${a}`; if (edges.has(k)) edges.delete(k); else edges.set(k, [a, b]); }
    tris = tris.filter((t) => !bad.includes(t)); for (const [a, b] of edges.values()) tris.push([a, b, i]);
  }
  return tris.filter((t) => t.every((i) => i < n));
}

/** Общий инструмент: tri кладёт одну грань, mesh заполняет гранями контур. */
export function mesher(out: string[], rnd: () => number) {
  const tri = (pts: P[], c: string) => out.push(`<path fill="${c}" stroke="${c}" stroke-width=".5" stroke-linejoin="round" d="M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z"/>`);
  /** Заполняет контур гранями. step задаёт их размер, extra добавляет обязательные вершины. */
  const mesh = (poly: P[], step: number, color: (x: number, y: number) => RGB, extra: P[] = [], noise = 0.05) => {
    const pts: P[] = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]!, n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); });
    const border = pts.length, xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]); pts.push(...extra);
    for (let y = Math.min(...ys); y < Math.max(...ys); y += step * 0.9) for (let x = Math.min(...xs); x < Math.max(...xs); x += step) {
      const p: P = [x + (rnd() - 0.5) * step * 0.9, y + (rnd() - 0.5) * step * 0.9];
      if (inside(p[0], p[1], poly) && pts.every((q, i) => Math.hypot(q[0] - p[0], q[1] - p[1]) > step * (i < border ? 0.5 : 0.6))) pts.push(p);
    }
    for (const t of delaunay(pts.map((p) => [p[0] + rnd() * 1e-3, p[1] + rnd() * 1e-3]))) {
      const [a, b, c] = t.map((i) => pts[i]!) as [P, P, P], x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3;
      if (inside(x, y, poly)) tri([a, b, c], css(lit(color(x, y), (rnd() - 0.5) * noise * 2)));
    }
  };
  return { tri, mesh };
}
const cache = new Map<string, string>();
export function face(look: Look): string {
  const key = look.join('|'), old = cache.get(key); if (old) return old;
  const [bg, skin, shade, coat, hair] = look.map((c) => (c.startsWith('#') ? hex(c) : ([0, 0, 0] as RGB))) as [RGB, RGB, RGB, RGB, RGB];
  const has = (w: string) => look[5]!.split(' ').includes(w), rnd = random(key), out: string[] = [], D = '#1a1714';
  const { tri, mesh } = mesher(out, rnd);
  /** Круглая поверхность с центром и радиусами: для волос, шляп и одежды. */
  const dome = (c: RGB, cx: number, cy: number, rx: number, ry: number, gain = 0.42) => (x: number, y: number) => { const u = (x - cx) / rx, v = (y - cy) / ry; return lit(c, (-u * 0.75 - v * 0.65) * gain); };
  const flip = (p: P[]): P[] => p.map(([x, y]) => [160 - x, y] as P);

  // Фон: холоднее внизу, светлее со стороны лампы.
  mesh([[0, 0], [160, 0], [160, 200], [0, 200]], 30, (x, y) => lit(bg, 0.22 - x / 420 - y / 520), [], 0.06);
  const w = has('wide') ? 1.13 : has('thin') ? 0.88 : 1, long = has('thin') ? 4 : 0, X = (x: number) => 80 + (x - 80) * w;
  // Волосы позади лица.
  if (has('long')) mesh([[80, 26], [114, 38], [126, 74], [124, 118], [132, 156], [108, 160], [52, 160], [28, 156], [36, 118], [34, 74], [46, 38]], 13, dome(lit(hair, -0.12), 80, 90, 50, 70));
  // Плечи, шея, воротник.
  mesh([[4, 200], [12, 168], [34, 154], [62, 144], [98, 144], [126, 154], [148, 168], [156, 200]], 15, (x, y) => lit(coat, 0.2 - (x - 20) / 230 - (y - 150) / 300));
  mesh([[63, 122], [97, 122], [102, 150], [80, 170], [58, 150]], 10, (x) => lit(mix(skin, shade, 0.55), x > 84 ? -0.24 : -0.02));
  const collar: P[] = [[60, 140], [80, 170], [68, 184], [44, 152]]; mesh(collar, 14, () => lit(has('uniform') ? coat : [226, 217, 196], has('uniform') ? 0.25 : 0)); mesh(flip(collar), 14, () => lit(has('uniform') ? coat : [226, 217, 196], -0.28));
  if (has('tie')) { tri([[74, 168], [86, 168], [80, 178]], '#7a2f28'); tri([[80, 176], [88, 200], [72, 200]], '#93392f'); tri([[80, 176], [88, 200], [80, 200]], '#5f241f'); }
  if (has('uniform')) for (const y of [180, 192]) { tri([[78, y - 3], [83, y], [78, y + 3]], '#f0cb5a'); tri([[78, y - 3], [74, y], [78, y + 3]], '#a87c2a'); }
  if (has('scarf')) mesh([[54, 138], [80, 150], [106, 138], [112, 156], [84, 172], [50, 158]], 11, dome([168, 58, 40], 78, 152, 32, 18));
  // Уши и лицо.
  for (const e of [[[45, 78], [38, 80], [40, 96], [48, 104]], [[115, 78], [122, 80], [120, 96], [112, 104]]] as P[][]) mesh(e.map(([x, y]) => [X(x), y] as P), 9, (x) => lit(mix(skin, shade, 0.4), x < 80 ? 0.08 : -0.3));
  const jaw = has('wide') ? 6 : has('soft') ? -4 : 0, chin = 138 + long;
  const head: P[] = [[80, 34], [100, 38], [113, 52], [116, 76], [113, 100], [104 + jaw, 120], [91 + jaw / 2, chin - 3], [80, chin], [69 - jaw / 2, chin - 3], [56 - jaw, 120], [47, 100], [44, 76], [47, 52], [60, 38]].map(([x, y]) => [X(x!), y!] as P);
  const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  // Рельеф лица: лоб, глазницы, скулы, нос, губы, подбородок.
  const relief = (x: number, y: number) => { const u = (x - 80) / w, a = Math.abs(u); return 46 * Math.sqrt(Math.max(0.02, 1 - (u / 42) ** 2 - ((y - 84) / 66) ** 2)) + 13 * bump(u, y, 0, 98, 6.5, 17) + 5 * bump(a, y, 17, 73, 14, 5) - 9 * bump(a, y, 16, 83, 11, 6) + 6 * bump(a, y, 24, 99, 9, 8) - 5 * bump(a, y, 19, 114, 7, 9) + 4 * bump(u, y, 0, 119, 12, 5) + 5 * bump(u, y, 0, 131, 9, 6); };
  const old2 = has('old');
  const flesh = (x: number, y: number): RGB => {
    const gx = (relief(x + 1.5, y) - relief(x - 1.5, y)) / 3, gy = (relief(x, y + 1.5) - relief(x, y - 1.5)) / 3, n = Math.hypot(gx, gy, 1), k = (gx * 0.62 + gy * 0.42 + 0.66) / n;
    let c = mix(shade, skin, Math.max(0, Math.min(1, 0.05 + k * 1.25))); c = lit(c, k > 0.78 ? (k - 0.78) * 1.5 : k < 0.2 ? (k - 0.2) * 0.4 : 0);
    if (Math.abs(Math.abs((x - 80) / w) - 23) < 8 && Math.abs(y - 101) < 8) c = mix(c, [196, 84, 62], old2 ? 0.1 : 0.2);
    if (has('stubble') && y > 108 && !(Math.abs(x - 80) < 11 && y < 116)) c = mix(c, hair, 0.28);
    return c;
  };
  const k: P[] = [[80, 72], [74, 78], [86, 78], [80, 88], [80, 98], [76, 106], [84, 106], [71, 107], [89, 107], [80, 110], [63, 74], [97, 74], [54, 84], [106, 84], [62, 90], [98, 90], [58, 100], [102, 100], [66, 118], [94, 118], [80, 124], [80, 131], [70, 112], [90, 112]].map(([x, y]) => [X(x!), y!] as P);
  mesh(head, 9.5, flesh, k, 0.035);
  // Глаза, брови, рот, ноздри.
  const mean = has('mean') ? 3 : 0, sad = has('sad') ? 3 : 0;
  for (const s of [-1, 1]) {
    const E = (x: number, y: number): P => [X(80 + s * x), y], patch = has('patch') && s > 0;
    if (patch) { mesh([E(6, 77), E(28, 75), E(26, 91), E(16, 95), E(8, 89)], 9, dome([40, 34, 32], X(80 + 16), 84, 14, 10)); tri([E(6, 78), E(-30, 58), E(-31, 61), E(7, 81)], D); continue; }
    tri([E(8, 86), E(12, 80.5), E(20, 80.5), E(25, 85), E(16, 89)], css(lit(shade, -0.28))); tri([E(10, 85.5), E(17, 81.8), E(23.5, 85), E(16, 87.6)], s < 0 ? '#f0e6d2' : '#c9bdab');
    tri([E(13.5, 82.6), E(17, 81.8), E(19.6, 83), E(18.6, 87), E(14.4, 87)], has('pale') ? '#4c7f8c' : '#3a2a20'); tri([E(15, 82.8), E(16.6, 82.4), E(16, 84.4)], '#ffffff');
    tri([E(8, 85.5), E(12, 79.6), E(20, 79.2), E(26, 84.4), E(19, 81.6), E(13, 82)], css(lit(shade, -0.5)));
    const brow = css(lit(hair, s < 0 ? 0.04 : -0.3)), h = has('soft') ? 2 : 3.4; tri([E(6, 75 + mean - sad), E(17, 71 - h / 2), E(17, 73.5)], brow); tri([E(17, 71 - h / 2), E(29, 74 - mean / 2 + sad), E(17, 73.5)], brow);
    if (old2) { tri([E(9, 90), E(17, 92.5), E(23, 90), E(16, 91.4)], css(lit(shade, -0.1))); tri([E(11, 107), E(19, 117), E(12.5, 109)], css(lit(shade, -0.25))); }
  }
  tri([[X(74), 107.5], [X(78), 107], [X(76.5), 109.4]], css(lit(shade, -0.45))); tri([[X(82), 107], [X(86), 107.5], [X(83.5), 109.4]], css(lit(shade, -0.6)));
  const lip: RGB = has('lips') ? [168, 50, 48] : mix(shade, [150, 70, 60], 0.45), my = 118, grin = has('grin') ? 3 : has('sad') ? -2 : 0;
  tri([[X(68), my - grin], [X(77), my - 3], [X(80), my - 1.6], [X(80), my]], css(lit(lip, -0.12))); tri([[X(92), my - grin], [X(83), my - 3], [X(80), my - 1.6], [X(80), my]], css(lit(lip, -0.3))); tri([[X(70), my - grin * 0.5], [X(80), my], [X(80), my + 4.4]], css(lit(lip, 0.16))); tri([[X(90), my - grin * 0.5], [X(80), my], [X(80), my + 4.4]], css(lit(lip, -0.06))); tri([[X(67), my - grin], [X(80), my - 0.5], [X(93), my - grin], [X(80), my + 0.8]], css(lit(shade, -0.6)));
  if (has('freckles')) for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, x = X(80 + s * (9 + rnd() * 18)), y = 94 + rnd() * 10; tri([[x, y], [x + 1.5, y + 0.6], [x + 0.4, y + 1.6]], css(mix(shade, skin, 0.25))); }
  if (has('scar')) { tri([[X(96), 90], [X(100), 101], [X(104), 112], [X(98), 101]], '#e0a58c'); tri([[X(100), 101], [X(104), 112], [X(101), 101]], css(lit(shade, -0.2))); }
  // Борода и усы.
  if (has('beard')) mesh([[46, 98], [55, 104], [62, 112], [80, 109], [98, 112], [105, 104], [114, 98], [112, 122], [98, 146], [80, 156], [62, 146], [48, 122]].map(([x, y]) => [X(x!), y!] as P), 9, dome(hair, 80, 124, 36, 34, 0.5)), tri([[X(70), 117], [X(80), 115.6], [X(90), 117], [X(80), 121]], css(lit(lip, -0.2)));
  if (has('goatee')) mesh([[70, 125], [90, 125], [86, 142], [80, 150], [74, 142]].map(([x, y]) => [X(x!), y!] as P), 7, dome(hair, 80, 134, 12, 14));
  if (has('mustache')) for (const s of [-1, 1]) mesh([[80, 110], [80 + s * 10, 110], [80 + s * 22, 118], [80 + s * 27, 113], [80 + s * 24, 122], [80 + s * 12, 119], [80, 116]].map(([x, y]) => [X(x!), y!] as P), 7, () => lit(hair, s < 0 ? 0.14 : -0.12));
  // Причёска.
  if (has('long')) { mesh([[80, 26], [104, 32], [118, 56], [120, 92], [112, 74], [102, 54], [84, 46], [60, 56], [49, 76], [40, 94], [42, 54], [56, 32]].map(([x, y]) => [X(x!), y!] as P), 9, dome(hair, 76, 56, 42, 40, 0.55)); }
  else if (has('bun')) { mesh([[66, 14], [80, 8], [96, 14], [98, 28], [64, 28]], 9, dome(hair, 80, 18, 18, 12, 0.55)); mesh([[80, 26], [104, 32], [117, 54], [116, 78], [106, 58], [84, 50], [58, 58], [44, 78], [43, 54], [56, 32]].map(([x, y]) => [X(x!), y!] as P), 9, dome(hair, 76, 50, 42, 32, 0.55)); }
  else if (has('curly')) mesh([[80, 20], [96, 20], [108, 28], [120, 38], [121, 56], [118, 78], [111, 62], [100, 54], [84, 58], [68, 52], [55, 60], [44, 80], [38, 58], [41, 38], [52, 27], [64, 20]].map(([x, y]) => [X(x!), y!] as P), 8, dome(hair, 76, 46, 42, 32, 0.6), [], 0.12);
  else if (!has('bald')) mesh([[78, 28], [102, 32], [116, 50], [117, 78], [111, 64], [104, 52], [82, 55], [62, 50], [51, 62], [44, 80], [42, 52], [56, 33]].map(([x, y]) => [X(x!), y!] as P), 9, dome(hair, 76, 48, 40, 30, 0.55));
  else for (const s of [-1, 1]) mesh([[80 + s * 36, 58], [80 + s * 39, 66], [80 + s * 37, 92], [80 + s * 33, 78]].map(([x, y]) => [X(x!), y!] as P), 7, () => lit(hair, s < 0 ? 0.1 : -0.25));
  // Уборы и очки.
  const leather: RGB = [92, 66, 46];
  if (has('fedora')) { mesh([[50, 50], [56, 20], [72, 12], [82, 17], [94, 12], [106, 22], [111, 50]].map(([x, y]) => [X(x!), y!] as P), 11, dome(leather, 80, 32, 32, 24, 0.55)); mesh([[49, 42], [112, 42], [112, 52], [49, 52]].map(([x, y]) => [X(x!), y!] as P), 9, (x) => lit([40, 32, 30], x < 80 ? 0.08 : -0.2)); mesh([[16, 58], [46, 47], [80, 53], [114, 47], [144, 58], [112, 64], [80, 62], [48, 64]], 13, (x, y) => lit(leather, 0.24 - (x - 20) / 260 - (y - 48) / 60)); }
  if (has('cap')) { mesh([[40, 46], [48, 24], [80, 14], [114, 24], [121, 46]], 11, dome(coat, 78, 34, 42, 22, 0.55)); mesh([[43, 45], [118, 45], [115, 58], [46, 58]], 9, (x) => lit([42, 38, 44], x < 74 ? 0.14 : -0.12)); mesh([[45, 57], [80, 55], [115, 57], [106, 67], [80, 71], [54, 67]], 10, (x) => lit([30, 28, 32], x < 76 ? 0.3 : -0.05)); tri([[80, 32], [87, 41], [80, 47]], '#a87c2a'); tri([[80, 32], [73, 41], [80, 47]], '#f3d070'); }
  if (has('pith')) { mesh([[46, 50], [50, 26], [66, 12], [80, 8], [96, 12], [111, 26], [115, 50]], 11, dome([206, 194, 160], 80, 32, 38, 26, 0.5)); mesh([[28, 58], [48, 46], [80, 50], [113, 46], [134, 58], [112, 63], [80, 61], [48, 63]], 12, (x) => lit([190, 176, 140], x < 78 ? 0.2 : -0.2)); tri([[80, 26], [87, 36], [80, 43], [73, 36]], '#b98d3e'); }
  if (has('headscarf')) { mesh([[80, 20], [106, 28], [119, 52], [117, 74], [106, 54], [80, 48], [54, 54], [43, 74], [41, 52], [55, 28]].map(([x, y]) => [X(x!), y!] as P), 10, dome([170, 74, 50], 78, 46, 42, 30, 0.6)); mesh([[116, 60], [134, 72], [130, 92], [119, 78]], 9, () => lit([130, 52, 38], 0)); }
  if (has('bandana')) mesh([[45, 100], [62, 105], [80, 102], [98, 105], [115, 100], [110, 128], [80, 154], [50, 128]].map(([x, y]) => [X(x!), y!] as P), 10, dome([150, 48, 34], 80, 120, 36, 28, 0.55));
  const lens = (cx: number, cy: number, r: number, rim: string, glass: string, o: number) => { const ring = (q: number): P[] => Array.from({ length: 8 }, (_, i) => [cx + Math.cos(i * 0.785 + 0.39) * q, cy + Math.sin(i * 0.785 + 0.39) * q] as P), a = ring(r), b = ring(r * 0.76); a.forEach((p, i) => { const j = (i + 1) % 8; tri([p, a[j]!, b[j]!, b[i]!], css(lit(hex(rim), i > 2 && i < 7 ? 0.25 : -0.3))); }); out.push(`<g opacity="${o}">`); b.forEach((p, i) => tri([p, b[(i + 1) % 8]!, [cx, cy]], css(lit(hex(glass), i > 3 && i < 6 ? 0.55 : i % 2 ? 0 : -0.12)))); out.push('</g>'); };
  if (has('goggles')) { const y = has('fedora') ? 40 : 56; mesh([[42, y - 4], [118, y - 4], [118, y + 5], [42, y + 5]].map(([x, q]) => [X(x!), q!] as P), 10, (x) => lit(leather, x < 80 ? 0.1 : -0.25)); lens(X(64), y, 12.5, '#b98d3e', '#4f8d94', 1); lens(X(96), y, 12.5, '#b98d3e', '#4f8d94', 1); }
  if (has('glasses')) { lens(X(64), 85, 12, '#8a6a30', '#bfe0dc', 0.32); lens(X(96), 85, 12, '#8a6a30', '#bfe0dc', 0.32); tri([[X(74), 83], [X(80), 81], [X(86), 83], [X(80), 83.4]], '#8a6a30'); }
  const svg = `<svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${out.join('')}</svg>`; cache.set(key, svg); return svg;
}
