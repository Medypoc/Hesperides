/** Экраны города, диалоги, навыки, карта и пауза. */
import type { Game } from '../sim/game';
import { BOSSES, FORTS, GUNNERS, RIVALS, WILDS, type GunnerId, type RivalId, CFG, CHARS, EPILOGUE, FACTIONS, PROLOGUE, POIS, QUESTS, SKILLS, TOWNS, TRAITS, isPlace, keys, type CharId, type QuestId, type SkillId, type TownId, type Who } from '../sim/data';
import * as E from '../sim/economy';
import { active, has, learn, nightAt, repTier, specOf, stock, xpFor, type Contract } from '../sim/state';
import { ITEMS, area, used, type Size } from '../sim/trunk';
import { HALF, SIZE } from '../sim/terrain';
import { loanLate, payLease, payLoan } from '../sim/ledger';
import { about as townAbout, clerk, echo, echoes, office, owner } from '../sim/echo';
import { cacheOf } from '../sim/wilds';
import { Drag, art } from './cells';
import { Bay, btn, pips } from './bay';
import { panorama, portrait } from './art';
import { SKY_NAME } from '../sim/weather';
import { esc, type Hud } from './hud';
import type { Podium } from '../render/podium';
import { MODES, type Mode } from '../render/quality';

type Tab = 'office' | 'bar' | 'market';
const TABS: [Tab, string][] = [['office', 'Контракты'], ['bar', 'Бар'], ['market', 'Гараж и торговля']];
const TAGS: Record<Contract['type'], string> = { delivery: 'Доставка', express: 'Срочно', hunt: 'Охота', salvage: 'Добыча', duty: 'Запасная работа', smuggle: 'Контрабанда', raid: 'Налёт' };
/** Как хозяева города зовут вас за глаза. */
const WARM: Record<string, string> = { Враг: 'враг', Подозрение: 'подозрительный тип', Нейтралитет: 'никто', Союзник: 'друг', Свой: 'свой' };
const KIND = { story: 'Главная история', branch: 'История героя', place: 'Дело места', side: 'Поручение' };
const cellsOf = ([w, h]: Size) => w * h;
const box = () => document.getElementById('screen')!;
/** Подсказка для тех, у кого браузер не пускает игру к видеокарте. */
const SLOW = `<div class="slow"><b>Видеокарта не работает</b><p>Браузер рисует игру процессором, поэтому она тормозит. В Chrome и Edge откройте «Настройки», раздел «Система», включите аппаратное (графическое) ускорение и перезапустите браузер. Если оно уже включено, верните в chrome://flags пункт «Choose ANGLE graphics backend» в положение Default.</p></div>`;

export class Screens {
  open: 'title' | 'town' | 'dialog' | 'skills' | 'map' | 'menu' | 'journal' | 'defeat' | 'trunk' | 'loot' | 'ending' | null = null; private bay: Bay; private drag: Drag; private tab: Tab = 'office'; private defeatText = ''; private confirmNew = false; private hot = '';
  /** Стрелок, с которым говорим в баре. */ private pal: GunnerId | null = null;
  constructor(private g: Game, private hud: Hud, private cb: { play: () => void; fresh: () => void; sound: (n: 'click' | 'coin' | 'no') => void; mute: () => boolean; muted: () => boolean; savedOk: () => boolean; podium: Podium; /** Игру рисует процессор, а не видеокарта. */ soft: boolean; gfx: (m?: Mode) => { mode: Mode; fps: number } }) {
    box().addEventListener('click', (e) => { if (e.target instanceof HTMLCanvasElement) this.pin(e, e.target); });
    const it = this; this.bay = new Bay({ g, podium: cb.podium, render: () => this.render(), sound: (n) => cb.sound(n), get open() { return it.open; }, get town() { return it.open === 'town'; } });
    this.drag = new Drag(box(), { find: (n, uid) => this.bay.grid(n)?.list.find((i) => i.uid === uid), look: (n) => (this.bay.shop(n) ? null : this.bay.grid(n)), pick: (h) => { if (h.from.startsWith('slot:')) return this.act(h.from); this.bay.choose(h); this.cb.sound('click'); this.render(); }, quick: (h) => this.bay.move(h), drop: (h, to, at) => this.bay.move(h, to, at), suits: (id, slot) => this.bay.suits(id, slot), part: (key) => { if (this.open !== 'town') return; const a = this.bay.part(key); if (a) this.act(a); } });
    // Наведённая вещь сразу примеряется на машину, а у курсора появляется подсказка.
    for (const n of ['pointerover', 'focusin'] as const) box().addEventListener(n, (e) => { if (this.rigged && !this.drag.busy) this.bay.stand(this.bay.trial(e.target as HTMLElement)); });
    box().addEventListener('pointermove', (e) => { if (this.rigged) this.bay.hover(this.drag.busy ? null : (e.target as HTMLElement), e.clientX, e.clientY); }); box().addEventListener('pointerleave', () => this.bay.hide()); addEventListener('resize', () => { if (this.rigged) this.bay.size(box()); });
    box().addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act!); });
  }
  /** На экране машина со слотами: гараж, багажник или добыча. */
  private get rigged() { return this.open === 'trunk' || this.open === 'loot' || (this.open === 'town' && this.tab === 'market'); }
  get blocking() { return this.open !== null; }
  show(o: Screens['open']) { this.drag.stop(); if (this.open !== o) this.bay.reset(); this.open = o; this.confirmNew = false; this.render(); }
  close() { this.drag.stop(); this.bay.hide(); this.open = null; box().innerHTML = ''; box().hidden = true; }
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

  private act(a: string) {
    const g = this.g, s = g.state, [cmd, x = '', y = ''] = a.split(':'), t = g.town; let ok: boolean | null = null; this.hot = a;
    switch (cmd) {
      case 'play': this.cb.play(); return;
      case 'new': if (!this.confirmNew) { this.confirmNew = true; this.render(); return; } this.cb.fresh(); return;
      case 'mute': this.cb.mute(); break;
      case 'gfx': this.cb.gfx(x as Mode); this.cb.sound('click'); break;
      case 'close': this.escape(); return;
      case 'skipIntro': this.close(); g.prologue.skip(); this.cb.sound('click'); return;
      case 'opt': { const o = g.dialog?.options[+x]; if (!o || o.disabled) return this.cb.sound('no'); this.cb.sound('click'); this.close(); g.answer(+x); return; }
      case 'tab': this.tab = x as Tab; this.bay.reset(); break;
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
      case 'lootAll': g.lootAll(); this.bay.reset(); if (!g.loot?.items.length) { this.close(); g.closeLoot(); this.cb.sound('coin'); return; } g.note('Остальное не помещается', 'bad'); break;
      case 'lootEnd': this.close(); g.closeLoot(); this.cb.sound('click'); return;
      case 'learn': ok = learn(s, x as SkillId, y); g.refit(); break;
      case 'service': ok = E.service(s, t); break;
      default: { const r = this.bay.act(cmd!, x, y, a); if (r === undefined) return; ok = r; }
    }
    this.cb.sound(ok === null ? 'click' : ok ? 'coin' : 'no'); this.render();
  }

  render() {
    this.drag.stop(); this.bay.hide(); const el = box(), list = () => el.querySelector('.shelf') ?? el.querySelector('.panel'), keep = list()?.scrollTop ?? 0, tab = this.tab; el.hidden = !this.open; if (!this.open) { el.innerHTML = ''; return; }
    el.className = this.open; el.innerHTML = this[this.open](); const p = list(); if (p && this.hot !== `tab:${tab}` && !/^(page|shelf|job|slot):/.test(this.hot)) p.scrollTop = keep;
    const slot = el.querySelector<HTMLElement>('#podium'); if (slot) { this.cb.podium.mount(slot); this.bay.stand(); this.bay.size(el); }
    if (this.open === 'map') this.hud.draw(el.querySelector('canvas')!, SIZE);
    for (const c of el.querySelectorAll<HTMLCanvasElement>('canvas.sketch')) this.hud.sketch(c, +c.dataset.cache!);
    const f = this.hot && el.querySelector<HTMLElement>(`[data-act="${CSS.escape(this.hot)}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true }); this.hot = '';
  }

  private title() {
    const s = this.g.state, played = s.stats.seconds > 5;
    return `${panorama('title')}<div class="cover"><h1>Гесперида</h1><p class="lead-in">1921 год. Отец оставил вам долг в ${CFG.startDebt} $ и машину с дырой в полу. Торговая компания купила и то и другое. Вместе с вами.</p>
      <div class="acts">${btn('play', played ? `Продолжить, день ${s.day}` : 'Начать', false, 'main')}${played ? btn('new', this.confirmNew ? 'Точно стереть и начать?' : 'Новая игра') : ''}</div>
      <p class="keys"><kbd>WASD</kbd> езда <kbd>мышь</kbd> прицел <kbd>ЛКМ</kbd> огонь <kbd>Пробел</kbd> ручник <kbd>E</kbd> действие <kbd>I</kbd> багажник <kbd>V</kbd> камера <kbd>M</kbd> карта</p><p class="small">Нужны клавиатура и мышь, подойдёт и геймпад. Прототип 1.5.1.</p></div>${this.cb.soft ? SLOW : ''}`;
  }
  private menu() {
    const s = this.g.state, st = s.stats, m = (n: number) => `${Math.floor(n / 60)} мин`;
    return `<div class="sheet"><header><h2>Пауза</h2>${this.g.prologue.on ? btn('skipIntro', 'Пропустить обучение') : ''}${btn('close', 'Вернуться', false, 'main')}</header><div class="panel two"><section><h3>Управление</h3><table>
      ${[['W A S D', 'газ, тормоз, руль'], ['Мышь', 'поворот камеры, башня идёт за прицелом'], ['ЛКМ', 'огонь'], ['ПКМ или Q', 'оснастка: мины, дым, масло или ремкомплект'], ['1 и 2', 'включить или выключить орудие'], ['Пробел', 'ручной тормоз, занос'], ['Shift', 'рывок, если изучен'], ['E', 'въехать, осмотреть, поговорить'], ['R', 'починка металлоломом на стоянке'], ['B', 'откупиться в бою, если изучен подкуп'], ['L', 'фары ночью: с ними видно дорогу, без них не видно вас'], ['V', 'вид от третьего лица или сверху'], ['Колесо', 'ближе или дальше'], ['I', 'багажник: переложить и повернуть вещи'], ['J', 'журнал заданий и репутация'], ['Tab', 'показать деньги, груз и задания'], ['M, K, N', 'карта, навыки, звук']].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table></section>
      <section><h3>Как идут дела</h3><table>${[['Время за рулём', m(st.seconds)], ['Выполнено контрактов', st.trips], ['Побеждено бандитов', st.kills], ['Поражения', st.defeats], ['Заработано', `${st.earned} $`], ['Грузовик куплен', st.secondsToMule ? `на ${Math.round(st.secondsToMule / 60)}-й минуте` : 'пока нет']].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
      <h3>Графика</h3><div class="acts">${keys(MODES).map((k) => btn(`gfx:${k}`, MODES[k], false, this.cb.gfx().mode === k ? 'main' : '')).join('')}</div><p class="small">${this.cb.gfx().fps ? `Сейчас ${this.cb.gfx().fps} кадров в секунду. ` : ''}«Авто» само подбирает качество под ваш компьютер.</p>${this.cb.soft ? SLOW : ''}
      <h3>Звук</h3><div class="acts">${btn('mute', this.cb.muted() ? 'Включить звук' : 'Выключить звук')}${btn('new', this.confirmNew ? 'Точно стереть всё?' : 'Начать заново')}</div><p class="small">${this.cb.savedOk() ? 'Игра сохраняется сама: в городах и каждые 15 секунд пути.' : 'Браузер не даёт сохранять игру. Прогресс исчезнет, когда вы закроете вкладку.'}</p></section></div></div>`;
  }
  private map() {
    const key = (pic: string, name: string) => `<p><svg viewBox="0 0 28 28" aria-hidden="true">${pic}</svg><span>${name}</span></p>`, ink = 'stroke="#1c2422" stroke-width="2"';
    return `<div class="sheet"><header><h2>Гесперида, западный берег</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="mapbox"><canvas width="1000" height="1000" aria-label="Карта местности"></canvas><div class="legend">
      ${key(`<path d="M14 3l8 21-8-5-8 5z" fill="#2f86cf" ${ink}/>`, 'Вы')}${key('<circle cx="14" cy="14" r="10" fill="none" stroke="#ef5a40" stroke-width="3.5"/>', 'Куда ведём')}${key(`<path d="M14 3l11 11-11 11L3 14z" fill="#f3cf4a" ${ink}/>`, 'Цель задания')}${key('<path d="M5 5h18v18H5z" fill="#f3cf4a" stroke="#1c2422" stroke-width="4"/>', 'Город')}${key('<circle cx="14" cy="14" r="8" fill="#fff6dc" stroke="#8a7048" stroke-width="3"/>', 'Место, где вы были')}${key('<circle cx="14" cy="14" r="8" fill="none" stroke="#b3ab96" stroke-width="3"/>', 'Ещё не разведано')}${key(`<path d="M14 4l11 20H3z" fill="#c8402c" ${ink}/>`, 'Крепость бандитов')}${keys(BOSSES).some((id) => this.g.giants.known(id)) ? key(`<path d="M14 4l11 20H3z" fill="#7a3f8c" ${ink}/>`, 'Громадина') : ''}${key('<path d="M2 14h24" stroke="#f2c45a" stroke-width="6"/>', 'Большая дорога')}${key('<path d="M2 14h24" stroke="#c08a64" stroke-width="4" stroke-dasharray="6 4"/>', 'Короткая тропа, опаснее')}
      <p class="small">Щёлкните по месту, чтобы вести к нему.${this.mapGoal()}</p></div></div></div>`;
  }
  private mapGoal() { const g = this.g.goal(); return g ? ` Сейчас ведём к: <b>${esc(g.name)}</b>.` : ''; }
  private journal() {
    const g = this.g, s = g.state, act = g.quests.active(), open = keys(QUESTS).filter((id) => g.quests.status(id) === 'available' && QUESTS[id].kind !== 'place'), done = keys(s.quests).filter((id) => s.quests[id]!.done), order = ['story', 'branch', 'place', 'side'], by = (a: QuestId, b: QuestId) => order.indexOf(QUESTS[a].kind) - order.indexOf(QUESTS[b].kind);
    const where = (w: Who) => (isPlace(w) ? `${POIS[w].who}, ${POIS[w].name}` : `${CHARS[w].name}, бар в ${TOWNS[CHARS[w].town].name}`), lead = (id: string) => btn(`track:${id}`, s.track === id ? 'Ведём' : 'Вести', false, s.track === id ? 'main' : ''), card = (tag: string, title: string, text: string, b = '') => `<div class="card"><div><small>${tag}</small><b>${esc(title)}</b><p>${esc(text)}</p></div>${b}</div>`;
    return `<div class="sheet"><header><h2>Журнал</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel two"><section><h3>Задания</h3>${act.sort((a, b) => by(a[0], b[0])).map(([id]) => card(KIND[QUESTS[id].kind], QUESTS[id].title, g.quests.goalText(id), lead(`q:${id}`))).join('')}${open.sort(by).slice(0, 6).map((id) => `<p class="tip"><b>${esc(QUESTS[id].title)}</b> ${KIND[QUESTS[id].kind].toLowerCase()}, ждёт ${esc(where(QUESTS[id].giver))}</p>`).join('')}${!act.length && !open.length ? '<p>Новых заданий нет. Загляните в бар: у людей с восклицательным знаком есть дело.</p>' : ''}
      ${s.contracts.map((c) => card('Контракт', c.title, this.progress(c), c.item && !c.lost ? lead('cargo') : '')).join('')}
      ${done.length ? `<h3>Завершено</h3><p>${done.map((id) => esc(QUESTS[id].title)).join(', ')}</p>` : ''}${this.wanted()}${this.rumors()}</section>
      <section><h3>Места</h3><div class="places">${keys(POIS).map((id) => { const seen = s.pois.includes(id); return `<button data-act="track:p:${id}" aria-pressed="${s.track === `p:${id}`}"><b>${POIS[id].name}</b><small>${seen ? `${POIS[id].who}, ${POIS[id].role}` : 'вы там ещё не были'}</small></button>`; }).join('')}</div>
      <h3>Репутация</h3>${keys(FACTIONS).map((f) => { const F = FACTIONS[f], r = s.rep[f]; return `<div class="rep"><b><i class="sw" style="background:${F.color}"></i>${F.name}</b><span>${repTier(r).name.toLowerCase()}, ${r}</span><i class="bar scale"><i style="left:${Math.min(50, 50 + r / 2)}%;width:${Math.abs(r) / 2}%;background:${F.color}"></i></i><p class="small ${r >= 25 ? 'good' : ''}">С 25: ${F.perk}. ${F.aid}.</p><p class="small ${r >= 60 ? 'good' : ''}">С 60: ${F.tech}.</p><p class="small">Их враги: ${F.foes.map((x) => FACTIONS[x].short).join(', ')}. Помощь одним портит отношения с другими.</p></div>`; }).join('')}${s.apples ? `<h3>Находки</h3><p><b>Золотое яблоко${s.apples > 1 ? `, ${s.apples}` : ''}.</b> Не вянет и не пахнет едой. Лучше не показывать его Компании.</p>` : ''}${s.ending ? btn('endingOpen', 'Перечитать развязку') : ''}${this.changes()}</section></div></div>`;
  }
  /** Розыск: соперники, крепости и громадины с тем, что о них известно. */
  private wanted() {
    const g = this.g, s = g.state, lead = (id: string) => btn(`track:w:${id}`, s.track === `w:${id}` ? 'Ведём' : 'Вести', false, s.track === `w:${id}` ? 'main' : '');
    const known = keys(RIVALS).filter((id) => s.level >= RIVALS[id].level || s.rivals[id]?.met), boss = keys(BOSSES).filter((id) => g.giants.known(id));
    const mood = (id: RivalId) => { const r = s.rivals[id]; return s.marks.includes(`friend:${id}`) ? 'Ваш должник, приедет на помощь' : s.marks.includes(`rival:${id}`) ? 'Больше не помеха' : !r?.met ? 'Ещё не встречались' : `Встреч: ${r.met}, побед ваших ${r.beat}, его ${r.lost}`; };
    return `<h3>Розыск</h3>${known.map((id) => `<div class="card foe-card"><span class="mug">${portrait('none', RIVALS[id].look)}</span><div><small>${mood(id)}</small><b>${RIVALS[id].name}</b><p>${esc(RIVALS[id].rumor)}</p></div></div>`).join('')}${boss.map((id) => `<div class="card"><div><small>${g.giants.done(id) ? 'Громадина повержена' : 'Громадина'}</small><b>${BOSSES[id].name}</b><p>${esc(g.giants.done(id) ? BOSSES[id].end : BOSSES[id].rumor)}</p></div>${g.giants.done(id) ? '' : lead(`boss:${id}`)}</div>`).join('')}
      <div class="places">${g.forts.list().map((b) => { const F = FORTS[b.fort!]!, on = g.forts.taken(b.fort!), k = `w:fort:${b.fort}`; return `<button data-act="track:${k}" aria-pressed="${s.track === k}"${on ? ' disabled' : ''} title="${esc(F.about)}"><b>${F.name}</b><small>${on ? 'взята, дорога рядом спокойнее' : `вожак ${F.boss}, стрелки: ${CFG.grade.many[Math.min(3, b.fort!)]!.toLowerCase()}`}</small></button>`; }).join('')}</div>${boss.length < keys(BOSSES).length ? '<p class="small">О других громадинах заговорят, когда вы наберётесь опыта.</p>' : ''}`;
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
    return `${panorama(t)}<div class="city${this.tab === 'market' ? ' wide' : ''}"><header><div><h1>${T.name}</h1><p>${townAbout(s, t) ?? T.about}</p></div><div class="wallet"><b>${s.money} $</b><span class="${s.overdue ? 'bad' : ''}">долг ${s.debt} $${s.overdue ? ', просрочен' : ''}</span><span class="boss"><i class="sw" style="background:${FACTIONS[boss].color}"></i>Город держат: ${FACTIONS[boss].short}. Вы для них ${WARM[rep.name]} (${s.rep[boss]})</span><span>День ${s.day}, ${nightAt(s.time) ? 'ночь' : 'светло'}, ${SKY_NAME[s.sky]}</span></div></header>
      ${done.length || lease || (ch && ch.result !== 'none') ? `<div class="report">${done.map((d) => `<p>${d.late ? 'С опозданием' : d.night ? 'Готово, с ночной надбавкой' : 'Готово'}: ${esc(d.contract.title)} <b>+${d.pay} $</b></p>`).join('')}${ch?.result === 'paid' ? `<p>Платёж по долгу за прошедшие дни <b>−${ch.sum} $</b></p>` : ch?.result === 'late' ? `<p class="bad">На платёж ${ch.sum} $ не хватило. Штраф ${CFG.lateFee} $ к долгу</p>` : ''}${lease}</div>` : ''}
      ${s.stats.trips || !s.marks.includes('amos') || s.contracts.length ? '' : `<div class="report amos">${g.prologue.farewell ? `<p>${esc(g.prologue.farewell)}</p>` : ''}${PROLOGUE.tips.map((x) => `<p class="tip">${x}</p>`).join('')}</div>`}
      <nav>${TABS.map(([id, n]) => `<button data-act="tab:${id}" aria-pressed="${this.tab === id}">${n}${id === 'bar' && news ? ' <em>!</em>' : ''}</button>`).join('')}${btn('rest', nightAt(s.time) ? 'Ждать утра' : 'Ждать ночи')}${btn('journalOpen', 'Журнал')}${btn('skillsOpen', `Навыки${s.points ? ` (${s.points})` : ''}`)}</nav>
      <div class="panel${this.tab === 'market' ? ' flush' : ''}">${this[this.tab](t)}</div>
      <footer><span>Прочность <b>${Math.round(v.hp)}/${sp.hp}</b></span><span>Топливо <b class="${v.fuel < 9 ? 'bad' : ''}">${v.fuel.toFixed(0)}/${sp.tank} л</b></span><span>Багажник <b>${used(s.trunk)}/${cellsOf(sp.grid)}</b></span><span>Металлолом <b>${s.scrap}</b></span><span>Запчасти <b>${stock(s, 'part')}</b></span>${fix ? btn('service', s.money >= fix ? `Обслужить всё за ${fix} $` : 'Обслужить на все деньги', s.money < 1, 'svc') : '<span class="ok">Машина готова</span>'}${btn('leave', 'Выехать на дорогу', false, 'main')}</footer></div>`;
  }
  /** Грузовик в кредит и заём у Братства: сколько осталось и когда придут. */
  private lenders() {
    const s = this.g.state, l = s.lease, b = s.loan, pay = (cmd: string, left: number) => `<div class="acts">${[...new Set([Math.min(50, left), left])].map((n) => btn(`${cmd}:${n}`, n === left ? `Закрыть, ${n} $` : `Внести ${n} $`, s.money < n)).join('')}</div>`;
    return `${l ? `<h3>Грузовик в кредит</h3><p>Осталось ${l.left} $, по ${CFG.credit.daily} $ за день.${l.missed ? ` <b class="bad">Пропущено платежей: ${l.missed}, на третьем заберут.</b>` : ''}</p>${pay('payLease', l.left)}` : ''}${b ? `<h3>Заём Братства</h3><p>Осталось ${b.left} $. ${loanLate(s) ? '<b class="bad">Срок вышел, сборщики уже в пути.</b>' : `Вернуть до конца дня ${b.until}.`}</p>${pay('payLoan', b.left)}` : ''}`;
  }
  private market(t: TownId) { return this.bay.market(t); }
  private trunk() { return this.bay.trunk(); }
  private loot() { return this.bay.loot(); }
  private office(t: TownId) {
    const s = this.g.state, T = TOWNS[t], own = clerk(s, t), C = own ?? (t === 'port' && s.marks.includes('debt:paid') ? [T.clerk, '«Ноль долга, а я всё равно вас записываю. Привычка. Зайдёте в бар?»'] : [T.clerk, T.clerkLine]), F = office(s, t);
    return `<div class="split"><aside><div class="face">${portrait(t === 'port' ? 'clerkPort' : t === 'crown' ? 'clerkCrown' : s.marks.some((m) => m === 'doe:gone' || m === 'doe:sold') || F !== 'company' ? (F === 'british' ? 'clerkBrit' : F === 'prospectors' ? 'clerkFree' : 'clerkNew') : 'clerkWells')}</div><p class="who">${esc(C[0])}</p><p>${esc(C[1])}</p>
      <h3>Долг</h3><p>${s.debt > 0 ? `${s.overdue ? 'Платёж просрочен: ремонт в кредит закрыт. ' : ''}За каждый прошедший день Компания берёт ${CFG.debtPayment + echo(s, 'due')} $, но только когда вы въезжаете в город.${E.dueSum(s) ? ` Накопилось ${E.dueSum(s)} $.` : ''}` : 'Вы никому ничего не должны. Непривычно.'}</p><div class="acts">${[15, 50].filter((n) => s.debt > n).map((n) => btn(`pay:${n}`, `Внести ${n} $`, s.money < n)).join('')}${s.debt > 0 ? btn(`pay:${s.debt}`, `Погасить всё, ${s.debt} $`, s.money < s.debt) : ''}</div>${this.lenders()}</aside>
      <div class="list">${s.contracts.length ? `<h3>В работе</h3>${s.contracts.map((c) => `<div class="card taken"><div><b>${esc(c.title)}</b><p>${this.progress(c)}</p></div><b class="pay">${c.pay} $</b></div>`).join('')}` : ''}
      <h3>Предложения</h3><p class="small">Сдадите ночью, заплатят на ${Math.round(CFG.nightPay * 100)} % больше.</p>${E.openOffers(s, t).map((c) => `<div class="card"><div><small>${c.cls ? `<em class="cls">${c.cls === 'heavy' ? 'тяжёлая машина' : 'лёгкая машина'}</em> ` : ''}${TAGS[c.type]}${c.item ? `, ${ITEMS[c.item].name.toLowerCase()}: клеток ${area(c.item)}` : ''}${c.timeLeft ? `, ${Math.floor(c.timeLeft / 60)}:${String(c.timeLeft % 60).padStart(2, '0')} мин` : ''}</small><b>${esc(c.title)}</b><p>${esc(c.text)}${c.item && c.type !== 'express' ? ` Везти в ${TOWNS[c.to].name}.` : ''}</p></div>${c.item ? `<div class="pic">${art(c.item)}</div>` : ''}<b class="pay">${c.pay} $</b>${btn(`take:${c.id}`, 'Взять')}</div>`).join('') || '<p>Сегодня всё разобрали. Новые контракты появятся завтра.</p>'}${s.level < 2 ? '<p class="note">На 2-м уровне контора доверит охоту и сбор металла, а в баре предложат работу.</p>' : s.level < 3 ? '<p class="note">На 3-м уровне в баре предложат рискованную работу.</p>' : ''}</div></div>`;
  }
}
