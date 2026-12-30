/** Машина и вещи: слева слоты и багажник, справа торговля, добыча или склад. Один и тот же экран в городе и в дороге. */
import type { Game } from '../sim/game';
import { CFG, heavyGun, EMBLEMS, ENGINES, FACTIONS, GOODS, MAKES, NAMED, NEWS, OWN, PAINTS, QUESTS, RAMS, TOWNS, TROPHIES, TUNES, UPGRADES, VEHICLES, WEAPONS, WHEELS, keys, type EmblemId, type EngineId, type FactionId, type GoodId, type GunId, type NamedId, type PaintId, type QuestId, type RamId, type TownId, type TrophyId, type TuneId, type UpgradeId, type VehicleKind, type WheelId } from '../sim/data';
import { dps } from '../sim/combat';
import * as E from '../sim/economy';
import { gunText, itemName, quality, trimText, weaponOf, type Trim } from '../sim/gear';
import { DEPOT, STASH, active, buildSpec, count, depot, holds, newVehicle, perks, specOf, stock, tied, trophies, within, type Kit, type VehicleState } from '../sim/state';
import { ITEMS, fits, qty, repack, spin, turns, used, type Item, type ItemId, type Size } from '../sim/trunk';
import { fillOrder, running } from '../sim/ledger';
import { holder, makerOf } from '../sim/echo';
import { PADLOCK, art, grid, shade, type Held, type Mark } from './cells';
import { esc } from './hud';
import { caps, device, pad } from './keys';
import { glyph, type Glyph } from './glyphs';
import type { Focus, Podium } from '../render/podium';

/** Цвет названия: редкость у орудий, золото у именных приборов. */
const tint = (i: { id: ItemId; trim?: Trim }) => (ITEMS[i.id].kind === 'gun' ? `q${quality(i.trim)}` : i.trim?.named ? 'rare' : '');
/** Машина на витрине стоит без орудий. */
const BARE = [null, null];
const cellsOf = ([w, h]: Size) => w * h;
export const btn = (act: string, label: string, off = false, cls = '') => `<button data-act="${act}" class="${cls}"${off ? ' disabled' : ''}>${label}</button>`;
export const pips = (n: number, max: number) => `<span class="pips" aria-label="${n} из ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
/** Чем колесо отличается на деле: слова и полоски, без таблиц. */
const five = (n: number) => pips(Math.max(1, Math.min(5, Math.round(n))), 5);
const landFacts = (id: WheelId) => { const w = WHEELS[id]; return `<span>дорога ${five(w.grip[0]! * 5 - 0.2)}</span><span>поле ${five((w.grip[1]! * w.top[1]!) * 2.8)}</span><span>грязь ${five((w.grip[2]! * w.top[2]!) * 1.2)}</span><span>живучесть ${five(w.tough * 1.5)}</span>`; };
/** На сколько процентов вырастет или упадёт расход топлива. */
const thirst = (k: number) => (Math.round(k * 100) ? `<span class="${k > 0 ? 'bad' : 'good'}">расход ${k > 0 ? '+' : '−'}${Math.abs(Math.round(k * 100))} %</span>` : '');
const motorFacts = (id: EngineId) => { const e = ENGINES[id]; return `<span>разгон с места ${five(5 - e.spool * 1.4)}</span><span>тяга с грузом ${five((e.pull - e.load * 0.5) * 4.2)}</span><span>экономия ${five(6.4 - e.burn * 3.6)}</span>${e.fire ? '<span class="bad">может загореться</span>' : '<span class="good">не горит</span>'}`; };

const ramFacts = (id: RamId) => { const r = RAMS[id]; return `<span>урон врагу ${five(r.deal * 2.2)}</span><span>защита носа ${five((1.2 - r.take) * 5)}</span>${r.part > 1 ? '<span class="good">рвёт колёса</span>' : ''}${r.push ? '<span class="good">отбрасывает</span>' : ''}`; };

/** Флаг из тех же клеток, что рисуются на машине. */
const flag = (e: EmblemId) => { const E = EMBLEMS[e]; return `<svg viewBox="0 0 7 7" class="flag" aria-hidden="true"><rect width="7" height="7" fill="${e === 'none' ? '#b9a878' : E.cloth}"/>${(E.map as string[]).map((r, y) => [...r].map((c, x) => (c === 'X' ? `<rect x="${x + 1}" y="${y + 1}" width="1.02" height="1.02" fill="${E.color}"/>` : '')).join('')).join('')}</svg>`; };


/** Прилавки: по одному образцу каждого предмета, разложенному по тем же клеткам. */
const shelf = (l: ItemId[], base: number, size: Size): Item[] => repack(l.map((id, i) => ({ uid: base - i, id, x: 0, y: 0, rot: 0 })), size)!;
const GOODS_SIZE: Size = [10, 3], WARES = shelf(E.SHELF, -100, GOODS_SIZE);
type Page = 'goods' | 'guns' | 'gears' | 'parts' | 'cars' | 'work' | 'stash' | 'sold';
/** Разделы гаража: каждый про одно дело, и слева стоит только то, что для этого дела нужно. Решение по отзыву. */
const PAGES: [Page, string, Glyph][] = [['goods', 'Товары', 'goods'], ['guns', 'Орудия', 'gun'], ['gears', 'Приборы', 'gadget'], ['parts', 'Детали', 'part'], ['work', 'Мастерская', 'work'], ['cars', 'Машины', 'car'], ['stash', 'Склад', 'stash'], ['sold', 'Вернуть', 'sold']];
/** Что стоит слева: один багажник, машина с орудиями и багажником или машина с деталями и характеристиками. */
type Side = 'cargo' | 'arms' | 'parts' | 'view';
const SIDE: Record<Page, Side> = { goods: 'cargo', stash: 'cargo', sold: 'cargo', guns: 'arms', gears: 'arms', parts: 'parts', work: 'view', cars: 'view' };
/** Подробная подсказка раздела: её открывает кнопка с вопросом. */
const HELP: Record<Page, string> = {
  goods: 'Товар дешевле там, где его делают. Купите его здесь и продайте в другом городе: на карточке товара видно, где заплатят больше.',
  guns: 'Завтра здесь будут другие орудия. Чем реже орудие, тем больше у него хороших свойств. Редкие продают тем, кому доверяют хозяева города, а именные орудия фракции только её друзьям.',
  gears: 'Прибор ставят на машину, мест для них два. Каждый улучшает что-то одно. Завтра здесь будут другие приборы, а именные приборы фракции лежат всегда.',
  parts: 'Купленная деталь остаётся вашей, менять её потом можно бесплатно. Наведите курсор на деталь, и машина покажет, как она встанет.',
  work: 'Улучшения действуют на всю машину. Доработка остаётся на своей детали, снять её нельзя.',
  cars: 'Новую машину продают без орудий. Свои орудия можно переставить сразу после покупки. Машины фракций продают только в городах этих фракций.',
  stash: 'Орудия, приборы и запчасти доступны на складе в любом городе. Товар лежит там, где вы его оставили.',
  sold: 'Проданное можно вернуть за те же деньги, пока вы не уехали.',
};
type Shelf = E.Slot | 'kit';
const SHELVES: [Shelf, string][] = [['cab', 'Кабина'], ['bed', 'Кузов'], ['wheels', 'Колёса'], ['engine', 'Двигатель'], ['ram', 'Таран'], ['gadget', 'Оснастка'], ['kit', 'Навесное']];
type Job = 'body' | 'tunes' | 'paint';
const JOBS: [Job, string][] = [['body', 'Улучшения'], ['tunes', 'Доработки'], ['paint', 'Покраска']];
const KITS: Record<Kit, [string, string]> = { none: ['Ничего', 'Лишний вес остаётся в гараже.'], tank: ['Дополнительный бак', 'Бак больше в полтора раза. Висит снаружи: если в него попасть, он может взорваться, и урон будет впятеро больше.'], rack: ['Багажник на крыше', 'Ещё один ряд клеток.'] };
/** Рисунки того, что на машине толком не видно. */
const svg = (x: string) => `<svg viewBox="0 0 80 56" aria-hidden="true">${x}</svg>`;
const ICON: Record<string, string> = {
  petrol: svg('<path d="M14 22h44v22H14z" fill="#5a6468"/><path d="M20 10h7v12h-7zM33 10h7v12h-7zM46 10h7v12h-7z" fill="#8d9a9c"/><path d="M58 28h9v11h-9z" fill="#b98d3e"/><circle cx="14" cy="34" r="9" fill="#2b2f31"/><circle cx="14" cy="34" r="3" fill="#b98d3e"/><path d="M20 8h33" stroke="#c2492c" stroke-width="4"/>'),
  diesel: svg('<path d="M12 16h50v29H12z" fill="#4d5a45"/><path d="M12 24h50M12 34h50" stroke="#36402f" stroke-width="3"/><path d="M52 6h7v12h-7z" fill="#2b2f31"/><circle cx="66" cy="33" r="10" fill="#2b2f31"/><circle cx="66" cy="33" r="4" fill="#8d9a9c"/><path d="M18 8h22v8H18z" fill="#6d7a62"/>'),
  steam: svg('<rect x="10" y="17" width="48" height="24" rx="12" fill="#b5673a"/><path d="M22 17v24M34 17v24M46 17v24" stroke="#d9a441" stroke-width="3"/><path d="M44 4h8v14h-8z" fill="#2b2f31"/><circle cx="65" cy="38" r="11" fill="none" stroke="#8d9a9c" stroke-width="5"/><path d="M24 40l41-2" stroke="#d9dfdc" stroke-width="4"/><circle cx="20" cy="10" r="5" fill="#efe5cf"/>'),
  none: svg('<path d="M22 40L58 16M22 16l36 24" stroke="#8a7a5a" stroke-width="4" opacity=".55"/>'),
  mines: svg('<circle cx="28" cy="32" r="14" fill="#2b2f31"/><circle cx="28" cy="32" r="5" fill="#c2492c"/><path d="M28 14v-4M10 32H6M50 32h-4M28 50v3" stroke="#8d9a9c" stroke-width="4"/><circle cx="58" cy="38" r="10" fill="#3e484b"/><circle cx="58" cy="38" r="4" fill="#c2492c"/>'),
  boost: svg('<g transform="translate(20 2)"><rect x="16" y="14" width="30" height="9" rx="3" fill="#b87333"/><rect x="16" y="29" width="30" height="9" rx="3" fill="#b87333"/><path d="M16 13l-6-2v15l6-2zM16 28l-6-2v15l6-2z" fill="#2b2f31"/><path d="M9 18.5l-8-4 4 4-4 4zM9 33.5l-8-4 4 4-4 4z" fill="#ff9a3c"/><path d="M24 11h5v30h-5z" fill="#c9a15c"/></g>'),
  smoke: svg('<path d="M12 30h20v16H12z" fill="#4d5a45"/><path d="M32 34h8v8h-8z" fill="#2b2f31"/><circle cx="50" cy="32" r="11" fill="#d8d6cc"/><circle cx="62" cy="22" r="10" fill="#bdbbb0"/><circle cx="47" cy="18" r="9" fill="#e9e7dd"/>'),
  oil: svg('<path d="M14 22h28v22H14z" fill="#b98d3e"/><path d="M42 26l22-10" stroke="#8d9a9c" stroke-width="5"/><path d="M22 22v-8h12v8" fill="none" stroke="#6d4a20" stroke-width="4"/><path d="M66 20c5 8 5 13 0 13s-5-5 0-13z" fill="#23211d"/><ellipse cx="58" cy="47" rx="16" ry="4" fill="#23211d"/>'),
  patch: svg('<path d="M12 18h56v28H12z" fill="#7a2a17"/><path d="M30 18v-7h20v7" fill="none" stroke="#c9cfca" stroke-width="4"/><path d="M36 24h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="#efe5cf"/>'),
  tank: svg('<rect x="12" y="14" width="56" height="28" rx="12" fill="#5c6b4a"/><path d="M26 14v28M54 14v28" stroke="#b98d3e" stroke-width="4"/><path d="M36 7h9v7h-9z" fill="#2b2f31"/>'),
  rack: svg('<path d="M10 40h60M10 24h60M16 24v16M32 24v16M48 24v16M64 24v16" stroke="#8d9a9c" stroke-width="4"/><path d="M20 10h18v14H20z" fill="#bb9156"/><path d="M41 14h20v10H41z" fill="#7a5626"/>'),
};
/** Места вокруг машины, от носа к корме. Левый столбец и правый. */
interface Place { id: string; name: string }

export interface Host { g: Game; open: string | null; town: boolean; podium: Podium; render: () => void; sound: (n: 'click' | 'coin' | 'no') => void }
export class Bay {
  sel: Held | null = null; page: Page = 'goods'; private shelf: Shelf = 'cab'; private job: Job = 'body'; private bin: 'stash' | 'depot' = 'stash'; /** Открыта ли подробная подсказка. */ private help = false; /** Выбранная карточка справа: «cab:heavy», «kit:tank», «car:medium». */ private pick: string | null = null; /** Машина, продажу которой осталось подтвердить. */ private sure = -1; private tip = document.createElement('div');
  constructor(private h: Host) { this.tip.id = 'tip'; this.tip.hidden = true; document.body.append(this.tip); }
  choose(h: Held) { this.sel = h; this.pick = null; }
  reset() { this.sel = null; this.pick = null; this.sure = -1; }

  // ---------- где что лежит ----------
  grid(n: string): { list: Item[]; size: Size } | null {
    const s = this.h.g.state, l = this.h.g.loot; if (n === 'trunk') return { list: s.trunk, size: specOf(s).grid }; if (n === 'stash') return { list: s.stash, size: STASH }; if (n === 'depot') return { list: depot(s), size: DEPOT };
    if (n === 'goods') return { list: WARES, size: GOODS_SIZE }; if (n === 'guns') return { list: E.rack(s, this.h.g.town), size: E.RACK }; if (n.startsWith('slot:')) { const i = this.inSlot(n.slice(5)); return i ? { list: [i], size: [6, 6] } : null; }
    return n === 'loot' && l ? { list: l.items, size: l.size } : null;
  }
  /** Что стоит в слоте, как предмет, который можно взять мышью. */
  private inSlot(slot: string): Item | null {
    const v = active(this.h.g.state), [k, n] = slot.split(':') as [string, string], i = +n; if (k === 'gun' && v.guns[i]) return { uid: -500 - i, id: v.guns[i]!, x: 0, y: 0, rot: 0, trim: v.trims?.[i] ?? undefined };
    const d = k === 'dash' ? v.dash?.[i] : null; return d ? { uid: -600 - i, id: d.id, x: 0, y: 0, rot: 0, trim: d.trim } : null;
  }
  shop(n: string) { return n === 'goods' || n === 'guns'; }
  /** Подходит ли предмет к слоту. */
  suits(id: ItemId, slot: string) { const k = ITEMS[id].kind; return slot === 'car' ? k === 'gun' || k === 'gear' : k === 'gun' ? slot.startsWith('gun') && +slot.slice(4) < specOf(this.h.g.state).guns : k === 'gear' && slot.startsWith('dash'); }
  /** Куда уходит предмет по двойному щелчку. */
  private across(from: string): string { if (from !== 'trunk') return 'trunk'; if (this.h.open === 'loot') return 'loot'; if (!this.h.town) return ''; return this.page === 'stash' ? 'stash' : 'goods'; }
  /** Куда встанет орудие само: на пустое место, а если его нет, вместо более слабого. */
  private freeGun() {
    const v = active(this.h.g.state), l = Array.from({ length: specOf(this.h.g.state).guns }, (_, k) => (v.guns[k] ? dps(weaponOf(v.guns[k]!, v.trims?.[k]), VEHICLES.bull.armor) : -1)); return Math.max(0, l.indexOf(Math.min(...l)));
  }
  /** Правая кнопка: орудие и прибор сразу встают на машину, снятое ложится в багажник, товар покупается или перекладывается. */
  use(h: Held) { const k = ITEMS[h.item.id].kind; this.move(h, (k === 'gun' || k === 'gear') && !tied(h.item) && !h.from.startsWith('slot:') ? 'car' : undefined); }

  /** Как назвать быструю кнопку для этой вещи. */
  useName(h: Held): string {
    const k = ITEMS[h.item.id].kind, rig = (k === 'gun' || k === 'gear') && !tied(h.item); if (h.from.startsWith('slot:')) return 'снять'; if (this.shop(h.from)) return rig ? 'купить и поставить' : 'купить'; if (rig) return 'поставить';
    const to = this.across(h.from); return !to || (tied(h.item) && to !== 'trunk') ? '' : to === 'goods' ? 'продать' : to === 'loot' ? 'выложить' : to === 'stash' ? 'на склад' : 'забрать';
  }

  /** Любое перемещение: покупка, продажа, склад, добыча, установка на машину и снятие. */
  move(h: Held, to = this.across(h.from), at?: E.Place) {
    const g = this.h.g, s = g.state, t = g.town, uid = h.item.uid, id = h.item.id, road = !this.h.town; let ok = false, coin = false; this.pick = null;
    if (to === 'car') to = ITEMS[id].kind === 'gun' ? `slot:gun:${this.freeGun()}` : `slot:dash:${Math.min(E.DASH - 1, active(s).dash?.length ?? 0)}`;
    // Товары лежат отдельно, в своём городе.
    if (to === 'stash' || to === 'depot') { to = ITEMS[id].kind === 'good' ? 'depot' : 'stash'; this.bin = to as 'stash' | 'depot'; }
    if (this.shop(to) && this.shop(h.from)) return this.h.render();
    const place = at && { x: at.x, y: at.y, rot: at.rot }, both = (f: (p?: E.Place) => boolean) => (!!place && f(place)) || f(), done = () => { this.h.sound(ok ? (coin ? 'coin' : 'click') : 'no'); this.h.render(); };
    if (to.startsWith('slot:')) {
      const slot = to.slice(5), n = +slot.split(':')[1]!; if (h.from === to) return this.h.render(); if (!this.suits(id, slot)) { g.note(ITEMS[id].kind === 'gun' ? 'Орудие ставится на крышу или на площадку кузова' : ITEMS[id].kind === 'gear' ? 'Приборы ставятся в розетки' : 'Это не ставится на машину', 'bad'); return done(); }
      if (h.from.startsWith('slot:')) return this.h.render();
      if (h.from === 'guns') { ok = coin = E.buyArm(s, t, uid, n); if (!ok) g.note(this.shut(h.item) ?? 'Не хватает денег', 'bad'); }
      else { const lists = road ? [s.trunk, ...(g.loot ? [g.loot.items] : [])] : [s.trunk, s.stash], where = road ? 'trunk' : 'any', spare = h.from === 'loot' && g.loot ? { list: g.loot.items, size: g.loot.size } : undefined; if (ITEMS[id].kind === 'gun') ok = E.mountItem(s, n, uid, lists, where, spare); else { if (active(s).dash?.[n]) E.dropDash(s, n, where, undefined, spare); ok = E.setDash(s, uid, lists); } if (!ok) g.note(road ? 'Снятое не помещается в багажник' : 'Снятое некуда положить', 'bad'); }
      if (ok) { const now = this.inSlot(slot); this.sel = now ? { from: to, item: now } : null; g.refit(); } return done();
    }
    if (h.from.startsWith('slot:')) {
      if (this.shop(to)) { g.note('Сначала снимите в багажник', 'bad'); return done(); } if (to !== 'trunk' && to !== 'stash') return this.h.render();
      const [k, n] = h.from.slice(5).split(':') as [string, string], off = (w: E.Where, p?: E.Place) => (k === 'gun' ? E.unmount(s, +n, w, p) : E.dropDash(s, +n, w, p)); ok = both((p) => off(to as E.Where, p)); if (!ok) g.note('Не помещается', 'bad'); else { this.sel = null; g.refit(); } return done();
    }
    const a = this.grid(h.from), b = this.grid(to); if (!a || !b) return;
    if (h.from === to) ok = !!place && E.moveItem(a.list, b.list, b.size, uid, place);
    else if (this.shop(h.from)) { ok = to === 'trunk' && both((p) => (h.from === 'guns' ? E.buyArm(s, t, uid, 'trunk', p) : E.buyItem(s, t, id, p))); coin = ok; if (!ok) g.note(h.from === 'guns' && this.shut(h.item) ? this.shut(h.item)! : s.money < E.askPrice(s, t, id, h.item.trim) ? 'Не хватает денег' : 'Не хватает места в багажнике', 'bad'); }
    else if (to !== 'trunk' && tied(h.item)) g.note(h.item.quest ? 'Это нужно по заданию' : 'Чужой груз не продают и не выкладывают', 'bad');
    else if (this.shop(to)) { if (h.from === 'trunk') ok = coin = E.sellItem(s, t, uid); }
    else if (h.from === 'loot') { ok = both((p) => g.lootTake(uid, p)); if (!ok) g.note('Не помещается. Выложите лишнее или поверните предметы', 'bad'); }
    else if (to === 'loot') ok = both((p) => g.lootLeave(uid, p));
    else { ok = both((p) => E.moveItem(a.list, b.list, b.size, uid, p)); if (!ok) g.note('Не помещается', 'bad'); }
    if (ok) { const now = b.list.find((i) => i.uid === uid); this.sel = this.shop(to) ? null : now ? { from: to, item: now } : this.shop(h.from) ? this.sel : null; if (this.h.open !== 'loot') g.refit(); }
    done();
  }
  /** Ставит деталь, которую бросили на машину или выбрали двойным щелчком. Машину так можно только сменить: покупают кнопкой. */
  part(key: string) { this.pick = key; const [k, id] = key.split(':') as [string, string]; if (k === 'car') { const i = this.h.g.state.garage.findIndex((c) => c.kind === id); if (i >= 0 && i !== this.h.g.state.active) return `use:${i}`; return null; } return key; }

  /** Команды этой половины экрана. undefined значит, что команда не наша. */
  act(cmd: string, x: string, y: string, a: string): boolean | null | undefined {
    const g = this.h.g, s = g.state, t = g.town; let ok: boolean | null = null;
    switch (cmd) {
      case 'page': this.page = x as Page; this.reset(); return null;
      case 'shelf': this.shelf = x as Shelf; this.page = 'parts'; this.reset(); return null;
      case 'bin': this.bin = x as 'stash' | 'depot'; this.reset(); return null;
      case 'help': this.help = !this.help; this.sel = null; this.pick = null; return null;
      case 'job': this.job = x as Job; this.page = 'work'; this.reset(); return null;
      case 'pick': this.pick = a.slice(5); this.sel = null; this.sure = -1; return null;
      case 'slot': {
        const k = `${x}${y ? `:${y}` : ''}`, now = this.inSlot(k); this.pick = null; this.sel = now ? { from: `slot:${k}`, item: now } : null;
        if (this.h.town) { if (x === 'gun' || x === 'dash') { if (!now) this.page = x === 'gun' ? 'guns' : this.pages().some(([p]) => p === 'gears') ? 'gears' : 'stash'; } else { this.page = 'parts'; this.shelf = x as Shelf; this.pick = `${x}:${active(s)[x as E.Slot]}`; } } else if (!now && x !== 'gun' && x !== 'dash') this.pick = `${x}:${active(s)[x as E.Slot]}`;
        return null;
      }
      case 'order': ok = fillOrder(s, t); g.refit(); return ok;
      case 'gear': { const to = E.buyGear(s, t, +x); ok = !!to; g.note(to === 'dash' ? 'Прибор стоит на машине' : to === 'trunk' ? 'Прибор в багажнике: сначала освободите место на машине' : to === 'stash' ? 'Прибор на складе: сначала освободите место на машине' : 'Не хватает денег или места', ok ? 'good' : 'bad'); g.refit(); return ok; }
      case 'fill': { const id = this.sel?.item.id; if (!id) return null; ok = false; while (E.buyItem(s, t, id)) ok = true; if (!ok) g.note('Не хватает денег или места', 'bad'); g.refit(); return ok; }
      case 'dump': { const id = this.sel?.item.id; ok = false; for (const i of s.trunk.filter((k) => k.id === id && !tied(k))) ok = E.sellItem(s, t, i.uid) || ok; this.sel = null; g.refit(); return ok; }
      case 'one': ok = !!this.sel && E.sellItem(s, t, this.sel.item.uid, 1); g.refit(); return ok;
      case 'split': { const h = this.sel, b = h && this.grid(h.from); if (!h || !b) return null; ok = E.split(s, b.list, b.size, h.item.uid); if (!ok) g.note('Нет свободного места', 'bad'); return ok ? null : false; }
      case 'turn': { const h = this.sel, b = h && this.grid(h.from); if (!h || !b) return null; const r = spin(h.item.id, h.item.rot + 1); return turns(h.item.id) > 1 && [[0, 0], [-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [-2, 0], [0, -2]].some(([p, q]) => fits(b.list, b.size, h.item.id, h.item.x + p!, h.item.y + q!, r, h.item.uid) && E.moveItem(b.list, b.list, b.size, h.item.uid, { x: h.item.x + p!, y: h.item.y + q!, rot: r })) ? null : false; }
      case 'tidy': ok = E.tidy(s) ? null : false; this.sel = null; return ok;
      case 'repair': { const r = E.repair(s); if (r === 'part') g.note('Починили на все деньги, но не до конца'); return r !== 'no'; }
      case 'fuel': return E.refuel(s, t) > 0;
      case 'up': ok = E.buyUpgrade(s, x as UpgradeId, g.town); g.refit(); return ok;
      case 'kit': ok = E.setKit(s, x as Kit); if (!ok) g.note('Не хватает денег, или груз не поместится', 'bad'); g.refit(); return ok;
      case 'cab': case 'bed': case 'wheels': case 'engine': case 'ram': case 'gadget': { const p = E.bodyPrice(s, cmd, x as E.PartId); if (active(s)[cmd] === x) return null; ok = E.setBody(s, cmd, x as E.PartId, t); const no = cmd === 'engine' && E.engineLock(s, x as E.PartId, t); if (!ok) g.note(no ? no : s.money < p ? 'Не хватает денег' : 'Груз не поместится. Сначала освободите багажник', 'bad'); else if (!p) ok = null; g.refit(); return ok; }
      case 'car': { const no = this.why(a), V = VEHICLES[x as VehicleKind]; ok = E.buyVehicle(s, x as VehicleKind, t); g.refit(); g.note(ok ? `Вы купили машину ${V.name}. Орудий на ней нет.` : no[0] ?? 'Не хватает денег', ok ? 'good' : 'bad'); return ok; }
      case 'use': ok = E.switchVehicle(s, +x); if (!ok) g.note('Груз не поместится в эту машину', 'bad'); g.refit(); return ok;
      case 'arms': { const from = E.donor(s); ok = from >= 0 && E.moveArms(s, from); g.refit(); return ok ? null : false; }
      case 'sell': {
        const i = +x, v = s.garage[i], no = this.stuck(i); if (!v) return false; if (no) { g.note(no, 'bad'); return false; } if (this.sure !== i) { this.sure = i; return null; }
        const p = E.carWorth(s, i), rig = v.guns.some((k) => k) || !!v.dash?.length; ok = E.sellVehicle(s, i); this.reset(); if (ok) g.note(`Машина ${VEHICLES[v.kind].name} продана за ${p} $.${rig ? ' Орудия и приборы с неё на складе или в багажнике.' : ''}`, 'good'); g.refit(); return ok;
      }
      case 'back': { const k = s.sold.find((q) => q.item.uid === +x); ok = !!k && E.buyBack(s, t, +x); if (!ok) g.note(k && s.money < k.price ? 'Не хватает денег' : 'Не хватает места в багажнике', 'bad'); g.refit(); return ok; }
      case 'tune': ok = E.tune(s, a.slice(5, a.lastIndexOf(':')) as E.TuneSpot, a.slice(a.lastIndexOf(':') + 1) as TuneId); if (!ok) g.note('Не хватает денег, запчастей или места под доработку', 'bad'); g.refit(); return ok;
      case 'paint': ok = E.setPaint(s, x as PaintId); g.refit(); return ok;
      case 'emblem': active(s).emblem = x as EmblemId; g.refit(); return null;
      case 'trophy': active(s).trophy = x as TrophyId; g.refit(); return null;
      case 'put': if (this.sel) this.move(this.sel, x === 'trunk' || x === 'stash' || x === 'loot' || x === 'goods' ? x : `slot:${x}:${y}`); return undefined;
    }
    return undefined;
  }

  // ---------- левая половина ----------
  /** Слева только то, что нужно этому разделу: вид задаёт `SIDE`. */
  left(side: Side): string {
    const s = this.h.g.state, sp = specOf(s), z = sp.grid, two = sp.guns > 1, col = (l: Place[]) => `<div class="slots" style="--n:${Math.max(3, l.length)}">${l.map((p) => this.slot(p)).join('')}</div>`;
    const worth = (i: Item): Mark => (tied(i) || !this.h.town || this.page === 'stash' ? {} : { price: `${E.bidStack(s, this.h.g.town, i)} $` });
    const guns: Place[] = [{ id: 'gun:0', name: two ? 'Крыша' : 'Орудие' }, ...(two ? [{ id: 'gun:1', name: 'Площадка' }] : [])], dash: Place[] = [{ id: 'dash:0', name: 'Прибор' }, { id: 'dash:1', name: 'Прибор' }];
    const hold = `<div class="swap"><h3>${glyph('trunk')}Багажник <small>${used(s.trunk)} из ${cellsOf(z)}</small></h3><button data-act="tidy" class="thin" title="Разложить вещи по порядку" aria-label="Сортировать">${glyph('sort')}</button></div><div class="fit" data-w="${z[0]}" data-h="${z[1]}">${grid('trunk', s.trunk, z, this.sel?.item.uid ?? null, worth)}</div>`;
    if (side === 'cargo') return `<section class="rig cargo${z[1]! > z[0]! ? ' tall' : ''}"><div class="hold">${hold}<h3 class="worn2">${glyph('car')}На машине</h3><div class="row4">${[...guns, ...dash].map((p) => this.slot(p)).join('')}</div></div></section>`;
    const stage = (l: string, r: string) => `<div class="frame${l ? '' : ' bare'}">${l}<div id="podium" data-slot="car"></div>${r}<p class="plate" id="plate"></p></div>`;
    if (side === 'arms') return `<section class="rig">${stage(col(guns), col(dash))}<div class="hold">${hold}</div></section>`;
    const stats = '<div class="hold"><h3>Характеристики</h3><div id="stats"></div></div>';
    if (side === 'view') return `<section class="rig">${stage('', '')}${stats}</section>`;
    return `<section class="rig">${stage(col([{ id: 'ram', name: 'Таран' }, { id: 'engine', name: 'Двигатель' }, { id: 'cab', name: 'Кабина' }]), col([{ id: 'wheels', name: 'Колёса' }, { id: 'bed', name: 'Кузов' }, { id: 'gadget', name: 'Оснастка' }]))}${stats}</section>`;
  }
  private slot({ id, name }: Place): string {
    const s = this.h.g.state, v = active(s), item = this.inSlot(id), [k, n] = id.split(':') as [string, string?], K = v.kind, on = this.sel?.from === `slot:${id}` || this.pick?.split(':')[0] === k && !item; let pic = '', what = '', cls = '';
    if (k === 'gun' || k === 'dash') { const no = k === 'gun' && +n! >= specOf(s).guns; pic = item ? `<span class="it held${shade(item)}" data-uid="${item.uid}">${art(item.id)}</span>` : no ? '' : '<i class="hollow"></i>'; what = item ? (item.trim?.named ? itemName(item) : ITEMS[item.id].name) : no ? '' : 'пусто'; cls = no ? ' shut' : ''; }
    else { const w = k as E.Slot, P = v[w]; what = E.partDef(K, w, P).name; pic = this.picture(w, P, v); if (P === 'none') { cls = ' bare'; what = k === 'ram' ? 'нет' : 'пусто'; } }
    return `<button class="slot${cls}${on ? ' on' : ''}" data-act="slot:${id}" data-slot="${id}"${item ? ` data-grid="slot:${id}"` : ''}${cls === ' shut' ? ' disabled' : ''} aria-label="${name}: ${esc(what)}"><span class="pic">${pic}</span><small>${name}</small><b>${esc(what)}</b></button>`;
  }
  /** Рисунок детали: снимок на машине или значок. */
  private picture(what: Shelf | 'car', id: string, v: VehicleState): string {
    if (what === 'engine' || what === 'gadget' || what === 'kit') return ICON[id]!; if (what === 'ram' && id === 'none') return ICON.none!;
    const kind = (what === 'car' ? id : v.kind) as VehicleKind, base = what === 'car' ? this.h.g.state.garage.find((c) => c.kind === id) ?? newVehicle(kind, BARE) : v, { key, url } = this.h.podium.shot(what === 'car' ? base : { ...base, [what]: id }, what as Focus);
    return `<img data-shot="${esc(key).replace(/"/g, '&quot;')}" src="${url || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='}" alt="" draggable="false">`;
  }

  // ---------- правая половина ----------
  /** На посту фракции страниц меньше, чем в городе. Машины есть на каждом: это трофеи Братства. */
  private pages() { const s = this.h.g.state, f = holder(s), l = PAGES.filter(([p]) => p !== 'sold' || s.sold.length); return f ? l.filter(([p]) => p === 'work' || p === 'stash' || p === 'cars' || p === 'sold' || (CFG.hold.page[f] as string[]).includes(p)) : l; }
  market(t: TownId): string {
    if (!this.pages().some(([p]) => p === this.page)) this.page = this.pages()[0]![0];
    return `<div class="yard shop"><div class="pages">${this.pages().map(([p, n, i]) => `<button data-act="page:${p}" class="${this.page === p ? 'on' : ''}">${glyph(i)}<span>${n}</span>${this.many(p)}</button>`).join('')}</div>${this.left(SIDE[this.page])}<section class="right"><div class="top2"><h2>${PAGES.find(([p]) => p === this.page)![1]}</h2>${this.ask4()}</div><div class="shelf">${this[this.page](t)}</div>${this.about()}</section></div>`;
  }
  private ask4() { return `<button data-act="help" class="q4" aria-pressed="${this.help}" aria-label="Как это работает" title="Как это работает">${glyph('help')}</button>`; }
  /** Кнопки внутри раздела: значок и слово. */
  private chips<T extends string>(cmd: string, l: [T, string, Glyph, number?][], on: T) { return `<div class="chips">${l.map(([k, n, i, c]) => `<button data-act="${cmd}:${k}" class="${k === on ? 'on' : ''}">${glyph(i)}<span>${n}</span>${c ? `<em>${c}</em>` : ''}</button>`).join('')}</div>`;
  }
  private goods(t: TownId) {
    return this.fit(GOODS_SIZE, grid('goods', WARES, GOODS_SIZE, this.sel?.item.uid ?? null, this.ask(t))) + this.deals(t);
  }
  /** Приборы строками: свойство важнее рисунка, поэтому его читают сразу, без наведения. */
  private gears(t: TownId) {
    const s = this.h.g.state, free = E.DASH - (active(s).dash?.length ?? 0), today = s.rare[t]?.uid;
    return `<div class="deals">${E.gears(s, t).map((i) => { const N = i.trim?.named, p = E.askPrice(s, t, i.id, i.trim), no = this.shut(i), who = N && NAMED[N].from.startsWith('tech:') ? makerOf(N) : null;
      return `<div class="card${N ? ' named' : ''}"><div class="pic">${art(i.id)}</div><div>${who ? `<small><i class="sw" style="background:${FACTIONS[who].color}"></i>${FACTIONS[who].short}</small>` : i.uid === today ? '<small>Редкость дня</small>' : ''}<b class="${tint(i)}">${itemName(i)}</b><p class="facts">${this.trims(i.trim)}</p>${N ? `<p>${esc(NAMED[N].story)}</p>` : ''}${no ? `<p class="bad">${no}</p>` : ''}</div>${btn(`gear:${i.uid}`, `Купить за ${p} $`, !!no || s.money < p, 'main')}</div>`; }).join('')}</div><p class="note">${free > 0 ? 'Купленный прибор сразу встанет на машину.' : 'Оба места на машине заняты: купленный прибор ляжет в багажник.'}</p>`;
  }
  private guns(t: TownId) { return this.fit(E.RACK, grid('guns', E.rack(this.h.g.state, t), E.RACK, this.sel?.item.uid ?? null, this.ask(t))) + `<p class="note tiers">${CFG.arms.names.map((n, q) => `<b class="q${q}">${n}</b>`).join('')}</p>`; }
  /** Сколько вещей на складе и в проданном, для названия вкладки. */
  private many(p: Page): string { const s = this.h.g.state, n = p === 'stash' ? s.stash.length + depot(s).length : p === 'sold' ? s.sold.length : 0; return n ? `<em>${n}</em>` : ''; }
  private stash(t: TownId) {
    const s = this.h.g.state, on = this.sel?.item.uid ?? null, where = s.post !== null ? 'на этом посту' : `в городе ${TOWNS[t].name}`;
    return `${this.chips('bin', [['stash', 'Орудия и приборы', 'gun', s.stash.length], ['depot', 'Товары', 'goods', depot(s).length]], this.bin)}${this.bin === 'stash' ? this.fit(STASH, grid('stash', s.stash, STASH, on)) + '<p class="note">Эти вещи доступны в любом городе.</p>' : `${this.fit(DEPOT, grid('depot', depot(s), DEPOT, on))}<p class="note">Эти товары лежат ${where}.</p>`}`;
  }
  /** Проданное за эту стоянку: вернуть можно за те же деньги. */
  private sold() {
    const s = this.h.g.state; return `<div class="deals">${s.sold.map(({ item: i, price }) => `<div class="card"><div class="pic">${art(i.id)}</div><div><b class="${tint(i)}">${itemName(i)}${qty(i) > 1 ? `, ${qty(i)} шт.` : ''}</b>${ITEMS[i.id].kind === 'gun' ? `<p class="facts">${this.gunFacts(i.id as GunId, i.trim)}</p>` : i.trim ? `<p class="facts">${this.trims(i.trim)}</p>` : ''}</div>${btn(`back:${i.uid}`, `Вернуть за ${price} $`, s.money < price, 'main')}</div>`).join('')}</div>`;
  }
  /** Почему машину из гаража не продать. */
  private stuck(i: number): string | null { const no = E.carStuck(this.h.g.state, i); return no && { wheel: 'Сначала пересядьте в другую машину', room: 'Орудия и приборы с этой машины некуда положить: на складе и в багажнике нет места' }[no]; }
  private fit([w, h]: Size, html: string) { return `<div class="fit" data-w="${w}" data-h="${h}">${html}</div>`; }
  private ask(t: TownId) { const s = this.h.g.state; return (i: Item): Mark => { const p = E.askPrice(s, t, i.id, i.trim), L = E.lock(s, t, i); return { price: `${p} $`, off: s.money < p, lock: L?.left }; }; }
  /** Почему орудие не продадут: не хватает репутации у хозяина города. */
  private shut(i: Item): string | null { const s = this.h.g.state, L = this.h.town ? E.lock(s, this.h.g.town, i) : null; return L && this.needs(L.who, L.need); }
  private needs(who: FactionId, need: number) { const has = this.h.g.state.rep[who]; return `Продают только своим. ${FACTIONS[who].short}: репутация ${Math.floor(has)} из ${need}, не хватает ${Math.ceil(need - has)}`; }
  private parts() {
    const s = this.h.g.state, v = active(s), K = v.kind, w = this.shelf, chips = this.chips('shelf', SHELVES.map(([k, n]): [Shelf, string, Glyph] => [k, n, k]), w);
    const list: [string, string, number, boolean, boolean][] = w === 'kit' ? keys(KITS).map((k) => [k, KITS[k][0], E.kitCost(s, k), v.kit === k, false]) : E.partList(K, w).map((id) => [id, E.partDef(K, w, id).name, E.bodyPrice(s, w, id), v[w] === id, E.ownsBody(s, w, id)]);
    return `${chips}<div class="tiles">${list.map(([id, name, p, on, own]) => this.tile(`${w}:${id}`, this.picture(w, id, v), name, on ? 'стоит' : own || !p ? 'ваше' : `${p} $`, on, !on && s.money < p, w === 'engine' && E.engineLock(s, id as E.PartId, this.h.g.town) ? 'закрыто' : '')).join('')}</div><p class="note">${{ ram: 'Удар зависит от скорости и от того, кто тяжелее. Бейте носом в борт.', gadget: 'Включается кнопкой [Shift], помещается что-то одно. Запас пополняют в мастерской, ускорителю запас не нужен.', kit: 'Помещается что-то одно.' }[w as 'ram'] ?? ''}</p>`;
  }
  private tile(key: string, pic: string, name: string, tag: string, on: boolean, poor: boolean, lock = '') { return `<button class="tile${lock ? ' shut' : ''}${on ? ' here' : ''}${poor ? ' poor' : ''}${this.pick === key ? ' on' : ''}" data-act="pick:${key}" data-part="${key}" data-try="${key}"><span class="pic">${pic}</span><b>${name}</b><em>${tag}</em>${lock ? `<i class="lock">${PADLOCK}${lock}</i>` : ''}</button>`; }
  private cars(t: TownId) {
    const s = this.h.g.state, here = E.makesAt(s, t), own = MAKES.filter((k) => !here.includes(k) && s.garage.some((c) => c.kind === k));
    const row = (l: VehicleKind[]) => `<div class="tiles big">${l.map((k) => { const i = s.garage.findIndex((c) => c.kind === k), p = E.vehiclePrice(s, k), L = i < 0 ? E.carLock(s, k) : null; return this.tile(`car:${k}`, this.picture('car', k, active(s)), VEHICLES[k].name, i === s.active ? 'вы за рулём' : i >= 0 ? 'в гараже' : `${p} $`, i === s.active, i < 0 && s.money < p, L ? (L.left ? `ещё ${L.left}` : 'закрыто') : ''); }).join('')}</div>`;
    return `${row([...OWN, ...own])}${here.length ? `<h3>${holder(s) ? 'Трофейные машины бандитов' : 'Машины фракций'}</h3>${row(here)}<p class="note">${holder(s) ? 'Машины бандитов продают только на взятых базах' : 'Их продают только в городе своей фракции'}, тем, кто побывал на Красном нагорье и заслужил ${holder(s) ? 'у хозяев базы ' : ''}репутацию: ${CFG.feud.cars[0]} для первой машины, ${CFG.feud.cars[1]} для тяжёлой.</p>` : ''}`;
  }
  /** Почему машину фракции не продадут. */
  private barred(k: VehicleKind): string[] { const L = E.carLock(this.h.g.state, k); return L ? [...(L.far ? ['Продают тем, кто уже побывал на Красном нагорье'] : []), ...(L.left ? [this.needs(L.who, L.need)] : [])] : []; }
  private work() { return `${this.chips('job', JOBS.map(([k, n]): [Job, string, Glyph] => [k, n, k]), this.job)}${this[this.job]()}`; }
  /** Чем живёт рынок: особый заказ и новости. */
  private deals(t: TownId): string {
    if (holder(this.h.g.state)) return '<p class="note">Особые заказы и приборы ищите в городах.</p>';
    const s = this.h.g.state, o = s.orders[t], cards: string[] = [], news: string[] = [];
    for (const n of running(s)) { const N = NEWS[n.id]!; news.push(`<p>${esc(N.text)} <span>${TOWNS[N.town].name}, до дня ${n.until}: ${keys(N.shift).map((g) => `${GOODS[g].name.toLowerCase()} <b class="${N.shift[g]! > 0 ? 'good' : 'bad'}">${N.shift[g]! > 0 ? '+' : '−'}${Math.abs(Math.round(N.shift[g]! * 100))} %</b>`).join(', ')}</span></p>`); }
    if (o) { const n = Math.min(o.n, count(s, o.good)); cards.push(`<div class="card"><div class="pic">${art(o.good)}</div><div><small>Особый заказ, до дня ${o.until}</small><b>${GOODS[o.good].name}, ${o.n} шт.</b><p>В багажнике ${n} из ${o.n}</p></div>${btn('order', `Сдать за ${o.pay} $`, n < o.n, 'main')}</div>`); }
    return `${cards.length ? `<div class="deals">${cards.join('')}</div>` : ''}${news.length ? `<h3>Новости о ценах</h3><div class="news">${news.join('')}</div>` : ''}`;
  }

  /** Деталь несёт броню, но предел машины уже выбран. Пустая строка, если всё прибавится. */
  private full(v: VehicleState): string { const s = this.h.g.state, a = specOf(s), b = buildSpec(v, perks(s)), more = (b.plates ?? 0) - (a.plates ?? 0), real = b.armor - a.armor; return more > 0 && real < more ? `<span class="bad">${real > 0 ? `броня прибавит только ${real}` : 'брони не прибавит'}: предел этой машины ${b.cap}</span>` : ''; }
  private body() {
    const s = this.h.g.state, v = active(s), sp = specOf(s), spare = (sp.plates ?? 0) - sp.armor;
    return keys(UPGRADES).map((k) => { const c = E.upgradeCost(s, k, this.h.g.town), far = E.farStep(s, k, this.h.g.town); return `<div class="card" data-try="up:${k}"><div><b>${UPGRADES[k].name}</b> ${pips(v.upgrades[k], UPGRADES[k].max)}<p>${UPGRADES[k].effect}</p>${c ? `<p class="facts">${this.full(this.tryOn(`up:${k}`))}</p>` : ''}</div>${c ? btn(`up:${k}`, `${c.money} $${c.parts ? ` и ${c.parts} зап.` : ''}`, s.money < c.money || stock(s, 'part') < c.parts) : `<span class="dim">${far ? 'дальше только на нагорье' : 'предел'}</span>`}</div>`; }).join('') + `<p class="note">Броня ${sp.armor} из ${sp.cap}: больше эта машина не выдержит.${spare > 0 ? ` Деталей и навыков набралось на ${sp.plates}, лишнее не действует.` : ''} У тяжёлых машин предел выше.</p><p class="note">Запчасти снимают с подбитых машин. У вас: ${stock(s, 'part')}.</p>`;
  }

  /** Доработки стоящих деталей и орудий. */
  private tunes() {
    const s = this.h.g.state, v = active(s), K = v.kind, room = E.tuneRoom(s), spots: [E.TuneSpot, string][] = [...v.guns.flatMap((k, i): [E.TuneSpot, string][] => (k ? [[`gun:${i}`, itemName({ id: k, trim: v.trims?.[i] ?? undefined })]] : [])), ['cab', E.partDef(K, 'cab', v.cab).name], ['bed', E.partDef(K, 'bed', v.bed).name], ['wheels', WHEELS[v.wheels].name], ['engine', ENGINES[v.engine].name]];
    return `<p class="note">На каждую деталь помещается не больше ${room}. Снять доработку нельзя, она остаётся на детали.</p>` + spots.map(([spot, name]) => { const l = E.tuneList(s, spot), n = l.filter((t) => t.on).length; return `<div class="card col"><b>${esc(name)}</b> ${pips(n, room)}<div class="tunes">${l.map((t) => `<div><span><b>${TUNES[t.id].name}</b><small>${TUNES[t.id].text}${t.id === 'sheet' && !t.on && (specOf(s).plates ?? 0) >= specOf(s).cap! ? `. <span class="bad">Брони не прибавит: предел этой машины ${specOf(s).cap}</span>` : ''}</small></span>${t.on ? '<span class="good">сделано</span>' : btn(`tune:${spot}:${t.id}`, `${t.money} $ и ${t.parts} зап.`, n >= room || s.money < t.money || stock(s, 'part') < t.parts)}</div>`).join('')}</div></div>`; }).join('');
  }

  private paint() {
    const s = this.h.g.state, v = active(s), won = trophies(s), sw = (c: string) => `<i class="sw big" style="background:${c}"></i>`;
    return `<h3>Краска</h3><div class="swatches">${keys(PAINTS).map((p) => { const c = E.paintPrice(s, p), on = (v.paint ?? 'ochre') === p; return `<button data-act="paint:${p}" data-try="paint:${p}" aria-pressed="${on}"${!on && s.money < c ? ' disabled' : ''}>${sw(PAINTS[p].main)}${sw(PAINTS[p].dark)}<b>${PAINTS[p].name}</b><small>${on ? 'сейчас' : c ? `${c} $` : 'ваша'}</small></button>`; }).join('')}</div>
      <h3>Флаг</h3><div class="swatches">${keys(EMBLEMS).map((e) => `<button data-act="emblem:${e}" data-try="emblem:${e}" aria-pressed="${(v.emblem ?? 'none') === e}">${flag(e)}<b>${EMBLEMS[e].name}</b></button>`).join('')}</div>
      <h3>Трофеи</h3>${keys(TROPHIES).map((t) => { const on = (v.trophy ?? 'none') === t, ok = t === 'none' || won.includes(t); return `<div class="card${ok ? '' : ' dimmed'}" data-try="${ok ? `trophy:${t}` : ''}"><div><b>${TROPHIES[t].name}</b><p>${TROPHIES[t].about}</p></div>${on ? '<span class="good">на машине</span>' : ok ? btn(`trophy:${t}`, 'Повесить') : ''}</div>`; }).join('')}`;
  }

  /** Добыча: справа то, что лежит у обломков. */
  loot(): string {
    const l = this.h.g.loot!; return `<div class="sheet yardbox"><header><div><h2>${esc(l.title)}</h2><p>${esc(l.text)}</p></div><div class="acts">${btn('lootAll', '<kbd>E</kbd> Забрать всё', !l.items.length, 'main')}${btn('lootEnd', 'Ехать дальше')}</div></header><div class="panel"><div class="yard even">${this.left('cargo')}<section class="right"><div class="top2"><h2>Добыча</h2>${this.ask4()}</div><div class="shelf">${this.fit(l.size, grid('loot', l.items, l.size, this.sel?.item.uid ?? null))}</div>${this.about()}</section></div></div></div>`;
  }
  /** Багажник в дороге: справа запасы машины. */
  trunk(): string {
    const s = this.h.g.state, v = active(s), sp = specOf(s), P = v.parts, pc = (x: number) => x * 100, row = (i: Glyph, n: string, a: number, b: number, u = '') => { const k = a / b; return `<div class="stock${k < 0.35 ? ' low' : ''}">${glyph(i)}<span>${n}</span><i class="bar"><i style="width:${Math.min(100, k * 100)}%"></i></i><b>${Math.round(a)}${b === 100 ? '' : ` из ${b}`}${u}</b></div>`; };
    return `<div class="sheet yardbox"><header><h2>Машина и багажник</h2><p>День ${s.day}. ${s.money} $</p>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel"><div class="yard">${this.left('arms')}<section class="right"><div class="top2"><h2>Состояние</h2>${this.ask4()}</div><div class="shelf">${row('hp', 'Прочность', v.hp, sp.hp)}${row('fuel', 'Топливо', v.fuel, sp.tank, ' л')}${row('engine', 'Двигатель', pc(P.engine), 100, ' %')}${row('wheels', 'Колёса', pc(Math.min(P.wheelL, P.wheelR)), 100, ' %')}${row('gun', 'Орудия', pc(P.gun), 100, ' %')}<div class="counts"><span>${glyph('tools')}Инструменты <b>${count(s, 'tools')}</b></span><span>${glyph('part')}Запчасти <b>${count(s, 'part')}</b></span></div><p class="note">[Q] чинит машину, когда она стоит: уйдут одни инструменты.</p></div>${this.about()}</section></div></div></div>`;
  }

  // ---------- карточка выбранного ----------
  /** Сила орудия: долгая стрельба по голой жести и по броне «Буллока». Разница считается с тем орудием, которое новое заменит. */
  private gunFacts(k: GunId, trim?: Trim, versus = true): string {
    const w = weaponOf(k, trim), v = active(this.h.g.state), i = this.freeGun(), at = v.guns[i] ? i : v.guns.findIndex((x) => x), cur = versus && at >= 0 ? weaponOf(v.guns[at]!, v.trims?.[at]) : null, thick = VEHICLES.bull.armor;
    const row = (name: string, f: (x: typeof w) => number, unit = '') => { const n = Math.round(f(w)), d = cur ? n - Math.round(f(cur)) : 0; return `${name} ${n}${unit}${d ? ` <i class="${d > 0 ? 'good' : 'bad'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</i>` : ''}`; };
    return `<span><b class="q${quality(trim)}">${CFG.arms.names[quality(trim)]}</b>, ${w.type}</span><span>${glyph(heavyGun(k) ? 'armor' : 'wheels')} сильнее по ${heavyGun(k) ? 'броне' : 'лёгким'}</span><span>${row('урон', (x) => x.power * x.pellets)}</span><span>${row('в секунду', (x) => dps(x))}</span><span>${row('по броне', (x) => dps(x, thick))}</span><span>${row('дальность', (x) => x.range, ' м')}</span>${w.mag ? `<span>${row('магазин', (x) => x.mag)}</span><span>смена магазина ${w.load.toFixed(1).replace('.', ',')} с</span>` : `<span>зарядка ${w.interval.toFixed(1).replace('.', ',')} с после выстрела</span>`}${gunText(trim).map((x) => `<span class="${x.good ? 'good' : 'bad'}">${x.text}</span>`).join('')}`;
  }
  private trims(trim?: Trim) { return trimText(trim).map((x) => `<span class="good">${x}</span>`).join('') + this.dull(trim?.named); }
  /** Прибор даёт броню, которой машине уже некуда расти. Тот, что стоит на ней сейчас, не считаем. */
  private dull(id?: NamedId) { const s = this.h.g.state, sp = specOf(s); return id && (NAMED[id].fx as { armor?: number } | undefined)?.armor && !active(s).dash?.some((d) => d?.trim?.named === id) && (sp.plates ?? 0) >= sp.cap! ? `<span class="bad">брони не прибавит: предел этой машины ${sp.cap}</span>` : ''; }
  private partFacts(what: Shelf, id: string): string {
    const s = this.h.g.state, v = active(s), base = specOf(s), sp = buildSpec({ ...v, [what]: id }, perks(s)), sign = (n: number, u: string) => (Math.round(n) ? `<span class="${n > 0 ? 'good' : 'bad'}">${u} ${n > 0 ? '+' : '−'}${Math.abs(Math.round(n))}</span>` : '');
    return [sign(sp.vmax - base.vmax, 'скорость'), sign(sp.hp - base.hp, 'прочность'), sign(sp.armor - base.armor, 'броня'), this.full({ ...v, [what]: id }), sign(sp.tank - base.tank, 'бак'), thirst(sp.burn / base.burn - 1), what === 'bed' ? `<span>багажник ${sp.grid.join(' × ')}</span><span>${sp.guns > 1 ? 'два орудия' : 'одно орудие'}</span>` : '', what === 'wheels' ? landFacts(id as WheelId) : '', what === 'engine' ? motorFacts(id as EngineId) : '', what === 'ram' && id !== 'none' ? ramFacts(id as RamId) : ''].join('');
  }
  /** Почему эту деталь сейчас не поставить. */
  private why(key: string): string[] {
    const s = this.h.g.state, v = active(s), [k, id] = key.split(':') as [string, string], out: string[] = []; if (k === 'car') { const p = E.vehiclePrice(s, id as VehicleKind); if (!s.garage.some((c) => c.kind === id)) { out.push(...this.barred(id as VehicleKind)); if (s.money < p) out.push(`Не хватает ${p - s.money} $`); } return out; }
    if (v[k as E.Slot] === id) return out; const p = k === 'kit' ? E.kitCost(s, id as Kit) : E.bodyPrice(s, k as E.Slot, id as E.PartId), no = k === 'engine' && E.engineLock(s, id as E.PartId, this.h.g.town); if (no) out.push(no); if (s.money < p) out.push(`Не хватает ${p - s.money} $`); if (!E.partFits(s, { [k]: id })) out.push('Груз из багажника не поместится'); return out;
  }
  private whyItem(from: string, i: Item): string[] {
    const s = this.h.g.state, out: string[] = []; if (this.shop(from)) { const p = E.askPrice(s, this.h.g.town, i.id, i.trim), no = this.shut(i); if (no) out.push(no); if (s.money < p) out.push(`Не хватает ${p - s.money} $`); }
    if (tied(i)) out.push(i.quest ? 'Нужно по заданию, продать нельзя' : 'Чужой груз, продать нельзя'); return out;
  }
  private itemText(i: Item): string {
    const s = this.h.g.state, d = ITEMS[i.id], c = s.contracts.find((k) => k.id === i.contract); if (tied(i)) return c ? `По контракту «${c.title}». Везём в ${TOWNS[c.to].name}.` : `По заданию «${QUESTS[i.quest as QuestId].title}».`;
    if (i.trim?.named) return NAMED[i.trim.named].story; if (d.kind === 'gun') return WEAPONS[i.id as GunId].about; if (d.kind === 'gear') return 'Ставится в розетку «Прибор» на машине.'; if (d.kind === 'part') return 'Нужна для улучшений, доработок и заданий. С ремкомплектом ею можно чинить машину в дороге.';
    const G = GOODS[i.id as GoodId]; return `${i.id === 'tools' ? 'Ими чинят машину в дороге. ' : ''}${G.shelf ? `Новые стоят ${G.shelf} $ в любом городе, скупают их примерно за ${G.base} $.` : `Обычно около ${G.base} $.`}${(G as { illegal?: boolean }).illegal ? ' Контрабанда: пост Компании может изъять.' : ''}`;
  }
  private prices(i: Item): string {
    const s = this.h.g.state, t = this.h.g.town; if (!this.h.town || tied(i)) return ''; const ask = E.askPrice(s, t, i.id, i.trim), far = ITEMS[i.id].kind === 'good' ? keys(TOWNS).filter((o) => o !== t && within(s, TOWNS[o])).map((o) => { const p = E.sellPrice(s, o, i.id as GoodId); return `, ${TOWNS[o].name} даст <b class="${p > ask ? 'good' : ''}">${p} $</b>`; }).join('') : '';
    return `<p>${ITEMS[i.id].kind === 'gun' ? 'Стоит' : 'Здесь продают за'} ${ask} $, берут за <b>${E.bidPrice(s, t, i.id, i.trim)} $</b>${qty(i) > 1 ? ` за штуку, за всю стопку <b>${E.bidStack(s, t, i)} $</b>` : ''}${far}</p>`;
  }
  /** Верх правой половины: крупная картинка, слова и что с этим можно сделать. */
  /** Описание машины. Дыра в полу пропадает после ремонта. */
  private car(k: VehicleKind) { const V = VEHICLES[k]; return `${V.about}${V.flaw && !holds(this.h.g.state, 'q:floor') ? ` ${V.flaw}` : ''}`; }
  private about(): string {
    const s = this.h.g.state, t = this.h.g.town, h = this.sel, v = active(s), wrap = (pic: string, name: string, facts: string, text: string, b: string[], tone = '') => `<div class="look"><div class="pic">${pic}</div><div class="say2"><b class="${tone}">${name}</b>${facts ? `<p class="facts">${facts}</p>` : ''}<p>${text}</p></div><div class="acts">${b.join('')}</div></div>`;
    if (h) {
      const i = this.shop(h.from) ? h.item : this.grid(h.from)?.list.find((k) => k.uid === h.item.uid) ?? h.item, id = i.id, many = qty(i), d = ITEMS[id], b: string[] = [], ask = E.askPrice(s, t, id, i.trim), no = this.shop(h.from) ? this.shut(i) : null, n = count(s, id), fixed = h.from.startsWith('slot:'), sp = specOf(s);
      if (fixed) { b.push(btn('put:trunk', 'Снять в багажник', false, 'main')); if (this.h.town) b.push(btn('put:stash', 'На склад')); }
      else {
        if (d.kind === 'gun' && !tied(i)) for (let k = 0; k < sp.guns; k++) b.push(btn(`put:gun:${k}`, `${this.shop(h.from) ? `Купить за ${ask} $, ` : ''}${sp.guns > 1 ? (k ? 'на площадку' : 'на крышу') : 'на машину'}`, !!no || (this.shop(h.from) && s.money < ask), k ? '' : 'main')); if (d.kind === 'gear') b.push(btn(`put:dash:${Math.min(E.DASH - 1, v.dash?.length ?? 0)}`, 'Поставить', false, 'main'));
        if (this.shop(h.from)) b.push(btn('put:trunk', d.kind === 'gun' ? 'В багажник' : `Купить за ${ask} $`, !!no || s.money < ask, d.kind === 'gun' ? '' : 'main'), d.kind === 'good' ? btn('fill', 'Сколько влезет', s.money < ask) : '');
        else { const to = this.across(h.from); if (to && !(tied(i) && to !== 'trunk')) b.push(btn(`put:${to}`, to === 'goods' ? many > 1 ? `Продать ${many} за ${E.bidStack(s, t, i)} $` : `Продать за ${E.bidPrice(s, t, id, i.trim)} $` : to === 'stash' ? 'На склад' : to === 'loot' ? 'Выложить' : 'В багажник', false, d.kind === 'gun' || d.kind === 'gear' ? '' : 'main')); if (to === 'goods' && many > 1) b.push(btn('one', 'Одну')); if (to === 'goods' && n > many) b.push(btn('dump', `Все ${n}`)); if (many > 1) b.push(btn('split', 'Разделить')); if (turns(id) > 1) b.push(btn('turn', 'Повернуть')); }
      }
      return wrap(art(id), `${itemName(i)}${many > 1 ? `, ${many} шт.` : ''}`, d.kind === 'gun' ? this.gunFacts(id as GunId, i.trim) : this.trims(i.trim), `${no ? `<span class="bad">${no}.</span> ` : ''}${esc(this.itemText(i))}${this.prices(i).replace(/<\/?p>/g, ' ')}`, b, tint(i));
    }
    if (this.pick) {
      const [k, id] = this.pick.split(':') as [string, string], bad = this.why(this.pick), red = bad.map((x) => `<span class="bad">${x}</span>`).join('');
      if (k === 'car') {
        const C = id as VehicleKind, i = s.garage.findIndex((c) => c.kind === C), p = E.vehiclePrice(s, C), sp = buildSpec(s.garage[i] ?? newVehicle(C, BARE)), M = VEHICLES[C].maker, gift = E.donor(s), no = i >= 0 && i !== s.active ? this.stuck(i) : null;
        return wrap(this.picture('car', id, v), VEHICLES[C].name, `<span>${VEHICLES[C].class.toLowerCase()} класс${M ? `, ${FACTIONS[M].short}` : ''}</span><span>${Math.round(sp.vmax)} км/ч</span><span>прочность ${sp.hp}</span><span>броня ${sp.armor}, предел ${sp.cap}</span><span>${sp.guns > 1 ? 'два орудия' : 'одно орудие'}</span><span>багажник ${sp.grid.join(' × ')}</span>${red}${no ? `<span class="bad">Не продать. ${no}</span>` : ''}`, this.car(C), [i === s.active ? `<span class="good">Вы за рулём</span>${gift >= 0 ? btn('arms', `Переставить орудия с машины ${VEHICLES[s.garage[gift]!.kind].name}`, false, 'main') : ''}` : i >= 0 ? btn(`use:${i}`, 'Пересесть', false, 'main') + btn(`sell:${i}`, `${this.sure === i ? 'Точно продать' : 'Продать'} за ${E.carWorth(s, i)} $`, !!this.stuck(i)) : btn(`car:${C}`, `Купить за ${p} $`, bad.length > 0, 'main')]);
      }
      const w = k as Shelf, on = v[w] === id, p = w === 'kit' ? E.kitCost(s, id as Kit) : E.bodyPrice(s, w, id as E.PartId), D = w === 'kit' ? { name: KITS[id as Kit][0], about: KITS[id as Kit][1] } : E.partDef(v.kind, w, id as E.PartId);
      return wrap(this.picture(w, id, v), D.name, this.partFacts(w, id) + red, D.about, [on ? '<span class="good">Стоит на машине</span>' : this.h.town ? btn(this.pick, p ? `Купить за ${p} $` : 'Поставить', bad.length > 0, 'main') : '']);
    }
    if (!this.help) return `<div class="look idle"><p>${device.pad ? `${pad('A')} выбирает вещь` : 'Нажмите на вещь'}, и здесь появится её описание.</p></div>`;
    const how = device.pad ? `${pad('A')} выбирает вещь. ${pad('X')} сразу ставит, покупает или перекладывает. ${pad('Y')} берёт вещь в руку: несите её стиком, ${pad('X')} повернёт, ${pad('A')} положит. ${pad('RS')} крутит машину и листает список.` : 'Вещи можно перетаскивать мышью. Правая кнопка сразу ставит орудие или прибор на машину, а в магазине покупает. Двойной щелчок перекладывает вещь. Пока вещь в руке, её поворачивают R и колесо.';
    return `<div class="look idle open"><p>${this.h.town ? `${HELP[this.page]} ` : ''}${how} Одинаковые вещи складываются в стопку.</p></div>`;
  }

  // ---------- наведение ----------
  /** Подсказка у курсора: название, причины отказа, характеристики и цена. */
  hover(el: HTMLElement | null, x: number, y: number, /** Левый край вещи: с геймпада подсказка не должна её закрывать. */ left = x) {
    const main = el && caps(this.words(el)), worn = main ? this.worn(el) : [], html = main && (worn.length ? `<div class="cards"><div><small>${device.pad ? 'Выбрано' : 'Под курсором'}</small>${main}</div>${worn.join('')}</div>` : main); this.tip.classList.toggle('wide', worn.length > 0); if (!html) { this.tip.hidden = true; return; } if (this.tip.innerHTML !== html) this.tip.innerHTML = html; this.tip.hidden = false;
    const w = this.tip.offsetWidth, h = this.tip.offsetHeight; this.tip.style.transform = `translate(${Math.max(6, x + 18 + w > innerWidth ? left - w - 14 : x + 18)}px,${Math.max(6, Math.min(innerHeight - h - 6, y + 16))}px)`;
  }
  /** Карточки орудий, которые стоят на машине: рядом с карточкой того, на что смотрят. */
  private worn(el: HTMLElement): string[] {
    const s = this.h.g.state, v = active(s), n = specOf(s).guns, it = el.closest<HTMLElement>('.it'), from = it?.closest<HTMLElement>('[data-grid]')?.dataset.grid, i = from && !from.startsWith('slot:') ? this.grid(from)?.list.find((k) => k.uid === +it!.dataset.uid!) : undefined; if (!i || ITEMS[i.id].kind !== 'gun') return [];
    const seat = this.freeGun(); return Array.from({ length: n }, (_, k) => k).filter((k) => v.guns[k]).map((k) => { const g = this.inSlot(`gun:${k}`)!; return `<div class="worn"><small>${n > 1 ? (k ? 'На площадке' : 'На крыше') : 'На машине'}${k === seat ? ', его заменит' : ''}</small><b class="${tint(g)}">${itemName(g)}</b><p class="facts">${this.gunFacts(g.id as GunId, g.trim, false)}</p></div>`; });
  }
  private words(el: HTMLElement): string {
    const s = this.h.g.state, it = el.closest<HTMLElement>('.it'), from = it?.closest<HTMLElement>('[data-grid]')?.dataset.grid, item = from && this.grid(from)?.list.find((i) => i.uid === +it!.dataset.uid!), red = (l: string[]) => l.map((r) => `<p class="bad">${r}</p>`).join('');
    if (item) return `<b class="${tint(item)}">${itemName(item)}${(ITEMS[item.id].stack ?? 1) > 1 && !tied(item) ? `, ${this.shop(from!) ? 'в стопке до' : `${qty(item)} из`} ${ITEMS[item.id].stack}` : ''}</b>${red(this.whyItem(from!, item))}<p class="facts">${ITEMS[item.id].kind === 'gun' ? this.gunFacts(item.id as GunId, item.trim) : this.trims(item.trim)}</p>${this.prices(item)}`;
    const key = el.closest<HTMLElement>('[data-part]')?.dataset.part ?? (() => { const k = el.closest<HTMLElement>('.slot[data-slot]')?.dataset.slot; return k && !k.includes(':') ? `${k}:${active(s)[k as E.Slot]}` : undefined; })();
    if (!key) return ''; const [k, id] = key.split(':') as [string, string]; if (k === 'car') return `<b>${VEHICLES[id as VehicleKind].name}</b>${red(this.why(key))}<p>${this.car(id as VehicleKind)}</p>`;
    const v = active(s), name = k === 'kit' ? KITS[id as Kit][0] : E.partDef(v.kind, k as E.Slot, id as E.PartId).name, facts = this.partFacts(k as Shelf, id); return `<b>${name}</b>${red(this.why(key))}<p class="facts">${facts || '<span>как сейчас</span>'}</p>`;
  }
  hide() { this.tip.hidden = true; }
  /** Что примерить на машину, когда курсор над этим элементом. */
  trial(el: HTMLElement): string | undefined {
    const t = el.closest<HTMLElement>('[data-try]')?.dataset.try; if (t) return t; const it = el.closest<HTMLElement>('.cells .it'), from = it?.closest<HTMLElement>('[data-grid]')?.dataset.grid, i = from && this.grid(from)?.list.find((k) => k.uid === +it!.dataset.uid!); return i && ITEMS[i.id].kind === 'gun' ? `gun:${this.freeGun()}:${i.id}` : undefined;
  }
  private tryOn(what?: string): VehicleState {
    const s = this.h.g.state, [cmd, x = '', y = ''] = (what ?? this.pick ?? '').split(':'), v = structuredClone(active(s)), fit = () => { const n = buildSpec(v).guns; v.guns.length = Math.min(v.guns.length, n); while (v.guns.length < n) v.guns.push(null); };
    if (cmd === 'car') return s.garage.find((c) => c.kind === x) ?? newVehicle(x as VehicleKind, BARE);
    if (cmd === 'up') { const k = x as UpgradeId; v.upgrades[k] = Math.min(UPGRADES[k].max, v.upgrades[k] + 1); }
    if (cmd === 'gun') v.guns[+x] = y as GunId;
    if (['cab', 'bed', 'wheels', 'engine', 'ram', 'gadget', 'kit', 'paint', 'emblem', 'trophy'].includes(cmd!)) { Object.assign(v, { [cmd!]: x }); if (cmd === 'bed') fit(); }
    return v;
  }
  /** Показывает машину на подиуме и пересчитывает характеристики с примеренной деталью. */
  stand(what?: string) {
    const el = document.getElementById('stats'), s = this.h.g.state; if (!document.getElementById('podium')) return;
    const v = this.tryOn(what), now = specOf(s), sp = buildSpec(v, perks(s)); this.h.podium.show(v); const plate = document.getElementById('plate'); if (plate) plate.innerHTML = `<b>${sp.name}</b>`; if (!el) return;
    const row = (i: Glyph, name: string, a: number, b: number, max: number, unit = '') => { const d = Math.round(b - a); return `<div class="stat">${glyph(i)}<span>${name}</span><i class="bar"><i style="width:${Math.min(100, (b / max) * 100)}%"></i></i><b>${Math.round(b)}${unit}</b><em class="${d > 0 ? 'good' : 'bad'}">${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</em></div>`; };
    const html = `${row('speed', 'Скорость', now.vmax, sp.vmax, 135)}${row('hp', 'Прочность', now.hp, sp.hp, 850)}${row('pull', 'Тяга', now.accel * 10, sp.accel * 10, 90)}${row('armor', 'Броня', now.armor, sp.armor, sp.cap!, ` из ${sp.cap}`)}${row('trunk', 'Багажник', cellsOf(now.grid), cellsOf(sp.grid), 70)}${row('fuel', 'Бак', now.tank, sp.tank, 75, ' л')}`; if (el.innerHTML !== html) el.innerHTML = html;
  }
  /** Подгоняет клетки под свободное место. */
  size(root: HTMLElement) {
    const cell = (e: HTMLElement, max: number, tall: number) => { const c = e.querySelector<HTMLElement>('.cells'); if (c) c.style.setProperty('--c', `${Math.max(16, Math.floor(Math.min(max, (e.clientWidth - 18) / +e.dataset.w!, tall / +e.dataset.h!)))}px`); };
    for (const e of root.querySelectorAll<HTMLElement>('.fit')) { const hold = e.closest<HTMLElement>('.hold'); cell(e, e.closest('.cargo') ? 64 : hold ? 46 : 54, hold ? Math.max(90, hold.getBoundingClientRect().bottom - e.getBoundingClientRect().top - (e.closest('.cargo:not(.tall)') ? 170 : 24)) : 330); }
  }
}
