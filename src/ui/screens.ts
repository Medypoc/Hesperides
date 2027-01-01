/** Экраны города, диалоги, навыки, карта и пауза. */
import { effectRow } from './effects';
import type { Dialog, Game } from '../sim/game';
import { BOSSES, FORTS, POSTS, GUNNERS, RIVALS, type GunnerId, type RivalId, CFG, CHARS, EPILOGUE, FACTIONS, MAKES, POIS, QUESTS, SKILLS, TOWNS, TRAITS, VEHICLES, keys, moodOf, type CharId, type FactionId, type Feel, type QuestId, type SkillId, type TownId, type TraitId, PERKS } from '../sim/data';
import * as E from '../sim/economy';
import { active, count, learn, nightAt, repTier, specOf, stock, xpFor, type Contract } from '../sim/state';
import { used, type Size } from '../sim/trunk';
import { about as townAbout, echoes, owner } from '../sim/echo';
import { Drag } from './cells';
import { Bay, btn, pips } from './bay';
import { version } from '../../package.json';
import { backdrop, portrait } from './art';
import { glyph } from './glyphs';
import { first, plan } from './skillplan';
import { COVER, hero, heroic, painting, speaks } from './paint';
import { SKY_NAME } from '../sim/weather';
import { FRAME, SIDE, STORY, WAY, esc, landTint, type Hud } from './hud';
import { clamp } from '../sim/math';
import { caps, device, pad, type PadKey } from './keys';
import type { Podium } from '../render/podium';
import { DIALS, type Dial } from '../platform/music';
import { MODES, type Mode } from '../render/quality';
import { RULES, pickPreset, settings, tuneRule, type RuleId, type Rules } from '../sim/rules';

type Tab = 'bar' | 'market';
type Page = 'jobs' | 'places' | 'fame' | 'hero' | 'wanted';
/** Машины фракции: сначала первая, потом тяжёлая. */
const cars = (f: FactionId) => MAKES.filter((k) => VEHICLES[k].maker === f).sort((a, b) => VEHICLES[a].price - VEHICLES[b].price).map((k) => VEHICLES[k].name);
const PAGES: [Page, string][] = [['jobs', 'Задания'], ['places', 'Места'], ['fame', 'Репутация'], ['hero', 'Персонаж'], ['wanted', 'Розыск']];
type Setting = 'game' | 'controls' | 'audio' | 'graphics';
/** Вкладки паузы. Статистика лежит в журнале, на странице персонажа. */
const SET: [Setting, string][] = [['controls', 'Управление'], ['audio', 'Звук'], ['graphics', 'Графика'], ['game', 'Игра']];
const TABS: [Tab, string][] = [['bar', 'Бар'], ['market', 'Гараж и торговля']];
/** Как хозяева города зовут вас за глаза. */
const WARM: Record<string, string> = { Враг: 'враг', Подозрение: 'подозрительный тип', Нейтралитет: 'никто', Союзник: 'друг', Свой: 'свой' };
const cellsOf = ([w, h]: Size) => w * h;
const box = () => document.getElementById('screen')!;
const hush = (muted: boolean) => (muted ? 'Включить звук' : 'Выключить звук');
const dial = (d: Dial, v: number) => `<label><span>${DIALS[d]}</span><input type="range" min="0" max="100" step="5" value="${v}" data-vol="${d}" style="--v:${v}%"><b>${v} %</b></label>`;
/** Ползунок настроек игры: закрашенная часть считается от его начала, а не от нуля. */
const fill = (id: RuleId, v: number) => { const S = RULES.sliders[id]; return `${((v - S.min) / (S.max - S.min)) * 100}%`; };
const lever = (id: RuleId, v: number) => { const S = RULES.sliders[id]; return `<label><span>${S.name}<small>${S.hint}</small></span><input type="range" min="${S.min}" max="${S.max}" step="${RULES.step}" value="${v}" data-rule="${id}" style="--v:${fill(id, v)}"><b>${v} %</b></label>`; };
/** Подсказка для тех, у кого браузер не пускает игру к видеокарте. */
const SLOW = `<div class="slow"><b>Видеокарта не работает</b><p>Браузер рисует игру процессором, поэтому она тормозит. В Chrome и Edge откройте «Настройки», раздел «Система», включите аппаратное (графическое) ускорение и перезапустите браузер. Если оно уже включено, верните в chrome://flags пункт «Choose ANGLE graphics backend» в положение Default.</p></div>`;

/** Управление геймпадом для экрана паузы. */
const PAD_KEYS: string[][] = [[['RT', 'LT'], 'газ, тормоз и задний ход'], [['LS'], 'руль'], [['RS'], 'поворот камеры, башня идёт за прицелом'], [['RB'], 'огонь из первого орудия'], [['LB'], 'огонь из второго орудия, орудия стреляют по очереди'], [['A'], 'ручной тормоз, занос'], [['B'], 'оснастка: ускоритель, мины, дым или масло, что стоит'], [['X'], 'въехать, осмотреть, поговорить, а если рядом никого, перезарядка'], [['Y'], 'починка инструментами: 3 секунды на стоянке'], [['R3'], 'нажать стик: взять врага на прицел или отпустить, отклонить: другой враг'], [['R3'], 'нажать стик и держать: камера ближе, дальше, сверху'], [['L3'], 'нажать и держать стик: деньги, груз и задания'], [['Up'], 'фары ночью: с ними видно дорогу, без них не видно вас'], [['Right', 'Left', 'Down'], 'багажник, журнал, навыки'], [['View', 'Menu'], 'карта, пауза'], [['LB', 'RB'], 'в меню: соседний экран или вкладка'], [['LT', 'RT'], 'в меню: страницы'], [['X'], 'удерживать в бою: откупиться, если изучен подкуп']].map(([k, t]) => [(k as PadKey[]).map(pad).join(' '), t as string]);

export class Screens {
  open: 'title' | 'town' | 'dialog' | 'skills' | 'map' | 'menu' | 'journal' | 'defeat' | 'trunk' | 'loot' | 'ending' | null = null; private bay: Bay; private drag: Drag; private tab: Tab = 'bar'; private page: Page = 'jobs'; private set: Setting = 'controls'; private defeatText = ''; private confirmNew = false; private hot = '';
  /** Стрелок, с которым говорим в баре. */ private pal: GunnerId | null = null;
  constructor(private g: Game, private hud: Hud, private cb: { play: () => void; fresh: () => void; swap: () => void; sound: (n: 'click' | 'coin' | 'no') => void; mute: () => boolean; muted: () => boolean; savedOk: () => boolean; podium: Podium; /** Игру рисует процессор, а не видеокарта. */ soft: boolean; /** Мягкий свет: спросить или переключить. */ mellow: (on?: boolean) => boolean; /** Громкость, 0–100: спросить или поменять. */ tune: (d: Dial, v?: number) => number; gfx: (m?: Mode) => { mode: Mode; fps: number } }) {
    box().addEventListener('input', (e) => this.dial(e.target as HTMLInputElement)); box().addEventListener('change', (e) => { if ((e.target as HTMLElement).dataset.vol === 'fx') this.cb.sound('coin'); });
    box().addEventListener('click', (e) => { if (e.target instanceof HTMLCanvasElement) this.pin(e, e.target); });
    const it = this; this.bay = new Bay({ g, podium: cb.podium, render: () => this.render(), sound: (n) => cb.sound(n), get open() { return it.open; }, get town() { return it.open === 'town'; } });
    this.drag = new Drag(box(), { find: (n, uid) => this.bay.grid(n)?.list.find((i) => i.uid === uid), look: (n) => (this.bay.shop(n) ? null : this.bay.grid(n)), pick: (h) => { if (h.from.startsWith('slot:')) return this.act(h.from); this.bay.choose(h); this.cb.sound('click'); this.render(); }, quick: (h) => this.bay.move(h), use: (h) => this.bay.use(h), drop: (h, to, at) => this.bay.move(h, to, at), suits: (id, slot) => this.bay.suits(id, slot), part: (key) => { if (this.open !== 'town') return; const a = this.bay.part(key); if (a) this.act(a); } });
    // Наведённая вещь сразу примеряется на машину, а у курсора появляется подсказка.
    for (const n of ['pointerover', 'focusin'] as const) box().addEventListener(n, (e) => { if (this.rigged && !this.drag.busy) this.bay.stand(this.bay.trial(e.target as HTMLElement)); });
    box().addEventListener('pointermove', (e) => { if (this.rigged) this.bay.hover(this.drag.busy ? null : (e.target as HTMLElement), e.clientX, e.clientY); }); box().addEventListener('pointerleave', () => this.bay.hide()); addEventListener('resize', () => { if (this.rigged) this.bay.size(box()); });
    // Окно перерисовалось под неподвижным курсором: такое движение нулевое, портреты на него не отвечают.
    box().addEventListener('pointermove', (e) => { if (this.open === 'dialog' && (e.movementX || e.movementY)) this.light(e.target as Element); });
    box().addEventListener('focusin', (e) => { if (this.open === 'dialog' && performance.now() - this.drawn > 200) this.light(e.target as Element); });
    box().addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act!); });
  }
  /** На экране машина со слотами: гараж, багажник или добыча. */
  private get rigged() { return this.open === 'trunk' || this.open === 'loot' || (this.open === 'town' && this.tab === 'market'); }
  /** Вещь сейчас в руке. */
  get carrying() { return this.drag.busy; }
  /** Вещь под рамкой геймпада: клетка багажника, прилавка или занятый слот машины. */
  private under(el: HTMLElement) { const from = el.closest<HTMLElement>('[data-grid]')?.dataset.grid, uid = (el.matches('.it') ? el : el.querySelector<HTMLElement>('.it'))?.dataset.uid, item = from && uid !== undefined ? this.bay.grid(from)?.list.find((i) => i.uid === +uid) : undefined; return item ? { from: from!, item: { ...item } } : null; }
  pick(el: HTMLElement) { const h = this.under(el); if (h) { this.bay.choose(h); this.cb.sound('click'); this.render(); } }
  /** То же, что правая кнопка мыши. */
  use(el: HTMLElement) { const h = this.under(el), key = el.dataset.part; if (h) this.bay.use(h); else if (key) { const a = this.bay.part(key); if (a) this.act(a); } }
  /** Что сделает быстрая кнопка, пустая строка, если ничего. Машину покупают только кнопкой в карточке. */
  useName(el: HTMLElement): string { if (!this.rigged) return ''; const h = this.under(el), key = el.dataset.part; return h ? this.bay.useName(h) : key && !key.startsWith('car:') && this.open === 'town' && !el.classList.contains('here') ? (/\d/.test(el.querySelector('em')?.textContent ?? '') ? 'купить и поставить' : 'поставить') : ''; }
  peek(el: HTMLElement | null) { if (!this.rigged) return; const r = el?.getBoundingClientRect(); this.bay.hover(el, r?.right ?? 0, r?.top ?? 0, r?.left); }
  /** Игрок сменил устройство: подсказки на экране другие. */
  flip() { if (this.open && !this.drag.busy) this.render(); }
  get blocking() { return this.open !== null; }
  show(o: Screens['open']) { if (o === 'town' && this.tab === 'bar' && !this.g.state.post && this.g.mode === 'town' && this.g.quests.introduce(this.g.town)) o = 'dialog'; this.drag.stop(); if (this.open !== o) this.bay.reset(); this.open = o; this.confirmNew = false; this.render(); }
  close() { this.drag.stop(); this.bay.hide(); this.open = null; box().innerHTML = ''; box().hidden = true; }
  lose(text: string) { this.defeatText = text; this.show('defeat'); }
  key(n: number) { if (this.open === 'dialog') this.act(`opt:${n}`); else if (this.open === 'town') { const t = TABS[n]; if (t) this.act(`tab:${t[0]}`); } else if (this.open === 'journal') { const p = PAGES[n]; if (p) this.act(`j:${p[0]}`); } else if (this.open === 'menu') { const p = SET[n]; if (p) this.act(`set:${p[0]}`); } else if (this.open === 'loot') this.act(n ? 'lootEnd' : 'lootAll'); }
  escape() {
    if (this.open === 'skills' || this.open === 'map' || this.open === 'menu' || this.open === 'journal' || this.open === 'trunk' || this.open === 'ending') { this.close(); if (this.g.mode === 'town') this.show('town'); }
    else if (this.open === 'loot') this.act('lootEnd'); else if (this.open === 'defeat') this.show('town'); else if (this.open === null) this.show('menu');
  }

  /** Щелчок по карте ставит метку на место или цель задания. */
  private pin(e: MouseEvent, cv: HTMLCanvasElement) {
    const r = cv.getBoundingClientRect(), s = this.g.state, T = this.g.terrain, at = (k: number, c: number) => c + clamp((k - 0.5) * FRAME, -0.5, 0.5) * T.size, x = at((e.clientX - r.left - cv.clientLeft) / cv.clientWidth, T.cx), z = at((e.clientY - r.top - cv.clientTop) / cv.clientHeight, T.cz); let best = T.size * 0.022, track = `m:${Math.round(x)}:${Math.round(z)}`;
    const near = (p: { x: number; z: number }, id: string, r = 1) => { const d = Math.hypot(p.x - x, p.z - z) / r; if (d < best) { best = d; track = id; } }, own = s.track?.startsWith('m:') ? this.g.goal() : null;
    if (own) near(own, s.track!); for (const id of T.towns) if (this.g.fog.town(id)) near(TOWNS[id], `t:${id}`, 1.4); for (const id of T.places) if (this.g.fog.charted(id)) near(POIS[id], `p:${id}`);
    for (const t of this.g.errands()) if (!T.towns.some((k) => this.g.fog.town(k) && Math.hypot(TOWNS[k].x - t.x, TOWNS[k].z - t.z) < 40)) near(t, t.key, 1.2);
    s.track = s.track === track ? null : track; this.cb.sound('click'); this.render();
  }

  private act(a: string) {
    const g = this.g, s = g.state, [cmd, x = '', y = ''] = a.split(':'); let ok: boolean | null = null; this.hot = a;
    switch (cmd) {
      case 'play': this.cb.play(); return;
      case 'swap': this.cb.swap(); return;
      case 'new': if (!this.confirmNew) { this.confirmNew = true; this.render(); return; } this.cb.fresh(); return;
      case 'mute': this.cb.mute(); break;
      case 'gfx': this.cb.gfx(x as Mode); this.cb.sound('click'); break;
      case 'preset': pickPreset(this.g.state, x as Rules['preset']); this.cb.sound('click'); break;
      case 'autolevel': this.g.state.rules = { ...this.g.state.rules, auto: !this.g.state.rules.auto }; this.cb.sound('click'); break;
      case 'mellow': this.cb.mellow(!this.cb.mellow()); this.cb.sound('click'); break;
      case 'close': this.escape(); return;
      case 'skipIntro': this.close(); g.prologue.skip(); this.cb.sound('click'); return;
      case 'opt': { const o = g.dialog?.options[+x]; if (!o || o.disabled) return this.cb.sound('no'); this.cb.sound('click'); this.close(); g.answer(+x); if (g.mode === 'dialog') this.show('dialog'); return; }
      case 'tab': this.tab = x as Tab; this.bay.reset(); this.show('town'); return;
      case 'rest': g.rest(); ok = null; break;
      case 'leave': this.close(); g.leaveTown(); this.cb.sound('click'); return;
      case 'deskAsk': this.deal = true; break;
      case 'deskBack': this.deal = false; break;
      case 'deskTake': { const no = E.takeTask(s, s.post!); this.deal = false; ok = !no; if (no) g.note(no, 'bad'); g.refit(); break; }
      case 'person': this.pal = null; g.quests.sit(x as CharId); break;
      case 'gunner': this.pal = x as GunnerId; break;
      case 'hire': ok = g.crew.hire(x as GunnerId); if (ok) g.note(`${GUNNERS[x as GunnerId].name} садится к орудию`, 'good'); else g.note('Не хватает денег на задаток', 'bad'); break;
      case 'dismiss': g.crew.dismiss(); ok = null; break;
      case 'talk': { const o = g.bar && g.quests.options()[+x]; if (!o || o.disabled) return this.cb.sound('no'); o.run(); g.refit(); this.hot = ''; if (g.mode === 'dialog') { this.cb.sound('click'); this.show('dialog'); return; } break; }
      case 'lands': this.hud.lands = !this.hud.lands; break;
      case 'j': this.quitting = ''; this.page = x as Page; break;
      case 'set': this.set = x as Setting; this.confirmNew = false; break;
      case 'quit': { const k = a.slice(5); if (this.quitting !== k) { this.quitting = k; break; } this.quitting = ''; if (x === 'q') g.quests.quit(y as QuestId); else g.quit(+y); break; }
      case 'track': s.track = a.slice(6); this.show('map'); return;
      case 'endingOpen': this.show('ending'); return;
      case 'journalOpen': this.show('journal'); return;
      case 'trait': g.tame(a.slice(6) as TraitId); break;
      case 'skillsOpen': this.show('skills'); return;
      case 'lootAll': g.lootAll(); this.bay.reset(); if (!g.loot?.items.length) { this.close(); g.closeLoot(); this.cb.sound('coin'); return; } g.note('Остальное не помещается', 'bad'); break;
      case 'lootEnd': this.close(); g.closeLoot(); this.cb.sound('click'); return;
      case 'perk': this.perk = x; break;
      case 'learn': ok = learn(s, x as SkillId, y); g.refit(); break;
      default: { const r = this.bay.act(cmd!, x, y, a); if (r === undefined) return; ok = r; }
    }
    this.cb.sound(ok === null ? 'click' : ok ? 'coin' : 'no'); this.render();
  }

  render() {
    this.drag.stop(); this.bay.hide(); const el = box(), list = () => el.querySelector('.shelf') ?? el.querySelector('.panel'), keep = list()?.scrollTop ?? 0, tab = this.tab; el.hidden = !this.open; if (!this.open) { el.innerHTML = ''; return; }
    this.drawn = performance.now(); el.className = this.open; el.innerHTML = caps(this[this.open]()); if (this.open === 'dialog') { void el.offsetWidth; this.light(null); } else this.scened = ''; const p = list(); if (p && this.hot !== `tab:${tab}` && !/^(page|perk|learn|shelf|job|stall|bin|help|slot|j):/.test(this.hot)) p.scrollTop = keep;
    const slot = el.querySelector<HTMLElement>('#podium'); if (slot) { this.cb.podium.mount(slot); this.bay.stand(); } if (this.rigged) this.bay.size(el);
    const talk = el.querySelector('.log'); if (talk) { const now = talk.querySelector<HTMLElement>('.now'); talk.scrollTop = now ? Math.max(0, now.offsetTop - 60) : talk.scrollHeight; if (talk.scrollTop + talk.clientHeight < talk.scrollHeight - 4 && !now) talk.scrollTop = talk.scrollHeight; }
    if (this.open === 'map') this.hud.draw(el.querySelector('canvas')!, 0);
    const f = this.hot && el.querySelector<HTMLElement>(`[data-act="${CSS.escape(this.hot)}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true }); this.hot = '';
  }

  private title() {
    const s = this.g.state, played = s.stats.seconds > 5;
    return `<img class="pano" src="${COVER}" alt="" draggable="false"><div class="cover"><h1>Гесперида</h1><p class="lead-in">1921 год. Вы Эдвард Хейл, водитель грузовика. Ваш отец, мистер Джозеф Хейл, пропал на острове три года назад. Торговая компания говорит, что он погиб, и требует, чтобы вы выплатили его долги. Но его могила пустая.</p>
      <div class="acts">${btn('play', played ? `Продолжить, день ${s.day}` : 'Начать', false, 'main')}${played ? btn('new', this.confirmNew ? 'Точно стереть и начать?' : 'Новая игра') : ''}${btn('swap', s.coast === 'new' ? 'Вернуться к обычной игре' : 'Новая карта: проба')}</div>${s.coast === 'new' ? '<p class="small">Вы на пробной карте первого региона. Сюжета и заданий здесь нет, обычная игра сохранена отдельно.</p>' : ''}
      <p class="keys">${device.pad ? `${pad('RT')} газ ${pad('LT')} тормоз ${pad('LS')} руль ${pad('RS')} прицел ${pad('RB')} ${pad('LB')} огонь ${pad('B')} оснастка ${pad('A')} ручник ${pad('X')} действие ${pad('Y')} починка ${pad('View')} карта ${pad('Menu')} меню` : `<kbd>WASD</kbd> езда <kbd>мышь</kbd> прицел <kbd>ЛКМ</kbd> <kbd>ПКМ</kbd> огонь <kbd>Shift</kbd> оснастка <kbd>Пробел</kbd> ручник <kbd>E</kbd> действие <kbd>Q</kbd> починка <kbd>R</kbd> перезарядка <kbd>I</kbd> багажник <kbd>V</kbd> камера <kbd>M</kbd> карта`}</p><p class="small">Играть можно на клавиатуре с мышью или на геймпаде Xbox: нажмите на нём любую кнопку. Прототип ${version.replace(/\.0$/, '')}.</p></div>${this.cb.soft ? SLOW : ''}`;
  }
  /** Ползунок сдвинули: экран не перерисовываем, иначе он выскользнет из-под мыши. */
  private dial(e: HTMLInputElement) {
    const r = e.dataset.rule as RuleId | undefined; if (r) { const v = tuneRule(this.g.state, r, +e.value); e.style.setProperty('--v', fill(r, v)); e.nextElementSibling!.textContent = `${v} %`; for (const b of box().querySelectorAll<HTMLElement>('[data-act^="preset:"]')) b.classList.toggle('main', b.dataset.act === 'preset:own'); return; }
    const d = e.dataset.vol as Dial | undefined; if (!d) return; const v = this.cb.tune(d, +e.value); e.style.setProperty('--v', `${v}%`); e.nextElementSibling!.textContent = `${v} %`; const m = box().querySelector('[data-act=mute]'); if (m) m.textContent = hush(this.cb.muted());
  }
  private menu() {
    return `<div class="sheet book pause"><header><h2>Пауза</h2>${this.g.prologue.on ? btn('skipIntro', 'Пропустить обучение') : ''}${btn('close', 'Вернуться', false, 'main')}</header><nav>${SET.map(([id, n]) => `<button data-act="set:${id}" aria-pressed="${this.set === id}">${n}</button>`).join('')}</nav><div class="panel">${this[this.set]()}</div>
      <footer><p class="small">${this.cb.savedOk() ? 'Игра сохраняется сама: в городах и каждые 15 секунд пути.' : 'Браузер не даёт сохранять игру. Прогресс исчезнет, когда вы закроете вкладку.'}</p>${btn('new', this.confirmNew ? 'Точно стереть всё?' : 'Начать заново')}</footer></div>`;
  }
  private controls() {
    const l = (device.pad ? PAD_KEYS : [['W A S D', 'газ, тормоз, руль'], ['Мышь', 'поворот камеры, башня идёт за прицелом'], ['ЛКМ', 'огонь из первого орудия'], ['ПКМ', 'огонь из второго орудия, орудия стреляют по очереди'], ['Shift', 'оснастка: ускоритель, мины, дым или масло, что стоит'], ['Пробел', 'ручной тормоз, занос'], ['E', 'въехать, осмотреть, поговорить'], ['Q', 'починка инструментами: 3 секунды на стоянке'], ['R', 'перезарядка: сменить магазин заранее'], ['B', 'откупиться в бою, если изучен подкуп'], ['L', 'фары ночью: с ними видно дорогу, без них не видно вас'], ['V', 'вид от третьего лица или сверху'], ['Колесо', 'ближе или дальше'], ['I', 'багажник: переложить и повернуть вещи'], ['J', 'журнал: задания, места, репутация, персонаж'], ['Tab', 'показать деньги, груз и задания'], ['M, K, N', 'карта, навыки, звук'], ['Ё', 'консоль с командами: клавиша под Esc']]), half = Math.ceil(l.length / 2);
    return [l.slice(0, half), l.slice(half)].map((k) => `<section><table>${k.map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table></section>`).join('');
  }
  private audio() { return `<section><div class="dials">${keys(DIALS).map((k) => dial(k, this.cb.tune(k))).join('')}</div><div class="acts">${btn('mute', hush(this.cb.muted()))}</div></section>`; }
  /** Сложность: готовые наборы, ползунки и автолевелинг. Меняется в любой момент. */
  private game() {
    const s = this.g.state, now = settings(s), P = RULES.presets, F = RULES.fixed, on = s.rules.auto;
    return `<section class="rules"><div class="acts">${keys(P).map((k) => btn(`preset:${k}`, P[k].name, false, s.rules.preset === k ? 'main' : '')).join('')}${btn('preset:own', RULES.own, false, s.rules.preset === 'own' ? 'main' : '')}</div><div class="dials">${keys(RULES.sliders).map((k) => lever(k, now[k])).join('')}</div>
      <button class="tick" role="checkbox" aria-checked="${on}" data-act="autolevel"><i></i><span>Автолевелинг<small>${on ? 'враги растут вместе с вами' : `уровень врагов случайный: ${F.home.join('–')} на побережье, ${F.high.join('–')} на нагорье`}</small></span></button></section>`;
  }
  private graphics() { return `<section><div class="acts">${keys(MODES).map((k) => btn(`gfx:${k}`, MODES[k], false, this.cb.gfx().mode === k ? 'main' : '')).join('')}${btn('mellow', this.cb.mellow() ? 'Мягкий свет: включён' : 'Мягкий свет: выключен')}</div><p class="small">${this.cb.gfx().fps ? `Сейчас ${this.cb.gfx().fps} кадров в секунду. ` : ''}«Авто» само подбирает качество под ваш компьютер.</p>${this.cb.soft ? SLOW : ''}</section>`; }
  private map() {
    const key = (pic: string, name: string) => `<p><svg viewBox="0 0 28 28" aria-hidden="true">${pic}</svg><span>${name}</span></p>`, ink = 'stroke="#1c2422" stroke-width="2"', T = this.g.terrain.lay.name, gem = (c: string) => `<path d="M14 3l11 11-11 11L3 14z" fill="${c}" ${ink}/>`;
    return `<div class="sheet atlas"><canvas width="1000" height="1000" aria-label="Карта местности"></canvas><div class="side"><header><h2>${T}</h2><div class="acts">${btn('journalOpen', 'Журнал')}${btn('close', 'Закрыть', false, 'main')}${btn('lands', this.realm() ? 'Скрыть земли фракций' : 'Показать земли фракций', false, this.realm() ? 'on' : '')}</div></header><div class="legend">
      ${key(`<path d="M14 3l8 21-8-5-8 5z" fill="${WAY}" ${ink}/>`, 'Вы')}${key(gem(STORY), 'Основной сюжет')}${key(gem(SIDE), 'Доп. задания и контракты')}${this.g.state.pile ? key(`<path d="M7 18a10 10 0 1 1 14 0v7H7z" fill="#f4ecd8" ${ink}/><circle cx="10" cy="13" r="3" fill="${SIDE}"/><circle cx="18" cy="13" r="3" fill="${SIDE}"/><path d="M14 16l1.6 3h-3.2z" fill="#1c2422"/>`, 'Потерянный груз') : ''}${key(`<path d="M2 20C10 20 8 8 26 8" fill="none" stroke="#f4ecd8" stroke-width="9"/><path d="M2 20C10 20 8 8 26 8" fill="none" stroke="${WAY}" stroke-width="5"/>`, 'Лучший путь до цели')}${this.realm() ? '' : [...new Set(this.g.terrain.towns.filter((t) => this.g.fog.town(t)).map((t) => owner(this.g.state, t)))].map((f) => key(`<g fill="${FACTIONS[f].color}" ${ink}><path d="M4 23V13h9v10zM15 23V15h9v8z"/><path d="M2 13l6.5-6 6.5 6zM13 15l6.5-5 6.5 5z"/></g>`, `Город, ${FACTIONS[f].short}`)).join('')}${this.realm() ? keys(FACTIONS).map((f) => key(`<rect x="3" y="5" width="22" height="18" fill="${landTint(f)}" opacity=".75" ${ink}/>`, `Земли и города, ${FACTIONS[f].short}`)).join('') : ''}${this.g.terrain.pumps.some((q) => this.g.fog.pump(q)) ? key(`<path d="M6 23V10h5l3-5h7v18z" fill="#e6a23c" ${ink}/><path d="M10 14l6 6m0-6l-6 6" ${ink}/>`, 'Заправка') : ''}${key('<circle cx="14" cy="14" r="8" fill="#fff6dc" stroke="#8a7048" stroke-width="3"/>', 'Место, где вы были')}${key('<circle cx="14" cy="14" r="8" fill="none" stroke="#b3ab96" stroke-width="3"/>', 'Место, где вы не были')}${this.g.fog.full ? '' : key('<rect x="3" y="3" width="22" height="22" fill="#a8966f" stroke="#1c2422" stroke-width="2"/><path d="M4 14L14 4M4 24L24 4M14 24l10-10" stroke="#4a3a28" stroke-width="2" opacity=".5"/>', 'Неизвестная земля')}${key(`<path d="M14 4l11 20H3z" fill="#c8402c" ${ink}/>`, 'Крепость бандитов')}${keys(BOSSES).some((id) => this.g.giants.known(id)) ? key(`<path d="M14 4l11 20H3z" fill="#4a4038" ${ink}/>`, 'Громадина') : ''}${key('<path d="M2 14h24" stroke="#d9a066" stroke-width="6"/>', 'Большая дорога')}${key(`<path d="M4 25V13a10 10 0 0 1 20 0v12z" fill="#2b2318" stroke="#f4ecd8" stroke-width="2.5"/>`, 'Тоннель в другой регион')}${key('<path d="M2 14h24" stroke="#c08a64" stroke-width="4" stroke-dasharray="6 4"/>', 'Короткая тропа, опаснее')}
      <p class="small">${device.pad ? `Наведите прицел стиком и нажмите ${pad('A')}, чтобы проложить путь. Второе нажатие убирает метку.` : 'Щёлкните по карте, чтобы проложить путь. Второй щелчок убирает метку.'}${this.mapGoal()}${this.g.fog.full ? '' : ' Всю карту продаёт картограф. Он живёт в глуши, у его дороги стоят вышки с флагом.'}</p></div></div></div>`;
  }
  private realm() { return this.hud.lands; }
  private mapGoal() { const g = this.g.goal(); return g ? ` Сейчас ведём к: <b>${esc(g.name)}</b>.` : ''; }
  private journal() {
    const news = this.g.quests.active().length + this.g.state.contracts.length;
    return `<div class="sheet book"><header><h2>Журнал</h2>${btn('close', 'Закрыть', false, 'main')}</header><nav>${PAGES.map(([id, n]) => `<button data-act="j:${id}" aria-pressed="${this.page === id}">${n}${id === 'jobs' && news ? ` <em>${news}</em>` : ''}</button>`).join('')}</nav><div class="panel">${this[this.page]()}</div></div>`;
  }
  /** Взятые дела одним столбцом: сюжет, дополнительные, контракты. Щелчок по строке открывает карту с этой целью. */
  /** От чего игрок собрался отказаться: второе нажатие подтверждает. */ private quitting = '';
  private jobs() {
    const g = this.g, s = g.state, marks = g.errands(), act = g.quests.active().map(([id]) => id), done = keys(s.quests).filter((id) => s.quests[id]!.done), main = (id: QuestId) => QUESTS[id].kind === 'story';
    const row = (key: string, story: boolean, title: string, text: string, free = '', quit = '') => { const on = s.track === key || !!s.track?.startsWith(`${key}:`), open = marks.some((e) => e.key === key), body = `<i class="gem" style="background:${story ? STORY : SIDE}"></i><span><b>${esc(title)}</b><small>${esc(text)}</small></span>`; const no = quit ? `<button class="quit${this.quitting === quit ? ' sure' : ''}" data-act="quit:${quit}" title="Отказаться">${this.quitting === quit ? (quit[0] === 'c' ? `Точно? Репутация −${-CFG.quit.rep}` : 'Точно отказаться?') : 'Отказаться'}</button>` : ''; return `<div class="job">${open ? `<button class="task${on ? ' on' : ''}" data-act="track:${key}">${body}<em>${on ? 'Ведёт сюда' : 'На карте'}</em></button>` : `<div class="task">${body}<em>${free}</em></div>`}${no}</div>`; };
    const quests = (story: boolean) => act.filter((id) => main(id) === story).map((id) => row(`q:${id}`, story, QUESTS[id].title, g.quests.goalText(id), '', g.quests.canQuit(id) ? `q:${id}` : '')).join(''), next = g.quests.coming();
    return `<section class="tasks"><h3>Основной сюжет</h3>${quests(true) || `<p>${next ? `Следующая глава начнётся сама, когда у вас будет ${QUESTS[next].lvl}-й уровень.` : 'Все главы пройдены.'}</p>`}
      <h3>Доп. задания</h3>${quests(false) || '<p>Вы пока ничего не взяли.</p>'}
      <h3>Контракты</h3>${s.contracts.map((c) => row(`c:${c.id}`, false, c.title, this.progress(c), c.type === 'salvage' ? 'Собрать можно где угодно' : 'Цель на любой дороге', `c:${c.id}`)).join('') || '<p>Вы пока ничего не взяли.</p>'}
      ${done.length ? `<h3>Завершено</h3><p class="small">${done.map((id) => esc(QUESTS[id].title)).join(', ')}</p>` : ''}</section>`;
  }
  /** Места только той локации, где стоит машина. */
  private places() {
    const g = this.g, s = g.state, T = g.terrain, town = (id: TownId) => { const k = `t:${id}`; return `<button data-act="track:${k}" aria-pressed="${s.track === k}"><b>${TOWNS[id].name}</b><small>город</small></button>`; };
    const all = T.places.filter((id) => g.quests.known(id)), forts = g.forts.list(), hidden = forts.filter((b) => !g.fog.open(b) && !g.forts.taken(b.fort!)).length, list = all.filter((id) => g.fog.charted(id)).sort((a, b) => +s.pois.includes(b) - +s.pois.includes(a));
    return `<section><h3>${T.lay.name}</h3><div class="places">${T.towns.filter((id) => g.fog.town(id)).map(town).join('')}${list.map((id) => { const seen = s.pois.includes(id); return `<button data-act="track:p:${id}" aria-pressed="${s.track === `p:${id}`}"${seen ? '' : ' class="unseen"'}><b>${POIS[id].name}</b><small>${seen ? (g.quests.empty(id) ? 'людей здесь больше нет' : `${POIS[id].who}, ${POIS[id].role}`) : 'вы там ещё не были'}</small></button>`; }).join('')}</div><p class="small">${device.pad ? 'Выберите место' : 'Щёлкните по месту'}, и мы проложим к нему путь.${all.length > list.length ? ` Ещё не найдено мест: ${all.length - list.length}. Они появятся здесь, когда вы проедете рядом.` : ''}</p></section>
      <section><h3>Крепости</h3><div class="places">${forts.filter((b) => g.fog.open(b) || g.forts.taken(b.fort!)).map((b) => { const F = FORTS[b.fort!]!, on = g.forts.taken(b.fort!), k = `w:fort:${b.fort}`; return `<button data-act="track:${k}" aria-pressed="${s.track === k}" title="${esc(F.about)}"><b>${F.name}</b><small>${g.forts.holder(b.fort!) ? `теперь здесь ${FACTIONS[g.forts.holder(b.fort!)!].short}: ремонт и лавка` : on ? 'взята, решите на месте, кому её отдать' : `вожак ${F.boss}, стрелки: ${CFG.grade.many[Math.min(3, b.fort!)]!.toLowerCase()}`}</small></button>`; }).join('')}</div>${hidden ? `<p class="small">Ещё не найдено крепостей: ${hidden}.</p>` : ''}</section>`;
  }
  private fame() {
    const s = this.g.state;
    return `<section>${keys(FACTIONS).map((f) => { const F = FACTIONS[f], r = s.rep[f]; return `<div class="rep"><b><i class="sw" style="background:${F.color}"></i>${F.name}</b><span>${repTier(r).name.toLowerCase()}, ${r}</span><i class="bar scale"><i style="left:${Math.min(50, 50 + r / 2)}%;width:${Math.abs(r) / 2}%;background:${F.color}"></i></i><p class="small ${r >= 25 ? 'good' : ''}">С 25: ${F.perk}. ${F.aid}.</p><p class="small ${r >= 60 ? 'good' : ''}">С 60: ${F.tech}. После поездки на нагорье: с ${CFG.feud.cars[0]} машина ${cars(f)[0]}, с ${CFG.feud.cars[1]} машина ${cars(f)[1]}.</p><p class="small">Их враги: ${F.foes.map((x) => FACTIONS[x].short).join(', ')}. Помощь одним портит отношения с другими.</p></div>`; }).join('')}</section><section>${this.changes()}</section>`;
  }
  /** Черта с переключателем. Выключенная не действует ни плюсом, ни минусом. */
  private trait(t: TraitId) { const g = this.g, off = g.state.muted.includes(t), town = g.mode === 'town'; return `<div class="card${off ? ' off' : ''}"><div><b>${TRAITS[t].name}${off ? ' (выключена)' : ''}</b><p class="good">${TRAITS[t].plus}</p><p class="bad">${TRAITS[t].minus}</p>${town ? '' : '<small>Переключить можно в городе</small>'}</div>${btn(`trait:${t}`, off ? 'Включить' : 'Выключить', !town)}</div>`; }
  /** Карточка персонажа: уровень, навыки, черты, машина и счёт дел. */
  private hero() {
    const g = this.g, s = g.state, v = active(s), sp = specOf(s), max = s.level >= CFG.maxLevel, traits = keys(TRAITS).filter((t) => s.traits.includes(t)), row = ([a, b]: (string | number)[]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`;
    const mug = painting('edward');
    return `<section><div class="self">${mug ? `<span class="card3">${mug}</span>` : ''}<div><h2>Эдвард Хейл</h2><p class="who">водитель грузовика</p><h3>Уровень ${s.level} <small>${max ? 'предел' : `опыт ${s.xp} из ${xpFor(s.level)}`}</small></h3><i class="bar xp"><i style="width:${max ? 100 : (s.xp / xpFor(s.level)) * 100}%"></i></i>${s.points ? `<p>Свободных очков навыков: <b>${s.points}</b> ${btn('skillsOpen', 'Открыть навыки', false, 'main')}</p>` : ''}</div></div>
      <table>${keys(SKILLS).map((id) => row([SKILLS[id].name, pips(s.skills[id], 6)])).join('')}</table>
      <h3>Черты характера</h3>${traits.map((t) => this.trait(t)).join('') || '<p>Пока нет. Черта появляется сама от того, что вы делаете чаще всего.</p>'}</section>
      <section><h3>Машина</h3><table>${[['Название', sp.name], ['Прочность', `${Math.round(v.hp)} из ${sp.hp}`], ['Скорость', `${Math.round(sp.vmax)} км/ч`], ['Стрелок', s.gunner ? GUNNERS[s.gunner].name : 'нет']].map(row).join('')}</table>
      <h3>Статистика</h3><table>${this.score().map(row).join('')}${row(['Деньги', `${s.money} $`])}${s.apples ? row(['Золотое яблоко', s.apples]) : ''}</table>${s.ending ? btn('endingOpen', 'Перечитать развязку') : ''}</section>`;
  }
  private score(): (string | number)[][] { const s = this.g.state, st = s.stats; return [['День', s.day], ['Время за рулём', `${Math.floor(st.seconds / 60)} мин`], ['Выполнено контрактов и заданий', st.trips], ['Побеждено бандитов', st.kills], ['Поражения', st.defeats], ['Заработано', `${st.earned} $`]]; }
  /** Розыск: соперники, крепости и громадины с тем, что о них известно. */
  private wanted() {
    const g = this.g, s = g.state;
    const known = keys(RIVALS).filter((id) => s.level >= RIVALS[id].level || s.rivals[id]?.met), boss = keys(BOSSES).filter((id) => g.giants.known(id));
    const mood = (id: RivalId) => { const r = s.rivals[id]; return s.marks.includes(`friend:${id}`) ? 'Ваш должник, приедет на помощь' : s.marks.includes(`rival:${id}`) ? 'Больше не помеха' : !r?.met ? 'Ещё не встречались' : `Встреч: ${r.met}, побед ваших ${r.beat}, его ${r.lost}`; };
    return `<section><h3>Соперники</h3>${known.map((id) => `<div class="card foe-card"><span class="mug">${portrait('none', RIVALS[id].look, id)}</span><div><small>${mood(id)}</small><b>${RIVALS[id].name}</b><p>${esc(RIVALS[id].rumor)}</p></div></div>`).join('') || '<p>Пока никого.</p>'}</section><section><h3>Громадины</h3>${boss.map((id) => `<div class="card"><div><small>${g.giants.done(id) ? 'Громадина повержена' : 'Громадина'}</small><b>${BOSSES[id].name}</b><p>${esc(g.giants.done(id) ? BOSSES[id].end : BOSSES[id].rumor)}</p></div>${g.giants.done(id) ? '' : btn(`track:w:boss:${id}`, 'Показать на карте')}</div>`).join('')}
      ${boss.length < keys(BOSSES).length ? '<p class="small">О других громадинах заговорят, когда вы наберётесь опыта.</p>' : ''}</section>`;
  }
  /** Что ваши поступки сделали с континентом. */
  private changes() {
    const l = echoes(this.g.state).slice().reverse(); return `<h3>Что изменилось</h3>${l.map((e) => `<div class="card"><div><small>${e.town ? TOWNS[e.town].name : 'Дороги'}</small><b>${esc(e.title)}</b><p>${esc(e.text)}</p></div></div>`).join('') || '<p>Пока ничего. Мир ждёт, что вы решите.</p>'}`;
  }
  private progress(c: Contract) { const s = this.g.state; return c.lost ? 'Груз потерян, его можно подобрать на месте боя' : c.item ? `Везём в ${TOWNS[c.to].name}${c.via ? (c.seen ? ', отметка есть' : `. Сначала заехать: ${POIS[c.via].name}`) : ''}` : c.type === 'salvage' ? `Собрано ${Math.min(stock(s, 'part'), c.need!)} из ${c.need}` : `Сделано ${c.progress} из ${c.need}`; }
  /** Развязка: чем кончилось и что стало с людьми, которых вы встретили. */
  private ending() {
    const s = this.g.state, E1 = EPILOGUE.endings[s.ending ?? ''] ?? EPILOGUE.endings['act2:stay']!, lines = EPILOGUE.heroes.map((l) => this.g.quests.told(l)).filter(Boolean);
    return `<div class="finale paper"><p class="who">Гесперида, день ${s.day}. Конец второго акта</p><h1>${esc(E1.title)}</h1><p class="big">${esc(E1.text)}</p>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}<p class="small">${Math.round(s.stats.seconds / 60)} мин за рулём, рейсов: ${s.stats.trips}, побеждено бандитов: ${s.stats.kills}. Продолжение следует. Дорога никуда не делась: можно ехать дальше и доделать начатое.</p><div class="acts">${btn('close', 'Ехать дальше', false, 'main')}</div></div>`;
  }
  /** Стрелок за столиком: условия и рукопожатие. */
  private mate(id: GunnerId) {
    const P = GUNNERS[id], s = this.g.state, mine = s.gunner === id;
    return `<div class="chatwith"><div class="face">${portrait('none', P.look, id)}</div><div><h2>${P.name}</h2><p class="who">Стрелок: ${P.perk}</p><p class="line">${esc(P.about)}</p><p>Задаток ${P.fee} $, потом ${Math.round(P.share * 100)} % с каждого контракта. Едет с вами в машине, места в багажнике не занимает.${s.gunner && !mine ? ` ${GUNNERS[s.gunner].name} уступит место.` : ''}</p><div class="acts">${mine ? btn('dismiss', 'Попрощаться') : btn(`hire:${id}`, `Нанять за ${P.fee} $`, s.money < P.fee, 'main')}</div></div></div>`;
  }
  private bar(t: TownId) {
    const g = this.g, here = g.quests.present(t); if (!g.bar || !here.includes(g.bar.char)) { const c = here.find((x) => g.quests.due(t, x).length) ?? here.find((x) => g.quests.mark(x)) ?? here[0]!; g.quests.sit(c); }
    const wait = g.quests.waiting(t), pals = g.crew.inBar(t), pal = this.pal && pals.includes(this.pal) ? this.pal : null;
    const B = g.bar!, tone = B.tone?.[0] === B.line ? B.tone[1] : moodOf(B.line), c = pal ? null! : B.char, C = CHARS[g.bar!.char], F = FACTIONS[C.faction], r = g.state.rep[C.faction];
    return `<div class="pub"><div class="crowd">${here.map((id) => { const P = CHARS[id], m = g.quests.due(t, id).length ? '?' : g.quests.mark(id), deal = g.quests.deals(t, id).length; return `<button data-act="person:${id}" aria-pressed="${id === c}" style="--f:${FACTIONS[P.faction].color}"><span class="mug">${portrait('none', P.look, id)}</span><span><b>${P.name}</b><small>${FACTIONS[P.faction].short}</small></span>${deal ? '<em class="deal" title="Есть контракт">$</em>' : ''}${m ? `<em>${m}</em>` : ''}</button>`; }).join('')}${pals.map((id) => `<button data-act="gunner:${id}" aria-pressed="${id === pal}" style="--f:#b98d3e"><span class="mug">${portrait('none', GUNNERS[id].look, id)}</span><span><b>${GUNNERS[id].name}</b><small>${g.state.gunner === id ? 'едет с вами' : 'стрелок'}</small></span></button>`).join('')}<p class="small">${here.some((c) => g.quests.deals(t, c).length) ? '«$» есть контракт, ' : 'Новых контрактов сегодня нет. '}«!» можно взять задание, «?» можно сдать или продолжить. Новое задание и контракт каждый день другие.</p>${wait.length ? `<p class="small"><b>Кто ещё придёт</b>${wait.map((w) => `<br>${FACTIONS[w.faction].short}: ${w.rep} репутации или ${w.level}-й уровень`).join('')}</p>` : ''}</div>
      ${pal ? `${this.mate(pal)}</div>` : `<div class="chatwith"><div class="face">${portrait('none', C.look, g.bar!.char, tone)}</div><div><h2>${C.name}</h2><p class="who">${C.role}. <i class="sw" style="background:${F.color}"></i>${F.short}: ${repTier(r).name.toLowerCase()} (${r})</p><p class="line">${esc(g.bar!.line)}</p><div class="opts">${g.quests.options().map((o, i) => `<button data-act="talk:${i}"${o.disabled ? ' disabled' : ''}><span>${esc(o.label)}</span><small>${esc(o.hint)}</small>${effectRow(o.fx)}</button>`).join('')}</div></div></div></div>`}`;
  }
  private dialog() {
    const d = this.g.dialog!; if (d.log) return this.scene(d);
    const me = (d.look || d.who) && !d.facts ? this.me(d) : '';
    // Окно того же размера, что и длинный разговор: все разговоры в игре выглядят одинаково, решение по отзыву.
    return this.sheet(d, `${d.facts && this.g.back === 'town' ? backdrop(this.g.town) : ''}`, `<div class="face">${portrait(d.face, d.look, d.who, d.feel ?? moodOf(d.text))}${this.badge(d)}</div>`, me, `<p class="speech">${esc(d.text)}</p>${d.facts ? `<div class="meet">${d.facts.map(([k, v]) => `<p><b>${k}</b>${esc(v)}</p>`).join('')}</div>` : ''}`, d.speaker);
  }
  /** Стандартное окно разговора: карточка собеседника, карточка героя, слова и ответы внизу. */
  private sheet(d: Dialog, back: string, face: string, me: string, words: string, who = '') {
    return `${back}<div class="talk paper long${me && ` duo ${this.was(d)}`}">${face}${me}<div class="say"><h2>${esc(d.title)}</h2>${who ? `<p class="who">${esc(who)}</p>` : ''}
      <div class="log" aria-live="polite">${words}</div>
      <div class="opts">${d.options.map((o, i) => `<button data-act="opt:${i}" class="${d.log && o.kind || ''}"${heroic(o) ? ` data-me="${o.feel ?? 'normal'}"` : ''}${o.disabled ? ' disabled' : ''}>${d.log && o.kind === 'skip' ? '' : `<kbd>${i + 1}</kbd>`}<span>${esc(o.label)}</span>${o.hint ? `<small>${esc(o.hint)}</small>` : ''}${effectRow(o.fx)}</button>`).join('')}</div></div></div>`;
  }
  /** Под портретом: имя, фракция и её цвет, как в баре. */
  private badge(d: Dialog) {
    const f = this.g.talk.side(d.who), name = d.who ? this.g.talk.cast(d.who).name || (d.log ? d.speaker : '') : d.log ? d.speaker : ''; return `${name ? `<b>${esc(name)}</b>` : ''}${f ? `<small><i class="sw" style="background:${FACTIONS[f].color}"></i>${FACTIONS[f].short}</small>` : f === null ? '<small><i class="sw" style="background:#8b8a80"></i>Вне фракций</small>' : ''}`;
  }
  /** Герой: его карточка всегда справа и ниже, у вариантов ответа. Пустая строка, если портрета нет. */
  private me(d: Dialog) { const p = hero(d.mine); return p ? `<div class="face mine">${p}<b>Эдвард</b><small>Водитель</small></div>` : ''; }
  /** Чья карточка поднята и в каком разговоре. */ private lamp: 'you' | 'them' | '' = ''; private scened = ''; private faced = '';
  /** С чего начать анимацию: окно рисуется в прежнем положении карточек, а потом `light()` поднимает нужную. Новый собеседник поднимается из тени. */
  private was(d: Dialog) {
    const scene = d.title, face = `${d.who}|${d.look}`; if (scene !== this.scened || (face !== this.faced && this.lamp === 'them')) this.lamp = ''; this.scened = scene; this.faced = face; return this.lamp;
  }
  /** Светится тот, кто говорит. Игрок навёл курсор или рамку на свой ответ, значит, говорит герой. */
  private light(on: Element | null) {
    const t = box().querySelector('.talk.duo'), d = this.g.dialog; if (!t || !d) return; const mine = on?.closest<HTMLElement>('[data-me]:not(:disabled)'), who = mine ? 'you' : speaks(d);
    // Лицо героя подходит к ответу, на который смотрит игрок.
    const pic = t.querySelector('.mine .oil'), now = pic && hero(mine ? mine.dataset.me as Feel : d.mine); if (now && pic.outerHTML !== now) pic.outerHTML = now;
    t.classList.toggle('you', who === 'you'); t.classList.toggle('them', who === 'them'); this.lamp = who;
  }
  /** Когда экран нарисован: рамка сама встаёт на первый ответ, и это ещё не выбор игрока. */ private drawn = 0;
  /** Длинный разговор: лицо того, кто говорит, вся беседа по ролям, а внизу ответы. */
  private scene(d: Dialog) {
    const say = (t: string) => esc(t).replace(/\(([^()]*)\)/g, '<i>($1)</i>'), from = d.fresh ?? 0, me = this.me(d);
    return this.sheet(d, this.g.back === 'town' ? backdrop(this.g.town) : '', d.look ? `<div class="face">${portrait('none', d.look, d.who, d.feel)}${this.badge(d)}</div>` : '', me,
      d.log!.map((l, i) => `<p class="${l.who === 'you' ? 'me' : l.who ? '' : 'aside'}${i === from ? ' now' : ''}${i < from ? ' past' : ''}">${l.who ? `<b>${esc(l.name)}:</b> ` : ''}${say(l.text)}</p>`).join(''));
  }
  private defeat() { return `<div class="talk paper long"><div class="face">${portrait('smith', undefined, 'tow')}<b>Механик буксира</b><small><i class="sw" style="background:#8b8a80"></i>Вне фракций</small></div><div class="say"><h2>Машина разбита</h2><div class="log"><p>«Живой? Тогда распишитесь. Неживые у нас бесплатно».</p><p>${esc(this.defeatText)}</p></div><div class="opts"><button data-act="close"><span>В город</span></button></div></div></div>`; }
  /** Навык, о котором сейчас читает игрок. */ private perk = '';
  private skills() {
    const s = this.g.state, max = s.level >= CFG.maxLevel, list = keys(TRAITS).filter((t) => s.traits.includes(t)); this.perk = PERKS[this.perk] ? this.perk : first(s);
    return `<div class="sheet wide"><header><h2>Навыки</h2><p>Уровень ${s.level} из ${CFG.maxLevel}${max ? '' : `, опыт ${s.xp} из ${xpFor(s.level)}`}. ${s.points ? `Очков навыков: <b>${s.points}</b>` : 'Каждый уровень даёт одно очко'}</p>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel">${plan(s, this.perk)}${list.length ? `<h3>Черты характера</h3><div class="traits">${list.map((t) => this.trait(t)).join('')}</div>` : ''}</div></div>`;
  }
  /** Комендант поста: здоровается, рассказывает о базе и даёт одну работу в день. */
  private deal = false;
  private desk(n: number) {
    const g = this.g, s = g.state, f = s.holds[n]!, P = POSTS[f], F = FACTIONS[f], b = g.forts.list().find((k) => k.fort === n)!, c = E.postTask(s, n, b, g.rng), no = c && E.refuse(s, c), row = (act: string, label: string, hint: string, off = false) => `<button data-act="${act}"${off ? ' disabled' : ''}><span>${esc(label)}</span><small>${esc(hint)}</small></button>`;
    const line = this.deal && c ? `${c.title}. ${c.text}${c.item ? ` Везти в ${TOWNS[c.to].name}.` : ''} Плачу ${c.pay} $.` : c ? P.greet : `${P.greet} ${P.none}`;
    return `<div class="pub"><div class="crowd"><button data-act="deskBack" aria-pressed="true" style="--f:${F.color}"><span class="mug">${portrait('none', P.look, `post-${f}`)}</span><span><b>${P.name}</b><small>${F.short}</small></span>${c ? '<em class="deal" title="Есть контракт">$</em>' : ''}</button><p class="small">Это пост, а не город. Контракт здесь один в день, а готовую работу сдают в городах.</p></div>
      <div class="chatwith"><div class="face">${portrait('none', P.look, `post-${f}`)}</div><div><h2>${P.name}</h2><p class="who">${P.role}. <i class="sw" style="background:${F.color}"></i>${F.short}: ${repTier(s.rep[f]).name.toLowerCase()} (${s.rep[f]})</p><p class="line">«${esc(line)}»</p><div class="opts">${c ? (this.deal ? row('deskTake', 'По рукам', no ?? E.jobHint(c), !!no) + row('deskBack', 'Не сейчас', 'Работа подождёт до завтра') : row('deskAsk', `Контракт: ${c.title} — взять`, `${c.pay} $`)) : ''}</div></div></div></div>`;
  }
  /** Экран поста на взятой базе. */
  private post(n: number) {
    const g = this.g, s = g.state, f = s.holds[n]!, F = FACTIONS[f], v = active(s), sp = specOf(s), rep = repTier(s.rep[f]);
    return `${backdrop('post')}<div class="city${this.tab === 'market' ? ' wide' : ''}"><header><div><h1>${FORTS[n]!.name}</h1><p>${POSTS[f].about}</p></div><div class="wallet"><b>${s.money} $</b><span class="boss"><i class="sw" style="background:${F.color}"></i>Базу держат: ${F.short}. Вы для них ${WARM[rep.name]} (${s.rep[f]})</span><span>День ${s.day}, ${nightAt(s.time) ? 'ночь' : 'светло'}, ${SKY_NAME[s.sky]}</span></div></header>
      <nav>${TABS.map(([id, t]) => `<button data-act="tab:${id}" aria-pressed="${this.tab === id}">${glyph(id === 'bar' ? 'bar' : 'car')}${id === 'bar' ? 'Комендант' : t}</button>`).join('')}${btn('rest', `${glyph('rest')}${nightAt(s.time) ? 'Ждать утра' : 'Ждать ночи'}`)}${btn('journalOpen', `${glyph('journal')}Журнал`)}${btn('skillsOpen', `${glyph('skills')}Навыки${s.points ? ` <em>${s.points}</em>` : ''}`)}</nav>
      <div class="panel${this.tab === 'market' ? ' flush' : ''}">${this.tab === 'market' ? this.bay.market(g.town) : this.desk(n)}</div>
      <footer><span>${glyph('hp')}Прочность <b>${Math.round(v.hp)}/${sp.hp}</b></span><span>${glyph('fuel')}Топливо <b class="${v.fuel < 9 ? 'bad' : ''}">${v.fuel.toFixed(0)}/${sp.tank} л</b></span><span>${glyph('trunk')}Багажник <b>${used(s.trunk)}/${cellsOf(sp.grid)}</b></span><span>${glyph('tools')}Инструменты <b>${count(s, 'tools')}</b></span><span>${glyph('part')}Запчасти <b>${stock(s, 'part')}</b></span>${this.care(g.town)}${btn('leave', 'Выехать на дорогу', false, 'main')}</footer></div>`;
  }
  /** Ремонт и топливо отдельными кнопками: в городе топливо дорогое, и бак полнят не всегда. */
  private care(t: TownId) {
    const s = this.g.state, need = specOf(s).tank - active(s).fuel, mend = E.repairCost(s), fuel = Math.ceil(need * E.fuelPrice(s, t)), part = (p: number) => (s.money >= p ? `за ${p} $` : 'на все деньги');
    return `<span class="svc">${need < 0.5 ? '<span class="ok">Бак полный</span>' : btn('fuel', `Заправить ${part(fuel)}`, s.money < 1)}${mend ? btn('repair', `Починить ${part(mend)}`, s.money < 1) : '<span class="ok">Машина цела</span>'}</span>`;
  }
  private town() {
    if (this.g.state.post !== null) return this.post(this.g.state.post);
    const g = this.g, s = g.state, t = g.town, T = TOWNS[t], v = active(s), sp = specOf(s), boss = owner(s, t), rep = repTier(s.rep[boss]), here = g.quests.present(t), done = here.flatMap((c) => g.quests.due(t, c).map((k) => ({ who: CHARS[c].name, title: k.title }))), news = done.length > 0 || here.some((c) => g.quests.mark(c));
    return `${backdrop(t)}<div class="city${this.tab === 'market' ? ' wide' : ''}"><header><div><h1>${T.name}</h1><p>${townAbout(s, t) ?? T.about}</p></div><div class="wallet"><b>${s.money} $</b><span class="boss"><i class="sw" style="background:${FACTIONS[boss].color}"></i>Город держат: ${FACTIONS[boss].short}. Вы для них ${WARM[rep.name]} (${s.rep[boss]})</span><span>День ${s.day}, ${nightAt(s.time) ? 'ночь' : 'светло'}, ${SKY_NAME[s.sky]}</span></div></header>
      ${done.length ? `<div class="report">${done.map((d) => `<p>Контракт «${esc(d.title)}» выполнен. Чтобы получить деньги, сдайте его в баре: <b>${esc(d.who)}</b></p>`).join('')}</div>` : ''}
      ${s.quests.lesson && !s.quests.lesson.done && t === 'port' ? '<div class="report"><p>Амос ждёт вас в баре. Поговорите с ним: он заплатит за рейс и расскажет, что делать дальше.</p></div>' : ''}
      <nav>${TABS.map(([id, n]) => `<button data-act="tab:${id}" aria-pressed="${this.tab === id}">${glyph(id === 'bar' ? 'bar' : 'car')}${n}${id === 'bar' && news ? ' <em>!</em>' : ''}</button>`).join('')}${btn('rest', `${glyph('rest')}${nightAt(s.time) ? 'Ждать утра' : 'Ждать ночи'}`)}${btn('journalOpen', `${glyph('journal')}Журнал`)}${btn('skillsOpen', `${glyph('skills')}Навыки${s.points ? ` <em>${s.points}</em>` : ''}`)}</nav>
      <div class="panel${this.tab === 'market' ? ' flush' : ''}">${this[this.tab](t)}</div>
      <footer><span>${glyph('hp')}Прочность <b>${Math.round(v.hp)}/${sp.hp}</b></span><span>${glyph('fuel')}Топливо <b class="${v.fuel < 9 ? 'bad' : ''}">${v.fuel.toFixed(0)}/${sp.tank} л</b></span><span>${glyph('trunk')}Багажник <b>${used(s.trunk)}/${cellsOf(sp.grid)}</b></span><span>${glyph('tools')}Инструменты <b>${count(s, 'tools')}</b></span><span>${glyph('part')}Запчасти <b>${stock(s, 'part')}</b></span>${this.care(g.town)}${btn('leave', 'Выехать на дорогу', false, 'main')}</footer></div>`;
  }
  private market(t: TownId) { return this.bay.market(t); }
  private trunk() { return this.bay.trunk(); }
  private loot() { return this.bay.loot(); }
}
