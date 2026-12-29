/** Приборы в дороге. Постоянно видны прочность, топливо, полоска скорости, патроны, карта и цель; остальное всплывает, когда меняется, или по Tab. */
import { SIDE as FOG_SIDE, type Fog } from '../sim/fog';
import type { Game, Out } from '../sim/game';
import { planOf, type Base } from '../sim/terrain';
import type { Plan } from '../sim/yards';
import { FIRST, BOSSES, CFG, FACTIONS, FORTS, GADGETS, POIS, PROLOGUE, QUESTS, TOWNS, WEAPONS, WILDS, baseOf, keys, type BossId, type OwnKind, type FactionId, type TownId } from '../sim/data';
import { owner } from '../sim/echo';
import { weaponOf } from '../sim/gear';
import { ROLE_NAME } from '../sim/gang';
import { count, lamps, opened, stock, xpFor } from '../sim/state';
import { type LandId } from '../sim/lands';
import { used } from '../sim/trunk';
import { dist2, wrap } from '../sim/math';
import { Route, length } from '../sim/route';
import { SKY_NAME } from '../sim/weather';
import type { View } from '../render/view';
import { groundColor } from '../render/ground';
import * as THREE from 'three';
import { art } from './cells';
import { caps, device, pad } from './keys';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tone = (k: number) => (k > 0.7 ? '#cfc3a4' : k > 0.4 ? '#e0a03c' : '#d8452e');
/** Точек на стороне нарисованной карты. */
const PX = 1024;
/** Во сколько раз большая карта шире локации: поля нужны, чтобы метки у края, вроде тоннелей, были видны целиком. */
export const FRAME = 1.07;
/** Основной сюжет жёлтый, и только он. Дополнительные задания и контракты фиолетовые. Путь синий, как и стрелка машины. */
export const STORY = '#f3cf4a', SIDE = '#a458e8', WAY = '#2f86cf';
/** Сколько секунд держится всплывшая табличка. */
const HOLD = 6;
/** Имя врага видно вблизи, а прицелом его достают дальше. Метры. */
const NEAR = 60, CALM = 40, REACH = 190;

/** Рисунки оснастки для столбика орудий. */
const GEAR: Partial<Record<string, string>> = { mine: '<svg viewBox="0 0 60 40"><circle cx="30" cy="22" r="12" fill="#2b2318"/><path d="M30 4v8M12 22h6M42 22h6M17 9l5 5M43 9l-5 5" stroke="#2b2318" stroke-width="4"/><circle cx="30" cy="22" r="4" fill="#d8452e"/></svg>', smoke: '<svg viewBox="0 0 60 40"><path d="M14 32a9 9 0 0 1 1-17a12 12 0 0 1 23-3a10 10 0 0 1 8 20z" fill="#e6dfcc" stroke="#2b2318" stroke-width="3"/></svg>', oil: '<svg viewBox="0 0 60 40"><path d="M30 4c8 12 12 17 12 22a12 12 0 0 1-24 0c0-5 4-10 12-22z" fill="#23211d"/></svg>', patch: '<svg viewBox="0 0 60 40"><path d="M30 6v28M16 20h28" stroke="#2b2318" stroke-width="10"/></svg>' };
/** Машина сверху: цвет частей показывает, что пострадало. */
/** Вид машины сверху, нос вверх: простые фигуры, у каждой рамы свой силуэт. Подбитая деталь краснеет. */
const HULL: Record<OwnKind, string> = {
  light: 'M22 34 Q23 12 45 9 Q67 12 68 34 L70 56 V116 Q70 124 62 124 H28 Q20 124 20 116 V56 Z',
  buggy: 'M31 30 Q33 10 45 8 Q57 10 59 30 L66 58 L62 112 Q45 122 28 112 L24 58 Z',
  medium: 'M22 30 Q22 10 45 8 Q68 10 68 30 V52 H73 V126 Q73 131 68 131 H22 Q17 131 17 126 V52 H22 Z',
};
const wheel = (id: string, x: number, y: number, h: number) => `<rect id="${id}" x="${x}" y="${y}" width="12" height="${h}" rx="4"/>`;
/** Орудия на схеме: одно стоит посередине, второе ближе к корме. */
const GUN_X = 45, gunY = (i: number, all: number) => (i ? 106 : all > 1 ? 76 : 88);
const stem = (i: number, all: number) => { const y = gunY(i, all), r = all > 1 ? 9 : 11, l = all > 1 ? 25 : 30; return `<g class="stem" data-gun="${i}"><rect x="${GUN_X - 2.5}" y="${y - l}" width="5" height="${l}" rx="2"/><circle cx="${GUN_X}" cy="${y}" r="${r}"/></g>`; };
const carArt = (k: OwnKind, arms: number[]) => `<g class="wh">${wheel('pL1', 6, 26, 26)}${wheel('pR1', 72, 26, 26)}${wheel('pL2', k === 'medium' ? 4 : 6, 88, k === 'medium' ? 36 : 28)}${wheel('pR2', k === 'medium' ? 74 : 72, 88, k === 'medium' ? 36 : 28)}</g><path id="aA" d="${HULL[k]}"/><rect id="pE" x="32" y="16" width="26" height="26" rx="6"/><rect x="29" y="48" width="32" height="20" rx="5" class="glass"/>${arms.map((i) => stem(i, arms.length)).join('')}`;

/** Что отмечают на плане осмотренной базы. */
interface Spot { id: string; name: string; kind: 'way' | 'gun' | 'post'; a: number; f: number }
const spots = (b: Base, plan: Plan): Spot[] => [
  { id: 'gate', name: 'Ворота', kind: 'way', a: 0, f: 34 }, { id: 'weak', name: 'Гнилой забор', kind: 'way', a: 32.3, f: -10.5 }, { id: 'rear', name: 'Пролом', kind: 'way', a: -10.5, f: -32.3 },
  ...FORTS[b.fort!]!.turrets.map((_, i): Spot => ({ id: `turret${i}`, name: 'Турель', kind: 'gun', a: i ? -13 : 13, f: 37 })), ...plan.posts.filter((p) => p.id !== 'weak').map((p): Spot => ({ id: p.id, name: p.id === 'tower' ? 'Башня' : p.name, kind: 'post', a: p.at[0], f: p.at[1] })),
];
const INK: Record<string, string> = { way: '#5f9a4c', gun: '#c8402c', siren: '#e0862c', power: '#4a7fb0', fuel: '#b3402a', tower: '#8a7a5a' };
/** Значок: вход это зелёный круг, турель красный треугольник, постройка квадрат со своей буквой. */
function sign(x: CanvasRenderingContext2D, u: number, v: number, r: number, s: Spot) {
  x.beginPath(); if (s.kind === 'way') x.arc(u, v, r * 0.8, 0, 7); else if (s.kind === 'gun') { x.moveTo(u, v - r); x.lineTo(u + r, v + r * 0.8); x.lineTo(u - r, v + r * 0.8); x.closePath(); } else x.rect(u - r * 0.9, v - r * 0.9, r * 1.8, r * 1.8);
  x.fillStyle = INK[s.kind === 'post' ? s.id : s.kind]!; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); if (s.kind === 'post') { x.fillStyle = '#fff'; x.font = `700 ${Math.round(r * 1.7)}px "PT Sans Narrow",sans-serif`; x.textAlign = 'center'; x.fillText(s.name[0]!, u, v + r * 0.6); }
}

/** Цвет земель на карте. У Братства он почти чёрный: родной красный не отличить от британского. */
export const landTint = (f: FactionId): string => (f === 'bandits' ? '#38262a' : FACTIONS[f].color);
export class Hud {
  /** Зажат Tab: показать все таблички. */
  all = false; private route = new Route(); private way: { x: number; z: number }[] = []; private until: Record<string, number> = {}; private clock = 0; private back = true; private shape = ''; /** Стволы на схеме машины: какое орудие и чем повернуть. */ private stems: [number, SVGGElement][] = [];
  /** Куда смотрит сектор на мини-карте, догоняет камеру. */ private gaze = 0;
  private map!: HTMLCanvasElement; private charts: Partial<Record<LandId, [HTMLCanvasElement, HTMLCanvasElement]>> = {}; private U = (v: number) => ((v - this.g.terrain.x0) / this.g.terrain.size) * PX; private V = (v: number) => ((v - this.g.terrain.z0) / this.g.terrain.size) * PX; /** Бумажная карта для большого экрана: рельеф, вода и дороги, ничего лишнего. */ private chart!: HTMLCanvasElement; private sum = { t: 0, x: 0, z: 0, dmg: 0, el: null as HTMLElement | null }; private labels = $('labels'); private pool: HTMLElement[] = []; private bars = new Map<number, HTMLElement>(); /** Кого и до какой секунды держим под прицелом, и кто сейчас не за холмом. */ private aimed = { id: -1, t: 0 }; private clear = new Map<number, boolean>(); private peek = 0; private seen = new Set<string>(); private segs: HTMLElement[] = []; private slow = 0; private reticle: HTMLElement; private lead: HTMLElement; private barrel: HTMLElement; private talk = new Map<number, { el: HTMLElement; t: number }>();
  /** Сглаженная высота подписи над машиной, когда её последний раз было видно, и где подпись стоит на экране. */ private rest = new Map<number, { y: number; saw: number }>(); private spot = new WeakMap<HTMLElement, { x: number; y: number }>();
  constructor(private g: Game, private view: View) {
    $('hud').innerHTML = `
      <div class="top"><div class="tag" id="tMoney"><b id="money"></b></div><div class="tag" id="tDay"><span id="clock"></span></div><div class="tag" id="tLvl"><span id="lvl"></span><i class="bar"><i id="xp"></i></i></div><div class="tag" id="tStock"><span id="stock"></span></div><div class="tag" id="tJobs"><div id="jobs"></div></div></div>
      <div class="radar"><div class="compass"><canvas id="mini" width="240" height="240" aria-label="Карта вокруг машины"></canvas></div><div class="reads"><div id="goal"></div><div id="town"></div></div></div>
      <div class="hulk"><svg class="car" id="car" viewBox="0 0 90 136" role="img" aria-label="Состояние машины"></svg><div class="vit"><div id="broke"></div><b id="hpn"></b><i class="meter" id="hpBar"></i><b id="fueln"></b><i class="meter fuel" id="fuelBar"></i><i class="meter speed" id="spdBar" role="img" aria-label="Скорость"></i></div></div>
      <div id="chat" aria-live="polite"></div>
      <div id="boss" hidden><b></b><i class="bar"><i></i></i><small></small></div><div id="count" role="timer" hidden></div><div id="hint"></div><div id="prompt"></div><div id="guns"></div>`;
    this.unfold();
    void document.fonts?.load('700 20px "PT Sans Narrow"', 'Карта'); // Холст сам шрифт не подгружает, и первая карта выходила бы чужим шрифтом.
    for (let i = 0; i < 26; i++) { const e = document.createElement('div'); e.className = 'pop'; this.labels.append(e); this.pool.push(e); }
    for (let i = 0; i < 14; i++) { const e = document.createElement('div'); e.className = 'seg'; e.innerHTML = '<i></i><span></span>'; e.hidden = true; this.labels.append(e); this.segs.push(e); }
    this.reticle = document.createElement('div'); this.reticle.className = 'ret'; this.lead = document.createElement('div'); this.lead.className = 'lead'; this.barrel = document.createElement('div'); this.barrel.className = 'barrel'; this.labels.append(this.reticle, this.lead, this.barrel);
  }
  /** Чем заряжено орудие i: выстрелов в магазине, сколько осталось и какую долю зарядки ещё ждать. */
  private pack(i: number): { mag: number; left: number; swap: number } {
    const g = this.g, p = g.player, w = weaponOf(p.state.guns[i]!, p.state.trims?.[i]), mag = w.mag ? g.magazine(w) : 0, swap = mag ? (p.swap[i] ?? 0) / g.reload(w) : (p.cool[i] ?? 0) / w.interval;
    return { mag, left: swap > 0 && mag ? 0 : Math.max(0, mag - (p.spent[i] ?? 0)), swap: Math.min(1, Math.max(0, swap)) };
  }
  private set(id: string, v: string) { v = caps(v); const e = $(id); if (e.dataset.v !== v) { e.dataset.v = v; e.innerHTML = v; return true; } return false; }
  /** Табличка появляется, когда меняется её смысл (key), и сама прячется. */
  private tag(id: string, key: string, pin = false) { const e = $(id), old = e.dataset.key; if (old !== key) { e.dataset.key = key; if (old !== undefined) this.until[id] = this.clock + HOLD; } e.classList.toggle('on', pin || this.all || (this.until[id] ?? 0) > this.clock); }
  /** Каждый кадр: полоска скорости и орудия на схеме машины, они смотрят туда же, куда настоящие. */
  private drift() {
    const p = this.g.player, k = Math.min(1, Math.abs(p.speed) / (p.spec.vmax / 3.6)); $('spdBar').style.setProperty('--k', k.toFixed(3));
    for (const [i, e] of this.stems) e.setAttribute('transform', `rotate(${((-p.turn(i, 1) * 180) / Math.PI).toFixed(1)} ${GUN_X} ${gunY(i, this.stems.length)})`);
  }

  /** Достаёт карту той локации, где стоит машина. Каждая рисуется один раз. */
  unfold() { const k = this.g.terrain.land, old = this.charts[k]; [this.map, this.chart] = old ?? (this.charts[k] = [document.createElement('canvas'), document.createElement('canvas')]); if (!old) this.paintMap(); }
  /** Карта рисуется один раз по высотам и цветам земли, потом только сдвигается. */
  private paintMap() {
    const S = PX, U = this.U, V = this.V, c = this.map, x = c.getContext('2d')!, z = this.chart, y = z.getContext('2d')!, t = this.g.terrain, col = new THREE.Color(); c.width = c.height = z.width = z.height = S;
    const im = x.createImageData(S, S), zi = y.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const wx = (i / S) * t.size + t.x0, wz = (j / S) * t.size + t.z0, h = t.height(wx, wz), sh = (h - t.height(wx + 5, wz + 5)) * 0.055; groundColor(t, wx, wz, 0, col).convertLinearToSRGB(); if (h < -0.2) col.setRGB(0.27, 0.48, 0.5); const k = (0.88 + sh) * 255, o = (j * S + i) * 4;
      im.data[o] = col.r * k; im.data[o + 1] = col.g * k; im.data[o + 2] = col.b * k; im.data[o + 3] = 255;
      const w = h < -0.2, e = Math.min(1, Math.max(0, h - 6) / 55), q = 1 + (h - t.height(wx + 9, wz + 9)) * 0.016; for (let c = 0; c < 3; c++) zi.data[o + c] = w ? [142, 176, 172][c]! : ([228, 214, 176][c]! * (1 - e) + [168, 138, 98][c]! * e) * Math.min(1.12, Math.max(0.72, q)); zi.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); y.putImageData(zi, 0, 0); x.fillStyle = 'rgba(40,66,50,.5)'; for (const p of t.props) if (p.kind === 'tree' || p.kind === 'pine') x.fillRect(U(p.x) - 0.8, V(p.z) - 0.8, 1.6, 1.6); else if (p.kind === 'fir' || p.kind === 'oak' || p.kind === 'acacia' || p.kind === 'baobab' || p.kind === 'saguaro') { x.fillRect(U(p.x) - 1.3, V(p.z) - 1.3, 2.6, 2.6); y.fillStyle = 'rgba(86,112,72,.34)'; y.fillRect(U(p.x) - 1.6, V(p.z) - 1.6, 3.2, 3.2); }
    const line = (pts: { x: number; z: number }[], c = x) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(U(p.x), V(p.z)) : c.moveTo(U(p.x), V(p.z)))); c.stroke(); };
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#457a80'; x.lineWidth = 5; line(t.river);
    for (const r of [...t.roads].reverse()) { const main = r.id === 'main'; x.strokeStyle = main ? '#f0e4c4' : r.id === 'spur' || r.id === 'dirt' ? '#7a5a3c' : '#5a2a1c'; x.lineWidth = main ? 3.6 : r.id === 'dirt' ? 1.1 : r.id === 'spur' ? 1.8 : 2.4; x.setLineDash(main ? [] : r.id === 'dirt' ? [2, 4] : [5, 4]); line(r.pts); }
    x.setLineDash([]);
    y.lineCap = 'round'; y.lineJoin = 'round'; const ink = (id: string, c: string, w: number, dash: number[] = []) => { y.strokeStyle = c; y.lineWidth = w; y.setLineDash(dash); for (const r of t.roads) if ((r.id === 'main' ? 'main' : r.id === 'spur' ? 'spur' : r.id === 'dirt' ? 'dirt' : 'trail') === id) line(r.pts, y); };
    y.strokeStyle = '#8eb0ac'; y.lineWidth = 7; line(t.river, y); ink('spur', '#8a7048', 1.8); ink('trail', '#7a4a30', 2.6, [7, 6]); ink('main', '#5a3420', 8); ink('main', '#d9a066', 4.6); y.setLineDash([]);
  }
  /** Неизведанная земля: чистый лист с карандашной штриховкой. Края тумана мягкие, потому что клетки растянуты со сглаживанием. */
  private veil: { cv: HTMLCanvasElement; fog: Fog | null; turn: number } = { cv: document.createElement('canvas'), fog: null, turn: 0 };
  private shroud(W: number): HTMLCanvasElement {
    const f = this.g.fog, l = this.veil, c = l.cv; if (l.fog === f && l.turn === f.turn && c.width === W) return c; l.fog = f; l.turn = f.turn; c.width = c.height = W;
    const N = f.n, m = document.createElement('canvas'), y = m.getContext('2d')!, im = y.createImageData(N, N), x = c.getContext('2d')!; m.width = m.height = N;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) im.data[(j * N + i) * 4 + 3] = f.cell(i, j) ? 0 : 255; y.putImageData(im, 0, 0);
    // Клетка карты и клетка тумана не делят размер нацело: тянем по настоящей стороне.
    const side = ((N * FOG_SIDE) / this.g.terrain.size) * W; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(m, 0, 0, side, side); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#a8966f'; x.fillRect(0, 0, W, W);
    x.globalCompositeOperation = 'source-atop'; x.strokeStyle = 'rgba(74,58,40,.2)'; x.lineWidth = 2; x.beginPath(); for (let k = -W; k < W; k += 15) { x.moveTo(k, W); x.lineTo(k + W, 0); } x.stroke(); x.globalCompositeOperation = 'source-over'; return c;
  }
  /** Показывать ли на большой карте земли фракций. */ lands = false; private realmCv = document.createElement('canvas');
  /** Земли фракций: открытые клетки красит ближайший город или отданная вам база. Неоткрытое не закрашено, чтобы карта ничего не выдавала. */
  private realm(W: number): HTMLCanvasElement {
    const g = this.g, f = g.fog, T = g.terrain, c = this.realmCv, N = f.n, R = CFG.realm, m = document.createElement('canvas'), y = m.getContext('2d')!, x = c.getContext('2d')!; m.width = m.height = N; c.width = c.height = W;
    const heads = [...T.towns.map((t) => ({ x: TOWNS[t].x, z: TOWNS[t].z, r: R.town, who: owner(g.state, t) as FactionId })), ...g.forts.list().map((b) => { const who = g.forts.holder(b.fort!); return { x: b.x, z: b.z, r: R.base, who: who ?? (g.forts.taken(b.fort!) ? null : 'bandits' as FactionId) }; }).filter((b): b is { x: number; z: number; r: number; who: FactionId } => !!b.who)];
    const im = y.createImageData(N, N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!f.cell(i, j)) continue; const px = T.x0 + (i + 0.5) * FOG_SIDE, pz = T.z0 + (j + 0.5) * FOG_SIDE; if (T.height(px, pz) < 0) continue; let best = 1, who: FactionId | null = null;
      for (const h of heads) { const d = Math.hypot(h.x - px, h.z - pz) / h.r; if (d < best) { best = d; who = h.who; } } if (!who) continue; const q = parseInt(landTint(who).slice(1), 16), o = (j * N + i) * 4; im.data[o] = q >> 16; im.data[o + 1] = (q >> 8) & 255; im.data[o + 2] = q & 255; im.data[o + 3] = 120;
    }
    y.putImageData(im, 0, 0); const side = ((N * FOG_SIDE) / T.size) * W; x.imageSmoothingEnabled = true; x.drawImage(m, 0, 0, side, side); return c;
  }
  /** Рисует карту: малую вокруг машины или большую целиком. */
  draw(cv: HTMLCanvasElement, span: number) {
    const x = cv.getContext('2d')!, W = cv.width, g = this.g, full = !span, p = full ? g.player.pos : this.view.at(g.player), T = g.terrain, cx = full ? T.cx : p.x, cz = full ? T.cz : p.z, k = W / (span || T.size * FRAME), X = (v: number) => (v - cx) * k + W / 2, Z = (v: number) => (v - cz) * k + W / 2;
    x.fillStyle = full ? '#d8c69a' : T.lay.sea && p.x < 0 ? '#2f5b5f' : '#4a3a30'; x.fillRect(0, 0, W, W); x.imageSmoothingEnabled = true; x.drawImage(full ? this.chart : this.map, X(T.x0), Z(T.z0), T.size * k, T.size * k); if (full) { const a = X(T.x0), b = Z(T.z0), S = T.size * k; x.drawImage(this.shroud(W), a, b, S, S); x.lineWidth = 3; x.strokeStyle = '#6a4a36'; x.strokeRect(a, b, S, S); }
    if (full && this.lands) { x.imageSmoothingEnabled = true; x.drawImage(this.realm(W), X(T.x0), Z(T.z0), T.size * k, T.size * k); }
    const edge = (a: { x: number; z: number }) => { let u = X(a.x), v = Z(a.z); const m = full ? 8 : 12, out = u < m || v < m || u > W - m || v > W - m; if (out) { const dx = u - W / 2, dy = v - W / 2, s = (W / 2 - m) / Math.max(Math.abs(dx), Math.abs(dy)); u = W / 2 + dx * s; v = W / 2 + dy * s; } return [u, v, out] as const; };
    const dot = (a: { x: number; z: number }, c: string, r: number) => { const [u, v] = edge(a); x.beginPath(); x.arc(u, v, r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    const mark = (u: number, v: number, r: number, c: string) => { x.save(); x.translate(u, v); x.rotate(Math.PI / 4); x.fillStyle = c; x.strokeStyle = '#1c2422'; x.lineWidth = 2.5; x.fillRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.strokeRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.restore(); };
    const tri = (u: number, v: number, r: number, c: string) => { x.beginPath(); x.moveTo(u, v - r); x.lineTo(u + r, v + r * 0.8); x.lineTo(u - r, v + r * 0.8); x.closePath(); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    // Черепок: здесь лежит груз, потерянный при поражении.
    const skull = (u: number, v: number, r: number, c: string) => {
      x.save(); x.translate(u, v); x.scale(r / 10, r / 10); x.lineWidth = 2.4; x.lineJoin = 'round'; x.strokeStyle = '#1c2422'; x.fillStyle = '#f4ecd8';
      x.beginPath(); x.arc(0, -2, 9, Math.PI * 0.8, Math.PI * 0.2); x.lineTo(5, 5); x.lineTo(5, 10); x.lineTo(-5, 10); x.lineTo(-5, 5); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = c; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 3.8, -1.5, 2.7, 0, 7); x.fill(); x.lineWidth = 1; x.stroke(); }
      x.fillStyle = '#1c2422'; x.beginPath(); x.moveTo(0, 1.6); x.lineTo(1.6, 4.4); x.lineTo(-1.6, 4.4); x.closePath(); x.fill(); x.lineWidth = 1.3; for (const d of [-2, 0.7]) { x.beginPath(); x.moveTo(d + 0.6, 6.4); x.lineTo(d + 0.6, 10); x.stroke(); } x.restore();
    };
    const badge = (u: number, v: number, r: number, t: { story: boolean; lost?: boolean }) => (t.lost ? skull(u, v, r * 1.25, SIDE) : mark(u, v, r, t.story ? STORY : SIDE));
    const lord = (id: TownId) => FACTIONS[owner(g.state, id)].color;
    // Домики вместо значка: город узнаётся сразу, а цвет у него один, цвет хозяина.
    const town = (u: number, v: number, k: number, c: string) => {
      const hut = (dx: number, dy: number, w: number, h: number) => { x.beginPath(); x.moveTo(dx - w / 2, dy); x.lineTo(dx - w / 2, dy - h); x.lineTo(dx + w / 2, dy - h); x.lineTo(dx + w / 2, dy); x.closePath(); x.fillStyle = c; x.fill(); x.stroke(); x.beginPath(); x.moveTo(dx - w * 0.68, dy - h); x.lineTo(dx, dy - h - w * 0.55); x.lineTo(dx + w * 0.68, dy - h); x.closePath(); x.fill(); x.stroke(); };
      x.save(); x.translate(u, v); x.scale(k, k); x.lineWidth = 2; x.lineJoin = 'round'; x.strokeStyle = '#1c2422'; hut(-9, 3, 11, 9); hut(10, 3, 10, 7); hut(1, 8, 13, 11); x.fillStyle = '#1c2422'; x.fillRect(-1, 2, 4, 6); x.restore();
    };
    const hut = (u: number, v: number, k: number, c: string) => { x.save(); x.translate(u, v); x.scale(k, k); x.lineWidth = 2; x.lineJoin = 'round'; x.strokeStyle = '#1c2422'; x.fillStyle = c; x.beginPath(); x.moveTo(-6, 7); x.lineTo(-6, -1); x.lineTo(-9, -1); x.lineTo(0, -9); x.lineTo(9, -1); x.lineTo(6, -1); x.lineTo(6, 7); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#1c2422'; x.fillRect(-2, 1, 4, 6); x.restore(); };
    // Канистра: заправка.
    const can = (u: number, v: number, k: number) => { x.save(); x.translate(u, v); x.scale(k, k); x.lineWidth = 2; x.lineJoin = 'round'; x.strokeStyle = '#1c2422'; x.fillStyle = '#e6a23c'; x.beginPath(); x.moveTo(-7, 9); x.lineTo(-7, -4); x.lineTo(-2, -4); x.lineTo(1, -9); x.lineTo(7, -9); x.lineTo(7, 9); x.closePath(); x.fill(); x.stroke(); x.beginPath(); x.moveTo(-3, 0); x.lineTo(3, 6); x.moveTo(3, 0); x.lineTo(-3, 6); x.stroke(); x.restore(); };
    // Глаз: пригорок, с которого виден двор базы.
    const lookout = (u: number, v: number, r: number, done: boolean) => { x.beginPath(); x.moveTo(u - r, v); x.quadraticCurveTo(u, v - r * 1.1, u + r, v); x.quadraticCurveTo(u, v + r * 1.1, u - r, v); x.closePath(); x.fillStyle = done ? '#b9b09a' : '#f4ecd8'; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); x.beginPath(); x.arc(u, v, r * 0.34, 0, 7); x.fillStyle = '#1c2422'; x.fill(); };
    const trail = (w: number) => { if (this.way.length < 2) return; x.lineCap = x.lineJoin = 'round'; for (const [c, k] of [['#f4ecd8', w + 4], [WAY, w]] as const) { x.strokeStyle = c; x.lineWidth = k; x.beginPath(); this.way.forEach((q, i) => (i ? x.lineTo(X(q.x), Z(q.z)) : x.moveTo(X(q.x), Z(q.z)))); x.stroke(); } };
    // Несколько меток в одном месте встают рядом.
    const flags = () => { const rows = new Map<string, { x: number; z: number; story: boolean; lost?: boolean }[]>(); for (const e of g.errands()) { const q = full ? e : g.here(e); if (full && g.away(e)) continue; const k = `${Math.round(q.x / 30)}:${Math.round(q.z / 30)}`, l = rows.get(k) ?? []; if (!l.some((o) => o.story === e.story && o.lost === e.lost)) l.push({ x: q.x, z: q.z, story: e.story, lost: e.lost }); rows.set(k, l); } return [...rows.values()].map((l) => l.sort((a, b) => +a.story - +b.story)); };
    const goal = g.goal(), veins = g.things.filter((t) => t.kind === 'vein' && (g.state.dug[WILDS.digs.findIndex((d) => dist2(d, t) < 140)] !== undefined || dist2(t, p) < 260));
    if (full) {
      // Подписаны города, цель и места, где вы уже были. Остальное пустые кружки. Встречных машин здесь нет.
      const late: (() => void)[] = [], rows: [u: number, v: number, w: number, h: number][] = [], keep = (a: { x: number; z: number }, r: number, dy = 0) => { rows.push([X(a.x), Z(a.z) + dy, r, r]); };
      // Подпись встаёт на первое свободное место вокруг точки, а если тесно со всех сторон, то туда, где задевает соседей меньше всего.
      const text = (a: { x: number; z: number }, s: string, px: number, c = '#2b2318', low = 0) => {
        x.font = `700 ${px}px "PT Sans Narrow",sans-serif`; x.textAlign = 'center'; const w = x.measureText(s).width / 2 + 5, h = px * 0.5, at = X(a.x), m = Z(a.z), side = Math.max(low, 24) + w;
        const spots: [number, number][] = [...(low ? [[at, m + low + h] as [number, number]] : []), [at, m - 16 - h - low * 0.8], [at, m + 16 + h + low * 0.3], [at + side, m], [at - side, m], [at + side * 0.7, m - 18 - h], [at - side * 0.7, m - 18 - h], [at + side * 0.7, m + 18 + h], [at - side * 0.7, m + 18 + h]];
        let best: [number, number] = spots[0]!, least = Infinity;
        for (const [p, v] of spots) { const u = Math.min(W - w, Math.max(w, p)); let over = 0; for (const [q, r, a, b] of rows) over += Math.max(0, w + a - Math.abs(u - q)) * Math.max(0, h + b - Math.abs(v - r)); if (over < least) { least = over; best = [u, v]; } if (!over) break; }
        const [u, v] = best; rows.push([u, v, w, h]); late.push(() => { x.font = `700 ${px}px "PT Sans Narrow",sans-serif`; x.textAlign = 'center'; x.lineWidth = 6; x.lineJoin = 'round'; x.strokeStyle = 'rgba(240,230,204,.92)'; x.fillStyle = c; x.strokeText(s, u, v + px * 0.32); x.fillText(s, u, v + px * 0.32); });
      };
      this.way = goal ? this.route.find(T, p, goal) : []; trail(6);
      // Значки занимают места первыми: подписи их не закрывают.
      const known = T.towns.filter((id) => g.fog.town(id)); for (const id of known) keep(TOWNS[id], 30, -6); for (const q of T.gates) if (opened(g.state) || g.fog.open(q)) keep(q, 16); for (const b of g.forts.list()) if (g.fog.open(b)) keep(b, 12); for (const id of T.places) if (g.fog.charted(id)) keep(POIS[id], 9); const pumps = T.pumps.filter((q) => g.fog.pump(q)); for (const q of pumps) keep(q, 13);
      for (const q of pumps) can(X(q.x), Z(q.z), 1.5);
      for (const q of T.gates) { if (!opened(g.state) && !g.fog.open(q)) continue; x.beginPath(); const u = X(q.x), v = Z(q.z); x.moveTo(u - 14, v + 13); x.lineTo(u - 14, v - 2); x.arc(u, v - 2, 14, Math.PI, 0); x.lineTo(u + 14, v + 13); x.closePath(); x.fillStyle = '#2b2318'; x.fill(); x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = '#f4ecd8'; x.stroke(); text(q, `${q.to === 'high' ? 'На нагорье' : 'На побережье'}${opened(g.state) ? '' : ', закрыто'}`, 24, '#4a2c1c'); }
      for (const id of known) { const T = TOWNS[id]; town(X(T.x), Z(T.z), 1.9, lord(id)); text(T, T.name, 36, '#2b2318', 20); }
      for (const b of g.forts.list()) if (g.fog.open(b)) { const who = g.forts.holder(b.fort!); if (who) { hut(X(b.x), Z(b.z), 1.6, FACTIONS[who].color); text(b, FORTS[b.fort!]!.name, 23); } else tri(X(b.x), Z(b.z), 12, g.forts.taken(b.fort!) ? '#8fae5a' : '#c8402c'); if (b.watch && !g.forts.taken(b.fort!)) lookout(X(b.watch.x), Z(b.watch.z), 13, g.forts.spied(b.fort!)); }
      for (const id of T.places) { if (!g.fog.charted(id)) continue; const P = POIS[id], seen = g.state.pois.includes(id); x.beginPath(); x.arc(X(P.x), Z(P.z), 7, 0, 7); x.lineWidth = 3; x.strokeStyle = '#2b2318'; x.fillStyle = seen ? '#fff6dc' : 'rgba(255,246,220,.25)'; x.fill(); x.stroke(); if (seen) text(P, `${P.name}${g.quests.mark(id) === '!' ? ' !' : ''}`, 23); }
      for (const t of veins) { if (!g.fog.open(t)) continue; x.fillStyle = t.look === 'oil' ? '#2a2624' : '#d07c4a'; x.strokeStyle = '#2b2318'; x.lineWidth = 2; x.beginPath(); x.rect(X(t.x) - 6, Z(t.z) - 6, 12, 12); x.fill(); x.stroke(); }
      for (const id of keys(BOSSES)) if (g.giants.known(id) && !g.giants.done(id)) { const w = g.giants.where(id); if (!g.fog.open(w)) continue; tri(X(w.x), Z(w.z), 14, '#4a4038'); text(w, BOSSES[id].name, 23, '#2b2318'); }
      for (const l of flags()) l.forEach((t, i) => late.push(() => badge(X(t.x) + (i - (l.length - 1) / 2) * 30, Z(t.z) - (T.towns.some((k) => dist2(TOWNS[k], t) < 40) ? 42 : 0), 13, t)));
      if (goal) { x.strokeStyle = WAY; x.lineWidth = 5; x.beginPath(); x.arc(X(goal.x), Z(goal.z), T.towns.some((k) => dist2(TOWNS[k], goal) < 40) ? 38 : 21, 0, 7); x.stroke(); if (!keys(TOWNS).some((t) => dist2(TOWNS[t], goal) < 40) && !keys(POIS).some((k) => g.state.pois.includes(k) && dist2(POIS[k], goal) < 40)) text(goal, goal.name, 25, '#17507f'); }
      for (const f of late) f(); for (const b of g.forts.list()) if (planOf(b) && g.forts.spied(b.fort!) && !g.forts.taken(b.fort!) && (dist2(b, g.player.pos) < 700 || g.state.track === `w:fort:${b.fort}`)) this.plan(x, W, b, X(b.x) < W / 2);
    } else {
      // Радар: дорога, города и цели, а из машин только те, кого видно или с кем идёт бой.
      const near = (a: { x: number; z: number }) => { const [u, v, out] = edge(a); return out || Math.hypot(u - W / 2, v - W / 2) > W / 2 - 8 ? null : ([u, v] as const); };
      // Куда смотрит камера: светлый сектор под дорогой и метками. В виде сверху его нет.
      const eye = this.view.eye(); if (eye.half < 3) {
        const a = Math.PI / 2 - this.gaze, r = W / 2, glow = x.createRadialGradient(r, r, 10, r, r, r); glow.addColorStop(0, 'rgba(255,255,255,.62)'); glow.addColorStop(1, 'rgba(255,255,255,.26)');
        x.beginPath(); x.moveTo(r, r); x.arc(r, r, r, a - eye.half, a + eye.half); x.closePath(); x.fillStyle = glow; x.fill(); x.lineWidth = 1.5; x.strokeStyle = 'rgba(255,255,255,.5)'; x.stroke();
      }
      trail(5);
      for (const id of T.towns) { const at = g.fog.town(id) && near(TOWNS[id]); if (at) town(...at, 0.85, lord(id)); } // Домик только рядом: дорогу к городу показывает цель.
      for (const q of T.gates) if (near(q)) dot(q, '#2b2318', 7);
      for (const q of T.pumps) { const at = g.fog.pump(q) && near(q); if (at) can(at[0], at[1], 0.9); }
      for (const id of T.places) if (g.fog.charted(id) && near(POIS[id])) dot(POIS[id], g.state.pois.includes(id) ? '#f4ecd8' : '#6d6250', 6);
      for (const t of veins) { const q = near(t); if (!q) continue; x.fillStyle = t.look === 'oil' ? '#2a2624' : '#d07c4a'; x.strokeStyle = '#f4ecd8'; x.lineWidth = 2; x.beginPath(); x.rect(q[0] - 5, q[1] - 5, 10, 10); x.fill(); x.stroke(); }
      for (const b of g.forts.list()) {
        const n = b.fort!, q = near(b), who = g.forts.holder(n), plan = planOf(b); if (q && who) hut(...q, 0.9, FACTIONS[who].color); else if (q && !(plan && g.forts.spied(n) && !g.forts.taken(n))) tri(...q, 9, g.forts.taken(n) ? '#8fae5a' : '#c8402c');
        if (g.forts.taken(n)) continue; if (b.watch && !g.forts.spied(n)) { const w = near(b.watch); if (w && dist2(b.watch, p) < 260) lookout(...w, 9, false); }
        if (plan && g.forts.spied(n)) for (const s of spots(b, plan)) { const w = near(g.forts.at(b, s.a, s.f)); if (w && !g.forts.broken(n, s.id)) sign(x, w[0], w[1], 8, s); }
      }
      for (const l of flags()) l.forEach((t, i) => { const [u, v] = edge(t); badge(u + (i - (l.length - 1) / 2) * 15, v, 8, t); });
      for (const t of g.things) if ((t.event || (t.kind === 'pile' && dist2(t, g.state.pile ?? { x: 1e9, z: 0 }) > 3)) && near(t)) dot(t, t.event ? '#ffffff' : '#c9a15c', 6);
      for (const n of g.npcs) { if (!near(n.v.pos)) continue; const bad = n.v.faction === 'bandits' || n.brain.provoked; if (n.v.rail && !n.v.state.guns[0]) continue; if (bad && n.brain.mood !== 'fight' && !this.clear.get(n.v.id)) continue; dot(n.v.pos, bad ? '#e5533a' : n.v.faction === 'civil' ? '#d8d2c0' : FACTIONS[n.v.faction as FactionId].color, bad ? 6 : 5); }
      if (goal) { const [u, v] = edge(goal); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(u, v, 13, 0, 7); x.stroke(); }
    }
    x.save(); x.translate(X(p.x), Z(p.z)); x.rotate(-g.player.yaw + Math.PI); if (full) x.scale(1.9, 1.9); else x.scale(1.3, 1.3); x.beginPath(); x.moveTo(0, -9); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fillStyle = full ? '#2f86cf' : '#fff'; x.fill(); x.strokeStyle = '#1c2422'; x.lineWidth = 2; x.stroke(); x.restore();
  }

  /** План осмотренной базы в углу большой карты: входы и постройки с подписями. */
  private plan(x: CanvasRenderingContext2D, W: number, b: Base, right: boolean) {
    const plan = planOf(b)!, g = this.g, n = b.fort!, S = 500, u0 = right ? W - S - 14 : 14, v0 = W - S - 14, k = S / 118, U = (a: number) => u0 + S / 2 - a * k, V = (f: number) => v0 + S / 2 + 20 - f * k;
    x.save(); x.fillStyle = 'rgba(244,236,216,.96)'; x.strokeStyle = '#2b2318'; x.lineWidth = 3; x.fillRect(u0, v0, S, S); x.strokeRect(u0, v0, S, S); x.beginPath(); x.rect(u0, v0, S, S); x.clip();
    x.strokeStyle = '#d9a066'; x.lineWidth = 11; x.beginPath(); x.moveTo(U(0), V(34)); x.lineTo(U(0), V(70)); x.stroke(); x.fillStyle = '#dccba0'; x.strokeStyle = '#6a4a36'; x.lineWidth = 4; x.beginPath(); x.arc(U(0), V(0), 34 * k, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#9a4034'; for (const [id, a, f] of plan.props) if (id === 'coop') x.fillRect(U(a) - 5 * k, V(f) - 2.6 * k, 10 * k, 5.2 * k); x.textAlign = 'center';
    const text = (s: string, u: number, v: number, px = 17) => { x.font = `700 ${px}px "PT Sans Narrow",sans-serif`; const w = x.measureText(s).width / 2 + 4; u = Math.min(u0 + S - w, Math.max(u0 + w, u)); x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = 'rgba(244,236,216,.95)'; x.strokeText(s, u, v); x.fillStyle = '#2b2318'; x.fillText(s, u, v); };
    for (const s of spots(b, plan)) { const u = U(s.a), v = V(s.f); if (g.forts.broken(n, s.id) && s.kind !== 'way') continue; sign(x, u, v, 13, s); text(s.name, u, v + (s.id === 'gate' ? 36 : s.f > 30 ? -18 : 36), 24); }
    text(FORTS[n]!.name, u0 + S / 2, v0 + 32, 32); x.restore();
  }

  /** Реплика встречного: облачко над машиной и строка в ленте слева. */
  say(e: Extract<Out, { type: 'say' }>) {
    const color = e.faction === 'civil' || e.faction === 'player' ? '#e6dfcc' : FACTIONS[e.faction as FactionId].color, who = e.faction === 'player' ? '' : e.faction === 'civil' ? 'Мирный' : FACTIONS[e.faction as FactionId].short;
    let b = this.talk.get(e.id); if (e.faction !== 'player') { if (!b) { b = { el: document.createElement('div'), t: 0 }; b.el.className = 'bubble'; b.el.append(document.createElement('p')); this.labels.append(b.el); this.talk.set(e.id, b); } const p = b.el.firstElementChild as HTMLElement; p.innerHTML = caps(esc(e.text)); p.style.borderColor = color; b.el.hidden = false; p.style.left = `${-Math.round(p.offsetWidth / 2)}px`; b.t = 3 + e.text.length * 0.045; }
    const line = document.createElement('p'), n = document.createElement('b'), box = $('chat'); n.textContent = `${e.name}${who && `, ${who}`}: `; n.style.color = color; { const t = document.createElement('span'); t.innerHTML = caps(esc(e.text)); line.append(n, t); } box.append(line); while (box.children.length > 5) box.firstChild!.remove(); setTimeout(() => line.classList.add('old'), 14000);
  }

  /** Ставит подпись ровно на пиксель экрана: между пикселями буквы плывут. Сдвиг меньше пикселя не замечает, поэтому подпись не дрожит. */
  private stick(el: HTMLElement, x: number, y: number) {
    const o = this.spot.get(el); if (o && Math.abs(o.x - x) < 0.9 && Math.abs(o.y - y) < 0.9) return;
    const q = devicePixelRatio || 1, n = { x: Math.round(x * q) / q, y: Math.round(y * q) / q }; this.spot.set(el, n); el.style.transform = `translate(${n.x}px,${n.y}px)`;
  }
  pop(e: Extract<Out, { type: 'hit' }>) {
    if (!e.mine && !e.own) return; const p = this.view.project(e.pos); if (!p.on) return;
    const now = performance.now(), u = this.sum; if (u.el && !e.part && !e.crit && !e.own && now - u.t < 90 && Math.hypot(e.pos.x - u.x, e.pos.z - u.z) < 5) { u.dmg += e.dmg; u.t = now; u.el.textContent = String(Math.round(u.dmg)); return; } // Картечь складывается в одно число.
    const el = this.pool.shift()!; this.pool.push(el); this.sum = { t: now, x: e.pos.x, z: e.pos.z, dmg: e.dmg, el: e.own || e.part || e.crit ? null : el }; const word = e.part ? `${e.part}!` : String(Math.max(1, Math.round(e.dmg)));
    el.textContent = word; if (e.crit && !e.part) { const t = document.createElement('small'); t.textContent = e.crit; el.append(t); } el.className = `pop ${e.own ? 'own' : e.part || e.crit ? 'crit' : e.weak ? 'weak' : ''}`; el.style.left = `${p.x + (Math.random() - 0.5) * 30}px`; el.style.top = `${p.y - 14}px`; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }

  frame(dt: number, mx: number, my: number) {
    const g = this.g, drive = g.mode === 'drive'; this.labels.hidden = !drive; if (!drive) { if (g.mode === 'town') this.back = true; return; } this.clock += dt;
    if (this.back) { this.back = false; for (const id of ['tMoney', 'tDay', 'tLvl', 'tStock', 'tJobs']) this.until[id] = this.clock + HOLD; }
    // Полоски соперников следуют за машинами каждый кадр.
    const ids = new Set<number>(); let aimed: (typeof g.npcs)[0] | null = null, best = 1e9; const foe = (n: (typeof g.npcs)[0]) => !n.v.ally && !n.v.segs && (n.v.faction === 'bandits' || !!n.brain.provoked);
    // Раз в пятую долю секунды проверяем, кого не заслоняют холмы и стены.
    if ((this.peek -= dt) <= 0) { this.peek = 0.2; this.clear.clear(); for (const n of g.npcs) if (dist2(n.v.pos, g.player.pos) < REACH) this.clear.set(n.v.id, g.sees(n.v.pos)); }
    let over: (typeof g.npcs)[0] | null = null, close = 1e9;
    for (const n of g.npcs) { const d = dist2(n.v.pos, g.player.pos); if (!foe(n) || !this.clear.get(n.v.id)) continue; const c = this.view.project(n.v.pos), k = this.view.project({ x: n.v.pos.x, y: n.v.pos.y + n.v.half[2], z: n.v.pos.z }); if (!c.on) continue; const e = Math.hypot(c.x - mx, c.y - my), r = Math.max(26, Math.abs(k.y - c.y) * 1.25); if (e < r && d < close) { close = d; over = n; } }
    if (over) this.aimed = { id: over.v.id, t: this.clock + 0.7 }; const held = g.sight.lock, lit = held ? held.v.id : this.aimed.t > this.clock ? this.aimed.id : -1; this.view.mark = g.npcs.find((n) => n.v.id === lit)?.v ?? null;
    for (const n of g.npcs) {
      // Подпись стоит там же, где нарисована машина, а не где её посчитала физика, и не подпрыгивает вместе с рессорами.
      const v = n.v, at = this.view.at(v), up = at.y + v.half[1] + 2, R = this.rest.get(v.id) ?? { y: up, saw: -9 }; R.y += (up - R.y) * (1 - Math.exp(-dt * 7)); R.y = Math.min(up + 0.4, Math.max(up - 0.4, R.y)); if (this.clear.get(v.id)) R.saw = this.clock; this.rest.set(v.id, R);
      const p = this.view.project({ x: at.x, y: R.y, z: at.z }); ids.add(v.id); let el = this.bars.get(v.id);
      if (!el) { el = document.createElement('div'); el.className = `foe ${v.ally ? 'ally' : v.faction}`; el.hidden = true; el.innerHTML = `<div><span>${esc(n.brain.name ?? v.spec.name)}${!n.brain.name && v.faction === 'bandits' && n.brain.tier ? `, ${CFG.grade.names[n.brain.tier]}` : ''}${n.brain.level && v.faction === 'bandits' ? `, ур. ${n.brain.level}` : ''}${n.brain.role && ROLE_NAME[n.brain.role] && v.faction === 'bandits' ? `, ${ROLE_NAME[n.brain.role]}` : ''}</span><i class="bar"><i></i></i><small></small></div>`; this.labels.append(el); this.bars.set(v.id, el); }
      const calm = v.ally || (v.faction !== 'bandits' && !n.brain.provoked); const away = dist2(v.pos, g.player.pos), hot = v.id === lit, show = p.on && !v.segs && (hot || (v.state.kind !== 'gate' && this.clock - R.saw < 0.7 && away < (calm ? CALM : NEAR) + (el.hidden ? 0 : 8))); el.hidden = !show; const b = this.talk.get(v.id); if (b) { b.t -= dt; b.el.hidden = !p.on || away > 110; this.stick(b.el, p.x, p.y - 34); } if (!show) continue; el.classList.toggle('calm', !hot && !v.ally); el.classList.toggle('hot', hot); this.stick(el, p.x, p.y); (el.querySelector('.bar i') as HTMLElement).style.width = `${Math.max(0, (v.state.hp / v.spec.hp) * 100)}%`;
      const st = v.state.parts, note = v.surrendered ? 'сдаётся' : v.fire > 0 ? 'горит' : n.brain.mood === 'flee' ? 'уходит' : st.gun <= 0.12 ? 'орудие разбито' : Math.min(st.wheelL, st.wheelR) < 0.4 ? 'пробито колесо' : st.engine < 0.4 ? 'двигатель повреждён' : ''; const s = el.querySelector('small')!; if (s.textContent !== note) s.textContent = note;
      const d = Math.hypot(p.x - mx, p.y - my); if (foe(n) && show && d < 330 && d < best) { best = d; aimed = n; }
    }
    for (const [id, el] of this.bars) if (!ids.has(id)) { el.remove(); this.bars.delete(id); this.rest.delete(id); }
    for (const [id, b] of this.talk) if (b.t <= 0 || !ids.has(id)) { b.el.remove(); this.talk.delete(id); }
        const pl = g.player, live = pl.state.guns.map((k, i) => (k ? i : -1)).filter((i) => i >= 0), lead = live[0] ?? 0, off = pl.off(g.aim, lead);
    this.reticle.style.transform = `translate(${mx}px,${my}px)`; const packs = live.map((i) => this.pack(i)), hot = live.length > 0 && packs.every((p) => p.swap > 0), heat = hot ? Math.min(...packs.map((p) => p.swap)) : 0;
    this.reticle.className = `ret${held ? ' lock' : ''}${hot ? ' hot' : off < 0.08 ? ' on' : ''}`; this.reticle.style.setProperty('--heat', heat.toFixed(2));
    // В виде от третьего лица отдельная метка показывает, куда уже довернулась башня.
    const R = Math.max(12, dist2(g.aim, pl.pos)), yaw = pl.yaw + (pl.swing[lead] ?? 0), gp = this.view.project({ x: pl.pos.x + Math.sin(yaw) * R, y: g.aim.y, z: pl.pos.z + Math.cos(yaw) * R }); this.barrel.hidden = !this.view.chase || !gp.on || off < 0.03; this.barrel.style.transform = `translate(${gp.x}px,${gp.y}px)`;
    this.lead.hidden = !aimed || !!held; if (aimed && !held) { const v = aimed.v, sp = WEAPONS[pl.state.guns[live[0] ?? 0] ?? FIRST].speed, t = dist2(v.pos, pl.pos) / sp, q = this.view.project({ x: v.pos.x + v.vel.x * t, y: v.pos.y, z: v.pos.z + v.vel.z * t }); this.lead.style.transform = `translate(${q.x}px,${q.y}px)`; }
    // Мини-карту рисуем каждый кадр: реже указатель взгляда и дорога под машиной дёргаются.
    const eye = this.view.eye().yaw; this.gaze += wrap(eye - this.gaze) * (1 - Math.exp(-dt * 14)); this.draw($<HTMLCanvasElement>('mini'), 340);
    this.beacons(); this.drift(); const left = g.quests.countdown, C = $('count'); C.hidden = left === null; if (left !== null) { const n = String(Math.ceil(left)); if (C.textContent !== n) C.textContent = n; C.classList.toggle('low', left < 5); }
    this.boss(mx, my); if ((this.slow -= dt) > 0) return; this.slow = 0.08; this.panel();
  }

  /** Знаки над людьми, у которых есть дело: стоят над головой и видны только вблизи, решение по отзыву. */
  private bangs = new Map<string, HTMLElement>(); private found: ReturnType<Game['quests']['signs']> = []; private scan = 0;
  private beacons() {
    const g = this.g; if (this.clock > this.scan) { this.scan = this.clock + 0.4; this.found = g.prologue.on || g.giants.awake ? [] : g.quests.signs(); }
    for (const [k, el] of this.bangs) if (!this.found.some((f) => f.key === k)) { el.remove(); this.bangs.delete(k); }
    for (const f of this.found) { let el = this.bangs.get(f.key); if (!el) { el = document.createElement('div'); el.className = 'bang'; el.innerHTML = '<b></b>'; this.labels.append(el); this.bangs.set(f.key, el); } const b = el.firstElementChild as HTMLElement; if (b.textContent !== f.text) b.textContent = f.text; b.classList.toggle('main', f.story); const p = this.view.project({ x: f.x, y: g.terrain.height(f.x, f.z) + f.up, z: f.z }); el.hidden = !p.on; this.stick(el, p.x, p.y); }
  }
  /** Полоса громадины и метки на частях, которые ещё можно оторвать. */
  private boss(mx: number, my: number) {
    const g = this.g, id = g.giants.awake, el = $('boss'); el.hidden = !id; let k = 0;
    if (id) {
      const cars = g.giants.cars(id), all = cars.flatMap((n) => (n.v.segs ?? []).map((q) => ({ q, v: n.v }))).filter((a) => a.q.hp > 0); let best = 60, near = -1; const at = all.slice(0, this.segs.length).map(({ q, v }, i) => { const p = this.view.project(v.toWorld(q.at)), d = Math.hypot(p.x - mx, p.y - my); if (p.on && d < best) { best = d; near = i; } return p; });
      for (const [i, p] of at.entries()) { const e = this.segs[i]!, q = all[i]!.q; e.hidden = !p.on; e.style.transform = `translate(${p.x}px,${p.y}px)`; e.classList.toggle('on', i === near); e.style.setProperty('--k', String(q.hp / q.max)); const s = e.lastElementChild!; if (s.textContent !== q.name) s.textContent = q.name; } k = at.length;
      const core = cars.reduce((n, c) => n + Math.max(0, c.v.state.hp), 0), max = cars.reduce((n, c) => n + c.v.spec.hp, 0) || 1; el.children[0]!.textContent = BOSSES[id as BossId].name; (el.querySelector('.bar i') as HTMLElement).style.width = `${(core / max) * 100}%`; const open = g.giants.exposed(id); el.classList.toggle('bare', open > 0.5); const t = all.length ? `Броня гасит ${Math.round((1 - open) * 100)} % урона по корпусу. Отрывайте части, осталось: ${all.length}` : 'Частей не осталось, добивайте корпус'; if (el.children[2]!.textContent !== t) el.children[2]!.textContent = t;
    }
    for (; k < this.segs.length; k++) this.segs[k]!.hidden = true;
  }
  private panel() {
    const g = this.g, s = g.state, v = g.player.state, sp = g.player.spec, room = sp.grid[0] * sp.grid[1], full = used(s.trunk), parts = count(s, 'part'), tools = count(s, 'tools');
    const m = Math.floor(s.time * 1440);
    this.set('money', `${s.money} $`); this.tag('tMoney', `${s.money}`);
    this.set('clock', `День ${s.day}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor((m % 60) / 10) * 10).padStart(2, '0')}, ${SKY_NAME[s.sky]}${g.weather.dark ? `<br>${g.weather.lit ? 'Фары горят, вас видно издалека' : 'Без огней, вас почти не видно'}${lamps(v) ? ' <kbd>L</kbd>' : ', фар у кабины нет'}` : ''}`); this.tag('tDay', `${s.day}:${s.sky}:${s.lights}:${g.weather.dark}`);
    this.set('lvl', `Уровень ${s.level}${s.points ? ` <b class="gold">есть навык</b> <kbd>K</kbd>` : ''}`); $('xp').style.width = `${(s.xp / xpFor(s.level)) * 100}%`; this.tag('tLvl', `${s.level}:${s.points}:${s.xp}`);
    $('hpBar').style.setProperty('--k', String(Math.max(0, v.hp / sp.hp))); $('fuelBar').style.setProperty('--k', String(v.fuel / sp.tank));
    this.set('fueln', `${v.fuel.toFixed(0)}<small>л${s.leak ? ' ▼' : ''}</small>`); this.set('hpn', `${Math.max(0, Math.ceil(v.hp))}<small>/ ${Math.round(sp.hp)}</small>`);
    $('fuelBar').classList.toggle('alarm', v.fuel < sp.tank * 0.15 || !!s.leak); $('hpBar').classList.toggle('alarm', v.hp < sp.hp * 0.3);
    const own = baseOf(v.kind), arms = v.guns.flatMap((k, i) => (k ? [i] : [])), look = `${own}:${arms}`; if (this.shape !== look) { this.shape = look; $('car').innerHTML = carArt(own, arms); this.stems = arms.map((i) => [i, document.querySelector<SVGGElement>(`#car [data-gun="${i}"]`)!]); this.drift(); }
    const P = v.parts, plate = $('aA'), life = v.hp / sp.hp; plate.style.strokeWidth = String(1.5 + sp.armor * 0.45); plate.style.stroke = g.lastDamage ? '#ff5a3c' : '#e6dcc0'; plate.style.fill = life > 0.7 ? '#e6dcc030' : life > 0.4 ? '#e0a03c55' : '#d8452e66';
    for (const [id, k] of [['pE', P.engine], ['pL1', P.wheelL], ['pL2', P.wheelL], ['pR1', P.wheelR], ['pR2', P.wheelR]] as const) { const e = $(id); e.style.fill = tone(k); e.classList.toggle('bad', k < 0.4); }
    for (const [, e] of this.stems) { e.style.fill = tone(P.gun); e.classList.toggle('bad', P.gun < 0.4); }
    // Цвета мало: сломанное ещё и названо словом.
    this.set('broke', ([['двигатель', P.engine], ['орудие', P.gun], ['левое колесо', P.wheelL], ['правое колесо', P.wheelR]] as const).filter(([, k]) => k < 0.4).map(([n]) => `<span>${n}</span>`).join(''));
    this.set('stock', `<span>Багажник <b>${full}/${room}</b></span><span>Инструменты <b>${tools}</b></span><span>Запчасти <b>${parts}</b></span>${s.apples ? `<span class="gold">Золотое яблоко <b>${s.apples}</b></span>` : ''}`); this.tag('tStock', `${full}:${room}:${parts}:${tools}:${s.apples}`);
    // Орудия: рисунок, остаток магазина числом и столбиком. Пока орудие заряжают, рисунок затемнён, и тень спадает сверху вниз. У орудий на один выстрел числа нет.
    const cell = (key: string, pic: string, text: string, left: number, wait: number, low = false) => `<div class="gun${low ? ' low' : ''}"><kbd>${key}</kbd><span class="ico">${pic}<i style="height:${Math.round(Math.min(1, wait) * 100)}%"></i></span>${text ? `<b>${text}</b>` : ''}<u style="--k:${left.toFixed(2)}"></u></div>`;
    const G = GADGETS[v.gadget], mine = g.player.mineCool; this.set('guns', v.guns.map((k, i) => { if (!k) return ''; const p = this.pack(i); return cell(i ? 'ПКМ' : 'ЛКМ', art(k), p.mag ? String(p.left) : '', p.mag ? p.left / p.mag : 1 - p.swap, p.swap, p.mag > 0 && p.left <= p.mag * 0.2); }).join('') + (G.drop ? cell('Shift', GEAR[G.drop] ?? '', mine > 0 ? `${Math.ceil(mine)} с` : '', 1 - Math.min(1, mine / G.cool), mine / G.cool) : '') + (v.gadget === 'boost' ? `<div class="gun rush${g.player.boost > 0 ? ' go' : ''}"><kbd>Shift</kbd><span class="ico"><svg viewBox="0 0 50 32"><path d="M6 6l10 10L6 26h7l10-10L13 6zM22 6l10 10-10 10h7l10-10L29 6z" fill="#2b2318"/></svg><i style="height:${Math.round(Math.min(1, g.player.boostCool / g.player.boostWait) * 100)}%"></i></span>${g.player.boostCool > 0 ? `<b>${Math.ceil(g.player.boostCool)}</b>` : ''}</div>` : ''));
    const goal = g.goal(); this.way = goal ? this.route.find(g.terrain, g.player.pos, goal) : []; const far = (a: { x: number; z: number }) => { const d = a === goal ? length(this.way) : dist2(a, g.player.pos); return d < 1000 ? `${Math.round(d / 10) * 10} м` : `${(d / 1000).toFixed(1).replace('.', ',')} км`; }; this.set('goal', goal ? `<b>${far(goal)}</b>${esc(goal.name)}` : '');
    const home = g.terrain.towns.filter((k) => g.fog.town(k)).sort((a, b) => dist2(TOWNS[a], g.player.pos) - dist2(TOWNS[b], g.player.pos))[0]; this.set('town', !home || goal && dist2(goal, TOWNS[home]) < 40 ? '' : `<b>${far(TOWNS[home])}</b>${TOWNS[home].name}`);
    const jobs = s.contracts.map((c) => `<div>${esc(c.title)}${c.lost ? ', груз потерян' : c.type === 'express' ? ` <b class="${c.timeLeft! < 40 ? 'bad' : ''}">${c.timeLeft! > 0 ? `${Math.floor(c.timeLeft! / 60)}:${String(Math.floor(c.timeLeft! % 60)).padStart(2, '0')}` : 'опоздал'}</b>` : c.need && c.progress !== undefined ? ` ${c.progress}/${c.need}` : c.type === 'salvage' ? ` ${Math.min(stock(s, 'part'), c.need!)}/${c.need}` : ''}</div>`).join('');
    const q = g.quests.active().filter(([id]) => s.track?.split(':').slice(0, 2).join(':') !== `q:${id}`).slice(0, 2); const html = jobs + q.map(([id]) => `<div class="quest${QUESTS[id].kind === 'story' ? ' main' : ''}">${esc(g.quests.goalText(id))}</div>`).join(''); this.set('jobs', html);
    // Срочная доставка держит табличку на виду: там идёт время.
    const rush = s.contracts.some((c) => c.type === 'express' && !c.lost); this.tag('tJobs', rush ? 'rush' : html, rush); if (!html) $('tJobs').classList.remove('on');
    const t = g.near; this.set('prompt', g.fixing !== null ? `<i class="fix" style="--k:${(1 - g.fixing / CFG.fix.sec).toFixed(2)}"></i>Чиним машину, не двигайтесь: ${Math.ceil(g.fixing)} с` : g.stuck > 3 ? '<kbd>E</kbd> Застряли: вытащить машину лебёдкой' : g.captive ? `<kbd>E</kbd> ${esc(g.captive.v.spec.name)} сдаётся: поговорить` : t && t.use ? `<kbd>E</kbd> ${esc(t.label)}` : g.atTown ? `<kbd>E</kbd> Въехать в ${esc(TOWNS[g.atTown].name)}` : v.fuel <= 0 ? 'Топливо кончилось' : v.hp < sp.hp * 0.35 && g.mender ? `<kbd>Q</kbd> Остановитесь и почините машину: ${g.mender === 'part' ? 'одна запчасть' : 'одни инструменты'}, ${CFG.fix.sec} секунды` : '');
    this.hints();
  }
  /** Подсказки появляются по одному разу и только к месту. */
  private hints() {
    const g = this.g, s = g.state; let h = '';
    const L = g.prologue.step_; if (L) { this.set('hint', `${device.pad && 'pad' in L ? L.pad : L.goal}<small>Урок ${s.intro + 1} из ${PROLOGUE.steps.length}. Пропустить можно в паузе, <kbd>Esc</kbd></small>`); return; }
    if (s.hint < 1) { h = `${device.pad ? `${pad('RT')} газ, ${pad('LT')} тормоз, ${pad('LS')} руль` : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> едем'}, <kbd>Пробел</kbd> ручник. Основной сюжет начинается на кладбище над Порт-Мёрси. Город: заезжайте в жёлтый круг и нажмите <kbd>E</kbd>`; if (g.atTown || g.state.quests.grave?.done) s.hint = 1; }
    else if (g.hostiles().length && !this.seen.has('fight')) { h = `${device.pad ? pad('RS') : 'Мышь'} крутит камеру и наводит орудия: <kbd>ЛКМ</kbd> огонь из первого, <kbd>ПКМ</kbd> из второго. Цельтесь в кружок впереди врага, а толстую броню берите пушкой или крупным калибром`; if (s.stats.kills) this.seen.add('fight'); }
    else if (s.contracts.length && s.stats.trips === 0) h = 'Синяя линия на карте показывает лучший путь до цели. Жёлтые метки: основной сюжет, фиолетовые: дополнительные задания и контракты';
    else if (!Object.keys(s.quests).length && s.stats.trips < 4) h = 'За портом, на кладбище, вас ждёт мистер Пайк. Там стоит доска с именем вашего отца, мистера Хейла. Журнал заданий: <kbd>J</kbd>, багажник: <kbd>I</kbd>, деньги: <kbd>Tab</kbd>';
    this.set('hint', h);
  }
}
export class Toasts {
  private box = $('toasts');
  add(text: string, tn = 'plain') { const e = document.createElement('div'); e.className = `toast ${tn}`; e.innerHTML = caps(esc(text)); this.box.append(e); while (this.box.children.length > 4) this.box.firstChild!.remove(); setTimeout(() => e.classList.add('out'), 5200); setTimeout(() => e.remove(), 5800); }
}
