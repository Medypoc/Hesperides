/** Приборы в дороге. Постоянно видны скорость, топливо, прочность, патроны, карта и цель; остальное всплывает, когда меняется, или по Tab. */
import type { Game, Out } from '../sim/game';
import { AMMO, BOSSES, CFG, FACTIONS, GADGETS, POIS, PROLOGUE, TOWNS, WEAPONS, WILDS, keys, type BossId, type FactionId } from '../sim/data';
import { dueSum } from '../sim/economy';
import { ROLE_NAME } from '../sim/gang';
import { stock, xpFor } from '../sim/state';
import { bandAt } from '../sim/danger';
import { HALF, SIZE } from '../sim/terrain';
import { used } from '../sim/trunk';
import { dist2 } from '../sim/math';
import { SKY_NAME } from '../sim/weather';
import type { View } from '../render/view';
import { groundColor } from '../render/ground';
import * as THREE from 'three';
import { DEFS, angle, dial } from './dials';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tone = (k: number) => (k > 0.7 ? '#cfc3a4' : k > 0.4 ? '#e0a03c' : '#d8452e');
/** Точек на стороне нарисованной карты. */
const PX = 1024, M = (v: number) => ((v + HALF) / SIZE) * PX;
/** Сколько секунд держится всплывшая табличка. */
const HOLD = 6;
/** Имя врага видно вблизи, а прицелом его достают дальше. Метры. */
const NEAR = 60, CALM = 40, REACH = 190;

export class Hud {
  /** Зажат Tab: показать все таблички. */
  all = false; private until: Record<string, number> = {}; private clock = 0; private back = true; private dialKey = '';
  private map: HTMLCanvasElement; private zones: HTMLCanvasElement; private sum = { t: 0, x: 0, z: 0, dmg: 0, el: null as HTMLElement | null }; private labels = $('labels'); private pool: HTMLElement[] = []; private bars = new Map<number, HTMLElement>(); /** Кого и до какой секунды держим под прицелом, и кто сейчас не за холмом. */ private aimed = { id: -1, t: 0 }; private clear = new Map<number, boolean>(); private peek = 0; private seen = new Set<string>(); private segs: HTMLElement[] = []; private slow = 0; private reticle: HTMLElement; private lead: HTMLElement; private barrel: HTMLElement; private talk = new Map<number, { el: HTMLElement; t: number }>();
  constructor(private g: Game, private view: View) {
    $('hud').innerHTML = `${DEFS}
      <div class="top"><div class="tag" id="tMoney"><b id="money"></b><span id="debt"></span></div><div class="tag" id="tDay"><span id="clock"></span></div><div class="tag" id="tLvl"><span id="lvl"></span><i class="bar"><i id="xp"></i></i></div><div class="tag" id="tStock"><span id="stock"></span></div><div class="tag" id="tZone"><span id="zone"></span></div><div class="tag" id="tJobs"><div id="jobs"></div></div></div>
      <div class="side"><div class="compass"><canvas id="mini" width="200" height="200" aria-label="Карта вокруг машины"></canvas></div><div id="goal"></div></div>
      <div id="chat" aria-live="polite"></div>
      <div id="boss" hidden><b></b><i class="bar"><i></i></i><small></small></div><div id="hint"></div><div id="prompt"></div>
      <div class="dash"><div id="dSpeed"></div><div id="dFuel"></div><div id="dHp"></div></div><div id="guns"></div>`;
    $('dHp').innerHTML = dial({ id: 'hpD', label: 'Прочность и броня', marks: ['', '', ''], minor: 5, warn: [0, 0.3], dark: true, body: '<g class="car" transform="translate(51 38) scale(.64)"><path id="aA" d="M20 15 Q45 5 70 15 Q78 20 78 32 V102 Q78 116 66 116 H24 Q12 116 12 102 V32 Q12 20 20 15 Z"/><rect x="24" y="22" width="42" height="86" rx="6" class="hull"/><rect id="pE" x="32" y="27" width="26" height="20" rx="3"/><circle id="pG" cx="45" cy="70" r="10"/><rect id="pL1" x="18" y="32" width="8" height="18" rx="2"/><rect id="pL2" x="18" y="82" width="8" height="18" rx="2"/><rect id="pR1" x="64" y="32" width="8" height="18" rx="2"/><rect id="pR2" x="64" y="82" width="8" height="18" rx="2"/></g><text class="read" id="hpn" x="80" y="138"></text>' });
    this.map = document.createElement('canvas'); this.zones = document.createElement('canvas'); this.paintMap();
    for (let i = 0; i < 26; i++) { const e = document.createElement('div'); e.className = 'pop'; this.labels.append(e); this.pool.push(e); }
    for (let i = 0; i < 14; i++) { const e = document.createElement('div'); e.className = 'seg'; e.innerHTML = '<i></i><span></span>'; e.hidden = true; this.labels.append(e); this.segs.push(e); }
    this.reticle = document.createElement('div'); this.reticle.className = 'ret'; this.lead = document.createElement('div'); this.lead.className = 'lead'; this.barrel = document.createElement('div'); this.barrel.className = 'barrel'; this.labels.append(this.reticle, this.lead, this.barrel);
  }
  private set(id: string, v: string) { const e = $(id); if (e.dataset.v !== v) { e.dataset.v = v; e.innerHTML = v; return true; } return false; }
  /** Табличка появляется, когда меняется её смысл (key), и сама прячется. */
  private tag(id: string, key: string, pin = false) { const e = $(id), old = e.dataset.key; if (old !== key) { e.dataset.key = key; if (old !== undefined) this.until[id] = this.clock + HOLD; } e.classList.toggle('on', pin || this.all || (this.until[id] ?? 0) > this.clock); }
  private needle(id: string, k: number) { $(`${id}N`).style.transform = `rotate(${angle(k).toFixed(1)}deg)`; }

  /** Карта рисуется один раз по высотам и цветам земли, потом только сдвигается. */
  private paintMap() {
    const S = PX, c = this.map, x = c.getContext('2d')!, z = this.zones, y = z.getContext('2d')!, t = this.g.terrain, col = new THREE.Color(); c.width = c.height = z.width = z.height = S;
    const im = x.createImageData(S, S), zi = y.createImageData(S, S), tint = CFG.danger.colors.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const wx = (i / S) * SIZE - HALF, wz = (j / S) * SIZE - HALF, h = t.height(wx, wz), sh = (h - t.height(wx + 5, wz + 5)) * 0.055; groundColor(t, wx, wz, 0, col).convertLinearToSRGB(); if (h < -0.2) col.setRGB(0.27, 0.48, 0.5); const k = (0.88 + sh) * 255, o = (j * S + i) * 4;
      im.data[o] = col.r * k; im.data[o + 1] = col.g * k; im.data[o + 2] = col.b * k; im.data[o + 3] = 255;
      if (h < -0.2) continue; const b = bandAt(wx, wz), q = tint[b]!, rim = bandAt(wx + 9, wz) !== b || bandAt(wx, wz + 9) !== b; zi.data[o] = q[0]!; zi.data[o + 1] = q[1]!; zi.data[o + 2] = q[2]!; zi.data[o + 3] = rim ? 235 : 24 + b * 26;
    }
    x.putImageData(im, 0, 0); y.putImageData(zi, 0, 0); x.fillStyle = 'rgba(40,66,50,.5)'; for (const p of t.props) if (p.kind === 'tree' || p.kind === 'pine') x.fillRect(M(p.x) - 0.8, M(p.z) - 0.8, 1.6, 1.6);
    const line = (pts: { x: number; z: number }[]) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(M(p.x), M(p.z)) : x.moveTo(M(p.x), M(p.z)))); x.stroke(); };
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#457a80'; x.lineWidth = 5; line(t.river);
    for (const r of [...t.roads].reverse()) { const main = r.id === 'main'; x.strokeStyle = main ? '#f0e4c4' : r.id === 'spur' || r.id === 'dirt' ? '#7a5a3c' : '#5a2a1c'; x.lineWidth = main ? 3.6 : r.id === 'dirt' ? 1.1 : r.id === 'spur' ? 1.8 : 2.4; x.setLineDash(main ? [] : r.id === 'dirt' ? [2, 4] : [5, 4]); line(r.pts); }
    x.setLineDash([]);
  }
  /** Рисует карту: малую вокруг машины или большую целиком. */
  draw(cv: HTMLCanvasElement, span: number) {
    const x = cv.getContext('2d')!, W = cv.width, g = this.g, p = g.player.pos, full = span >= SIZE, cx = full ? 0 : p.x, cz = full ? 0 : p.z, k = W / span, X = (v: number) => (v - cx) * k + W / 2, Z = (v: number) => (v - cz) * k + W / 2;
    x.fillStyle = '#2f5b5f'; x.fillRect(0, 0, W, W); x.imageSmoothingEnabled = true; for (const m of full ? [this.map, this.zones] : [this.map]) x.drawImage(m, X(-HALF), Z(-HALF), SIZE * k, SIZE * k);
    const edge = (a: { x: number; z: number }) => { let u = X(a.x), v = Z(a.z); const m = full ? 8 : 12, out = u < m || v < m || u > W - m || v > W - m; if (out) { const dx = u - W / 2, dy = v - W / 2, s = (W / 2 - m) / Math.max(Math.abs(dx), Math.abs(dy)); u = W / 2 + dx * s; v = W / 2 + dy * s; } return [u, v, out] as const; };
    const dot = (a: { x: number; z: number }, c: string, r: number) => { const [u, v] = edge(a); x.beginPath(); x.arc(u, v, r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    x.font = `700 ${full ? 30 : 13}px "PT Sans Narrow",sans-serif`; x.textAlign = 'center';
    const rows: [number, number, number][] = [];
    // Подпись уходит под точку, если над ней уже занято.
    const text = (a: { x: number; z: number }, s: string) => { const w = x.measureText(s).width / 2 + 8, u = Math.min(W - w, Math.max(w, X(a.x))), v = [Z(a.z) - 16, Z(a.z) + 34, Z(a.z) - 44].find((y) => !rows.some(([p, q, r]) => Math.abs(p - u) < r + w && Math.abs(q - y) < 26)) ?? Z(a.z) - 16; rows.push([u, v, w]); x.lineWidth = 5; x.strokeStyle = 'rgba(20,32,32,.85)'; x.fillStyle = '#f4ecd8'; x.strokeText(s, u, v); x.fillText(s, u, v); };
    for (const id of keys(TOWNS)) { dot(TOWNS[id], '#f3cf4a', full ? 9 : 6); if (full) text(TOWNS[id], TOWNS[id].name); }
    for (const id of keys(POIS)) {
      const P = POIS[id], seen = g.state.pois.includes(id); if (!full && Math.hypot(X(P.x) - W / 2, Z(P.z) - W / 2) > W / 2 - 8) continue;
      dot(P, seen ? '#f4ecd8' : '#6d6250', full ? 6 : 5); if (full) { x.font = '700 24px "PT Sans Narrow",sans-serif'; text(P, `${P.name}${seen && g.quests.mark(id) === '!' ? ' !' : ''}`); }
    }
    const skull = (a: { x: number; z: number }, c: string, big: boolean) => { const [u, v, out] = edge(a); if (out && !full) return; const r = big ? 12 : 8; x.beginPath(); x.moveTo(u, v - r); x.lineTo(u + r, v + r * 0.8); x.lineTo(u - r, v + r * 0.8); x.closePath(); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    // Добычу наносим на карту, когда её уже видели вблизи. Тайники на карту никто не наносит.
    for (const t of g.things) if (t.kind === 'vein' && (g.state.dug[WILDS.digs.findIndex((d) => dist2(d, t) < 140)] !== undefined || dist2(t, p) < 260)) { const [u, v, out] = edge(t); if (out && !full) continue; x.fillStyle = t.look === 'oil' ? '#2a2624' : '#d07c4a'; x.strokeStyle = '#f4ecd8'; x.lineWidth = 2; x.beginPath(); x.rect(u - 5, v - 5, 10, 10); x.fill(); x.stroke(); }
    for (const b of g.forts.list()) skull(b, g.forts.taken(b.fort!) ? '#8fae5a' : '#c8402c', full);
    for (const id of keys(BOSSES)) if (g.giants.known(id) && !g.giants.done(id)) { const w = g.giants.where(id); skull(w, '#7a3f8c', true); if (full) text(w, BOSSES[id].name); }
    for (const t of g.quests.targets()) { const [u, v] = edge(t), r = full ? 11 : 7; x.save(); x.translate(u, v); x.rotate(Math.PI / 4); x.fillStyle = t.story ? '#f3cf4a' : '#8fe0d8'; x.strokeStyle = '#1c2422'; x.lineWidth = 2.5; x.fillRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.strokeRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.restore(); }
    for (const t of g.things) if (t.event) dot(t, '#ffffff', 5); else if (t.kind === 'pile') dot(t, '#c9a15c', 6);
    for (const n of g.npcs) if (n.v.faction === 'bandits' || n.brain.provoked) dot(n.v.pos, '#e5533a', 5); else dot(n.v.pos, n.v.faction === 'civil' ? '#d8d2c0' : FACTIONS[n.v.faction as FactionId].color, 4);
    const goal = g.goal(); if (goal) { const [u, v] = edge(goal); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(u, v, full ? 15 : 10, 0, 7); x.stroke(); }
    x.save(); x.translate(X(p.x), Z(p.z)); x.rotate(-g.player.yaw + Math.PI); x.beginPath(); x.moveTo(0, -9); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#1c2422'; x.lineWidth = 2; x.stroke(); x.restore();
  }

  /** Нарисованная карта: кусок земли, крестик и ни одной подписи. */
  sketch(cv: HTMLCanvasElement, i: number) {
    const x = cv.getContext('2d')!, W = cv.width, p = this.g.wilds.spots[i]!, span = 420, ox = ((i * 73) % 160) - 80, oz = ((i * 131) % 160) - 80, k = PX / SIZE; x.filter = 'sepia(1) contrast(1.15)'; x.drawImage(this.map, M(p.x + ox) - (span * k) / 2, M(p.z + oz) - (span * k) / 2, span * k, span * k, 0, 0, W, W); x.filter = 'none';
    const u = W / 2 - (ox / span) * W, v = W / 2 - (oz / span) * W; x.strokeStyle = '#a8281c'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(u - 9, v - 8); x.lineTo(u + 9, v + 9); x.moveTo(u + 8, v - 9); x.lineTo(u - 9, v + 8); x.stroke();
  }
  /** Реплика встречного: облачко над машиной и строка в ленте слева. */
  say(e: Extract<Out, { type: 'say' }>) {
    const color = e.faction === 'civil' || e.faction === 'player' ? '#e6dfcc' : FACTIONS[e.faction as FactionId].color, who = e.faction === 'player' ? '' : e.faction === 'civil' ? 'Мирный' : FACTIONS[e.faction as FactionId].short;
    let b = this.talk.get(e.id); if (e.faction !== 'player') { if (!b) { b = { el: document.createElement('div'), t: 0 }; b.el.className = 'bubble'; this.labels.append(b.el); this.talk.set(e.id, b); } b.el.textContent = e.text; b.el.style.borderColor = color; b.t = 3 + e.text.length * 0.045; }
    const line = document.createElement('p'), n = document.createElement('b'), box = $('chat'); n.textContent = `${e.name}${who && `, ${who}`}: `; n.style.color = color; line.append(n, e.text); box.append(line); while (box.children.length > 5) box.firstChild!.remove(); setTimeout(() => line.classList.add('old'), 14000);
  }

  pop(e: Extract<Out, { type: 'hit' }>) {
    if (!e.mine && !e.own) return; const p = this.view.project(e.pos); if (!p.on) return;
    const now = performance.now(), u = this.sum; if (u.el && !e.part && !e.own && now - u.t < 90 && Math.hypot(e.pos.x - u.x, e.pos.z - u.z) < 5) { u.dmg += e.dmg; u.t = now; u.el.textContent = String(Math.round(u.dmg)); return; } // Картечь складывается в одно число.
    const el = this.pool.shift()!; this.pool.push(el); this.sum = { t: now, x: e.pos.x, z: e.pos.z, dmg: e.dmg, el: e.own || e.part ? null : el }; const word = e.part ? `${e.part}!` : String(Math.max(1, Math.round(e.dmg)));
    el.textContent = word; el.className = `pop ${e.own ? 'own' : e.weak ? 'weak' : e.part ? 'crit' : ''}`; el.style.left = `${p.x + (Math.random() - 0.5) * 30}px`; el.style.top = `${p.y - 14}px`; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }

  frame(dt: number, mx: number, my: number) {
    const g = this.g, drive = g.mode === 'drive'; this.labels.hidden = !drive; if (!drive) { if (g.mode === 'town') this.back = true; return; } this.clock += dt;
    if (this.back) { this.back = false; for (const id of ['tMoney', 'tDay', 'tLvl', 'tStock', 'tZone', 'tJobs']) this.until[id] = this.clock + HOLD; }
    // Полоски соперников следуют за машинами каждый кадр.
    const ids = new Set<number>(); let aimed: (typeof g.npcs)[0] | null = null, best = 1e9; const foe = (n: (typeof g.npcs)[0]) => !n.v.ally && !n.v.segs && (n.v.faction === 'bandits' || !!n.brain.provoked);
    // Раз в пятую долю секунды проверяем, кого не заслоняют холмы и стены.
    if ((this.peek -= dt) <= 0) { this.peek = 0.2; this.clear.clear(); for (const n of g.npcs) if (dist2(n.v.pos, g.player.pos) < REACH) this.clear.set(n.v.id, g.sees(n.v.pos)); }
    let over: (typeof g.npcs)[0] | null = null, close = 1e9;
    for (const n of g.npcs) { const d = dist2(n.v.pos, g.player.pos); if (!foe(n) || !this.clear.get(n.v.id)) continue; const c = this.view.project(n.v.pos), k = this.view.project({ x: n.v.pos.x, y: n.v.pos.y + n.v.half[2], z: n.v.pos.z }); if (!c.on) continue; const e = Math.hypot(c.x - mx, c.y - my), r = Math.max(26, Math.abs(k.y - c.y) * 1.25); if (e < r && d < close) { close = d; over = n; } }
    if (over) this.aimed = { id: over.v.id, t: this.clock + 0.7 }; const lit = this.aimed.t > this.clock ? this.aimed.id : -1; this.view.mark = g.npcs.find((n) => n.v.id === lit)?.v ?? null;
    for (const n of g.npcs) {
      const v = n.v, p = this.view.project({ x: v.pos.x, y: v.pos.y + v.half[1] + 2, z: v.pos.z }); ids.add(v.id); let el = this.bars.get(v.id);
      if (!el) { el = document.createElement('div'); el.className = `foe ${v.ally ? 'ally' : v.faction}`; el.innerHTML = `<span>${esc(n.brain.name ?? v.spec.name)}${n.brain.role && ROLE_NAME[n.brain.role] && v.faction === 'bandits' ? `, ${ROLE_NAME[n.brain.role]}` : ''}</span><i class="bar"><i></i></i><small></small>`; this.labels.append(el); this.bars.set(v.id, el); }
      const calm = v.ally || (v.faction !== 'bandits' && !n.brain.provoked); const away = dist2(v.pos, g.player.pos), hot = v.id === lit, show = p.on && !v.segs && (hot || (v.state.kind !== 'gate' && !!this.clear.get(v.id) && away < (calm ? CALM : NEAR))); el.hidden = !show; const b = this.talk.get(v.id); if (b) { b.t -= dt; b.el.hidden = !p.on || away > 110; b.el.style.transform = `translate(${p.x}px,${p.y - 34}px) translate(-50%,-100%)`; } if (!show) continue; el.classList.toggle('calm', !hot && !v.ally); el.classList.toggle('hot', hot); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; (el.querySelector('.bar i') as HTMLElement).style.width = `${Math.max(0, (v.state.hp / v.spec.hp) * 100)}%`;
      const st = v.state.parts, note = v.surrendered ? 'сдаётся' : v.fire > 0 ? 'горит' : n.brain.mood === 'flee' ? 'уходит' : st.gun <= 0.12 ? 'орудие разбито' : Math.min(st.wheelL, st.wheelR) < 0.4 ? 'пробито колесо' : st.engine < 0.4 ? 'двигатель повреждён' : ''; const s = el.querySelector('small')!; if (s.textContent !== note) s.textContent = note;
      const d = Math.hypot(p.x - mx, p.y - my); if (foe(n) && show && d < 330 && d < best) { best = d; aimed = n; }
    }
    for (const [id, el] of this.bars) if (!ids.has(id)) { el.remove(); this.bars.delete(id); }
    for (const [id, b] of this.talk) if (b.t <= 0 || !ids.has(id)) { b.el.remove(); this.talk.delete(id); }
    const pl = g.player, off = Math.abs(((Math.atan2(pl.toLocal(g.aim).x, pl.toLocal(g.aim).z) - pl.turret + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    this.reticle.style.transform = `translate(${mx}px,${my}px)`; const live = pl.state.guns.map((k, i) => (k && g.guns[i] ? i : -1)).filter((i) => i >= 0), hot = live.length > 0 && live.every((i) => (pl.jammed[i] ?? 0) > 0), heat = Math.max(0, ...live.map((i) => pl.heat[i] ?? 0));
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
    const g = this.g, s = g.state, v = g.player.state, sp = g.player.spec, room = sp.grid[0] * sp.grid[1], full = used(s.trunk), parts = stock(s, 'part');
    // Шкалы зависят от машины: перерисовываем циферблаты только при её смене.
    const top = Math.ceil((sp.vmax * 1.15) / 20) * 20, dk = `${top}:${sp.tank}`;
    if (this.dialKey !== dk) { this.dialKey = dk; $('dSpeed').innerHTML = dial({ id: 'spdD', label: 'Скорость', marks: Array.from({ length: top / 20 + 1 }, (_, i) => String(i * 20)), minor: 4, warn: [sp.vmax / top, 1], body: '<text class="unit" x="80" y="116">км/ч</text><text class="read" id="spd" x="80" y="138"></text>' }); $('dFuel').innerHTML = dial({ id: 'fuelD', label: 'Топливо', marks: ['0', '½', String(Math.round(sp.tank))], minor: 4, warn: [0, 0.2], body: '<text class="unit" x="80" y="116">литры</text><text class="read" id="fueln" x="80" y="138"></text>' }); }
    const due = dueSum(s), m = Math.floor(s.time * 1440);
    this.set('money', `${s.money} $`); this.set('debt', s.debt > 0 ? `Долг ${s.debt} $${due ? `, при въезде спишут ${due} $` : ''}${s.overdue ? ', просрочен' : ''}` : 'Долг выплачен'); $('debt').className = s.overdue ? 'bad' : ''; this.tag('tMoney', `${s.money}:${s.debt}:${due}`);
    this.set('clock', `День ${s.day}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor((m % 60) / 10) * 10).padStart(2, '0')}, ${SKY_NAME[s.sky]}${g.weather.dark ? `<br>${s.lights ? 'Фары горят, вас видно издалека' : 'Без огней, вас почти не видно'} <kbd>L</kbd>` : ''}`); this.tag('tDay', `${s.day}:${s.sky}:${s.lights}:${g.weather.dark}`);
    this.set('lvl', `Уровень ${s.level}${s.points ? ` <b class="gold">есть навык</b> <kbd>K</kbd>` : ''}`); $('xp').style.width = `${(s.xp / xpFor(s.level)) * 100}%`; this.tag('tLvl', `${s.level}:${s.points}:${s.xp}`);
    this.needle('spdD', Math.abs(g.player.speed * 3.6) / top); this.needle('fuelD', v.fuel / sp.tank); this.needle('hpD', v.hp / sp.hp);
    this.set('spd', String(Math.round(Math.abs(g.player.speed) * 3.6))); this.set('fueln', `${v.fuel.toFixed(0)}${s.leak ? ' ▼' : ''}`); this.set('hpn', `${Math.max(0, Math.ceil(v.hp))}`);
    $('fuelD').classList.toggle('alarm', v.fuel < sp.tank * 0.15 || !!s.leak); $('hpD').classList.toggle('alarm', v.hp < sp.hp * 0.3);
    const plate = $('aA'); plate.style.strokeWidth = String(2 + sp.armor * 1.1); plate.style.stroke = g.lastDamage ? '#ff5a3c' : '#b98d3e';
    for (const [id, k] of [['pE', v.parts.engine], ['pG', v.parts.gun], ['pL1', v.parts.wheelL], ['pL2', v.parts.wheelL], ['pR1', v.parts.wheelR], ['pR2', v.parts.wheelR]] as const) $(id).style.fill = tone(k);
    this.set('stock', `<span>Багажник <b>${full}/${room}</b></span><span>Металлолом <b>${s.scrap}</b></span><span>Запчасти <b>${parts}</b></span>${s.apples ? `<span class="gold">Золотое яблоко <b>${s.apples}</b></span>` : ''}`); this.tag('tStock', `${full}:${room}:${s.scrap}:${parts}:${s.apples}`);
    const band = bandAt(g.player.pos.x, g.player.pos.z), D = CFG.danger; this.set('zone', `<b style="color:${band ? D.colors[band] : '#a9c46a'}">${D.names[band]}</b>${band ? `<br>Враги прочнее на ${Math.round((D.hp[band]! - 1) * 100)} %, добыча в ${String(D.loot[band]).replace('.', ',')} раза богаче` : ''}`); this.tag('tZone', String(band));
    this.set('guns', v.guns.map((k, i) => { if (!k) return ''; const w = WEAPONS[k], jam = (g.player.jammed[i] ?? 0) > 0, n = v.ammo[w.ammo], cool = w.heat ? (jam ? 1 : Math.min(1, g.player.heat[i] ?? 0)) : (g.player.cool[i] ?? 0) / w.interval; return `<div class="gun${g.guns[i] ? '' : ' off'}${n < AMMO[w.ammo].low ? ' low' : ''}"><kbd>${i + 1}</kbd><span>${w.name}</span><b>${n}</b><i class="bar"><i style="width:${Math.round(Math.min(1, cool) * 100)}%"></i></i></div>`; }).join('') + (GADGETS[v.gadget].ammo ? `<div class="gun${v.ammo[GADGETS[v.gadget].ammo!] ? '' : ' off'}"><kbd>ПКМ</kbd><span>${GADGETS[v.gadget].name}</span><b>${v.ammo[GADGETS[v.gadget].ammo!]}</b><i class="bar"><i style="width:${Math.round(Math.min(1, g.player.mineCool / GADGETS[v.gadget].cool) * 100)}%"></i></i></div>` : ''));
    const goal = g.goal(); this.set('goal', goal ? `<b>${esc(goal.name)}</b> ${Math.round(dist2(goal, g.player.pos) / 10) * 10}&nbsp;м` : '');
    const jobs = s.contracts.map((c) => `<div>${esc(c.title)}${c.lost ? ', груз потерян' : c.type === 'express' ? ` <b class="${c.timeLeft! < 40 ? 'bad' : ''}">${c.timeLeft! > 0 ? `${Math.floor(c.timeLeft! / 60)}:${String(Math.floor(c.timeLeft! % 60)).padStart(2, '0')}` : 'опоздал'}</b>` : c.need && c.progress !== undefined ? ` ${c.progress}/${c.need}` : c.type === 'salvage' ? ` ${Math.min(s.scrap, c.need!)}/${c.need}` : ''}</div>`).join('');
    const q = g.quests.active().filter(([id]) => s.track !== `q:${id}`).slice(0, 2); const html = jobs + q.map(([id]) => `<div class="quest">${esc(g.quests.goalText(id))}</div>`).join(''); this.set('jobs', html);
    // Срочная доставка держит табличку на виду: там идёт время.
    const rush = s.contracts.some((c) => c.type === 'express' && !c.lost); this.tag('tJobs', rush ? 'rush' : html, rush); if (!html) $('tJobs').classList.remove('on');
    const t = g.near; this.set('prompt', g.stuck > 3 ? '<kbd>E</kbd> Застряли: вытащить машину лебёдкой' : t && t.use ? `<kbd>E</kbd> ${esc(t.label)}` : g.atTown ? `<kbd>E</kbd> Въехать в ${esc(TOWNS[g.atTown].name)}` : v.fuel <= 0 ? 'Топливо кончилось' : v.hp < sp.hp * 0.35 && s.scrap ? '<kbd>R</kbd> Остановитесь и почините машину металлоломом' : '');
    this.hints(); this.draw($<HTMLCanvasElement>('mini'), 300);
  }
  /** Подсказки появляются по одному разу и только к месту. */
  private hints() {
    const g = this.g, s = g.state; let h = '';
    const L = g.prologue.step_; if (L) { this.set('hint', `${L.goal}<small>Урок ${s.intro + 1} из ${PROLOGUE.steps.length}. Пропустить можно в паузе, <kbd>Esc</kbd></small>`); return; }
    if (s.hint < 1) { h = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> едем, <kbd>Пробел</kbd> ручник. Порт-Мёрси рядом: заезжайте в жёлтый круг и нажмите <kbd>E</kbd>'; if (g.atTown) s.hint = 1; }
    else if (g.hostiles().length && !this.seen.has('fight')) { h = 'Мышь крутит камеру и наводит орудие, <kbd>ЛКМ</kbd> огонь. Цельтесь в кружок впереди врага, а толстую броню берите пушкой или крупным калибром'; if (s.stats.kills) this.seen.add('fight'); }
    else if (s.contracts.length && s.stats.trips === 0) h = 'Белый круг на карте показывает цель. Большая дорога длиннее и спокойнее, тропа короче, но мимо лагеря бандитов';
    else if (!Object.keys(s.quests).length && s.stats.trips < 4) h = 'В баре Порт-Мёрси сидит мистер Пайк, у него дело к вашему отцу. Журнал заданий: <kbd>J</kbd>, багажник: <kbd>I</kbd>, деньги: <kbd>Tab</kbd>';
    this.set('hint', h);
  }
}
export class Toasts {
  private box = $('toasts');
  add(text: string, tn = 'plain') { const e = document.createElement('div'); e.className = `toast ${tn}`; e.textContent = text; this.box.append(e); while (this.box.children.length > 4) this.box.firstChild!.remove(); setTimeout(() => e.classList.add('out'), 5200); setTimeout(() => e.remove(), 5800); }
}
