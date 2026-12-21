/** Приборы в дороге. Постоянно видны скорость, топливо, прочность, патроны, карта и цель; остальное всплывает, когда меняется, или по Tab. */
import type { Game, Out } from '../sim/game';
import { FACTIONS, POIS, TOWNS, WEAPONS, keys, type FactionId } from '../sim/data';
import { dueSum, isShown } from '../sim/economy';
import { cargoUsed, xpFor } from '../sim/state';
import { dist2 } from '../sim/math';
import type { View } from '../render/view';
import { groundColor } from '../render/ground';
import * as THREE from 'three';
import { DEFS, angle, dial } from './dials';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tone = (k: number) => (k > 0.7 ? '#cfc3a4' : k > 0.4 ? '#e0a03c' : '#d8452e');
/** Сколько секунд держится всплывшая табличка. */
const HOLD = 6;

export class Hud {
  /** Зажат Tab: показать все таблички. */
  all = false; private until: Record<string, number> = {}; private clock = 0; private back = true; private dialKey = '';
  private map: HTMLCanvasElement; private labels = $('labels'); private pool: HTMLElement[] = []; private bars = new Map<number, HTMLElement>(); private seen = new Set<string>(); private slow = 0; private reticle: HTMLElement; private lead: HTMLElement; private barrel: HTMLElement; private talk = new Map<number, { el: HTMLElement; t: number }>();
  constructor(private g: Game, private view: View) {
    $('hud').innerHTML = `${DEFS}
      <div class="top"><div class="tag" id="tMoney"><b id="money"></b><span id="debt"></span></div><div class="tag" id="tDay"><span id="clock"></span></div><div class="tag" id="tLvl"><span id="lvl"></span><i class="bar"><i id="xp"></i></i></div><div class="tag" id="tStock"><span id="stock"></span></div><div class="tag" id="tJobs"><div id="jobs"></div></div></div>
      <div class="side"><div class="compass"><canvas id="mini" width="200" height="200" aria-label="Карта вокруг машины"></canvas></div><div id="goal"></div></div>
      <div id="chat" aria-live="polite"></div>
      <div id="hint"></div><div id="prompt"></div>
      <div class="dash"><div id="dSpeed"></div><div id="dFuel"></div><div id="dHp"></div></div><div id="guns"></div>`;
    $('dHp').innerHTML = dial({ id: 'hpD', label: 'Прочность и броня', marks: ['', '', ''], minor: 5, warn: [0, 0.3], dark: true, body: '<g class="car" transform="translate(51 38) scale(.64)"><path id="aF" d="M20 14 Q45 4 70 14"/><path id="aL" d="M13 30 V100"/><path id="aR" d="M77 30 V100"/><path id="aB" d="M20 117 H70"/><rect x="24" y="22" width="42" height="86" rx="6" class="hull"/><rect id="pE" x="32" y="27" width="26" height="20" rx="3"/><circle id="pG" cx="45" cy="70" r="10"/><rect id="pL1" x="18" y="32" width="8" height="18" rx="2"/><rect id="pL2" x="18" y="82" width="8" height="18" rx="2"/><rect id="pR1" x="64" y="32" width="8" height="18" rx="2"/><rect id="pR2" x="64" y="82" width="8" height="18" rx="2"/></g><text class="read" id="hpn" x="80" y="138"></text>' });
    this.map = document.createElement('canvas'); this.paintMap();
    for (let i = 0; i < 26; i++) { const e = document.createElement('div'); e.className = 'pop'; this.labels.append(e); this.pool.push(e); }
    this.reticle = document.createElement('div'); this.reticle.className = 'ret'; this.lead = document.createElement('div'); this.lead.className = 'lead'; this.barrel = document.createElement('div'); this.barrel.className = 'barrel'; this.labels.append(this.reticle, this.lead, this.barrel);
  }
  private set(id: string, v: string) { const e = $(id); if (e.dataset.v !== v) { e.dataset.v = v; e.innerHTML = v; return true; } return false; }
  /** Табличка появляется, когда меняется её смысл (key), и сама прячется. */
  private tag(id: string, key: string, pin = false) { const e = $(id), old = e.dataset.key; if (old !== key) { e.dataset.key = key; if (old !== undefined) this.until[id] = this.clock + HOLD; } e.classList.toggle('on', pin || this.all || (this.until[id] ?? 0) > this.clock); }
  private needle(id: string, k: number) { $(`${id}N`).style.transform = `rotate(${angle(k).toFixed(1)}deg)`; }

  /** Карта рисуется один раз по высотам и цветам земли, потом только сдвигается. */
  private paintMap() {
    const S = 512, c = this.map, x = c.getContext('2d')!; c.width = c.height = S; const im = x.createImageData(S, S), t = this.g.terrain, col = new THREE.Color();
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const wx = (i / S) * 1536 - 768, wz = (j / S) * 1536 - 768, h = t.height(wx, wz), sh = (h - t.height(wx + 5, wz + 5)) * 0.07; groundColor(t, wx, wz, 0, col).convertLinearToSRGB(); if (h < -0.2) col.setRGB(0.27, 0.48, 0.5); const k = (0.88 + sh) * 255, o = (j * S + i) * 4;
      im.data[o] = col.r * k; im.data[o + 1] = col.g * k; im.data[o + 2] = col.b * k; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); x.fillStyle = 'rgba(40,66,50,.6)'; for (const p of t.props) if (p.kind === 'tree' || p.kind === 'pine') x.fillRect((p.x + 768) / 3 - 0.8, (p.z + 768) / 3 - 0.8, 1.7, 1.7);
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#457a80'; x.lineWidth = 5; x.beginPath(); t.river.forEach((p, i) => (i ? x.lineTo((p.x + 768) / 3, (p.z + 768) / 3) : x.moveTo((p.x + 768) / 3, (p.z + 768) / 3))); x.stroke(); for (const r of [...t.roads].reverse()) { x.strokeStyle = r.id === 'main' ? '#f0e4c4' : '#5a2a1c'; x.lineWidth = r.id === 'main' ? 3.4 : 2.4; if (r.id !== 'main') x.setLineDash([5, 4]); else x.setLineDash([]); x.beginPath(); r.pts.forEach((p, i) => (i ? x.lineTo((p.x + 768) / 3, (p.z + 768) / 3) : x.moveTo((p.x + 768) / 3, (p.z + 768) / 3))); x.stroke(); }
  }
  /** Рисует карту: малую вокруг машины или большую целиком. */
  draw(cv: HTMLCanvasElement, span: number) {
    const x = cv.getContext('2d')!, W = cv.width, g = this.g, p = g.player.pos, full = span >= 1536, cx = full ? 0 : p.x, cz = full ? 0 : p.z, k = W / span, X = (v: number) => (v - cx) * k + W / 2, Z = (v: number) => (v - cz) * k + W / 2;
    x.fillStyle = '#2f5b5f'; x.fillRect(0, 0, W, W); x.imageSmoothingEnabled = true; x.drawImage(this.map, X(-768), Z(-768), 1536 * k, 1536 * k);
    const edge = (a: { x: number; z: number }) => { let u = X(a.x), v = Z(a.z); const m = full ? 8 : 12, out = u < m || v < m || u > W - m || v > W - m; if (out) { const dx = u - W / 2, dy = v - W / 2, s = (W / 2 - m) / Math.max(Math.abs(dx), Math.abs(dy)); u = W / 2 + dx * s; v = W / 2 + dy * s; } return [u, v, out] as const; };
    const dot = (a: { x: number; z: number }, c: string, r: number) => { const [u, v] = edge(a); x.beginPath(); x.arc(u, v, r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 2; x.strokeStyle = '#1c2422'; x.stroke(); };
    x.font = `700 ${full ? 30 : 13}px "PT Sans Narrow",sans-serif`; x.textAlign = 'center';
    const text = (a: { x: number; z: number }, s: string) => { x.lineWidth = 4; x.strokeStyle = 'rgba(20,32,32,.85)'; x.fillStyle = '#f4ecd8'; const u = Math.min(W - 110, Math.max(110, X(a.x))); x.strokeText(s, u, Z(a.z) - 18); x.fillText(s, u, Z(a.z) - 18); };
    for (const id of keys(TOWNS)) { dot(TOWNS[id], '#f3cf4a', full ? 9 : 6); if (full) text(TOWNS[id], TOWNS[id].name); }
    for (const id of keys(POIS)) {
      const P = POIS[id], done = g.state.pois.includes(id), inside = full || Math.hypot(X(P.x) - W / 2, Z(P.z) - W / 2) < W / 2 - 8;
      if (done && full) { dot(P, '#e6dfcc', 5); x.font = '700 21px "PT Sans Narrow",sans-serif'; text(P, P.name); }
      else if (!done && inside && isShown(g.state, id)) { x.font = `700 ${full ? 34 : 17}px "PT Sans Narrow",sans-serif`; x.fillStyle = '#f4ecd8'; x.strokeStyle = '#1c2422'; x.lineWidth = 5; x.strokeText('?', X(P.x), Z(P.z) + 6); x.fillText('?', X(P.x), Z(P.z) + 6); }
    }
    for (const t of g.quests.targets()) { const [u, v] = edge(t), r = full ? 11 : 7; x.save(); x.translate(u, v); x.rotate(Math.PI / 4); x.fillStyle = t.story ? '#f3cf4a' : '#8fe0d8'; x.strokeStyle = '#1c2422'; x.lineWidth = 2.5; x.fillRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.strokeRect(-r / 1.4, -r / 1.4, r * 1.43, r * 1.43); x.restore(); }
    for (const t of g.things) if (t.event) dot(t, '#ffffff', 5); else if (t.kind === 'pile') dot(t, '#c9a15c', 6);
    for (const n of g.npcs) if (n.v.faction === 'bandits' || n.brain.provoked) dot(n.v.pos, '#e5533a', 5); else dot(n.v.pos, n.v.faction === 'civil' ? '#d8d2c0' : FACTIONS[n.v.faction as FactionId].color, 4);
    const goal = g.goal(); if (goal) { const [u, v] = edge(goal); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(u, v, full ? 15 : 10, 0, 7); x.stroke(); }
    x.save(); x.translate(X(p.x), Z(p.z)); x.rotate(-g.player.yaw + Math.PI); x.beginPath(); x.moveTo(0, -9); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#1c2422'; x.lineWidth = 2; x.stroke(); x.restore();
  }

  /** Реплика встречного: облачко над машиной и строка в ленте слева. */
  say(e: Extract<Out, { type: 'say' }>) {
    const color = e.faction === 'civil' || e.faction === 'player' ? '#e6dfcc' : FACTIONS[e.faction as FactionId].color, who = e.faction === 'civil' || e.faction === 'player' ? 'Мирный' : FACTIONS[e.faction as FactionId].short;
    let b = this.talk.get(e.id); if (!b) { b = { el: document.createElement('div'), t: 0 }; b.el.className = 'bubble'; this.labels.append(b.el); this.talk.set(e.id, b); } b.el.textContent = e.text; b.el.style.borderColor = color; b.t = 3 + e.text.length * 0.045;
    const line = document.createElement('p'), n = document.createElement('b'), box = $('chat'); n.textContent = `${e.name}, ${who}: `; n.style.color = color; line.append(n, e.text); box.append(line); while (box.children.length > 5) box.firstChild!.remove(); setTimeout(() => line.classList.add('old'), 14000);
  }

  pop(e: Extract<Out, { type: 'hit' }>) {
    if (!e.mine && !e.own) return; const p = this.view.project(e.pos); if (!p.on) return;
    const el = this.pool.shift()!; this.pool.push(el); const word = e.part ? `${e.part}!` : e.mine && e.side === 'rear' && !e.weak ? `${Math.max(1, Math.round(e.dmg))} в корму` : e.weak ? 'броня' : String(Math.max(1, Math.round(e.dmg)));
    el.textContent = word; el.className = `pop ${e.own ? 'own' : e.weak ? 'weak' : e.side === 'rear' || e.part ? 'crit' : ''}`; el.style.left = `${p.x + (Math.random() - 0.5) * 30}px`; el.style.top = `${p.y - 14}px`; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  }

  frame(dt: number, mx: number, my: number) {
    const g = this.g, drive = g.mode === 'drive'; this.labels.hidden = !drive; if (!drive) { if (g.mode === 'town') this.back = true; return; } this.clock += dt;
    if (this.back) { this.back = false; for (const id of ['tMoney', 'tDay', 'tLvl', 'tStock', 'tJobs']) this.until[id] = this.clock + HOLD; }
    // Полоски соперников следуют за машинами каждый кадр.
    const ids = new Set<number>(); let aimed: (typeof g.npcs)[0] | null = null, best = 1e9;
    for (const n of g.npcs) {
      const v = n.v, p = this.view.project({ x: v.pos.x, y: v.pos.y + v.half[1] + 2, z: v.pos.z }); ids.add(v.id); let el = this.bars.get(v.id);
      if (!el) { el = document.createElement('div'); el.className = `foe ${v.faction}`; el.innerHTML = `<span>${esc(n.brain.name ?? v.spec.name)}</span><i class="bar"><i></i></i><small></small>`; this.labels.append(el); this.bars.set(v.id, el); }
      const calm = v.faction !== 'bandits' && !n.brain.provoked; const show = p.on && (!calm || dist2(v.pos, g.player.pos) < 75); el.hidden = !show; const b = this.talk.get(v.id); if (b) { b.t -= dt; b.el.hidden = !p.on; b.el.style.transform = `translate(${p.x}px,${p.y - 34}px) translate(-50%,-100%)`; } if (!show) continue; el.classList.toggle('calm', calm && v.state.hp >= v.spec.hp); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`; (el.querySelector('.bar i') as HTMLElement).style.width = `${Math.max(0, (v.state.hp / v.spec.hp) * 100)}%`;
      const st = v.state.parts, note = v.surrendered ? 'сдаётся' : n.brain.mood === 'flee' ? 'уходит' : st.gun <= 0.12 ? 'орудие разбито' : Math.min(st.wheelL, st.wheelR) < 0.4 ? 'пробито колесо' : st.engine < 0.4 ? 'двигатель повреждён' : v.state.kind === 'bull' ? 'лоб не пробить, бейте в корму' : ''; const s = el.querySelector('small')!; if (s.textContent !== note) s.textContent = note;
      const hostile = v.faction === 'bandits' || n.brain.provoked, d = Math.hypot(p.x - mx, p.y - my); if (hostile && d < 330 && d < best) { best = d; aimed = n; }
    }
    for (const [id, el] of this.bars) if (!ids.has(id)) { el.remove(); this.bars.delete(id); }
    for (const [id, b] of this.talk) if (b.t <= 0 || !ids.has(id)) { b.el.remove(); this.talk.delete(id); }
    const pl = g.player, off = Math.abs(((Math.atan2(pl.toLocal(g.aim).x, pl.toLocal(g.aim).z) - pl.turret + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    this.reticle.style.transform = `translate(${mx}px,${my}px)`; this.reticle.className = `ret${pl.jammed > 0 ? ' hot' : off < 0.08 ? ' on' : ''}`; this.reticle.style.setProperty('--heat', String(pl.jammed > 0 ? 1 : Math.min(1, pl.heat)));
    // В виде от третьего лица отдельная метка показывает, куда уже довернулась башня.
    const R = Math.max(12, dist2(g.aim, pl.pos)), yaw = pl.yaw + pl.turret, gp = this.view.project({ x: pl.pos.x + Math.sin(yaw) * R, y: g.aim.y, z: pl.pos.z + Math.cos(yaw) * R }); this.barrel.hidden = !this.view.chase || !gp.on || off < 0.03; this.barrel.style.transform = `translate(${gp.x}px,${gp.y}px)`;
    this.lead.hidden = !aimed; if (aimed) { const v = aimed.v, sp = WEAPONS[pl.state.guns[0] ?? 'mg'].speed, t = dist2(v.pos, pl.pos) / sp, q = this.view.project({ x: v.pos.x + v.vel.x * t, y: v.pos.y, z: v.pos.z + v.vel.z * t }); this.lead.style.transform = `translate(${q.x}px,${q.y}px)`; }
    if ((this.slow -= dt) > 0) return; this.slow = 0.08; this.panel();
  }

  private panel() {
    const g = this.g, s = g.state, v = g.player.state, sp = g.player.spec, a = sp.armor, side = g.lastDamage?.side, w = (n: number) => String(2.5 + n * 0.9);
    // Шкалы зависят от машины: перерисовываем циферблаты только при её смене.
    const top = Math.ceil((sp.vmax * 1.15) / 20) * 20, dk = `${top}:${sp.tank}`;
    if (this.dialKey !== dk) { this.dialKey = dk; $('dSpeed').innerHTML = dial({ id: 'spdD', label: 'Скорость', marks: Array.from({ length: top / 20 + 1 }, (_, i) => String(i * 20)), minor: 4, warn: [sp.vmax / top, 1], body: '<text class="unit" x="80" y="116">км/ч</text><text class="read" id="spd" x="80" y="138"></text>' }); $('dFuel').innerHTML = dial({ id: 'fuelD', label: 'Топливо', marks: ['0', '½', String(Math.round(sp.tank))], minor: 4, warn: [0, 0.2], body: '<text class="unit" x="80" y="116">литры</text><text class="read" id="fueln" x="80" y="138"></text>' }); }
    const due = dueSum(s), m = Math.floor(s.time * 1440);
    this.set('money', `${s.money} $`); this.set('debt', s.debt > 0 ? `Долг ${s.debt} $${due ? `, при въезде спишут ${due} $` : ''}${s.overdue ? ', просрочен' : ''}` : 'Долг выплачен'); $('debt').className = s.overdue ? 'bad' : ''; this.tag('tMoney', `${s.money}:${s.debt}:${due}`);
    this.set('clock', `День ${s.day}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor((m % 60) / 10) * 10).padStart(2, '0')}`); this.tag('tDay', String(s.day));
    this.set('lvl', `Уровень ${s.level}${s.points ? ` <b class="gold">есть навык</b> <kbd>K</kbd>` : ''}`); $('xp').style.width = `${(s.xp / xpFor(s.level)) * 100}%`; this.tag('tLvl', `${s.level}:${s.points}:${s.xp}`);
    this.needle('spdD', Math.abs(g.player.speed * 3.6) / top); this.needle('fuelD', v.fuel / sp.tank); this.needle('hpD', v.hp / sp.hp);
    this.set('spd', String(Math.round(Math.abs(g.player.speed) * 3.6))); this.set('fueln', `${v.fuel.toFixed(0)}${s.leak ? ' ▼' : ''}`); this.set('hpn', `${Math.max(0, Math.ceil(v.hp))}`);
    $('fuelD').classList.toggle('alarm', v.fuel < sp.tank * 0.15 || !!s.leak); $('hpD').classList.toggle('alarm', v.hp < sp.hp * 0.3);
    for (const [id, i, k] of [['aF', 0, 'front'], ['aL', 1, 'side'], ['aR', 1, 'side'], ['aB', 2, 'rear']] as const) { const e = $(id); e.style.strokeWidth = w(a[i]!); e.style.stroke = side === k ? '#ff5a3c' : '#b98d3e'; }
    for (const [id, k] of [['pE', v.parts.engine], ['pG', v.parts.gun], ['pL1', v.parts.wheelL], ['pL2', v.parts.wheelL], ['pR1', v.parts.wheelR], ['pR2', v.parts.wheelR]] as const) $(id).style.fill = tone(k);
    this.set('stock', `<span>Груз <b>${cargoUsed(s)}/${sp.cargo}</b></span><span>Металлолом <b>${s.scrap}</b></span><span>Запчасти <b>${s.parts}</b></span>${s.apples ? `<span class="gold">Яблоко <b>${s.apples}</b> <kbd>F</kbd></span>` : ''}`); this.tag('tStock', `${cargoUsed(s)}:${s.scrap}:${s.parts}:${s.apples}`);
    this.set('guns', v.guns.map((k, i) => { const cool = k === 'cannon' ? Math.max(0, g.player.cool[i] ?? 0) / WEAPONS.cannon.interval : g.player.jammed > 0 ? 1 : g.player.heat; return `<div class="gun${g.guns[i] ? '' : ' off'}${v.ammo[k] < (k === 'mg' ? 25 : 3) ? ' low' : ''}"><kbd>${i + 1}</kbd><span>${WEAPONS[k].name}</span><b>${v.ammo[k]}</b><i class="bar"><i style="width:${Math.round(cool * 100)}%"></i></i></div>`; }).join('') + `<div class="gun${v.ammo.mine ? '' : ' off'}"><kbd>ПКМ</kbd><span>Мины</span><b>${v.ammo.mine}</b></div>`);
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
    if (s.hint < 1) { h = '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> едем, <kbd>Пробел</kbd> ручник. Порт-Мёрси рядом: заезжайте в жёлтый круг и нажмите <kbd>E</kbd>'; if (g.atTown) s.hint = 1; }
    else if (g.hostiles().length && !this.seen.has('fight')) { h = 'Мышь крутит камеру и наводит орудие, <kbd>ЛКМ</kbd> огонь. Цельтесь в кружок впереди врага, заходите в борт и корму'; if (s.stats.kills) this.seen.add('fight'); }
    else if (s.contracts.length && s.stats.trips === 0) h = 'Белый круг на карте показывает цель. Главная дорога длиннее, тропа короче, но мимо лагеря бандитов';
    else if (!Object.keys(s.quests).length && s.stats.trips < 4) h = 'В баре Порт-Мёрси сидит мистер Пайк, у него дело к вашему отцу. Журнал заданий: <kbd>J</kbd>, деньги и груз: <kbd>Tab</kbd>';
    this.set('hint', h);
  }
}
export class Toasts {
  private box = $('toasts');
  add(text: string, tn = 'plain') { const e = document.createElement('div'); e.className = `toast ${tn}`; e.textContent = text; this.box.append(e); while (this.box.children.length > 4) this.box.firstChild!.remove(); setTimeout(() => e.classList.add('out'), 5200); setTimeout(() => e.remove(), 5800); }
}
