/** Приборы в дороге. Постоянно видны скорость, топливо, прочность, патроны, карта и цель; остальное всплывает, когда меняется, или по Tab. */
import { SWITCH, keyText } from '../platform/switch';
import type { Game, Out } from '../sim/game';
import { AMMO, BOSSES, CFG, FACTIONS, GADGETS, POIS, PROLOGUE, TOWNS, WEAPONS, WILDS, keys, type BossId, type FactionId } from '../sim/data';
import { dueSum } from '../sim/economy';
import { ROLE_NAME } from '../sim/gang';
import { count, has, stock, xpFor } from '../sim/state';
import { HALF, SIZE } from '../sim/terrain';
import { used } from '../sim/trunk';
import { dist2 } from '../sim/math';
import { SKY_NAME } from '../sim/weather';
import type { View } from '../render/view';
import { groundColor } from '../render/ground';
import * as THREE from 'three';
import { DEFS, angle, gauge } from './dials';
import { art } from './cells';
import { Ghost } from './ghost';
import { Glass } from './glass';

/** На Switch приборы живут не на странице, а в дереве Ghost: его рисует glass.ts. */
const TREE = SWITCH ? { hud: new Ghost(), labels: new Ghost(), toasts: new Ghost() } : null;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => (TREE ? ((TREE as Record<string, Ghost>)[id] ?? Ghost.byId(TREE.hud, id)) : document.getElementById(id)) as unknown as T;
const make = (tag: string) => (TREE ? new Ghost(tag) : document.createElement(tag)) as unknown as HTMLElement;
const sheet = (w = 1, h = 1) => { if (SWITCH) return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement; const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tone = (k: number) => (k > 0.7 ? '#cfc3a4' : k > 0.4 ? '#e0a03c' : '#d8452e');
/** Точек на стороне нарисованной карты. */
const PX = SWITCH ? 768 : 1024, M = (v: number) => ((v + HALF) / SIZE) * PX;
/** Сколько секунд держится всплывшая табличка. */
const HOLD = 6;
/** Имя врага видно вблизи, а прицелом его достают дальше. Метры. */
const NEAR = 60, CALM = 40, REACH = 190;

/** Рисунки оснастки для столбика орудий. */
const GEAR: Partial<Record<string, string>> = { mine: '<svg viewBox="0 0 60 40"><circle cx="30" cy="22" r="12" fill="#2b2318"/><path d="M30 4v8M12 22h6M42 22h6M17 9l5 5M43 9l-5 5" stroke="#2b2318" stroke-width="4"/><circle cx="30" cy="22" r="4" fill="#d8452e"/></svg>', smoke: '<svg viewBox="0 0 60 40"><path d="M14 32a9 9 0 0 1 1-17a12 12 0 0 1 23-3a10 10 0 0 1 8 20z" fill="#e6dfcc" stroke="#2b2318" stroke-width="3"/></svg>', oil: '<svg viewBox="0 0 60 40"><path d="M30 4c8 12 12 17 12 22a12 12 0 0 1-24 0c0-5 4-10 12-22z" fill="#23211d"/></svg>', patch: '<svg viewBox="0 0 60 40"><path d="M30 6v28M16 20h28" stroke="#2b2318" stroke-width="10"/></svg>' };
/** Машина сверху: цвет частей показывает, что пострадало. */
const CAR = '<path id="aA" d="M20 15 Q45 5 70 15 Q78 20 78 32 V102 Q78 116 66 116 H24 Q12 116 12 102 V32 Q12 20 20 15 Z"/><rect x="24" y="22" width="42" height="86" rx="6" class="hull"/><rect id="pE" x="32" y="27" width="26" height="20" rx="3"/><circle id="pG" cx="45" cy="70" r="10"/><rect id="pL1" x="16" y="30" width="10" height="20" rx="2"/><rect id="pL2" x="16" y="82" width="10" height="20" rx="2"/><rect id="pR1" x="64" y="30" width="10" height="20" rx="2"/><rect id="pR2" x="64" y="82" width="10" height="20" rx="2"/>';

export class Hud {
  /** Зажат Tab: показать все таблички. */
  all = false; private until: Record<string, number> = {}; private clock = 0; private back = true; private dialKey = '';
  private map: HTMLCanvasElement; /** Бумажная карта для большого экрана: рельеф, вода и дороги, ничего лишнего. */ private chart: HTMLCanvasElement; private sum = { t: 0, x: 0, z: 0, dmg: 0, el: null as HTMLElement | null }; private labels = $('labels'); private pool: HTMLElement[] = []; private bars = new Map<number, HTMLElement>(); /** Кого и до какой секунды держим под прицелом, и кто сейчас не за холмом. */ private aimed = { id: -1, t: 0 }; private clear = new Map<number, boolean>(); private peek = 0; private seen = new Set<string>(); private segs: HTMLElement[] = []; private slow = 0; private reticle: HTMLElement; private lead: HTMLElement; private barrel: HTMLElement; private talk = new Map<number, { el: HTMLElement; t: number }>();
  /** Сглаженная высота подписи над машиной, когда её последний раз было видно, и где подпись стоит на экране. */ private rest = new Map<number, { y: number; saw: number }>(); private spot = new WeakMap<HTMLElement, { x: number; y: number }>();
  constructor(private g: Game, private view: View) {
    $('hud').innerHTML = `${DEFS}
      <div class="top"><div class="tag" id="tMoney"><b id="money"></b><span id="debt"></span></div><div class="tag" id="tDay"><span id="clock"></span></div><div class="tag" id="tLvl"><span id="lvl"></span><i class="bar"><i id="xp"></i></i></div><div class="tag" id="tStock"><span id="stock"></span></div><div class="tag" id="tJobs"><div id="jobs"></div></div></div>
      <div class="radar"><div class="compass"><div id="dSpeed"></div><canvas id="mini" width="200" height="200" aria-label="Карта вокруг машины"></canvas></div><div class="reads"><div id="goal"></div><div id="town"></div></div></div>
      <div class="strip"><i class="seg10" id="hpBar"></i><b id="hpn"></b><svg class="car" viewBox="0 0 116 78" role="img" aria-label="Состояние машины"><g transform="translate(-4 84) rotate(-90)">${CAR}</g></svg><b id="fueln"></b><i class="seg10 fuel" id="fuelBar"></i></div>
      <div id="chat" aria-live="polite"></div>
      <div id="boss" hidden><b></b><i class="bar"><i></i></i><small></small></div><div id="hint"></div><div id="prompt"></div><div id="guns"></div>`;
    this.map = sheet(); this.chart = sheet(); this.paintMap();
    for (let i = 0; i < 26; i++) { const e = make('div'); e.className = 'pop'; this.labels.append(e); this.pool.push(e); }
    for (let i = 0; i < 14; i++) { const e = make('div'); e.className = 'seg'; e.innerHTML = '<i></i><span></span>'; e.hidden = true; this.labels.append(e); this.segs.push(e); }
    this.reticle = make('div'); this.reticle.className = 'ret'; this.lead = make('div'); this.lead.className = 'lead'; this.barrel = make('div'); this.barrel.className = 'barrel'; this.labels.append(this.reticle, this.lead, this.barrel);
  }
  private radar = SWITCH ? sheet(200, 200) : null; private glass = TREE ? new Glass(document.getElementById('glass') as HTMLCanvasElement, TREE.hud, TREE.labels, TREE.toasts, this.radar as unknown as OffscreenCanvas) : null;
  /** Перенести приборы на экран. Только для Switch, раз за кадр. */
  show(dt: number, on: boolean, aiming: boolean) { this.glass?.frame(dt, on, aiming); if (aiming && this.glass) { const old = document.getElementById('toasts')!; if (old.firstChild) old.replaceChildren(); } }
  private set(id: string, v: string) { const e = $(id); if (e.dataset.v !== v) { e.dataset.v = v; e.innerHTML = keyText(v); return true; } return false; }
  /** Табличка появляется, когда меняется её смысл (key), и сама прячется. */
  private tag(id: string, key: string, pin = false) { const e = $(id), old = e.dataset.key; if (old !== key) { e.dataset.key = key; if (old !== undefined) this.until[id] = this.clock + HOLD; } e.classList.toggle('on', pin || this.all || (this.until[id] ?? 0) > this.clock); }
  private needle(id: string, k: number) { $(`${id}N`).style.transform = `rotate(${angle(k).toFixed(1)}deg)`; }

  /** Карта рисуется один раз по высотам и цветам земли, потом только сдвигается. */
  private paintMap() {
    const S = PX, c = this.map, x = c.getContext('2d')!, z = this.chart, y = z.getContext('2d')!, t = this.g.terrain, col = new THREE.Color(); c.width = c.height = z.width = z.height = S;
    const im = x.createImageData(S, S), zi = y.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const wx = (i / S) * SIZE - HALF, wz = (j / S) * SIZE - HALF, h = t.height(wx, wz), sh = (h - t.height(wx + 5, wz + 5)) * 0.055; groundColor(t, wx, wz, 0, col).convertLinearToSRGB(); if (h < -0.2) col.setRGB(0.27, 0.48, 0.5); const k = (0.88 + sh) * 255, o = (j * S + i) * 4;
      im.data[o] = col.r * k; im.data[o + 1] = col.g * k; im.data[o + 2] = col.b * k; im.data[o + 3] = 255;
      const w = h < -0.2, e = Math.min(1, Math.max(0, h - 6) / 55), q = 1 + (h - t.height(wx + 9, wz + 9)) * 0.016; for (let c = 0; c < 3; c++) zi.data[o + c] = w ? [142, 176, 172][c]! : ([228, 214, 176][c]! * (1 - e) + [168, 138, 98][c]! * e) * Math.min(1.12, Math.max(0.72, q)); zi.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); y.putImageData(zi, 0, 0); x.fillStyle = 'rgba(40,66,50,.5)'; for (const p of t.props) if (p.kind === 'tree' || p.kind === 'pine') x.fillRect(M(p.x) - 0.8, M(p.z) - 0.8, 1.6, 1.6);
    const line = (pts: { x: number; z: number }[], c = x) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(M(p.x), M(p.z)) : c.moveTo(M(p.x), M(p.z)))); c.stroke(); };
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#457a80'; x.lineWidth = 5; line(t.river);
    for (const r of [...t.roads].reverse()) { const main = r.id === 'main'; x.strokeStyle = main ? '#f0e4c4' : r.id === 'spur' || r.id === 'dirt' ? '#7a5a3c' : '#5a2a1c'; x.lineWidth = main ? 3.6 : r.id === 'dirt' ? 1.1 : r.id === 'spur' ? 1.8 : 2.4; x.setLineDash(main ? [] : r.id === 'dirt' ? [2, 4] : [5, 4]); line(r.pts); }
    x.setLineDash([]);
    y.lineCap = 'round'; y.lineJoin = 'round'; const ink = (id: string, c: string, w: number, dash: number[] = []) => { y.strokeStyle = c; y.lineWidth = w; y.setLineDash(dash); for (const r of t.roads) if ((r.id === 'main' ? 'main' : r.id === 'spur' ? 'spur' : r.id === 'dirt' ? 'dirt' : 'trail') === id) line(r.pts, y); };
    y.strokeStyle = '#8eb0ac'; y.lineWidth = 7; line(t.river, y); ink('spur', '#8a7048', 1.8); ink('trail', '#7a4a30', 2.6, [7, 6]); ink('main', '#5a3420', 8); ink('main', '#f2c45a', 4.6); y.setLineDash([]);
  }
  /** Рисует карту: малую вокруг машины или большую целиком. */
  draw(cv: HTMLCanvasElement, span: number) {
    const x = cv.getContext('2d')!, W = cv.width, g = this.g, p = g.player.pos, full = span >= SIZE, cx = full ? 0 : p.x, cz = full ? 0 : p.z, k = W / span, X = (v: number) => (v - cx) * k + W / 2, Z = (v: number) => (v - cz) * k + W / 2;
    x.fillStyle = '#2f5b5f'; x.fillRect(0, 0, W, W); x.imageSmoothingEnabled = true; x.drawImage(full ? this.chart : this.map, X(-HALF), Z(-HALF), SIZE * k, SIZE * k);
    const edge = (a: { x: number; z: number }) => { let u = X(a.x), v = Z(a.z); const m = full ? 8 : 12, out = u < m || v < m || u > W - m || v > W - m; if (out) { const dx = u - W / 2, dy = v - W / 2, s = (W / 2 - m) / Math.max(Math.abs(dx), Math.abs(dy)); u = W / 2 + dx * s; v = W / 2 + dy * s; } return [u, v, out] as const; };
    const dot = (a: { x: number; z: number }, c: string, r: number) => { const [u, v] = edge(a); x.beginPath(); x.arc(u, v, r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    const mark = (u: number, v: number, r: number, c: string) => { x.save(); x.translate(u, v); x.rotate(Math.PI / 4); x.fillStyle = c; x.strokeStyle = '#1c2422'; x.lineWidth = 2.5; x.fillRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.strokeRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.restore(); };
    const tri = (u: number, v: number, r: number, c: string) => { x.beginPath(); x.moveTo(u, v - r); x.lineTo(u + r, v + r * 0.8); x.lineTo(u - r, v + r * 0.8); x.closePath(); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    const goal = g.goal(), veins = g.things.filter((t) => t.kind === 'vein' && (g.state.dug[WILDS.digs.findIndex((d) => dist2(d, t) < 140)] !== undefined || dist2(t, p) < 260));
    if (full) {
      // Подписаны города, цель и места, где вы уже были. Остальное пустые кружки. Встречных машин здесь нет.
      const late: (() => void)[] = [], rows: [number, number, number][] = [], text = (a: { x: number; z: number }, s: string, px: number, c = '#2b2318') => {
        x.font = `700 ${px}px "PT Sans Narrow",sans-serif`; x.textAlign = 'center'; const w = x.measureText(s).width / 2 + 8, u = Math.min(W - w, Math.max(w, X(a.x))), v = [Z(a.z) - 18, Z(a.z) + 18 + px * 0.8, Z(a.z) - 46].find((y) => !rows.some(([p, q, r]) => Math.abs(p - u) < r + w && Math.abs(q - y) < px)) ?? Z(a.z) - 18;
        rows.push([u, v, w]); late.push(() => { x.font = `700 ${px}px "PT Sans Narrow",sans-serif`; x.lineWidth = 6; x.lineJoin = 'round'; x.strokeStyle = 'rgba(240,230,204,.92)'; x.fillStyle = c; x.strokeText(s, u, v); x.fillText(s, u, v); });
      };
      if (goal) { x.strokeStyle = '#b3301c'; x.lineWidth = 3; x.setLineDash([3, 9]); x.beginPath(); x.moveTo(X(p.x), Z(p.z)); x.lineTo(X(goal.x), Z(goal.z)); x.stroke(); x.setLineDash([]); }
      for (const id of keys(TOWNS)) { const T = TOWNS[id]; x.fillStyle = '#2b2318'; x.fillRect(X(T.x) - 12, Z(T.z) - 12, 24, 24); x.fillStyle = '#f3cf4a'; x.fillRect(X(T.x) - 8, Z(T.z) - 8, 16, 16); text(T, T.name, 36); }
      for (const b of g.forts.list()) tri(X(b.x), Z(b.z), 12, g.forts.taken(b.fort!) ? '#8fae5a' : '#c8402c');
      for (const id of keys(POIS)) { const P = POIS[id], seen = g.state.pois.includes(id); x.beginPath(); x.arc(X(P.x), Z(P.z), 7, 0, 7); x.lineWidth = 3; x.strokeStyle = '#2b2318'; x.fillStyle = seen ? '#fff6dc' : 'rgba(255,246,220,.25)'; x.fill(); x.stroke(); if (seen) text(P, `${P.name}${g.quests.mark(id) === '!' ? ' !' : ''}`, 23); }
      for (const t of veins) { x.fillStyle = t.look === 'oil' ? '#2a2624' : '#d07c4a'; x.strokeStyle = '#2b2318'; x.lineWidth = 2; x.beginPath(); x.rect(X(t.x) - 6, Z(t.z) - 6, 12, 12); x.fill(); x.stroke(); }
      for (const id of keys(BOSSES)) if (g.giants.known(id) && !g.giants.done(id)) { const w = g.giants.where(id); tri(X(w.x), Z(w.z), 14, '#7a3f8c'); text(w, BOSSES[id].name, 23, '#5a2a6a'); }
      for (const t of g.quests.targets()) mark(X(t.x), Z(t.z), 11, t.story ? '#f3cf4a' : '#8fe0d8');
      if (goal) { x.strokeStyle = '#b3301c'; x.lineWidth = 4; x.beginPath(); x.arc(X(goal.x), Z(goal.z), 20, 0, 7); x.stroke(); if (!keys(TOWNS).some((t) => dist2(TOWNS[t], goal) < 40) && !keys(POIS).some((k) => g.state.pois.includes(k) && dist2(POIS[k], goal) < 40)) text(goal, goal.name, 25, '#8f2413'); }
      for (const f of late) f();
    } else {
      // Радар: дорога, города и цели, а из машин только те, кого видно или с кем идёт бой.
      const near = (a: { x: number; z: number }) => { const [u, v, out] = edge(a); return out || Math.hypot(u - W / 2, v - W / 2) > W / 2 - 8 ? null : ([u, v] as const); };
      for (const id of keys(TOWNS)) dot(TOWNS[id], '#f3cf4a', 7);
      for (const id of keys(POIS)) if (near(POIS[id])) dot(POIS[id], g.state.pois.includes(id) ? '#f4ecd8' : '#6d6250', 6);
      for (const t of veins) { const q = near(t); if (!q) continue; x.fillStyle = t.look === 'oil' ? '#2a2624' : '#d07c4a'; x.strokeStyle = '#f4ecd8'; x.lineWidth = 2; x.beginPath(); x.rect(q[0] - 5, q[1] - 5, 10, 10); x.fill(); x.stroke(); }
      for (const b of g.forts.list()) { const q = near(b); if (q) tri(...q, 9, g.forts.taken(b.fort!) ? '#8fae5a' : '#c8402c'); }
      for (const t of g.quests.targets()) { const [u, v] = edge(t); mark(u, v, 8, t.story ? '#f3cf4a' : '#8fe0d8'); }
      for (const t of g.things) if ((t.event || t.kind === 'pile') && near(t)) dot(t, t.event ? '#ffffff' : '#c9a15c', 6);
      for (const n of g.npcs) { if (!near(n.v.pos)) continue; const bad = n.v.faction === 'bandits' || n.brain.provoked; if (bad && n.brain.mood !== 'fight' && !this.clear.get(n.v.id)) continue; dot(n.v.pos, bad ? '#e5533a' : n.v.faction === 'civil' ? '#d8d2c0' : FACTIONS[n.v.faction as FactionId].color, bad ? 6 : 5); }
      if (goal) { const [u, v] = edge(goal); x.strokeStyle = '#fff'; x.lineWidth = 3; x.beginPath(); x.arc(u, v, 11, 0, 7); x.stroke(); }
    }
    x.save(); x.translate(X(p.x), Z(p.z)); x.rotate(-g.player.yaw + Math.PI); if (full) x.scale(1.9, 1.9); else x.scale(1.3, 1.3); x.beginPath(); x.moveTo(0, -9); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fillStyle = full ? '#2f86cf' : '#fff'; x.fill(); x.strokeStyle = '#1c2422'; x.lineWidth = 2; x.stroke(); x.restore();
  }

  /** Нарисованная карта: кусок земли, крестик и ни одной подписи. */
  sketch(cv: HTMLCanvasElement, i: number) {
    const x = cv.getContext('2d')!, W = cv.width, p = this.g.wilds.spots[i]!, span = 420, ox = ((i * 73) % 160) - 80, oz = ((i * 131) % 160) - 80, k = PX / SIZE; x.filter = 'sepia(1) contrast(1.15)'; x.drawImage(this.map, M(p.x + ox) - (span * k) / 2, M(p.z + oz) - (span * k) / 2, span * k, span * k, 0, 0, W, W); x.filter = 'none';
    const u = W / 2 - (ox / span) * W, v = W / 2 - (oz / span) * W; x.strokeStyle = '#a8281c'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(u - 9, v - 8); x.lineTo(u + 9, v + 9); x.moveTo(u + 8, v - 9); x.lineTo(u - 9, v + 8); x.stroke();
  }
  /** Реплика встречного: облачко над машиной и строка в ленте слева. */
  say(e: Extract<Out, { type: 'say' }>) {
    const color = e.faction === 'civil' || e.faction === 'player' ? '#e6dfcc' : FACTIONS[e.faction as FactionId].color, who = e.faction === 'player' ? '' : e.faction === 'civil' ? 'Мирный' : FACTIONS[e.faction as FactionId].short;
    let b = this.talk.get(e.id); if (e.faction !== 'player') { if (!b) { b = { el: make('div'), t: 0 }; b.el.className = 'bubble'; b.el.append(make('p')); this.labels.append(b.el); this.talk.set(e.id, b); } const p = b.el.firstElementChild as HTMLElement; p.textContent = e.text; p.style.borderColor = color; b.el.hidden = false; p.style.left = `${-Math.round(p.offsetWidth / 2)}px`; b.t = 3 + e.text.length * 0.045; }
    const line = make('p'), n = make('b'), box = $('chat'); n.textContent = `${e.name}${who && `, ${who}`}: `; n.style.color = color; line.append(n, e.text); box.append(line); while (box.children.length > 5) box.firstChild!.remove(); setTimeout(() => line.classList.add('old'), 14000);
  }

  /** Ставит подпись ровно на пиксель экрана: между пикселями буквы плывут. Сдвиг меньше пикселя не замечает, поэтому подпись не дрожит. */
  private stick(el: HTMLElement, x: number, y: number) {
    const o = this.spot.get(el); if (o && Math.abs(o.x - x) < 0.9 && Math.abs(o.y - y) < 0.9) return;
    const q = devicePixelRatio || 1, n = { x: Math.round(x * q) / q, y: Math.round(y * q) / q }; this.spot.set(el, n); el.style.transform = `translate(${n.x}px,${n.y}px)`;
  }
  pop(e: Extract<Out, { type: 'hit' }>) {
    if (!e.mine && !e.own) return; const p = this.view.project(e.pos); if (!p.on) return;
    const now = performance.now(), u = this.sum; if (u.el && !e.part && !e.own && now - u.t < 90 && Math.hypot(e.pos.x - u.x, e.pos.z - u.z) < 5) { u.dmg += e.dmg; u.t = now; u.el.textContent = String(Math.round(u.dmg)); return; } // Картечь складывается в одно число.
    const el = this.pool.shift()!; this.pool.push(el); this.sum = { t: now, x: e.pos.x, z: e.pos.z, dmg: e.dmg, el: e.own || e.part ? null : el }; const word = e.part ? `${e.part}!` : String(Math.max(1, Math.round(e.dmg)));
    el.textContent = word; el.className = `pop ${e.own ? 'own' : e.weak ? 'weak' : e.part ? 'crit' : ''}`; el.style.left = `${p.x + (Math.random() - 0.5) * 30}px`; el.style.top = `${p.y - 14}px`; el.dataset.born = String(now); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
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
    if (over) this.aimed = { id: over.v.id, t: this.clock + 0.7 }; const lit = this.aimed.t > this.clock ? this.aimed.id : -1; this.view.mark = g.npcs.find((n) => n.v.id === lit)?.v ?? null;
    for (const n of g.npcs) {
      // Подпись стоит там же, где нарисована машина, а не где её посчитала физика, и не подпрыгивает вместе с рессорами.
      const v = n.v, at = this.view.at(v), up = at.y + v.half[1] + 2, R = this.rest.get(v.id) ?? { y: up, saw: -9 }; R.y += (up - R.y) * (1 - Math.exp(-dt * 7)); R.y = Math.min(up + 0.4, Math.max(up - 0.4, R.y)); if (this.clear.get(v.id)) R.saw = this.clock; this.rest.set(v.id, R);
      const p = this.view.project({ x: at.x, y: R.y, z: at.z }); ids.add(v.id); let el = this.bars.get(v.id);
      if (!el) { el = make('div'); el.className = `foe ${v.ally ? 'ally' : v.faction}`; el.hidden = true; el.innerHTML = `<div><span>${esc(n.brain.name ?? v.spec.name)}${!n.brain.name && v.faction === 'bandits' && n.brain.tier ? `, ${CFG.grade.names[n.brain.tier]}` : ''}${n.brain.role && ROLE_NAME[n.brain.role] && v.faction === 'bandits' ? `, ${ROLE_NAME[n.brain.role]}` : ''}</span><i class="bar"><i></i></i><small></small></div>`; this.labels.append(el); this.bars.set(v.id, el); }
      const calm = v.ally || (v.faction !== 'bandits' && !n.brain.provoked); const away = dist2(v.pos, g.player.pos), hot = v.id === lit, show = p.on && !v.segs && (hot || (v.state.kind !== 'gate' && this.clock - R.saw < 0.7 && away < (calm ? CALM : NEAR) + (el.hidden ? 0 : 8))); el.hidden = !show; const b = this.talk.get(v.id); if (b) { b.t -= dt; b.el.hidden = !p.on || away > 110; this.stick(b.el, p.x, p.y - 34); } if (!show) continue; el.classList.toggle('calm', !hot && !v.ally); el.classList.toggle('hot', hot); this.stick(el, p.x, p.y); (el.querySelector('.bar i') as HTMLElement).style.width = `${Math.max(0, (v.state.hp / v.spec.hp) * 100)}%`;
      const st = v.state.parts, note = v.surrendered ? 'сдаётся' : v.fire > 0 ? 'горит' : n.brain.mood === 'flee' ? 'уходит' : st.gun <= 0.12 ? 'орудие разбито' : Math.min(st.wheelL, st.wheelR) < 0.4 ? 'пробито колесо' : st.engine < 0.4 ? 'двигатель повреждён' : ''; const s = el.querySelector('small')!; if (s.textContent !== note) s.textContent = note;
      const d = Math.hypot(p.x - mx, p.y - my); if (foe(n) && show && d < 330 && d < best) { best = d; aimed = n; }
    }
    for (const [id, el] of this.bars) if (!ids.has(id)) { el.remove(); this.bars.delete(id); this.rest.delete(id); }
    for (const [id, b] of this.talk) if (b.t <= 0 || !ids.has(id)) { b.el.remove(); this.talk.delete(id); }
    const pl = g.player, off = Math.abs(((Math.atan2(pl.toLocal(g.aim).x, pl.toLocal(g.aim).z) - pl.turret + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    this.reticle.style.transform = `translate(${mx}px,${my}px)`; const live = pl.state.guns.map((k, i) => (k ? i : -1)).filter((i) => i >= 0), hot = live.length > 0 && live.every((i) => (pl.jammed[i] ?? 0) > 0), heat = Math.max(0, ...live.map((i) => pl.heat[i] ?? 0));
    this.reticle.className = `ret${hot ? ' hot' : off < 0.08 ? ' on' : ''}`; this.reticle.style.setProperty('--heat', String(hot ? 1 : Math.min(1, heat)));
    // В виде от третьего лица отдельная метка показывает, куда уже довернулась башня.
    const R = Math.max(12, dist2(g.aim, pl.pos)), yaw = pl.yaw + pl.turret, gp = this.view.project({ x: pl.pos.x + Math.sin(yaw) * R, y: g.aim.y, z: pl.pos.z + Math.cos(yaw) * R }); this.barrel.hidden = !this.view.chase || !gp.on || off < 0.03; this.barrel.style.transform = `translate(${gp.x}px,${gp.y}px)`;
    this.lead.hidden = !aimed; if (aimed) { const v = aimed.v, sp = WEAPONS[pl.state.guns[live[0] ?? 0] ?? 'mg'].speed, t = dist2(v.pos, pl.pos) / sp, q = this.view.project({ x: v.pos.x + v.vel.x * t, y: v.pos.y, z: v.pos.z + v.vel.z * t }); this.lead.style.transform = `translate(${q.x}px,${q.y}px)`; }
    this.boss(mx, my); if ((this.slow -= dt) > 0) return; this.slow = 0.08; this.panel();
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
    const g = this.g, s = g.state, v = g.player.state, sp = g.player.spec, room = sp.grid[0] * sp.grid[1], full = used(s.trunk), parts = count(s, 'part'), spare = stock(s, 'part') - parts;
    // Шкалы зависят от машины: перерисовываем циферблат только при её смене.
    const top = Math.ceil((sp.vmax * 1.15) / 20) * 20, dk = `${top}:${sp.tank}`;
    if (this.dialKey !== dk) { this.dialKey = dk; $('dSpeed').innerHTML = gauge(top, sp.vmax); }
    const due = dueSum(s), m = Math.floor(s.time * 1440);
    this.set('money', `${s.money} $`); this.set('debt', s.debt > 0 ? `Долг ${s.debt} $${due ? `, при въезде спишут ${due} $` : ''}${s.overdue ? ', просрочен' : ''}` : 'Долг выплачен'); $('debt').className = s.overdue ? 'bad' : ''; this.tag('tMoney', `${s.money}:${s.debt}:${due}`);
    this.set('clock', `День ${s.day}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor((m % 60) / 10) * 10).padStart(2, '0')}, ${SKY_NAME[s.sky]}${g.weather.dark ? `<br>${s.lights ? 'Фары горят, вас видно издалека' : 'Без огней, вас почти не видно'} <kbd>L</kbd>` : ''}`); this.tag('tDay', `${s.day}:${s.sky}:${s.lights}:${g.weather.dark}`);
    this.set('lvl', `Уровень ${s.level}${s.points ? ` <b class="gold">есть навык</b> <kbd>K</kbd>` : ''}`); $('xp').style.width = `${(s.xp / xpFor(s.level)) * 100}%`; this.tag('tLvl', `${s.level}:${s.points}:${s.xp}`);
    this.needle('spd', Math.abs(g.player.speed * 3.6) / top); $('hpBar').style.setProperty('--k', String(Math.max(0, v.hp / sp.hp))); $('fuelBar').style.setProperty('--k', String(v.fuel / sp.tank));
    this.set('spd', String(Math.round(Math.abs(g.player.speed) * 3.6))); this.set('fueln', `${v.fuel.toFixed(0)}<small>л${s.leak ? ' ▼' : ''}</small>`); this.set('hpn', `${Math.max(0, Math.ceil(v.hp))}`);
    $('fuelBar').classList.toggle('alarm', v.fuel < sp.tank * 0.15 || !!s.leak); $('hpBar').classList.toggle('alarm', v.hp < sp.hp * 0.3);
    const plate = $('aA'); plate.style.strokeWidth = String(2 + sp.armor * 1.1); plate.style.stroke = g.lastDamage ? '#ff5a3c' : '#b98d3e';
    for (const [id, k] of [['pE', v.parts.engine], ['pG', v.parts.gun], ['pL1', v.parts.wheelL], ['pL2', v.parts.wheelL], ['pR1', v.parts.wheelR], ['pR2', v.parts.wheelR]] as const) $(id).style.fill = tone(k);
    this.set('stock', `<span>Багажник <b>${full}/${room}</b></span><span>Запчасти <b>${parts}</b>${spare ? ` и ${spare} на складе` : ''}</span>${s.apples ? `<span class="gold">Золотое яблоко <b>${s.apples}</b></span>` : ''}`); this.tag('tStock', `${full}:${room}:${parts}:${s.apples}`);
    // Орудия: рисунок, остаток патронов числом и столбиком, перегрев или перезарядка темнит рисунок снизу вверх.
    const cell = (key: string, pic: string, n: number, max: number, low: number, cool: number, on: boolean) => `<div class="gun${on ? '' : ' off'}${n < low ? ' low' : ''}"><span class="ico">${pic}<i style="height:${Math.round(Math.min(1, cool) * 100)}%"></i></span><kbd>${key}</kbd><b>${n}</b><u style="--k:${Math.min(1, n / max).toFixed(2)}"></u></div>`;
    const G = GADGETS[v.gadget]; this.set('guns', v.guns.map((k, i) => { if (!k) return ''; const w = WEAPONS[k], A = AMMO[w.ammo], jam = (g.player.jammed[i] ?? 0) > 0; return cell(i ? 'ПКМ' : 'ЛКМ', art(k), v.ammo[w.ammo], A.max, A.low, w.heat ? (jam ? 1 : g.player.heat[i] ?? 0) : (g.player.cool[i] ?? 0) / w.interval, true); }).join('') + (G.ammo ? cell('Q', GEAR[G.ammo] ?? '', v.ammo[G.ammo], AMMO[G.ammo].max, 1, g.player.mineCool / G.cool, v.ammo[G.ammo] > 0) : '') + (has(s, 'boost') ? `<div class="gun rush${g.player.boost > 0 ? ' go' : ''}"><span class="ico"><svg viewBox="0 0 50 32"><path d="M6 6l10 10L6 26h7l10-10L13 6zM22 6l10 10-10 10h7l10-10L29 6z" fill="#2b2318"/></svg><i style="height:${Math.round(Math.min(1, g.player.boostCool / g.player.boostWait) * 100)}%"></i></span><kbd>Shift</kbd></div>` : ''));
    const goal = g.goal(); const far = (a: { x: number; z: number }) => { const d = dist2(a, g.player.pos); return d < 1000 ? `${Math.round(d / 10) * 10} м` : `${(d / 1000).toFixed(1).replace('.', ',')} км`; }; this.set('goal', goal ? `<b>${far(goal)}</b>${esc(goal.name)}` : '');
    const home = keys(TOWNS).sort((a, b) => dist2(TOWNS[a], g.player.pos) - dist2(TOWNS[b], g.player.pos))[0]!; this.set('town', goal && dist2(goal, TOWNS[home]) < 40 ? '' : `<b>${far(TOWNS[home])}</b>${TOWNS[home].name}`);
    const jobs = s.contracts.map((c) => `<div>${esc(c.title)}${c.lost ? ', груз потерян' : c.type === 'express' ? ` <b class="${c.timeLeft! < 40 ? 'bad' : ''}">${c.timeLeft! > 0 ? `${Math.floor(c.timeLeft! / 60)}:${String(Math.floor(c.timeLeft! % 60)).padStart(2, '0')}` : 'опоздал'}</b>` : c.need && c.progress !== undefined ? ` ${c.progress}/${c.need}` : c.type === 'salvage' ? ` ${Math.min(parts + spare, c.need!)}/${c.need}` : ''}</div>`).join('');
    const q = g.quests.active().filter(([id]) => s.track !== `q:${id}`).slice(0, 2); const html = jobs + q.map(([id]) => `<div class="quest">${esc(g.quests.goalText(id))}</div>`).join(''); this.set('jobs', html);
    // Срочная доставка держит табличку на виду: там идёт время.
    const rush = s.contracts.some((c) => c.type === 'express' && !c.lost); this.tag('tJobs', rush ? 'rush' : html, rush); if (!html) $('tJobs').classList.remove('on');
    const t = g.near; this.set('prompt', g.fixing !== null ? `<i class="fix" style="--k:${(1 - g.fixing / CFG.fix.sec).toFixed(2)}"></i>Чиним машину, не двигайтесь: ${Math.ceil(g.fixing)} с` : g.stuck > 3 ? '<kbd>E</kbd> Застряли: вытащить машину лебёдкой' : t && t.use ? `<kbd>E</kbd> ${esc(t.label)}` : g.atTown ? `<kbd>E</kbd> Въехать в ${esc(TOWNS[g.atTown].name)}` : v.fuel <= 0 ? 'Топливо кончилось' : v.hp < sp.hp * 0.35 && parts ? `<kbd>R</kbd> Остановитесь и почините машину: одна запчасть, ${CFG.fix.sec} секунды` : '');
    this.hints(); this.draw(this.radar ?? $<HTMLCanvasElement>('mini'), 300);
  }
  /** Подсказки появляются по одному разу и только к месту. */
  private hints() {
    const g = this.g, s = g.state; let h = '';
    const L = g.prologue.step_; if (L) { this.set('hint', `${L.goal}<small>Урок ${s.intro + 1} из ${PROLOGUE.steps.length}. Пропустить можно в паузе, <kbd>Esc</kbd></small>`); return; }
    if (s.hint < 1) { h = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> едем, <kbd>Пробел</kbd> ручник. Порт-Мёрси рядом: заезжайте в жёлтый круг и нажмите <kbd>E</kbd>'; if (g.atTown) s.hint = 1; }
    else if (g.hostiles().length && !this.seen.has('fight')) { h = 'Мышь крутит камеру и наводит орудия: <kbd>ЛКМ</kbd> огонь из первого, <kbd>ПКМ</kbd> из второго. Цельтесь в кружок впереди врага, а толстую броню берите пушкой или крупным калибром'; if (s.stats.kills) this.seen.add('fight'); }
    else if (s.contracts.length && s.stats.trips === 0) h = 'Круг на карте показывает цель. Большая дорога длиннее и спокойнее, тропа короче, но мимо лагеря бандитов';
    else if (!Object.keys(s.quests).length && s.stats.trips < 4) h = 'В баре Порт-Мёрси сидит мистер Пайк, у него дело к вашему отцу. Журнал заданий: <kbd>J</kbd>, багажник: <kbd>I</kbd>, деньги: <kbd>Tab</kbd>';
    this.set('hint', h);
  }
}
export class Toasts {
  /** В городе на Switch дороги с приборами не видно, поэтому там сообщения остаются на странице. */
  private get box() { const s = document.getElementById('screen')!; return SWITCH && !(s.className === 'town' && !s.hidden) ? $('toasts') : document.getElementById('toasts')!; }
  add(text: string, tn = 'plain') { const box = this.box, e = box === document.getElementById('toasts') ? document.createElement('div') : make('div'); e.className = `toast ${tn}`; e.textContent = text; box.append(e); while (box.children.length > 4) box.firstChild!.remove(); setTimeout(() => e.classList.add('out'), 5200); setTimeout(() => e.remove(), 5800); }
}
