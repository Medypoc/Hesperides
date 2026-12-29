/** Дома городов по описанию из houses.json: размер, этажи, стены, крыша, двери, окна и мелочи фасада. Лицо дома смотрит вдоль +z. */
import { Builder } from './build';
import { C } from './palette';
import type { House } from '../sim/data';

const LIT = 0xf0cf86, PANE = 0x46646a, hex = (s: string) => parseInt(s.slice(1), 16);
/** Ширина и высота окна. */
const WIN: Record<House['win'], [number, number]> = { tall: [0.95, 1.7], square: [1.1, 1.2], arch: [1, 1.3], wide: [1.6, 1.15], small: [0.75, 0.8], shutter: [0.85, 1.35] };

/** Дом целиком. far это тот же дом для дали: стены, крыша и окна без рам. */
export function facade(h: House, far = false): Builder {
  const b = new Builder(), W = h.w / 2, D = h.d / 2, H = h.n * h.f, wall = hex(h.wall), trim = hex(h.trim), top = hex(h.top), has = (k: string) => h.x.filter((e) => e.split(':')[0] === k).map((e) => e.split(':')[1] ?? ''), is = (k: string) => has(k).length > 0;
  const base = h.base ? hex(h.base) : null, [kind, dx, dc] = h.door, door = hex(dc), out0 = base ? 0.05 : 0, seam = [16, 8, 0].reduce((s, k) => s | (Math.round(((wall >> k) & 255) * 0.8) << k), 0);
  /** Кладёт брусок на стену: 0 лицо, 1 право, 2 зад, 3 лево. u вдоль стены, o от стены наружу. */
  const on = (f: number, w: number, t: number, d: number, u: number, y: number, o: number, c: number, tilt = 0) => { const a = (f * Math.PI) / 2, s = Math.round(Math.sin(a)), k = Math.round(Math.cos(a)), R = (f % 2 ? W : D) + o; return b.box(w, t, d, u * k + R * s, y, -u * s + R * k, c, f ? 0 : tilt, a); };
  const disc = (f: number, r: number, u: number, y: number, o: number, c: number) => { const a = (f * Math.PI) / 2, s = Math.round(Math.sin(a)), k = Math.round(Math.cos(a)), R = (f % 2 ? W : D) + o; b.cyl(r, r, 0.1, u * k + R * s, y, -u * s + R * k, c, 10, Math.PI / 2, 0, -a); };

  b.box(h.w, H + 1.2, h.d, 0, H / 2 - 0.6, 0, wall); if (base !== null) b.box(h.w + 0.1, h.f + 1.2, h.d + 0.1, 0, h.f / 2 - 0.6, 0, base);
  if (!far) {
    b.box(h.w + 0.24, 1.1, h.d + 0.24, 0, -0.15, 0, 0x8b857a);
    if (is('siding')) for (let y = 1; y < H; y += 0.8) b.box(h.w + 0.05, 0.05, h.d + 0.05, 0, y, 0, seam);
    if (is('band')) for (let i = 1; i < h.n; i++) b.box(h.w + 0.24, 0.2, h.d + 0.24, 0, i * h.f, 0, trim);
    if (is('quoin')) for (const x of [-1, 1]) for (let y = 0.7; y < H; y += 0.9) b.box(y % 1.8 < 0.9 ? 0.9 : 0.6, 0.42, 0.5, x * (W - 0.22), y, D - 0.17, trim);
    if (is('pilaster')) for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.55, H + 0.2, 0.55, x * (W - 0.18), H / 2, z * (D - 0.18), trim);
    if (is('timber')) { for (let i = base !== null ? 1 : 0; i < h.n; i++) { const y0 = i * h.f; for (const f of [0, 1, 2, 3]) { const L = f % 2 ? h.d : h.w, m = Math.round(L / 2.2); for (let k = 0; k <= m; k++) on(f, 0.18, h.f, 0.1, -L / 2 + 0.1 + (k * (L - 0.2)) / m, y0 + h.f / 2, 0.03, trim); on(f, L, 0.2, 0.12, 0, y0 + 0.1, 0.04, trim); on(f, L, 0.2, 0.12, 0, y0 + h.f - 0.1, 0.04, trim); } } }
    if (is('beams')) for (let i = 1; i <= h.n; i++) for (let x = -W + 0.8; x < W; x += 1.5) b.cyl(0.11, 0.11, h.d + 1, x, i * h.f - 0.45, 0, 0x5a4030, 5, Math.PI / 2);
  }
  // ---------- окна ----------
  const [ww, wh] = WIN[h.win], shop = kind === 'shop';
  const window = (f: number, u: number, y: number, n: number) => {
    const c = (n * 7 + f * 3) % 5 === 1 ? LIT : PANE, o = out0 && y < h.f ? 0.06 : 0, rich = f === 0 && !far;
    if (far) { on(f, ww, wh, 0.12, u, y, 0.04 + o, c); return; }
    on(f, ww + 0.26, wh + 0.26, 0.1, u, y, 0.03 + o, trim); on(f, ww, wh, 0.1, u, y, 0.08 + o, c); on(f, ww + 0.44, 0.13, 0.3, u, y - wh / 2 - 0.12, 0.1 + o, trim);
    if (h.win === 'arch') { disc(f, ww / 2 + 0.13, u, y + wh / 2, 0.03 + o, trim); disc(f, ww / 2, u, y + wh / 2, 0.08 + o, c); }
    if (rich) { on(f, 0.07, wh, 0.05, u, y, 0.15 + o, trim); if (wh > 1) on(f, ww, 0.07, 0.05, u, y + 0.1, 0.15 + o, trim); }
    if (h.win === 'shutter' && h.shut) for (const s of [-1, 1]) on(f, 0.4, wh + 0.1, 0.1, u + s * (ww / 2 + 0.33), y, 0.1 + o, hex(h.shut));
    if (rich && is('boxes') && y > h.f * (h.n > 1 ? 1 : 0)) { on(f, ww + 0.3, 0.26, 0.34, u, y - wh / 2 - 0.26, 0.22, 0x7a5a3e); for (const s of [-0.3, 0, 0.3]) b.ball(0.17, u + s, y - wh / 2 - 0.05, D + 0.24, s ? 0xd8694a : 0xf0c84a); }
  };
  const bays = has('bay').map(Number), rows = (L: number, gap: number) => { const m = Math.max(1, Math.floor((L - 0.7) / (ww + gap))); return Array.from({ length: m }, (_, k) => ((k + 0.5) / m - 0.5) * (L - 0.5)); };
  const wide = kind === 'gate' ? 2.3 : kind === 'double' || kind === 'arch' || kind === 'portico' ? 1.6 : 1.2;
  for (let i = 0; i < h.n; i++) {
    const y = i * h.f + h.f * 0.54; let n = i * 5;
    for (const u of rows(h.w, h.win === 'shutter' ? 1.5 : 1.1)) { n++; if ((i === 0 && (shop || Math.abs(u - dx) < wide / 2 + ww / 2 + 0.25)) || bays.some((q) => Math.abs(q - u) < 1.6)) continue; window(0, u, y, n); }
    for (const f of far ? [1, 3] : [1, 2, 3]) for (const u of rows(f % 2 ? h.d : h.w, 2)) window(f, u, y, n++);
  }
  for (const u of bays) { const t = (h.n - 0.25) * h.f; b.box(1.9, t, 1, u, t / 2, D + 0.4, trim); for (let i = 0; i < h.n; i++) b.box(1.5, h.f * 0.5, 0.1, u, i * h.f + h.f * 0.52, D + 0.92, i % 2 ? LIT : PANE); if (!far) b.box(2.2, 0.2, 1.3, u, t + 0.05, D + 0.4, top); }
  // ---------- двери ----------
  const y0 = 0.1, z = D + out0;
  if (kind === 'shop') {
    const half = W - 0.9; b.box(1.2, 2.2, 0.14, dx, y0 + 1.1, z + 0.05, door); b.box(0.7, 0.9, 0.06, dx, y0 + 1.6, z + 0.14, PANE);
    for (const s of [-1, 1]) { b.box(half - 0.9, 1.9, 0.1, dx + s * (half / 2 + 0.55), 1.45, z + 0.04, trim); b.box(half - 1.15, 1.6, 0.1, dx + s * (half / 2 + 0.55), 1.45, z + 0.09, s > 0 ? LIT : PANE); }
    if (!far) b.box(h.w - 0.4, 0.55, 0.2, 0, h.f - 0.35, z + 0.08, door);
  } else if (kind === 'gate') {
    b.box(2.7, 2.8, 0.1, dx, y0 + 1.35, z + 0.03, trim); b.box(2.3, 2.6, 0.12, dx, y0 + 1.25, z + 0.08, door);
    if (!far) for (const s of [-1, 1]) b.box(0.12, 2.9, 0.06, dx + s * 0.57, y0 + 1.25, z + 0.17, trim, 0, 0, s * 0.42).box(1.1, 0.12, 0.06, dx + s * 0.57, y0 + 0.2, z + 0.17, trim);
  } else {
    const w = kind === 'plain' || kind === 'canopy' ? 1.1 : 1.5; b.box(w + 0.36, 2.45, 0.1, dx, y0 + 1.2, z + 0.03, trim); b.box(w, 2.2, 0.12, dx, y0 + 1.1, z + 0.08, door);
    if (kind === 'arch') { disc(0, w / 2 + 0.18, dx, y0 + 2.3, 0.03 + out0, trim); disc(0, w / 2, dx, y0 + 2.25, 0.09 + out0, door); }
    if (!far) {
      if (w > 1.2) b.box(0.06, 2.2, 0.06, dx, y0 + 1.1, z + 0.15, C.dark); else b.box(w * 0.6, 0.6, 0.06, dx, y0 + 1.65, z + 0.14, LIT);
      b.ball(0.08, dx + w * 0.32, y0 + 1, z + 0.18, C.brass); for (let i = 0; i < 2; i++) b.box(w + 0.7 - i * 0.2, 0.2, 0.9 - i * 0.35, dx, 0.02 + i * 0.18, z + 0.42 - i * 0.16, 0xb8b09d);
      if (kind === 'canopy') { b.box(w + 1, 0.14, 1.2, dx, 2.75, z + 0.5, top, 0.28); for (const s of [-1, 1]) b.box(0.1, 0.1, 1, dx + s * (w / 2 + 0.3), 2.35, z + 0.4, trim, 0.7); }
    }
    if (kind === 'portico') { b.box(3.6, 0.3, 1.8, dx, 0.05, z + 0.85, 0xb8b09d); for (const s of [-1.35, 1.35]) b.cyl(0.18, 0.22, 2.9, dx + s, 1.55, z + 1.4, trim, 8); b.box(3.5, 0.4, 1.8, dx, 3.1, z + 0.85, trim); b.hull([[z, 3.3, 1.9], [z, 4.3, 0.05], [z + 1.8, 4.3, 0.05], [z + 1.8, 3.3, 1.9]], dx, top); }
  }
  // ---------- крыша ----------
  const e = 0.45, rh = Math.min(h.w, h.d) * 0.42; let peak = H;
  const gable = (hw: number, d: number, y: number, r: number, along: boolean) => { // along: конёк вдоль фасада
    if (along) { b.hull([[-d - e, y - 0.12, hw + e], [0, y + r, hw + e], [d + e, y - 0.12, hw + e]], 0, top); b.hull([[-d, y - 0.1, hw + e + 0.02], [0, y + r - 0.32, hw + e + 0.02], [d, y - 0.1, hw + e + 0.02]], 0, wall); }
    else { b.loft([[-d - e, y - 0.12, y + r, hw + e, 0.04], [d + e, y - 0.12, y + r, hw + e, 0.04]], top); b.loft([[-d - e - 0.02, y - 0.1, y + r - 0.32, hw, 0.03], [d + e + 0.02, y - 0.1, y + r - 0.32, hw, 0.03]], wall); }
    if (!far) { const s = along ? 1 : 0; b.box(s ? hw * 2 + e * 2 : 0.24, 0.2, s ? 0.24 : (d + e) * 2, 0, y + r, 0, trim); if (!along) window(0, 0, y + r * 0.32, 3); }
  };
  const flat = () => { b.box(h.w + 0.3, 0.7, h.d + 0.3, 0, H + 0.15, 0, trim); b.box(h.w - 0.5, 0.14, h.d - 0.5, 0, H + 0.46, 0, h.roof === 'dome' ? wall : top); };
  if (h.roof === 'gable') { gable(W, D, H, rh, true); peak = H + rh; }
  else if (h.roof === 'front') { gable(W, D, H, rh * 1.15, false); peak = H + rh * 1.15; }
  else if (h.roof === 'hip') { const r = rh * 0.85, k = Math.max(0.3, W - D * 0.95); b.hull([[-D - e, H - 0.1, W + e], [-0.05, H + r, k], [0.05, H + r, k], [D + e, H - 0.1, W + e]], 0, top); if (!far) b.box(k * 2 + 0.2, 0.18, 0.26, 0, H + r, 0, trim); b.box(h.w + 0.7, 0.22, h.d + 0.7, 0, H - 0.1, 0, trim); peak = H + r; }
  else if (h.roof === 'mansard') { b.box(h.w + 0.5, 0.35, h.d + 0.5, 0, H, 0, trim); b.hull([[-D - 0.1, H + 0.1, W + 0.1], [-D + 0.9, H + 2.3, W - 0.9], [D - 0.9, H + 2.3, W - 0.9], [D + 0.1, H + 0.1, W + 0.1]], 0, top); b.box(h.w - 1.6, 0.24, h.d - 1.6, 0, H + 2.3, 0, trim); b.box(h.w - 2.1, 0.2, h.d - 2.1, 0, H + 2.38, 0, top); peak = H + 2.4; }
  else if (h.roof === 'gambrel') { const r = 1.9; b.loft([[-D - e, H - 0.1, H + r, W + e, W * 0.62], [D + e, H - 0.1, H + r, W + e, W * 0.62]], top); b.loft([[-D - e, H + r, H + r * 1.65, W * 0.62, 0.05], [D + e, H + r, H + r * 1.65, W * 0.62, 0.05]], top); b.loft([[-D - e - 0.02, H, H + r - 0.1, W, W * 0.54], [D + e + 0.02, H, H + r - 0.1, W, W * 0.54]], wall); if (!far) { b.box(1.5, 1.5, 0.1, 0, H + 0.95, D + e + 0.05, trim); b.box(1.2, 1.2, 0.1, 0, H + 0.95, D + e + 0.1, door); } peak = H + r * 1.65; }
  else if (h.roof === 'shed') { b.hull([[-D - e, H - 0.1, W + e], [-D - e, H + 0.2, W + e], [D + e, H + 1.7, W + e], [D + e, H + 1.4, W + e]], 0, top); b.hull([[-D, H - 0.2, W], [D, H + 1.35, W], [D, H - 0.2, W]], 0, wall); peak = H + 0.8; }
  else if (h.roof === 'round') { const p: [number, number, number, number, number][] = [], n = 5; for (let i = 0; i < n; i++) { const a = (i * Math.PI) / 2 / n, c = ((i + 1) * Math.PI) / 2 / n, q = Math.sin(a) * W * 0.5, t = Math.sin(c) * W * 0.5; p.length = 0; for (const s of [-1, 1]) p.push([s * (D + 0.3), H + q - 0.05, H + t, Math.cos(a) * (W + 0.25), Math.max(0.05, Math.cos(c) * (W + 0.25))]); b.loft([p[0]!, p[1]!], top); if (!far) b.loft([[D + 0.29, H + q - 0.05, H + t - 0.3 * (i / n), Math.cos(a) * (W - 0.1), Math.max(0.05, Math.cos(c) * (W - 0.1))], [D + 0.34, H + q - 0.05, H + t - 0.3 * (i / n), Math.cos(a) * (W - 0.1), Math.max(0.05, Math.cos(c) * (W - 0.1))]], wall); } disc(0, W * 0.22, 0, H + W * 0.2, 0.4, trim); disc(0, W * 0.16, 0, H + W * 0.2, 0.45, PANE); peak = H + W * 0.5; }
  else if (h.roof === 'false') { gable(W - 0.2, D - 0.4, H, 1.1, false); b.box(h.w + 0.3, 2, 0.35, 0, H + 0.8, D, wall); b.box(h.w * 0.55, 0.9, 0.35, 0, H + 2.2, D, wall); b.box(h.w + 0.7, 0.22, 0.7, 0, H + 1.85, D, trim); b.box(h.w * 0.55 + 0.4, 0.2, 0.6, 0, H + 2.7, D, trim); peak = H + 1; }
  else if (h.roof === 'step') { gable(W, D, H, rh, false); for (let i = 0; i < 4; i++) { const w = h.w * (1 - i * 0.24), t = (rh + 0.8) / 4; b.box(w, t + 0.02, 0.5, 0, H + t * (i + 0.5), D - 0.1, wall); if (!far) b.box(w + 0.2, 0.16, 0.66, 0, H + t * (i + 1), D - 0.1, trim); } peak = H + rh; }
  else { flat(); peak = H + 0.5; if (h.roof === 'dome') { b.cyl(W * 0.72, W * 0.76, 0.8, 0, H + 0.8, 0, wall, 10); b.ball(W * 0.72, 0, H + 1.2, 0, top, 1, 0.9, 1, 1); if (!far) b.cyl(0.06, 0.06, 1.2, 0, H + 1.2 + W * 0.72, 0, C.brass, 5); } }
  // ---------- мелочи, которые меняют силуэт ----------
  for (const x of has('chimney').map(Number)) { b.box(0.95, peak - H + 1.7, 0.95, x, H + (peak - H + 1.3) / 2, -D * 0.35, 0x9a5a48); b.box(1.15, 0.2, 1.15, x, peak + 1.45, -D * 0.35, trim); if (!far) b.cyl(0.18, 0.2, 0.55, x, peak + 1.8, -D * 0.35, 0xc0714a, 6); }
  for (const n of has('dormer').map(Number)) for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * (h.w - 1.6), y = H + 1.15; b.box(1.35, 1.5, 1.3, x, y, D - 0.55, trim); b.box(0.85, 1, 0.1, x, y + 0.02, D + 0.12, k % 2 ? LIT : PANE); b.hull([[D - 1.3, y + 0.75, 0.9], [D - 1.3, y + 1.35, 0.04], [D + 0.25, y + 1.35, 0.04], [D + 0.25, y + 0.75, 0.9]], x, top); }
  if (is('turret')) { const x = -W + 0.5, q = D - 0.5; b.cyl(1.5, 1.5, H + 2.4, x, H / 2 + 0.6, q, base ?? wall, 8); b.cyl(1.7, 1.7, 0.26, x, H + 1.7, q, trim, 8); b.cone(1.9, 2.9, x, H + 3.2, q, top, 8); for (let i = 0; i < h.n; i++) for (const a of [-0.8, 0, 0.8]) b.box(0.6, 1.4, 0.14, x + Math.sin(a) * 1.44, i * h.f + h.f * 0.54, q + Math.cos(a) * 1.44, i % 2 ? LIT : PANE, 0, a); }
  if (is('cupola')) { b.box(1.7, 1.5, 1.7, 0, peak + 0.5, 0, trim); b.box(1.76, 0.7, 1.1, 0, peak + 0.6, 0, PANE); b.box(1.1, 0.7, 1.76, 0, peak + 0.6, 0, PANE); b.cone(1.5, 1.2, 0, peak + 1.85, 0, top, 4, 0, Math.PI / 4); }
  if (is('tank')) { for (const x of [-0.7, 0.7]) for (const q of [-0.7, 0.7]) b.box(0.14, 1.7, 0.14, W - 1.6 + x, peak + 0.7, -D + 1.6 + q, C.wood); b.cyl(1.1, 1.1, 1.7, W - 1.6, peak + 2.2, -D + 1.6, 0x8a6a4a, 9); b.cone(1.3, 0.7, W - 1.6, peak + 3.4, -D + 1.6, 0x5c4a38, 9); }
  for (const x of has('loft').map(Number)) { const w = h.w * 0.55; b.box(w, 2.7, h.d * 0.65, x, H + 1.6, -h.d * 0.12, wall); b.box(w + 0.3, 0.35, h.d * 0.65 + 0.3, x, H + 3, -h.d * 0.12, trim); b.box(0.8, 0.9, 0.12, x, H + 1.8, h.d * 0.205 + 0.06, PANE); }
  if (is('porch')) { b.box(h.w, 0.3, 2.2, 0, 0.1, D + 1.1, 0x9a7d58); b.box(h.w + 0.4, 0.18, 2.5, 0, 3, D + 1.15, top, 0.1); const m = Math.max(3, Math.round(h.w / 2.6)); for (let k = 0; k <= m; k++) { const x = -W + 0.15 + (k * (h.w - 0.3)) / m; b.box(0.17, 2.8, 0.17, x, 1.5, D + 2.05, trim); if (!far && k < m && Math.abs(x + h.w / m / 2 - dx) > 1.1) b.box(h.w / m - 0.1, 0.1, 0.1, x + h.w / m / 2, 1.05, D + 2.05, trim).box(h.w / m - 0.1, 0.08, 0.08, x + h.w / m / 2, 0.6, D + 2.05, trim); } }
  if (h.n > 1) for (const x of has('balcony').map(Number)) { const w = Math.min(3.4, h.w - 1), y = (h.n - 1) * h.f; b.box(w, 0.18, 1.3, x, y + 0.05, D + 0.6, trim); if (far) b.box(w, 0.7, 0.08, x, y + 0.5, D + 1.2, trim); else { for (let k = 0; k <= 6; k++) b.box(0.07, 0.8, 0.07, x - w / 2 + 0.05 + (k * (w - 0.1)) / 6, y + 0.5, D + 1.2, C.dark); b.box(w, 0.1, 0.1, x, y + 0.92, D + 1.2, C.dark); for (const s of [-1, 1]) b.box(0.08, 0.1, 1.2, x + s * (w / 2 - 0.04), y + 0.92, D + 0.6, C.dark).box(0.14, 0.7, 0.14, x + s * (w / 2 - 0.4), y - 0.3, D + 0.35, trim, 0.7); } }
  for (const c of has('awning')) { const m = Math.round(h.w / 0.9), w = (h.w - 0.4) / m, y = Math.min(h.f - 0.65, 2.9); for (let k = 0; k < m; k++) b.box(w, 0.1, 1.5, -W + 0.2 + w * (k + 0.5), y, z + 0.7, k % 2 ? hex(c) : 0xf4ecd8, 0.4); }
  for (const c of has('sign')) { const y = h.roof === 'false' || h.roof === 'step' ? H + 0.8 : h.f + 0.05, w = Math.min(4.6, h.w * 0.62), q = D + (h.roof === 'false' ? 0.24 : 0.2); b.box(w + 0.24, 1, 0.12, 0, y, q, trim); b.box(w, 0.76, 0.12, 0, y, q + 0.05, hex(c)); if (!far) b.box(w * 0.7, 0.14, 0.06, 0, y + 0.1, q + 0.13, c === '#e6dfcc' ? C.dark : C.bone).box(w * 0.45, 0.1, 0.06, 0, y - 0.15, q + 0.13, c === '#e6dfcc' ? C.dark : C.bone); }
  // Бар узнаётся в любом городе: широкая вывеска, золотое яблоко и фонари.
  for (const c of has('bar')) { const y = h.roof === 'false' || h.roof === 'step' ? H + 0.7 : H - 0.2, q = D + (kind === 'portico' ? 0.45 : 0.42); b.box(8.2, 1.7, 0.2, 0, y, q, C.brass); b.box(7.8, 1.35, 0.2, 0, y, q + 0.06, hex(c)); b.box(5.4, 0.26, 0.1, 0, y + 0.18, q + 0.18, C.apple); b.box(3.6, 0.2, 0.1, 0, y - 0.26, q + 0.18, C.apple); b.box(0.16, 0.16, 1.5, 4.9, y - 0.2, D + 0.9, C.dark); b.ball(0.55, 4.9, y - 0.95, D + 1.4, C.apple); for (const s of [-1, 1]) b.cyl(0.24, 0.16, 0.5, s * 2.6, 2.7, z + 0.4, 0xffe6a0, 6); }
  if (far) return b;
  if (is('beam')) b.box(0.24, 0.24, 1.9, 0, peak - 0.9 > H ? peak - 0.9 : H + 0.5, D + 0.8, C.wood).box(0.07, 1.8, 0.07, 0, peak - 1.9 > H - 1 ? peak - 1.8 : H - 0.5, D + 1.6, 0xb89158).box(0.4, 0.35, 0.3, 0, peak - 2.8 > H - 2 ? peak - 2.7 : H - 1.4, D + 1.6, C.iron);
  if (is('stair')) { const n = 7, t = h.f; for (let k = 0; k < n; k++) b.box(1.1, (t * (k + 1)) / n, h.d / n, W + 0.55, (t * (k + 1)) / n / 2, D - (h.d / n) * (k + 0.5), k % 2 ? 0xb8a184 : 0xa89276); }
  if (is('ladder')) { for (const s of [-0.28, 0.28]) b.box(0.08, H + 0.8, 0.08, W + 0.14, H / 2 + 0.4, s - D * 0.4, C.iron); for (let y = 0.5; y < H; y += 0.55) b.box(0.06, 0.06, 0.6, W + 0.14, y, -D * 0.4, C.iron); }
  if (is('pipe')) b.cyl(0.12, 0.12, H, W - 0.25, H / 2, D + 0.14, C.iron, 6).cyl(0.2, 0.2, peak - H + 2, -W + 1.1, H + (peak - H + 1.6) / 2, -D * 0.4, C.rust, 7).cyl(0.34, 0.34, 0.14, -W + 1.1, peak + 1.9, -D * 0.4, C.iron, 7);
  if (is('lamp')) b.box(0.08, 0.08, 0.7, dx + 1.15, 2.7, D + 0.35, C.dark).box(0.3, 0.42, 0.3, dx + 1.15, 2.4, D + 0.65, 0xffe6a0);
  if (is('vane')) b.box(0.08, 1.7, 0.08, 0, peak + 0.8, 0, C.dark).box(0.06, 0.4, 1, 0, peak + 1.5, 0.1, C.brass);
  for (const c of has('flag')) b.box(0.12, 4, 0.12, -W + 0.5, H + 2.2, D - 0.5, C.wood).sail(0.06, 1.1, 1.7, -W + 0.5, H + 3.5, D - 1.4, hex(c), D - 0.5).sail(0.1, 0.24, 1.7, -W + 0.5, H + 3.5, D - 1.4, C.bone, D - 0.5);
  if (is('barrels')) b.cyl(0.4, 0.36, 0.95, W - 0.7, 0.45, D + 0.6, 0x8a5a3a, 8).cyl(0.4, 0.36, 0.95, W - 1.6, 0.45, D + 0.55, 0x9a6a42, 8).cyl(0.42, 0.42, 0.1, W - 0.7, 0.5, D + 0.6, C.iron, 8);
  if (is('pots')) for (const [x, s] of [[-W + 0.6, 1], [-W + 1.4, 0.75], [W - 0.7, 0.9]] as const) b.cyl(0.36 * s, 0.24 * s, 0.6 * s, x, 0.35 * s, D + 0.55, 0xb0603c, 7).cone(0.12, 0.7 * s, x, 0.9 * s, D + 0.55, 0x7d9050, 4).cone(0.12, 0.6 * s, x + 0.14, 0.85 * s, D + 0.6, 0x8aa060, 4, 0, 0, -0.5);
  if (is('bush')) for (const x of [-W + 0.8, W - 0.8]) b.ball(0.62, x, 0.3, D + 0.7, 0x6f8a45, 1.3, 0.85, 0.8).ball(0.2, x - 0.2, 0.75, D + 0.9, 0xd8694a).ball(0.18, x + 0.35, 0.7, D + 0.85, 0xf0e6d0);
  if (is('laundry')) { b.box(0.1, 1.9, 0.1, -W + 0.5, H + 1.3, 0, C.wood).box(0.1, 1.9, 0.1, W - 0.5, H + 1.3, 0, C.wood).box(h.w - 1, 0.04, 0.04, 0, H + 2.1, 0, C.bone); [0xe6dfcc, 0x5b8a94, 0xc2462f, 0xf0d890].forEach((c, k) => b.box(0.75, 0.95, 0.05, -W + 1.3 + k * 1.15, H + 1.6, 0, c)); }
  return b;
}

/** Церковь каждого города: кирпич со шпилем, белёная доска, крепостная башня, глиняная миссия и белая ротонда. */
export const CHURCH: ((far?: boolean) => Builder)[] = [
  () => nave(0xb4604a, 0xefe6d2, 0x4d565e).box(3.4, 13, 3.4, 0, 6, 6, 0xb4604a).box(3.8, 0.4, 3.8, 0, 9.4, 6, 0xefe6d2).box(3.8, 0.4, 3.8, 0, 12.5, 6, 0xefe6d2).cone(2.7, 7, 0, 16.1, 6, 0x4f8a86, 4, 0, Math.PI / 4).box(0.16, 1.6, 0.16, 0, 20.1, 6, C.brass).box(0.9, 0.16, 0.16, 0, 20.3, 6, C.brass).box(1.1, 1.9, 0.2, 0, 11, 7.7, 0x3a3f40).box(0.2, 1.9, 1.1, 1.7, 11, 6, 0x3a3f40).box(0.2, 1.9, 1.1, -1.7, 11, 6, 0x3a3f40).box(1.6, 2.6, 0.2, 0, 1.3, 7.75, 0x2f5866),
  () => { const b = nave(0xf0e8d4, 0xb8a888, 0x7d6a52); for (let y = 0.9; y < 5; y += 0.8) b.box(7.06, 0.07, 12.06, 0, y, 0, 0xc4b89c); return b.box(2.4, 3, 2.4, 0, 8.6, 4.4, 0xf0e8d4).box(2.8, 0.24, 2.8, 0, 10.1, 4.4, 0xb8a888).box(1.3, 1.5, 2.5, 0, 8.7, 4.4, 0x4a3a2c).ball(0.45, 0, 8.6, 5.5, C.brass).cone(2, 2.6, 0, 11.5, 4.4, 0xa0604a, 4, 0, Math.PI / 4).box(0.14, 1.3, 0.14, 0, 13.2, 4.4, C.wood).box(0.8, 0.14, 0.14, 0, 13.4, 4.4, C.wood).box(1.9, 2.4, 0.2, 0, 1.2, 6.05, 0x8a5a3a).box(2.6, 0.2, 1.4, 0, 0.1, 6.7, 0x9a7d58); },
  () => { const b = nave(0xa8a79d, 0xcfcabb, 0x56616b).box(4.4, 11, 4.4, 0, 5, 6, 0x9c9b92).box(4.9, 0.5, 4.9, 0, 10.2, 6, 0xcfcabb); for (const x of [-1.9, 0, 1.9]) for (const z of [-1.9, 1.9]) b.box(0.9, 1, 0.7, x, 10.9, 6 + z, 0x9c9b92); for (const s of [-1, 1]) for (const z of [-4, -1, 2]) b.box(0.9, 4, 0.7, s * 3.8, 1.8, z, 0x8f8f88); return b.box(1.2, 2, 0.2, 0, 7.8, 8.2, 0x33393b).box(1.9, 2.8, 0.2, 0, 1.3, 8.2, 0x7c2c20).box(0.1, 3.4, 0.1, 0, 12.6, 6, C.wood).box(0.06, 1, 1.6, 0, 13.6, 6.8, 0x2f4a7c); },
  () => { const b = new Builder().box(7, 6.6, 12, 0, 2.8, 0, 0xe4c094).box(7.4, 0.4, 12.4, 0, 6.1, 0, 0xb0683f).box(8.6, 7.4, 1.4, 0, 3.2, 6, 0xecd0a4).box(6, 2, 1.4, 0, 7.6, 6, 0xecd0a4).box(3.4, 1.6, 1.4, 0, 9.2, 6, 0xecd0a4).box(3.8, 0.24, 1.7, 0, 10.05, 6, 0xb0683f).box(1.1, 1.4, 1.5, 0, 9, 6, 0x4a3426).ball(0.4, 0, 8.9, 6.6, C.brass).box(1.1, 1.2, 1.5, -1.8, 7.5, 6, 0x4a3426).box(1.1, 1.2, 1.5, 1.8, 7.5, 6, 0x4a3426).cyl(2.2, 2.4, 1.4, 0, 6.8, -2.6, 0xe4c094, 10).ball(2.2, 0, 7.6, -2.6, 0x4f9a94, 1, 0.9, 1, 1).box(1.8, 2.6, 0.2, 0, 1.3, 6.75, 0x2f6a72).cyl(0.9, 0.9, 0.2, 0, 2.6, 6.75, 0x2f6a72, 10, Math.PI / 2).cyl(0.7, 0.7, 0.2, 0, 5, 6.75, 0xc2462f, 10, Math.PI / 2); for (const s of [-1, 1]) for (const z of [-4, -1, 2]) b.box(0.2, 1.8, 0.8, s * 3.5, 3.6, z, 0x4a3426).cyl(0.13, 0.13, 1.2, s * 3.6, 5.3, z + 1.4, 0x5a4030, 5, 0, 0, Math.PI / 2); return b; },
  () => { const b = new Builder().cyl(4.6, 4.8, 6.4, 0, 2.6, -1, 0xfbf6ea, 14).cyl(5, 5, 0.5, 0, 5.9, -1, 0xd8c08a, 14).ball(4.4, 0, 6.2, -1, 0x46806e, 1, 0.75, 1, 1).cyl(0.9, 0.9, 1.4, 0, 9.8, -1, 0xfbf6ea, 8).cone(1.2, 1.3, 0, 11.1, -1, 0x46806e, 8).ball(0.3, 0, 12, -1, C.apple).box(7, 0.4, 3.4, 0, 0, 4.8, 0xcfc6b0).box(7, 0.6, 3.2, 0, 4.9, 4.8, 0xfbf6ea).hull([[3.2, 5.2, 3.7], [3.2, 7, 0.05], [6.5, 7, 0.05], [6.5, 5.2, 3.7]], 0, 0x46806e).box(1.8, 3, 0.2, 0, 1.6, 3.6, 0xb98d3e); for (const x of [-3, -1.1, 1.1, 3]) b.cyl(0.26, 0.32, 4.6, x, 2.4, 6, 0xfbf6ea, 8); for (let i = 1; i < 8; i++) { const a = i * 0.7 + 0.35; b.box(1, 2.6, 0.2, Math.sin(a) * 4.7, 3, -1 + Math.cos(a) * 4.7, 0x7fb0aa, 0, a); } return b; },
];
/** Зал церкви: стены, двускатная крыша, стрельчатые окна по бокам. */
function nave(wall: number, trim: number, top: number): Builder {
  const b = new Builder().box(7, 6.4, 12, 0, 2, 0, wall).loft([[-6.4, 5, 8.6, 4, 0.05], [6.4, 5, 8.6, 4, 0.05]], top).loft([[-6.42, 5, 8.3, 3.5, 0.04], [6.42, 5, 8.3, 3.5, 0.04]], wall).box(7.2, 0.8, 12.2, 0, 0.1, 0, trim);
  for (const s of [-1, 1]) for (const z of [-4, -1.4, 1.2, 3.8]) b.box(0.12, 2.6, 1.2, s * 3.52, 2.9, z, trim).box(0.12, 2.3, 0.9, s * 3.57, 2.9, z, (z * 5) % 2 ? 0x5b8a94 : 0xd8a02c).cyl(0.45, 0.45, 0.12, s * 3.57, 4.05, z, 0xc2462f, 8, 0, 0, Math.PI / 2);
  return b;
}
