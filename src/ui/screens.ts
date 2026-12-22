/** Экраны города, диалоги, навыки, карта и пауза. */
import type { Game } from '../sim/game';
import { AMMO, BEDS, BOSSES, FORTS, GUNNERS, NEWS, RIVALS, WILDS, type GunnerId, type RivalId, CABS, CFG, CHARS, EPILOGUE, FACTIONS, PROLOGUE, POIS, QUESTS, GOODS, SKILLS, TOWNS, UPGRADES, VEHICLES, WEAPONS, EMBLEMS, ENGINES, NAMED, PAINTS, TRAITS, TROPHIES, TUNES, GADGETS, RAMS, OWN, WHEELS, isPlace, keys, type AmmoId, type FactionId, type NamedId, type BedId, type CabId, type CharId, type EmblemId, type EngineId, type GadgetId, type PaintId, type TrophyId, type TuneId, type RamId, type WheelId, type GoodId, type GunId, type OwnKind, type QuestId, type SkillId, type TownId, type UpgradeId, type VehicleKind, type Who } from '../sim/data';
import * as E from '../sim/economy';
import { itemName, trimText, type Trim } from '../sim/gear';
import { STASH, active, ammoMax, buildSpec, count, has, learn, newVehicle, nightAt, perks, repTier, trophies, specOf, stock, tied, xpFor, type Contract, type Kit, type VehicleState } from '../sim/state';
import { ITEMS, area, repack, spin, turns, used, type Item, type ItemId, type Size } from '../sim/trunk';
import { HALF, SIZE } from '../sim/terrain';
import { buyRare, fillOrder, leaseRefuse, leaseSum, loanLate, payLease, payLoan, running, takeLease } from '../sim/ledger';
import { about as townAbout, buyTech, clerk, echo, echoes, office, owner, techOf } from '../sim/echo';
import { cacheOf } from '../sim/wilds';
import { bandAt } from '../sim/danger';
import { Drag, art, grid, type Held, type Mark } from './cells';
import { panorama, portrait } from './art';
import { SKY_NAME } from '../sim/weather';
import { esc, type Hud } from './hud';
import type { Podium } from '../render/podium';
import { MODES, type Mode } from '../render/quality';

type Tab = 'office' | 'bar' | 'market' | 'garage';
/** Каталоги гаража: каждая кнопка открывает свой список. */
type Cat = 'cars' | 'cabs' | 'beds' | 'wheels' | 'motors' | 'body' | 'guns' | 'ram' | 'dash' | 'paint' | 'gear' | 'kit' | 'service';
const CATS: [Cat, string][] = [['cars', 'Машины'], ['cabs', 'Кабины'], ['beds', 'Кузова'], ['wheels', 'Колёса и гусеницы'], ['motors', 'Двигатели'], ['guns', 'Орудия'], ['body', 'Улучшения и доработки'], ['dash', 'Приборная доска'], ['paint', 'Покраска и трофеи'], ['ram', 'Таран'], ['gear', 'Оснастка'], ['kit', 'Бак и багажник'], ['service', 'Ремонт и запасы']];
const TABS: [Tab, string][] = [['office', 'Контракты'], ['bar', 'Бар'], ['market', 'Лавка и багажник'], ['garage', 'Гараж']];
const KITS: Record<Exclude<Kit, 'none'>, [string, string]> = { tank: ['Дополнительный бак', 'Бак больше в полтора раза'], rack: ['Багажник на крыше', 'Ещё один ряд клеток'] };
const TAGS: Record<Contract['type'], string> = { delivery: 'Доставка', express: 'Срочно', hunt: 'Охота', salvage: 'Добыча', duty: 'Запасная работа', smuggle: 'Контрабанда', raid: 'Налёт' };
/** Как хозяева города зовут вас за глаза. */
const WARM: Record<string, string> = { Враг: 'враг', Подозрение: 'подозрительный тип', Нейтралитет: 'никто', Союзник: 'друг', Свой: 'свой' };
const KIND = { story: 'Главная история', branch: 'История героя', place: 'Дело места', side: 'Поручение' };
/** Прилавок: по одному образцу каждого предмета, разложенному по тем же клеткам. */
const COUNTER: Size = [10, 6], SHOP: Item[] = repack(E.SHELF.map((id, i) => ({ uid: -100 - i, id, x: 0, y: 0, rot: 0 })), COUNTER)!;
const cellsOf = ([w, h]: Size) => w * h;
const box = () => document.getElementById('screen')!;
const btn = (act: string, label: string, off = false, cls = '') => `<button data-act="${act}" class="${cls}"${off ? ' disabled' : ''}>${label}</button>`;
const pips = (n: number, max: number) => `<span class="pips" aria-label="${n} из ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

/** Чем колесо отличается на деле: слова и полоски, без таблиц. */
const five = (n: number) => pips(Math.max(1, Math.min(5, Math.round(n))), 5);
const landFacts = (id: WheelId) => { const w = WHEELS[id]; return `<span>дорога ${five(w.grip[0]! * 5 - 0.2)}</span><span>поле ${five((w.grip[1]! * w.top[1]!) * 2.8)}</span><span>грязь ${five((w.grip[2]! * w.top[2]!) * 1.2)}</span><span>живучесть ${five(w.tough * 1.5)}</span>`; };
const motorFacts = (id: EngineId) => { const e = ENGINES[id]; return `<span>разгон с места ${five(5 - e.spool * 1.4)}</span><span>тяга с грузом ${five((e.pull - e.load * 0.5) * 4.2)}</span><span>экономия ${five(6.4 - e.burn * 3.6)}</span>${e.fire ? '<span class="bad">может загореться</span>' : '<span class="good">не горит</span>'}`; };

const ramFacts = (id: RamId) => { const r = RAMS[id]; return `<span>урон врагу ${five(r.deal * 2.2)}</span><span>защита носа ${five((1.2 - r.take) * 5)}</span>${r.part > 1 ? '<span class="good">рвёт колёса</span>' : ''}${r.push ? '<span class="good">отбрасывает</span>' : ''}`; };

/** Флаг из тех же клеток, что рисуются на машине. */
const flag = (e: EmblemId) => { const E = EMBLEMS[e]; return `<svg viewBox="0 0 7 7" class="flag" aria-hidden="true"><rect width="7" height="7" fill="${e === 'none' ? '#b9a878' : E.cloth}"/>${(E.map as string[]).map((r, y) => [...r].map((c, x) => (c === 'X' ? `<rect x="${x + 1}" y="${y + 1}" width="1.02" height="1.02" fill="${E.color}"/>` : '')).join('')).join('')}</svg>`; };

/** Подсказка для тех, у кого браузер не пускает игру к видеокарте. */
const SLOW = `<div class="slow"><b>Видеокарта не работает</b><p>Браузер рисует игру процессором, поэтому она тормозит. В Chrome и Edge откройте «Настройки», раздел «Система», включите аппаратное (графическое) ускорение и перезапустите браузер. Если оно уже включено, верните в chrome://flags пункт «Choose ANGLE graphics backend» в положение Default.</p></div>`;

export class Screens {
  open: 'title' | 'town' | 'dialog' | 'skills' | 'map' | 'menu' | 'journal' | 'defeat' | 'trunk' | 'loot' | 'ending' | null = null; private sel: Held | null = null; private side: 'shop' | 'stash' = 'shop'; private drag: Drag; private tab: Tab = 'office'; private cat: Cat | null = null; private pick: VehicleKind | null = null; private defeatText = ''; private confirmNew = false; private hot = '';
  /** Стрелок, с которым говорим в баре. */ private pal: GunnerId | null = null;
  constructor(private g: Game, private hud: Hud, private cb: { play: () => void; fresh: () => void; sound: (n: 'click' | 'coin' | 'no') => void; mute: () => boolean; music: (v?: number) => number; muted: () => boolean; savedOk: () => boolean; podium: Podium; /** Игру рисует процессор, а не видеокарта. */ soft: boolean; gfx: (m?: Mode) => { mode: Mode; fps: number } }) {
    box().addEventListener('click', (e) => { if (e.target instanceof HTMLCanvasElement) this.pin(e, e.target); });
    this.drag = new Drag(box(), { find: (n, uid) => this.bay(n)?.list.find((i) => i.uid === uid), look: (n) => (n === 'shop' ? null : this.bay(n)), pick: (h) => { this.sel = h; this.cb.sound('click'); this.render(); }, quick: (h) => this.move(h), drop: (h, to, at) => this.move(h, to, at) });
    // Наведённая карточка сразу примеряется на машину.
    for (const n of ['pointerover', 'focusin'] as const) box().addEventListener(n, (e) => { if (this.open === 'town' && this.tab === 'garage') this.stand((e.target as HTMLElement).closest<HTMLElement>('[data-try]')?.dataset.try); });
    box().addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act!); });
  }
  get blocking() { return this.open !== null; }
  show(o: Screens['open']) { this.drag.stop(); if (this.open !== o) this.sel = null; this.open = o; this.confirmNew = false; this.render(); }
  close() { this.drag.stop(); this.open = null; box().innerHTML = ''; box().hidden = true; }
  lose(text: string) { this.defeatText = text; this.show('defeat'); }
  key(n: number) { if (this.open === 'dialog') this.act(`opt:${n}`); else if (this.open === 'town') { const t = TABS[n]; if (t) this.act(`tab:${t[0]}`); } else if (this.open === 'loot') this.act(n ? 'lootEnd' : 'lootAll'); }
  escape() {
    if (this.open === 'skills' || this.open === 'map' || this.open === 'menu' || this.open === 'journal' || this.open === 'trunk' || this.open === 'ending') { this.close(); if (this.g.mode === 'town') this.show('town'); }
    else if (this.open === 'loot') this.act('lootEnd'); else if (this.open === 'defeat') this.show('town'); else if (this.open === null) this.show('menu');
  }

  /** Щелчок по карте ставит метку на место или цель задания. */
  private pin(e: MouseEvent, cv: HTMLCanvasElement) {
    const r = cv.getBoundingClientRect(), s = this.g.state, x = ((e.clientX - r.left) / r.width) * SIZE - HALF, z = ((e.clientY - r.top) / r.height) * SIZE - HALF; let best = 90, track: string | null = null;
    const near = (p: { x: number; z: number }, id: string) => { const d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; track = id; } };
    for (const id of keys(POIS)) near(POIS[id], `p:${id}`);
    for (const t of this.g.quests.targets()) near(t, `q:${t.id}`);
    if (track) { s.track = s.track === track ? null : track; this.cb.sound('click'); this.render(); }
  }

  // ---------- клетки ----------
  private bay(n: string): { list: Item[]; size: Size } | null {
    const s = this.g.state; if (n === 'trunk') return { list: s.trunk, size: specOf(s).grid }; if (n === 'stash') return { list: s.stash, size: STASH };
    if (n === 'shop') return { list: SHOP, size: COUNTER }; return n === 'loot' && this.g.loot ? { list: this.g.loot.items, size: this.g.loot.size } : null;
  }
  /** Куда уходит предмет по двойному щелчку. */
  private across(from: string): string { return from !== 'trunk' ? 'trunk' : this.open === 'loot' ? 'loot' : this.open === 'town' && this.tab === 'market' ? this.side : ''; }
  /** Любое перемещение между сетками: покупка, продажа, полка, добыча или просто перекладка. */
  private move(h: Held, to = this.across(h.from), at?: E.Place) {
    const g = this.g, s = g.state, t = g.town, uid = h.item.uid, a = this.bay(h.from), b = this.bay(to); let ok = false, coin = false; if (!a || !b) return;
    const place = at && { x: at.x, y: at.y, rot: at.rot }, both = (f: (p?: E.Place) => boolean) => (!!place && f(place)) || f();
    if (h.from === to) { if (to === 'shop') return this.render(); ok = !!place && E.moveItem(a.list, b.list, b.size, uid, place); }
    else if (h.from === 'shop') { ok = both((p) => E.buyItem(s, t, h.item.id, p)); coin = ok; if (!ok) g.note(s.money < E.askPrice(s, t, h.item.id, h.item.trim) ? 'Не хватает денег' : 'Не хватает места в багажнике', 'bad'); }
    else if (to !== 'trunk' && tied(h.item)) g.note(h.item.quest ? 'Это нужно по заданию' : 'Чужой груз не продают и не выкладывают', 'bad');
    else if (to === 'shop') { ok = coin = E.sellItem(s, t, uid); }
    else if (h.from === 'loot') { ok = both((p) => g.lootTake(uid, p)); if (!ok) g.note('Не помещается. Выложите лишнее или поверните предметы', 'bad'); }
    else if (to === 'loot') ok = both((p) => g.lootLeave(uid, p));
    else { ok = both((p) => E.moveItem(a.list, b.list, b.size, uid, p)); if (!ok) g.note('Не помещается', 'bad'); }
    if (ok) { const now = b.list.find((i) => i.uid === uid); this.sel = to === 'shop' ? null : now ? { from: to, item: now } : h.from === 'shop' ? this.sel : null; if (this.open !== 'loot') g.refit(); }
    this.cb.sound(ok ? (coin ? 'coin' : 'click') : 'no'); this.render();
  }

  private act(a: string) {
    const g = this.g, s = g.state, [cmd, x = '', y = ''] = a.split(':'), t = g.town; let ok: boolean | null = null; this.hot = a;
    switch (cmd) {
      case 'play': this.cb.play(); return;
      case 'new': if (!this.confirmNew) { this.confirmNew = true; this.render(); return; } this.cb.fresh(); return;
      case 'mute': this.cb.mute(); break;
      case 'music': this.cb.music(+x); this.cb.sound('click'); break;
      case 'gfx': this.cb.gfx(x as Mode); this.cb.sound('click'); break;
      case 'close': this.escape(); return;
      case 'skipIntro': this.close(); g.prologue.skip(); this.cb.sound('click'); return;
      case 'opt': { const o = g.dialog?.options[+x]; if (!o || o.disabled) return this.cb.sound('no'); this.cb.sound('click'); this.close(); g.answer(+x); return; }
      case 'tab': this.tab = x as Tab; this.sel = null; this.cat = this.pick = null; break;
      case 'cat': this.cat = (x || null) as Cat | null; this.pick = null; break;
      case 'see': this.pick = x as VehicleKind; break;
      case 'order': ok = fillOrder(s, t); g.refit(); break;
      case 'rare': ok = buyRare(s, t); g.refit(); break;
      case 'lease': ok = takeLease(s); this.pick = null; g.refit(); if (ok) g.note(`Грузовик ваш, пока вы платите. ${CFG.credit.daily} $ за каждый день.`, 'good'); break;
      case 'payLease': ok = payLease(s, +x); break;
      case 'payLoan': ok = payLoan(s, +x); break;
      case 'rest': g.rest(); ok = null; break;
      case 'leave': this.close(); g.leaveTown(); this.cb.sound('click'); return;
      case 'person': this.pal = null; g.quests.sit(x as CharId); break;
      case 'gunner': this.pal = x as GunnerId; break;
      case 'hire': ok = g.crew.hire(x as GunnerId); if (ok) g.note(`${GUNNERS[x as GunnerId].name} садится к орудию`, 'good'); else g.note('Не хватает денег на задаток', 'bad'); break;
      case 'dismiss': g.crew.dismiss(); ok = null; break;
      case 'talk': { const o = g.bar && g.quests.options()[+x]; if (!o || o.disabled) return this.cb.sound('no'); o.run(); g.refit(); this.hot = ''; break; }
      case 'track': { const id = a.slice(6); s.track = s.track === id ? null : id; break; }
      case 'endingOpen': this.show('ending'); return;
      case 'journalOpen': this.show('journal'); return;
      case 'skillsOpen': this.show('skills'); return;
      case 'take': { const e = E.takeContract(s, t, +x); if (e) g.note(e, 'bad'); ok = !e; g.refit(); break; }
      case 'pay': ok = E.payDebt(s, +x); if (ok && !s.debt) g.free(); break;
      case 'tech': ok = buyTech(s, t, x as NamedId); if (!ok) g.note('Не хватает денег или места на полке', 'bad'); g.refit(); break;
      case 'side': this.side = x as 'shop' | 'stash'; this.sel = null; break;
      case 'move': if (this.sel) this.move(this.sel); return;
      case 'fill': { const id = this.sel?.item.id; if (!id) break; ok = false; while (E.buyItem(s, t, id)) ok = true; if (!ok) g.note('Не хватает денег или места', 'bad'); g.refit(); break; }
      case 'dump': { const id = this.sel?.item.id; ok = false; for (const i of s.trunk.filter((k) => k.id === id && !tied(k))) ok = E.sellItem(s, t, i.uid) || ok; this.sel = null; g.refit(); break; }
      case 'turn': { const h = this.sel, b = h && this.bay(h.from); if (!h || !b) break; ok = turns(h.item.id) > 1 && [1].some((k) => [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [-2, 0], [0, -2]].some(([a, c]) => E.moveItem(b.list, b.list, b.size, h.item.uid, { x: h.item.x + a!, y: h.item.y + c!, rot: spin(h.item.id, h.item.rot + k) }))); this.cb.sound(ok ? 'click' : 'no'); this.render(); return; }
      case 'tidy': ok = E.tidy(s) ? null : false; this.sel = null; break;
      case 'lootAll': g.lootAll(); this.sel = null; if (!g.loot?.items.length) { this.close(); g.closeLoot(); this.cb.sound('coin'); return; } g.note('Остальное не помещается', 'bad'); break;
      case 'lootEnd': this.close(); g.closeLoot(); this.cb.sound('click'); return;
      case 'repair': { const r = E.repair(s); ok = r !== 'no'; if (r === 'credit') g.note('Недостающее записано в долг'); if (r === 'part') g.note('Починили на все деньги, но не до конца'); break; }
      case 'service': ok = E.service(s, t); break;
      case 'fuel': ok = E.refuel(s, t) > 0; break;
      case 'ammo': ok = E.buyAmmo(s, x as AmmoId); break;
      case 'up': ok = E.buyUpgrade(s, x as UpgradeId); g.refit(); break;
      case 'kit': ok = E.setKit(s, x as Kit); g.refit(); break;
      case 'gun': ok = E.mountGun(s, +x, y as GunId); g.refit(); break;
      case 'fit': ok = E.mountItem(s, +x, +y) ? null : false; g.refit(); break;
      case 'off': ok = E.unmount(s, +x) ? null : false; if (ok === false) g.note('Некуда положить: багажник и полка полны', 'bad'); g.refit(); break;
      case 'cab': case 'bed': case 'wheels': case 'engine': case 'ram': case 'gadget': { const p = E.bodyPrice(s, cmd, x as E.PartId); ok = E.setBody(s, cmd, x as E.PartId); if (!ok) g.note(s.money < p ? 'Не хватает денег' : 'Груз не поместится. Сначала освободите багажник', 'bad'); else if (!p) ok = null; g.refit(); break; }
      case 'car': ok = E.buyVehicle(s, x as VehicleKind); this.pick = null; g.refit(); if (ok) g.note(`${VEHICLES[x as VehicleKind].name} теперь ваш. Отец бы не поверил.`, 'good'); break;
      case 'use': ok = E.switchVehicle(s, +x); this.pick = null; if (!ok) g.note('Груз не поместится в эту машину', 'bad'); g.refit(); break;
      case 'tune': ok = E.tune(s, a.slice(5, a.lastIndexOf(':')) as E.TuneSpot, a.slice(a.lastIndexOf(':') + 1) as TuneId); if (!ok) g.note('Не хватает денег, запчастей или места под доработку', 'bad'); g.refit(); break;
      case 'dashOn': ok = E.setDash(s, +x) ? null : false; if (ok === false) g.note('Обе розетки заняты', 'bad'); g.refit(); break;
      case 'dashOff': ok = E.dropDash(s, +x) ? null : false; if (ok === false) g.note('Некуда положить', 'bad'); g.refit(); break;
      case 'paint': ok = E.setPaint(s, x as PaintId); g.refit(); break;
      case 'emblem': active(s).emblem = x as EmblemId; ok = null; g.refit(); break;
      case 'trophy': active(s).trophy = x as TrophyId; ok = null; g.refit(); break;
      case 'learn': ok = learn(s, x as SkillId, y); g.refit(); break;
    }
    this.cb.sound(ok === null ? 'click' : ok ? 'coin' : 'no'); this.render();
  }

  render() {
    this.drag.stop(); const el = box(), list = () => el.querySelector('.shelf') ?? el.querySelector('.panel'), keep = list()?.scrollTop ?? 0, tab = this.tab; el.hidden = !this.open; if (!this.open) { el.innerHTML = ''; return; }
    el.className = this.open; el.innerHTML = this[this.open](); const p = list(); if (p && this.hot !== `tab:${tab}` && !this.hot.startsWith('cat:')) p.scrollTop = keep;
    const slot = el.querySelector<HTMLElement>('#podium'); if (slot) { this.cb.podium.mount(slot); this.stand(); }
    if (this.open === 'map') this.hud.draw(el.querySelector('canvas')!, SIZE);
    for (const c of el.querySelectorAll<HTMLCanvasElement>('canvas.sketch')) this.hud.sketch(c, +c.dataset.cache!);
    const f = this.hot && el.querySelector<HTMLElement>(`[data-act="${CSS.escape(this.hot)}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true }); this.hot = '';
  }

  private title() {
    const s = this.g.state, played = s.stats.seconds > 5;
    return `${panorama('title')}<div class="cover"><h1>Гесперида</h1><p class="lead-in">1921 год. Отец оставил вам долг в ${CFG.startDebt} $ и машину с дырой в полу. Торговая компания купила и то и другое. Вместе с вами.</p>
      <div class="acts">${btn('play', played ? `Продолжить, день ${s.day}` : 'Начать', false, 'main')}${played ? btn('new', this.confirmNew ? 'Точно стереть и начать?' : 'Новая игра') : ''}</div>
      <p class="keys"><kbd>WASD</kbd> езда <kbd>мышь</kbd> прицел <kbd>ЛКМ</kbd> огонь <kbd>Пробел</kbd> ручник <kbd>E</kbd> действие <kbd>I</kbd> багажник <kbd>V</kbd> камера <kbd>M</kbd> карта</p><p class="small">Нужны клавиатура и мышь, подойдёт и геймпад. Прототип 0.9.1.</p></div>${this.cb.soft ? SLOW : ''}`;
  }
  private menu() {
    const s = this.g.state, st = s.stats, m = (n: number) => `${Math.floor(n / 60)} мин`;
    return `<div class="sheet"><header><h2>Пауза</h2>${this.g.prologue.on ? btn('skipIntro', 'Пропустить обучение') : ''}${btn('close', 'Вернуться', false, 'main')}</header><div class="panel two"><section><h3>Управление</h3><table>
      ${[['W A S D', 'газ, тормоз, руль'], ['Мышь', 'поворот камеры, башня идёт за прицелом'], ['ЛКМ', 'огонь'], ['ПКМ или Q', 'оснастка: мины, дым, масло или ремкомплект'], ['1 и 2', 'включить или выключить орудие'], ['Пробел', 'ручной тормоз, занос'], ['Shift', 'рывок, если изучен'], ['E', 'въехать, осмотреть, поговорить'], ['R', 'починка металлоломом на стоянке'], ['B', 'откупиться в бою, если изучен подкуп'], ['T', 'радио: три станции и тишина'], ['L', 'фары ночью: с ними видно дорогу, без них не видно вас'], ['V', 'вид от третьего лица или сверху'], ['Колесо', 'ближе или дальше'], ['I', 'багажник: переложить и повернуть вещи'], ['J', 'журнал заданий и репутация'], ['Tab', 'показать деньги, груз и задания'], ['M, K, N', 'карта, навыки, звук']].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table></section>
      <section><h3>Как идут дела</h3><table>${[['Время за рулём', m(st.seconds)], ['Выполнено контрактов', st.trips], ['Побеждено бандитов', st.kills], ['Поражения', st.defeats], ['Заработано', `${st.earned} $`], ['Грузовик куплен', st.secondsToMule ? `на ${Math.round(st.secondsToMule / 60)}-й минуте` : 'пока нет']].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
      <h3>Графика</h3><div class="acts">${keys(MODES).map((k) => btn(`gfx:${k}`, MODES[k], false, this.cb.gfx().mode === k ? 'main' : '')).join('')}</div><p class="small">${this.cb.gfx().fps ? `Сейчас ${this.cb.gfx().fps} кадров в секунду. ` : ''}«Авто» само подбирает качество под ваш компьютер.</p>${this.cb.soft ? SLOW : ''}
      <h3>Звук</h3><div class="acts">${([[1, 'Музыка громко'], [0.5, 'Тише'], [0, 'Без музыки']] as const).map(([v, n]) => btn(`music:${v}`, n, false, this.cb.music() === v ? 'main' : '')).join('')}</div>
      <div class="acts">${btn('mute', this.cb.muted() ? 'Включить звук' : 'Выключить звук')}${btn('new', this.confirmNew ? 'Точно стереть всё?' : 'Начать заново')}</div><p class="small">${this.cb.savedOk() ? 'Игра сохраняется сама: в городах и каждые 15 секунд пути.' : 'Браузер не даёт сохранять игру. Прогресс исчезнет, когда вы закроете вкладку.'}</p></section></div></div>`;
  }
  private map() {
    const D = CFG.danger; return `<div class="sheet"><header><h2>Гесперида, западный берег</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="mapbox"><canvas width="1000" height="1000" aria-label="Карта местности"></canvas><div class="legend">${D.names.map((n, i) => `<p><i class="sw" style="background:${D.colors[i]}"></i><b>${n}</b><small>${i ? `враги прочнее на ${Math.round((D.hp[i]! - 1) * 100)} %, добыча ×${String(D.loot[i]).replace('.', ',')}` : 'бандиты редкие и бедные'}</small></p>`).join('')}<p class="small">Сплошная линия: большая дорога, на ней всегда спокойнее. Тёмный пунктир: короткая тропа мимо лагеря бандитов. Светлые кружки: места, где вы уже были. Красные треугольники: крепости бандитов, зелёные уже взяты. Лиловые: громадины. Ромбы: цели заданий, жёлтые сюжетные.</p><p class="small">Щёлкните по месту или цели, чтобы вести к ним.${this.mapGoal()}</p></div></div></div>`;
  }
  private mapGoal() { const g = this.g.goal(); return g ? ` Сейчас ведём к: <b>${esc(g.name)}</b>.` : ''; }
  private journal() {
    const g = this.g, s = g.state, act = g.quests.active(), open = keys(QUESTS).filter((id) => g.quests.status(id) === 'available' && QUESTS[id].kind !== 'place'), done = keys(s.quests).filter((id) => s.quests[id]!.done), order = ['story', 'branch', 'place', 'side'], by = (a: QuestId, b: QuestId) => order.indexOf(QUESTS[a].kind) - order.indexOf(QUESTS[b].kind);
    const where = (w: Who) => (isPlace(w) ? `${POIS[w].who}, ${POIS[w].name}` : `${CHARS[w].name}, бар в ${TOWNS[CHARS[w].town].name}`), lead = (id: string) => btn(`track:${id}`, s.track === id ? 'Ведём' : 'Вести', false, s.track === id ? 'main' : ''), card = (tag: string, title: string, text: string, b = '') => `<div class="card"><div><small>${tag}</small><b>${esc(title)}</b><p>${esc(text)}</p></div>${b}</div>`;
    return `<div class="sheet"><header><h2>Журнал</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel two"><section><h3>Задания</h3>${act.sort((a, b) => by(a[0], b[0])).map(([id]) => card(KIND[QUESTS[id].kind], QUESTS[id].title, g.quests.goalText(id), lead(`q:${id}`))).join('')}${open.sort(by).slice(0, 6).map((id) => `<p class="tip"><b>${esc(QUESTS[id].title)}</b> ${KIND[QUESTS[id].kind].toLowerCase()}, ждёт ${esc(where(QUESTS[id].giver))}</p>`).join('')}${!act.length && !open.length ? '<p>Новых заданий нет. Загляните в бар: у людей с восклицательным знаком есть дело.</p>' : ''}
      ${s.contracts.map((c) => card('Контракт', c.title, this.progress(c), c.item && !c.lost ? lead('cargo') : '')).join('')}
      ${done.length ? `<h3>Завершено</h3><p>${done.map((id) => esc(QUESTS[id].title)).join(', ')}</p>` : ''}${this.wanted()}${this.rumors()}${this.changes()}</section>
      <section><h3>Места</h3><div class="places">${keys(POIS).map((id) => { const seen = s.pois.includes(id); return `<button data-act="track:p:${id}" aria-pressed="${s.track === `p:${id}`}"><b>${POIS[id].name}</b><small>${seen ? `${POIS[id].who}, ${POIS[id].role}` : 'вы там ещё не были'}</small></button>`; }).join('')}</div>
      <h3>Репутация</h3>${keys(FACTIONS).map((f) => { const F = FACTIONS[f], r = s.rep[f]; return `<div class="rep"><b><i class="sw" style="background:${F.color}"></i>${F.name}</b><span>${repTier(r).name.toLowerCase()}, ${r}</span><i class="bar scale"><i style="left:${Math.min(50, 50 + r / 2)}%;width:${Math.abs(r) / 2}%;background:${F.color}"></i></i><p class="small ${r >= 25 ? 'good' : ''}">С 25: ${F.perk}. ${F.aid}.</p><p class="small ${r >= 60 ? 'good' : ''}">С 60: ${F.tech}.</p><p class="small">Их враги: ${F.foes.map((x) => FACTIONS[x].short).join(', ')}. Помощь одним портит отношения с другими.</p></div>`; }).join('')}${s.apples ? `<h3>Находки</h3><p><b>Золотое яблоко${s.apples > 1 ? `, ${s.apples}` : ''}.</b> Не вянет и не пахнет едой. Лучше не показывать его Компании.</p>` : ''}${s.ending ? btn('endingOpen', 'Перечитать развязку') : ''}</section></div></div>`;
  }
  /** Розыск: соперники, крепости и громадины с тем, что о них известно. */
  private wanted() {
    const g = this.g, s = g.state, lead = (id: string) => btn(`track:w:${id}`, s.track === `w:${id}` ? 'Ведём' : 'Вести', false, s.track === `w:${id}` ? 'main' : '');
    const known = keys(RIVALS).filter((id) => s.level >= RIVALS[id].level || s.rivals[id]?.met), boss = keys(BOSSES).filter((id) => g.giants.known(id));
    const mood = (id: RivalId) => { const r = s.rivals[id]; return s.marks.includes(`friend:${id}`) ? 'Ваш должник, приедет на помощь' : s.marks.includes(`rival:${id}`) ? 'Больше не помеха' : !r?.met ? 'Ещё не встречались' : `Встреч: ${r.met}, побед ваших ${r.beat}, его ${r.lost}`; };
    return `<h3>Розыск</h3>${known.map((id) => `<div class="card foe-card"><span class="mug">${portrait('none', RIVALS[id].look)}</span><div><small>${mood(id)}</small><b>${RIVALS[id].name}</b><p>${esc(RIVALS[id].rumor)}</p></div></div>`).join('')}${boss.map((id) => `<div class="card"><div><small>${g.giants.done(id) ? 'Громадина повержена' : 'Громадина'}</small><b>${BOSSES[id].name}</b><p>${esc(g.giants.done(id) ? BOSSES[id].end : BOSSES[id].rumor)}</p></div>${g.giants.done(id) ? '' : lead(`boss:${id}`)}</div>`).join('')}
      <div class="places">${g.forts.list().map((b) => { const F = FORTS[b.fort!]!, on = g.forts.taken(b.fort!), k = `w:fort:${b.fort}`; return `<button data-act="track:${k}" aria-pressed="${s.track === k}"${on ? ' disabled' : ''} title="${esc(F.about)}"><b>${F.name}</b><small>${on ? 'взята, дорога рядом спокойнее' : `вожак ${F.boss}, ${CFG.danger.names[bandAt(b.x, b.z)]!.toLowerCase()}`}</small></button>`; }).join('')}</div>${boss.length < keys(BOSSES).length ? '<p class="small">О других громадинах заговорят, когда вы наберётесь опыта.</p>' : ''}`;
  }
  /** Что ваши поступки сделали с континентом. */
  private changes() {
    const l = echoes(this.g.state).slice().reverse(); return `<h3>Что изменилось</h3>${l.map((e) => `<div class="card"><div><small>${e.town ? TOWNS[e.town].name : 'Дороги'}</small><b>${esc(e.title)}</b><p>${esc(e.text)}</p></div></div>`).join('') || '<p>Пока ничего. Мир ждёт, что вы решите.</p>'}`;
  }
  /** Слухи и карты: ни точек, ни стрелок, только слова и рисунок. */
  private rumors() {
    const s = this.g.state, list = s.rumors.filter((i) => cacheOf(s, i) === 'known'), n = WILDS.caches.filter((_, i) => cacheOf(s, i) === 'found').length;
    return `<h3>Слухи и карты <small>найдено ${n} из ${WILDS.caches.length}</small></h3>${list.map((i) => `<div class="card">${WILDS.caches[i]!.map ? `<canvas class="sketch" width="150" height="150" data-cache="${i}"></canvas>` : ''}<div><small>${WILDS.caches[i]!.map ? 'Нарисованная карта' : 'Слух'}</small><p>${esc(WILDS.caches[i]!.hint)}</p></div></div>`).join('') || '<p>Спросите в баре, что слышно: люди помнят, где кто копал.</p>'}`;
  }
  private progress(c: Contract) { const s = this.g.state; return c.lost ? 'Груз потерян, его можно подобрать на месте боя' : c.item ? `Везём в ${TOWNS[c.to].name}` : c.type === 'salvage' ? `Собрано ${Math.min(s.scrap, c.need!)} из ${c.need}` : `Сделано ${c.progress} из ${c.need}`; }
  /** Развязка: чем кончилось и что стало с людьми, которых вы встретили. */
  private ending() {
    const s = this.g.state, E1 = EPILOGUE.endings[s.ending ?? ''] ?? EPILOGUE.endings['end:law']!, lines = EPILOGUE.heroes.map((l) => this.g.quests.told(l)).filter(Boolean);
    return `<div class="finale paper"><p class="who">Гесперида, день ${s.day}</p><h1>${esc(E1.title)}</h1><p class="big">${esc(E1.text)}</p>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<p class="small">${Math.round(s.stats.seconds / 60)} мин за рулём, рейсов: ${s.stats.trips}, побеждено бандитов: ${s.stats.kills}. Дорога никуда не делась: можно ехать дальше и доделать начатое.</p><div class="acts">${btn('close', 'Ехать дальше', false, 'main')}</div></div>`;
  }
  private trunk() { const s = this.g.state, z = specOf(s).grid; return `<div class="sheet slim"><header><h2>Багажник</h2><p>${used(s.trunk)} из ${cellsOf(z)} клеток</p>${btn('tidy', 'Разложить плотнее')}${btn('close', 'Закрыть', false, 'main')}</header><div class="panel"><div class="bays one"><section>${grid('trunk', s.trunk, z, this.sel?.item.uid ?? null)}</section></div>${this.about()}</div></div>`; }
  private loot() {
    const s = this.g.state, l = this.g.loot!, z = specOf(s).grid, c = this.sel?.item.uid ?? null;
    return `<div class="sheet"><header><div><h2>${esc(l.title)}</h2><p>${esc(l.text)}</p></div><div class="acts">${btn('lootAll', '<kbd>E</kbd> Забрать всё', !l.items.length, 'main')}${btn('lootEnd', 'Ехать дальше')}</div></header><div class="panel"><div class="bays"><section><h3>Лежит здесь</h3>${grid('loot', l.items, l.size, c)}</section><section><h3>Ваш багажник <small>${used(s.trunk)} из ${cellsOf(z)}</small></h3>${grid('trunk', s.trunk, z, c)}</section></div>${this.about()}</div></div>`;
  }
  /** Строка под сетками: что выбрано, сколько стоит и что с этим сделать. */
  private about(): string {
    const h = this.sel, g = this.g, s = g.state, t = g.town, town = this.open === 'town'; if (!h) return '<div class="info"><p class="note">Перетаскивайте вещи мышью. Поворот: правая кнопка, колесо или R. Двойной щелчок перекладывает вещь на другую сторону. Квадратные вещи не вращаются.</p></div>';
    const id = h.item.id, d = ITEMS[id], good = d.kind === 'good' ? GOODS[id as GoodId] : null, own = tied(h.item), c = s.contracts.find((k) => k.id === h.item.contract), bid = E.bidPrice(s, t, id, h.item.trim), ask = E.askPrice(s, t, id, h.item.trim), trim = h.item.trim, n = s.trunk.filter((k) => k.id === id && !tied(k)).length;
    const text = own ? (c ? `По контракту «${c.title}». Везём в ${TOWNS[c.to].name}.` : `По заданию «${QUESTS[h.item.quest as QuestId].title}».`) : trim?.named ? NAMED[trim.named].story : d.kind === 'gun' ? WEAPONS[id as GunId].about : d.kind === 'gear' ? 'Ставится на приборную доску: «Гараж», «Приборная доска».' : d.kind === 'part' ? 'Нужна для улучшений и заданий.' : `Обычно около ${good!.base} $.${(good as { illegal?: boolean }).illegal ? ' Контрабанда: пост Компании может изъять.' : ''}`;
    const line = town && !own ? `Здесь продают по ${ask} $, берут по <b>${bid} $</b>.${good ? keys(TOWNS).filter((o) => o !== t).map((o) => { const far = E.sellPrice(s, o, id as GoodId); return ` ${TOWNS[o].name} берёт по <b class="${far > ask ? 'good' : ''}">${far} $</b>.`; }).join('') : ''}` : '', b: string[] = [];
    if (h.from === 'shop') b.push(btn('move', `Купить за ${ask} $`, s.money < ask, 'main'), good ? btn('fill', 'Сколько влезет', s.money < ask) : '');
    else { if (turns(id) > 1) b.push(btn('turn', 'Повернуть')); const to = this.across(h.from); if (!own && to) b.push(btn('move', to === 'shop' ? `Продать за ${bid} $` : to === 'stash' ? 'На полку' : to === 'loot' ? 'Выложить' : 'В багажник', false, 'main')); else if (own && to === 'trunk') b.push(btn('move', 'В багажник', false, 'main')); if (to === 'shop' && n > 1) b.push(btn('dump', `Продать все, ${n}`)); }
    return `<div class="info"><div class="pic">${art(id)}</div><div><b class="${trim?.named ? 'rare' : ''}">${itemName(h.item)}</b>${trim ? `<p class="facts">${trimText(trim).map((x) => `<span class="good">${x}</span>`).join('')}</p>` : ''}<p>${esc(text)}</p>${line ? `<p>${line}</p>` : ''}</div><div class="acts">${b.join('')}</div></div>`;
  }
  /** Стрелок за столиком: условия и рукопожатие. */
  private mate(id: GunnerId) {
    const P = GUNNERS[id], s = this.g.state, mine = s.gunner === id;
    return `<div class="chatwith"><div class="face">${portrait('none', P.look)}</div><div><h2>${P.name}</h2><p class="who">Стрелок: ${P.perk}</p><p class="line">${esc(P.about)}</p><p>Задаток ${P.fee} $, потом ${Math.round(P.share * 100)} % с каждого контракта. Едет с вами в машине, места в багажнике не занимает.${s.gunner && !mine ? ` ${GUNNERS[s.gunner].name} уступит место.` : ''}</p><div class="acts">${mine ? btn('dismiss', 'Попрощаться') : btn(`hire:${id}`, `Нанять за ${P.fee} $`, s.money < P.fee, 'main')}</div></div></div>`;
  }
  private bar(t: TownId) {
    const g = this.g, here = g.quests.present(t); if (!g.bar || !here.includes(g.bar.char)) { const c = here.find((x) => g.quests.mark(x)) ?? here[0]!; g.quests.sit(c); }
    const pals = g.crew.inBar(t), pal = this.pal && pals.includes(this.pal) ? this.pal : null;
    const c = pal ? null! : g.bar!.char, C = CHARS[g.bar!.char], F = FACTIONS[C.faction], r = g.state.rep[C.faction];
    return `<div class="pub"><div class="crowd">${here.map((id) => { const P = CHARS[id], m = g.quests.mark(id); return `<button data-act="person:${id}" aria-pressed="${id === c}" style="--f:${FACTIONS[P.faction].color}"><span class="mug">${portrait('none', P.look)}</span><span><b>${P.name}</b><small>${FACTIONS[P.faction].short}</small></span>${m ? `<em>${m}</em>` : ''}</button>`; }).join('')}${pals.map((id) => `<button data-act="gunner:${id}" aria-pressed="${id === pal}" style="--f:#b98d3e"><span class="mug">${portrait('none', GUNNERS[id].look)}</span><span><b>${GUNNERS[id].name}</b><small>${g.state.gunner === id ? 'едет с вами' : 'стрелок'}</small></span></button>`).join('')}</div>
      ${pal ? `${this.mate(pal)}</div>` : `<div class="chatwith"><div class="face">${portrait('none', C.look)}</div><div><h2>${C.name}</h2><p class="who">${C.role}. <i class="sw" style="background:${F.color}"></i>${F.short}: ${repTier(r).name.toLowerCase()} (${r})</p><p class="line">${esc(g.bar!.line)}</p><div class="opts">${g.quests.options().map((o, i) => `<button data-act="talk:${i}"${o.disabled ? ' disabled' : ''}><span>${esc(o.label)}</span><small>${esc(o.hint)}</small></button>`).join('')}</div></div></div></div>`}`;
  }
  private dialog() {
    const d = this.g.dialog!; return `<div class="talk paper"><div class="face">${portrait(d.face, d.look)}</div><div class="say"><h2>${esc(d.title)}</h2><p class="who">${esc(d.speaker)}</p><p>${esc(d.text)}</p><div class="opts">${d.options.map((o, i) => `<button data-act="opt:${i}"${o.disabled ? ' disabled' : ''}><kbd>${i + 1}</kbd><span>${esc(o.label)}</span><small>${esc(o.hint)}</small></button>`).join('')}</div></div></div>`;
  }
  private defeat() { return `<div class="talk paper"><div class="face">${portrait('smith')}</div><div class="say"><h2>Машина разбита</h2><p class="who">Механик буксира</p><p>«Живой? Тогда распишитесь. Неживые у нас бесплатно».</p><p>${esc(this.defeatText)}</p><div class="opts"><button data-act="close"><span>В город</span></button></div></div></div>`; }
  private skills() {
    const s = this.g.state, max = s.level >= CFG.maxLevel;
    const cell = (id: SkillId, step: number, p: { id: string; name: string; text: string }, fork: boolean) => { const n = s.skills[id], got = has(s, p.id), lost = !got && step < n, next = step === n; return `<div class="skill ${got ? 'got' : lost ? 'lost' : next ? 'next' : ''}"><b>${p.name}</b><p>${p.text}</p>${next ? btn(`learn:${id}:${p.id}`, fork ? 'Выбрать' : 'Изучить', s.points < 1) : ''}</div>`; };
    const list = keys(TRAITS).filter((t) => s.traits.includes(t));
    return `<div class="sheet wide"><header><h2>Навыки</h2><p>Уровень ${s.level} из ${CFG.maxLevel}${max ? '' : `, опыт ${s.xp} из ${xpFor(s.level)}`}. ${s.points ? `Очков навыков: <b>${s.points}</b>` : 'Каждый уровень даёт одно очко. На развилке берут что-то одно, и это навсегда'}</p>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel"><div class="tree">${keys(SKILLS).map((id) => `<section class="t-${id}"><h3>${SKILLS[id].name} ${pips(s.skills[id], 6)}</h3>${SKILLS[id].steps.map((o, i) => `<div class="step${o.length > 1 ? ' fork' : ''}">${o.map((p) => cell(id, i, p, o.length > 1)).join('')}</div>`).join('')}</section>`).join('')}</div>
      <h3>Черты характера</h3><div class="traits">${list.map((t) => `<div class="card"><div><b>${TRAITS[t].name}</b><p class="good">${TRAITS[t].plus}</p><p class="bad">${TRAITS[t].minus}</p></div></div>`).join('') || '<p>Пока вы никакой. Черты появляются сами: дорога запоминает, что вы делаете чаще всего.</p>'}</div></div></div>`;
  }
  private town() {
    const g = this.g, s = g.state, t = g.town, T = TOWNS[t], v = active(s), sp = specOf(s), boss = owner(s, t), rep = repTier(s.rep[boss]), fix = E.serviceCost(s, t), done = g.report, ch = g.charged, news = g.quests.present(t).some((c) => g.quests.mark(c));
    const lz = g.leased, lease = !lz || lz.result === 'none' ? '' : lz.result === 'taken' ? '<p class="bad">Третий пропуск. Компания забрала грузовик вместе с орудиями</p>' : lz.result === 'late' ? `<p class="bad">На платёж за грузовик, ${lz.sum} $, не хватило. На третий раз его заберут</p>` : `<p>Платёж за грузовик <b>−${lz.sum} $</b>${lz.result === 'closed' ? ', кредит закрыт' : ''}</p>`;
    return `${panorama(t)}<div class="city"><header><div><h1>${T.name}</h1><p>${townAbout(s, t) ?? T.about}</p></div><div class="wallet"><b>${s.money} $</b><span class="${s.overdue ? 'bad' : ''}">долг ${s.debt} $${s.overdue ? ', просрочен' : ''}</span><span class="boss"><i class="sw" style="background:${FACTIONS[boss].color}"></i>Город держат: ${FACTIONS[boss].short}. Вы для них ${WARM[rep.name]} (${s.rep[boss]})</span><span>День ${s.day}, ${nightAt(s.time) ? 'ночь' : 'светло'}, ${SKY_NAME[s.sky]}</span></div></header>
      ${done.length || lease || (ch && ch.result !== 'none') ? `<div class="report">${done.map((d) => `<p>${d.late ? 'С опозданием' : d.night ? 'Готово, с ночной надбавкой' : 'Готово'}: ${esc(d.contract.title)} <b>+${d.pay} $</b></p>`).join('')}${ch?.result === 'paid' ? `<p>Платёж по долгу за прошедшие дни <b>−${ch.sum} $</b></p>` : ch?.result === 'late' ? `<p class="bad">На платёж ${ch.sum} $ не хватило. Штраф ${CFG.lateFee} $ к долгу</p>` : ''}${lease}</div>` : ''}
      ${s.stats.trips || !s.marks.includes('amos') || s.contracts.length ? '' : `<div class="report amos">${g.prologue.farewell ? `<p>${esc(g.prologue.farewell)}</p>` : ''}${PROLOGUE.tips.map((x) => `<p class="tip">${x}</p>`).join('')}</div>`}
      <nav>${TABS.map(([id, n]) => `<button data-act="tab:${id}" aria-pressed="${this.tab === id}">${n}${id === 'bar' && news ? ' <em>!</em>' : ''}</button>`).join('')}${btn('rest', nightAt(s.time) ? 'Ждать утра' : 'Ждать ночи')}${btn('journalOpen', 'Журнал')}${btn('skillsOpen', `Навыки${s.points ? ` (${s.points})` : ''}`)}</nav>
      <div class="panel">${this[this.tab](t)}</div>
      <footer><span>Прочность <b>${Math.round(v.hp)}/${sp.hp}</b></span><span>Топливо <b class="${v.fuel < 9 ? 'bad' : ''}">${v.fuel.toFixed(0)}/${sp.tank} л</b></span><span>Багажник <b>${used(s.trunk)}/${cellsOf(sp.grid)}</b></span><span>Металлолом <b>${s.scrap}</b></span><span>Запчасти <b>${stock(s, 'part')}</b></span>${fix ? btn('service', s.money >= fix ? `Обслужить всё за ${fix} $` : 'Обслужить на все деньги', s.money < 1, 'svc') : '<span class="ok">Машина готова</span>'}${btn('leave', 'Выехать на дорогу', false, 'main')}</footer></div>`;
  }
  /** Грузовик в кредит и заём у Братства: сколько осталось и когда придут. */
  private lenders() {
    const s = this.g.state, l = s.lease, b = s.loan, pay = (cmd: string, left: number) => `<div class="acts">${[...new Set([Math.min(50, left), left])].map((n) => btn(`${cmd}:${n}`, n === left ? `Закрыть, ${n} $` : `Внести ${n} $`, s.money < n)).join('')}</div>`;
    return `${l ? `<h3>Грузовик в кредит</h3><p>Осталось ${l.left} $, по ${CFG.credit.daily} $ за день.${l.missed ? ` <b class="bad">Пропущено платежей: ${l.missed}, на третьем заберут.</b>` : ''}</p>${pay('payLease', l.left)}` : ''}${b ? `<h3>Заём Братства</h3><p>Осталось ${b.left} $. ${loanLate(s) ? '<b class="bad">Срок вышел, сборщики уже в пути.</b>' : `Вернуть до конца дня ${b.until}.`}</p>${pay('payLoan', b.left)}` : ''}`;
  }
  private office(t: TownId) {
    const s = this.g.state, T = TOWNS[t], own = clerk(s, t), C = own ?? (t === 'port' && s.marks.includes('debt:paid') ? [T.clerk, '«Ноль долга, а я всё равно вас записываю. Привычка. Зайдёте в бар?»'] : [T.clerk, T.clerkLine]), F = office(s, t);
    return `<div class="split"><aside><div class="face">${portrait(t === 'port' ? 'clerkPort' : t === 'crown' ? 'clerkCrown' : s.marks.some((m) => m === 'doe:gone' || m === 'doe:sold') || F !== 'company' ? (F === 'british' ? 'clerkBrit' : F === 'prospectors' ? 'clerkFree' : 'clerkNew') : 'clerkWells')}</div><p class="who">${esc(C[0])}</p><p>${esc(C[1])}</p>
      <h3>Долг</h3><p>${s.debt > 0 ? `${s.overdue ? 'Платёж просрочен: ремонт в кредит закрыт. ' : ''}За каждый прошедший день Компания берёт ${CFG.debtPayment + echo(s, 'due')} $, но только когда вы въезжаете в город.${E.dueSum(s) ? ` Накопилось ${E.dueSum(s)} $.` : ''}` : 'Вы никому ничего не должны. Непривычно.'}</p><div class="acts">${[15, 50].filter((n) => s.debt > n).map((n) => btn(`pay:${n}`, `Внести ${n} $`, s.money < n)).join('')}${s.debt > 0 ? btn(`pay:${s.debt}`, `Погасить всё, ${s.debt} $`, s.money < s.debt) : ''}</div>${this.lenders()}</aside>
      <div class="list">${s.contracts.length ? `<h3>В работе</h3>${s.contracts.map((c) => `<div class="card taken"><div><b>${esc(c.title)}</b><p>${this.progress(c)}</p></div><b class="pay">${c.pay} $</b></div>`).join('')}` : ''}
      <h3>Предложения</h3><p class="small">Сдадите ночью, заплатят на ${Math.round(CFG.nightPay * 100)} % больше.</p>${E.openOffers(s, t).map((c) => `<div class="card"><div><small>${c.cls ? `<em class="cls">${c.cls === 'heavy' ? 'тяжёлая машина' : 'лёгкая машина'}</em> ` : ''}${TAGS[c.type]}${c.item ? `, ${ITEMS[c.item].name.toLowerCase()}: клеток ${area(c.item)}` : ''}${c.timeLeft ? `, ${Math.floor(c.timeLeft / 60)}:${String(c.timeLeft % 60).padStart(2, '0')} мин` : ''}</small><b>${esc(c.title)}</b><p>${esc(c.text)}${c.item && c.type !== 'express' ? ` Везти в ${TOWNS[c.to].name}.` : ''}</p></div>${c.item ? `<div class="pic">${art(c.item)}</div>` : ''}<b class="pay">${c.pay} $</b>${btn(`take:${c.id}`, 'Взять')}</div>`).join('') || '<p>Сегодня всё разобрали. Новые контракты появятся завтра.</p>'}${s.level < 2 ? '<p class="note">На 2-м уровне контора доверит охоту и сбор металла, а в баре предложат работу.</p>' : s.level < 3 ? '<p class="note">На 3-м уровне в баре предложат рискованную работу.</p>' : ''}</div></div>`;
  }
  /** Чем живёт рынок: новости, заказ и редкость дня. */
  private deals(t: TownId) {
    const s = this.g.state, o = s.orders[t], r = s.rare[t], cards: string[] = [], news: string[] = [];
    for (const n of running(s)) { const N = NEWS[n.id]!; news.push(`<p>${esc(N.text)} <span>${TOWNS[N.town].name}, до дня ${n.until}: ${keys(N.shift).map((g) => `${GOODS[g].name.toLowerCase()} <b class="${N.shift[g]! > 0 ? 'good' : 'bad'}">${N.shift[g]! > 0 ? '+' : '−'}${Math.abs(Math.round(N.shift[g]! * 100))} %</b>`).join(', ')}</span></p>`); }
    if (o) { const n = Math.min(o.n, count(s, o.good)); cards.push(`<div class="card"><div class="pic">${art(o.good)}</div><div><small>Особый заказ, до дня ${o.until}</small><b>${GOODS[o.good].name}, ${o.n} шт.</b><p>В багажнике ${n} из ${o.n}</p></div>${btn('order', `Сдать за ${o.pay} $`, n < o.n, 'main')}</div>`); }
    for (const id of techOf(s, t)) { const N = NAMED[id], f = N.from.slice(5) as FactionId; cards.push(`<div class="card named"><div class="pic">${art(N.item)}</div><div><small><i class="sw" style="background:${FACTIONS[f].color}"></i>${FACTIONS[f].short}: только для своих</small><b>${N.name}</b><p class="facts"><span class="good">${N.text}</span></p><p>${esc(N.story)}</p></div>${btn(`tech:${id}`, `Купить за ${N.price} $`, s.money < N.price!, 'main')}</div>`); }
    if (r) cards.push(`<div class="card named"><div class="pic">${art(r.id)}</div><div><small>Редкость дня</small><b>${itemName(r)}</b><p class="facts">${trimText(r.trim).map((x) => `<span class="good">${x}</span>`).join('')}</p></div>${btn('rare', `Купить за ${r.price} $`, s.money < r.price, 'main')}</div>`);
    return `${news.length ? `<div class="news">${news.join('')}</div>` : ''}${cards.length ? `<div class="deals">${cards.join('')}</div>` : ''}`;
  }
  private market(t: TownId) {
    const s = this.g.state, z = specOf(s).grid, c = this.sel?.item.uid ?? null, shop = this.side === 'shop', price = (i: Item): Mark => { const p = E.askPrice(s, t, i.id, i.trim); return { price: `${p} $`, off: s.money < p }; }, worth = (i: Item): Mark => (tied(i) ? {} : { price: `${E.bidPrice(s, t, i.id, i.trim)} $` });
    return `${this.deals(t)}<div class="bays"><section><div class="swap">${btn('side:shop', 'Прилавок', false, shop ? 'on' : '')}${btn('side:stash', `Полка в гараже${s.stash.length ? ` (${s.stash.length})` : ''}`, false, shop ? '' : 'on')}</div>${shop ? grid('shop', SHOP, COUNTER, c, price) : grid('stash', s.stash, STASH, c)}</section><section><div class="swap"><h3>Багажник <small>${used(s.trunk)} из ${cellsOf(z)} клеток</small></h3>${btn('tidy', 'Разложить плотнее')}</div>${grid('trunk', s.trunk, z, c, shop ? worth : undefined)}</section></div>${this.about()}`;
  }
  /** Машина, которую сейчас показывает подиум: своя, выбранная в каталоге или с примеренной деталью. */
  private tryOn(what?: string): VehicleState {
    const s = this.g.state, [cmd, x = '', y = ''] = (what ?? (this.pick ? `car:${this.pick}` : '')).split(':'), v = structuredClone(active(s)), fit = () => { const n = buildSpec(v).guns; v.guns.length = Math.min(v.guns.length, n); while (v.guns.length < n) v.guns.push(null); };
    if (cmd === 'car') return s.garage.find((c) => c.kind === x) ?? newVehicle(x as VehicleKind);
    if (cmd === 'up') { const k = x as UpgradeId; v.upgrades[k] = Math.min(UPGRADES[k].max, v.upgrades[k] + 1); }
    if (cmd === 'kit') v.kit = x as Kit;
    if (cmd === 'cab') v.cab = x as CabId;
    if (cmd === 'bed') { v.bed = x as BedId; fit(); }
    if (cmd === 'wheels') v.wheels = x as WheelId;
    if (cmd === 'paint') v.paint = x as PaintId;
    if (cmd === 'emblem') v.emblem = x as EmblemId;
    if (cmd === 'trophy') v.trophy = x as TrophyId;
    if (cmd === 'ram') v.ram = x as RamId;
    if (cmd === 'gadget') v.gadget = x as GadgetId;
    if (cmd === 'engine') v.engine = x as EngineId;
    if (cmd === 'gun') v.guns[+x] = y as GunId;
    return v;
  }
  private stand(what?: string) {
    const el = document.getElementById('stats'), s = this.g.state; if (!el) return;
    const v = this.tryOn(what), now = specOf(s), sp = buildSpec(v, perks(s)), same = v.kind === active(s).kind; this.cb.podium.show(v);
    const row = (name: string, a: number, b: number, max: number, unit = '') => { const d = Math.round(b - a); return `<div class="stat"><span>${name}</span><i class="bar"><i style="width:${Math.min(100, (b / max) * 100)}%"></i></i><b>${Math.round(b)}${unit}</b><em class="${d > 0 ? 'good' : 'bad'}">${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</em></div>`; };
    const html = `<h3>${sp.name} <small>${sp.class.toLowerCase()} класс${same ? '' : s.garage.some((c) => c.kind === v.kind) ? ', в гараже' : ', не куплен'}</small></h3><div class="stats">${row('Скорость', now.vmax, sp.vmax, 135, ' км/ч')}${row('Прочность', now.hp, sp.hp, 850)}${row('Тяга', now.accel * 10, sp.accel * 10, 90)}${row('Броня', now.armor, sp.armor, 9)}${row('Орудия', now.guns, sp.guns, 2)}${row('Багажник', cellsOf(now.grid), cellsOf(sp.grid), 70, ' кл.')}${row('Бак', now.tank, sp.tank, 75, ' л')}</div>`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  private garage(t: TownId) { return `<div class="hangar"><div class="stand"><div id="podium"></div><div id="stats"></div></div><div class="shelf">${this.cat ? `<div class="shelfhead">${btn('cat:', '← Каталоги')}<h3>${CATS.find(([c]) => c === this.cat)![1]}</h3></div>${this[this.cat](t)}` : this.menuOf()}</div></div>`; }
  private menuOf() {
    const s = this.g.state, v = active(s), sp = specOf(s), up = keys(UPGRADES).reduce((n, k) => n + v.upgrades[k], 0), max = keys(UPGRADES).reduce((n, k) => n + UPGRADES[k].max, 0);
    const K = v.kind as OwnKind, line: Record<Cat, string> = { cars: `В гараже машин: ${s.garage.length}`, cabs: CABS[K][v.cab].name, wheels: WHEELS[v.wheels].name, motors: ENGINES[v.engine].name, beds: `${BEDS[K][v.bed].name}, клеток ${cellsOf(sp.grid)}`, body: `Улучшений: ${up} из ${max}`, guns: v.guns.map((k) => (k ? WEAPONS[k].name : 'пустая площадка')).join(' и '), dash: v.dash?.length ? v.dash.map(itemName).join(', ') : 'Пусто', paint: PAINTS[v.paint ?? 'ochre'].name, ram: RAMS[v.ram].name, gear: GADGETS[v.gadget].name, kit: v.kit === 'none' ? 'Место свободно' : KITS[v.kit][0], service: `Прочность ${Math.round(v.hp)} из ${sp.hp}, топливо ${v.fuel.toFixed(0)} из ${sp.tank} л` };
    return `<h3>Каталоги</h3><div class="cats">${CATS.map(([c, n]) => `<button data-act="cat:${c}"><b>${n}</b><small>${line[c]}</small></button>`).join('')}</div>`;
  }
  private cars() {
    const s = this.g.state; return `${OWN.map((k) => { const i = s.garage.findIndex((v) => v.kind === k), b = VEHICLES[k], p = E.vehiclePrice(s, k), here = i === s.active; return `<section class="card col carcard${(this.pick ?? active(s).kind) === k ? ' here' : ''}" data-try="car:${k}"><small>${b.class} класс</small><b>${b.name}</b><p>${b.about}</p><div class="acts">${btn(`see:${k}`, 'На подиум')}${here ? '<span class="good">Вы за рулём</span>' : i >= 0 ? btn(`use:${i}`, 'Пересесть', false, 'main') : btn(`car:${k}`, `Купить за ${p} $`, s.money < p, 'main')}${i < 0 && k === 'medium' ? btn('lease', `В кредит, ${leaseSum(s)} $`, !!leaseRefuse(s)) : ''}</div>${i < 0 && k === 'medium' ? `<p class="small">${leaseRefuse(s) ?? `Кредит Компании: ${CFG.credit.daily} $ за каждый день, отдельно от отцовского долга. Три пропуска, и грузовик заберут`}</p>` : ''}${i < 0 && s.money < p ? `<i class="bar save"><i style="width:${(s.money / p) * 100}%"></i></i><p class="small">Накоплено ${s.money} из ${p} $</p>` : ''}</section>`; }).join('')}`;
  }
  private cabs() { return this.bodies('cab'); }
  private beds() { return this.bodies('bed'); }
  private wheels() { return this.bodies('wheels'); }
  private motors() { return this.bodies('engine'); }
  /** Каталог кабин, кузовов, колёс или двигателей. Купленное остаётся вашим и меняется бесплатно. */
  private bodies(what: E.Slot) {
    const s = this.g.state, v = active(s), K = v.kind as OwnKind, base = buildSpec({ ...v, tunes: {}, [what]: E.stockPart(K, what) }), sign = (n: number, u: string) => (Math.round(n) ? `<span class="${n > 0 ? 'good' : 'bad'}">${u} ${n > 0 ? '+' : '−'}${Math.abs(Math.round(n))}</span>` : '');
    return E.partList(K, what).map((id) => { const B = E.partDef(K, what, id), sp = buildSpec({ ...v, tunes: {}, [what]: id }), p = E.bodyPrice(s, what, id), on = v[what] === id, own = E.ownsBody(s, what, id);
      const facts = [sign(sp.vmax - base.vmax, 'скорость'), sign(sp.hp - base.hp, 'прочность'), sign(sp.armor - base.armor, 'броня'), what === 'bed' ? `<span>багажник ${sp.grid[0]} × ${sp.grid[1]}</span><span>${sp.guns > 1 ? 'два орудия' : 'одно орудие'}</span>` : '', what === 'wheels' ? landFacts(id as WheelId) : '', what === 'engine' ? motorFacts(id as EngineId) : '', what === 'ram' && id !== 'none' ? ramFacts(id as RamId) : ''].join('');
      return `<section class="card col${on ? ' here' : ''}" data-try="${what}:${id}"><b>${B.name}</b><p>${B.about}</p>${facts ? `<p class="facts">${facts}</p>` : ''}<div class="acts">${on ? '<span class="good">Стоит на машине</span>' : btn(`${what}:${id}`, own ? 'Поставить' : `Купить за ${p} $`, s.money < p, 'main')}</div></section>`; }).join('') + '<p class="note">Купленное остаётся у вас: менять его можно в любой день и бесплатно.</p>';
  }
  private body() {
    const s = this.g.state, v = active(s);
    return keys(UPGRADES).map((k) => { const c = E.upgradeCost(s, k); return `<div class="card" data-try="up:${k}"><div><b>${UPGRADES[k].name}</b> ${pips(v.upgrades[k], UPGRADES[k].max)}<p>${UPGRADES[k].effect}</p></div>${c ? btn(`up:${k}`, `${c.money} $${c.parts ? ` и ${c.parts} зап.` : ''}`, s.money < c.money || stock(s, 'part') < c.parts) : '<span class="dim">предел</span>'}</div>`; }).join('') + this.tunes() + `<p class="note">Запчасти снимают с подбитых машин. У вас: ${stock(s, 'part')}.</p>`;
  }
  /** Доработки стоящих деталей и орудий. */
  private tunes() {
    const s = this.g.state, v = active(s), K = v.kind as OwnKind, room = E.tuneRoom(s), spots: [E.TuneSpot, string][] = [...v.guns.flatMap((k, i): [E.TuneSpot, string][] => (k ? [[`gun:${i}`, itemName({ id: k, trim: v.trims?.[i] ?? undefined })]] : [])), ['cab', CABS[K][v.cab].name], ['bed', BEDS[K][v.bed].name], ['wheels', WHEELS[v.wheels].name], ['engine', ENGINES[v.engine].name]];
    return `<h3>Доработки</h3><p class="note">На каждую деталь помещается не больше ${room}. Снять доработку нельзя, она остаётся на детали.</p>` + spots.map(([spot, name]) => { const l = E.tuneList(s, spot), n = l.filter((t) => t.on).length; return `<div class="card col"><b>${esc(name)}</b> ${pips(n, room)}<div class="tunes">${l.map((t) => `<div><span><b>${TUNES[t.id].name}</b><small>${TUNES[t.id].text}</small></span>${t.on ? '<span class="good">сделано</span>' : btn(`tune:${spot}:${t.id}`, `${t.money} $ и ${t.parts} зап.`, n >= room || s.money < t.money || stock(s, 'part') < t.parts)}</div>`).join('')}</div></div>`; }).join('');
  }
  /** Приборы и обереги: по две розетки на машину. */
  private dash() {
    const s = this.g.state, v = active(s), spare = [...s.trunk, ...s.stash].filter((i) => ITEMS[i.id].kind === 'gear'), card = (i: { id: ItemId; trim?: Trim }, b: string) => `<div class="card${i.trim?.named ? ' named' : ''}"><div class="pic">${art(i.id)}</div><div><b>${itemName(i)}</b><p class="facts">${trimText(i.trim).map((x) => `<span class="good">${x}</span>`).join('')}</p>${i.trim?.named ? `<p>${NAMED[i.trim.named].story}</p>` : ''}</div>${b}</div>`;
    return `<h3>Стоит: ${v.dash?.length ?? 0} из ${E.DASH}</h3>${(v.dash ?? []).map((d, i) => card(d, btn(`dashOff:${i}`, 'Снять'))).join('') || '<p class="note">Две розетки, и обе пустые.</p>'}<h3>В багажнике и на полке</h3>${spare.map((i) => card(i, btn(`dashOn:${i.uid}`, 'Поставить', (v.dash?.length ?? 0) >= E.DASH))).join('') || '<p class="note">Приборы снимают с подбитых машин, а обереги с историей лежат в тайниках, на базах и у известных людей.</p>'}`;
  }
  private paint() {
    const s = this.g.state, v = active(s), won = trophies(s), sw = (c: string) => `<i class="sw big" style="background:${c}"></i>`;
    return `<h3>Краска</h3><div class="swatches">${keys(PAINTS).map((p) => { const c = E.paintPrice(s, p), on = (v.paint ?? 'ochre') === p; return `<button data-act="paint:${p}" data-try="paint:${p}" aria-pressed="${on}"${!on && s.money < c ? ' disabled' : ''}>${sw(PAINTS[p].main)}${sw(PAINTS[p].dark)}<b>${PAINTS[p].name}</b><small>${on ? 'сейчас' : c ? `${c} $` : 'ваша'}</small></button>`; }).join('')}</div>
      <h3>Флаг</h3><div class="swatches">${keys(EMBLEMS).map((e) => `<button data-act="emblem:${e}" data-try="emblem:${e}" aria-pressed="${(v.emblem ?? 'none') === e}">${flag(e)}<b>${EMBLEMS[e].name}</b></button>`).join('')}</div>
      <h3>Трофеи</h3>${keys(TROPHIES).map((t) => { const on = (v.trophy ?? 'none') === t, ok = t === 'none' || won.includes(t); return `<div class="card${ok ? '' : ' dimmed'}" data-try="${ok ? `trophy:${t}` : ''}"><div><b>${TROPHIES[t].name}</b><p>${TROPHIES[t].about}</p></div>${on ? '<span class="good">на машине</span>' : ok ? btn(`trophy:${t}`, 'Повесить') : ''}</div>`; }).join('')}`;
  }
  private ram() { return this.bodies('ram') + '<p class="note">Удар зависит от скорости и от того, кто тяжелее. Бейте носом в борт.</p>'; }
  private gear() { return this.bodies('gadget') + '<p class="note">Работает правой кнопкой мыши или Q. Ставится что-то одно, запас пополняют в «Ремонте и запасах».</p>'; }
  private kit() {
    const s = this.g.state, v = active(s);
    return keys(KITS).map((k) => { const c = E.kitCost(s, k); return `<div class="card" data-try="kit:${k}"><div><b>${KITS[k][0]}</b><p>${KITS[k][1]}</p></div>${v.kit === k ? '<span class="dim">стоит</span>' : btn(`kit:${k}`, `${c} $`, s.money < c)}</div>`; }).join('') + '<p class="note">Помещается что-то одно.</p>';
  }
  private guns() {
    const s = this.g.state, v = active(s), sp = specOf(s);
    const spare = [...s.trunk, ...s.stash].filter((i) => ITEMS[i.id].kind === 'gun'), facts = (k: GunId) => { const w = WEAPONS[k], n = w.power * w.pellets; return `<p class="facts"><span>урон ${Math.round(n)}</span><span>в секунду ${Math.round(n / w.interval)}</span><span>дальность ${w.range} м</span></p>`; };
    return Array.from({ length: sp.guns }, (_, i) => { const cur = v.guns[i]; return `<div class="shelfhead slot"><h3>${sp.guns > 1 ? (i ? 'Площадка над кузовом' : 'Крыша кабины') : 'Башня'}: ${cur ? itemName({ id: cur, trim: v.trims?.[i] ?? undefined }) : 'пусто'}</h3>${cur ? btn(`off:${i}`, 'Снять') : ''}</div>${spare.map((k) => `<div class="card taken" data-try="gun:${i}:${k.id}"><div class="pic">${art(k.id)}</div><div><b>${itemName(k)}</b>${k.trim ? `<p class="facts">${trimText(k.trim).map((x) => `<span class="good">${x}</span>`).join('')}</p>` : ''}<p>${s.trunk.includes(k) ? 'Лежит в багажнике' : 'Лежит на полке'}</p></div>${btn(`fit:${i}:${k.uid}`, 'Поставить')}</div>`).join('')}${keys(WEAPONS).filter((k): k is GunId => k !== 'mine' && (k !== cur || !!v.trims?.[i])).map((k) => { const c = E.gunPrice(s, k); return `<div class="card" data-try="gun:${i}:${k}"><div><b>${WEAPONS[k].name}</b><p>${WEAPONS[k].about}</p>${facts(k)}</div>${btn(`gun:${i}:${k}`, `${c} $`, s.money < c)}</div>`; }).join('')}`; }).join('') + '<p class="note">Снятое орудие ложится в багажник, а если там тесно, на полку в гараже. Патроны к новому орудию продаются в «Ремонте и запасах».</p>';
  }
  /** Длина большой дороги в километрах. */
  private way() { const m = this.g.terrain.roads[0]!; return (m.pts.length * m.step) / 1000; }
  private service(t: TownId) {
    const s = this.g.state, v = active(s), sp = specOf(s), cost = E.repairCost(s), need = sp.tank - v.fuel, fp = E.fuelPrice(s, t), fuel = Math.min(s.money, Math.ceil(need * fp));
    return `<div class="card"><div><b>Ремонт</b><p>${cost ? (s.money < cost && !s.overdue ? 'Недостающее запишут в долг' : 'Корпус, двигатель, колёса и орудия') : 'Чинить нечего'}</p></div>${btn('repair', cost ? `${cost} $` : 'Цела', !cost || (s.overdue && s.money < 1))}</div>
      <div class="card"><div><b>Топливо</b><p>${v.fuel.toFixed(0)} из ${sp.tank} л, на рейс уходит около ${Math.max(1, Math.round(this.way() * sp.burn * 1.15))} л</p></div>${btn('fuel', need < 0.5 ? 'Полный' : `${Math.max(1, fuel)} $`, need < 0.5 || s.money < 1)}</div>
      ${keys(AMMO).map((k) => { const A = AMMO[k], p = E.ammoPrice(s, k), use = E.usesAmmo(v, k); return use ? `<div class="card"><div><b>${A.name}</b><p>${v.ammo[k]} из ${ammoMax(k)}, пачка ${A.pack}</p></div>${btn(`ammo:${k}`, `${p} $`, s.money < p || v.ammo[k] >= ammoMax(k))}</div>` : ''; }).join('')}`;
  }
}
