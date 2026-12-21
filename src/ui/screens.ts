/** Экраны города, диалоги, навыки, карта и пауза. */
import type { Game } from '../sim/game';
import { AMMO, CFG, CHARS, FACTIONS, POIS, QUESTS, GOODS, SKILLS, TOWNS, UPGRADES, VEHICLES, WEAPONS, keys, otherTown, type AmmoId, type CharId, type GoodId, type GunId, type SkillId, type TownId, type UpgradeId, type VehicleKind } from '../sim/data';
import * as E from '../sim/economy';
import { active, ammoMax, buildSpec, cargoFree, cargoUsed, learn, newVehicle, repTier, specOf, xpFor, type VehicleState } from '../sim/state';
import { panorama, portrait } from './art';
import { esc, type Hud } from './hud';
import type { Podium } from '../render/podium';

type Tab = 'office' | 'bar' | 'market' | 'garage';
/** Каталоги гаража: каждая кнопка открывает свой список. */
type Cat = 'cars' | 'body' | 'guns' | 'gear' | 'service';
const CATS: [Cat, string][] = [['cars', 'Купить авто'], ['body', 'Двигатель и броня'], ['guns', 'Орудия'], ['gear', 'Бак и багажник'], ['service', 'Ремонт и запасы']];
const TABS: [Tab, string][] = [['office', 'Контракты'], ['bar', 'Бар'], ['market', 'Рынок'], ['garage', 'Гараж']];
const box = () => document.getElementById('screen')!;
const btn = (act: string, label: string, off = false, cls = '') => `<button data-act="${act}" class="${cls}"${off ? ' disabled' : ''}>${label}</button>`;
const pips = (n: number, max: number) => `<span class="pips" aria-label="${n} из ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export class Screens {
  open: 'title' | 'town' | 'dialog' | 'skills' | 'map' | 'menu' | 'journal' | 'defeat' | null = null; private tab: Tab = 'office'; private cat: Cat | null = null; private pick: VehicleKind | null = null; private defeatText = ''; private confirmNew = false; private hot = '';
  constructor(private g: Game, private hud: Hud, private cb: { play: () => void; fresh: () => void; sound: (n: 'click' | 'coin' | 'no') => void; mute: () => boolean; muted: () => boolean; savedOk: () => boolean; podium: Podium }) {
    box().addEventListener('click', (e) => { if (e.target instanceof HTMLCanvasElement) this.pin(e, e.target); });
    // Наведённая карточка сразу примеряется на машину.
    for (const n of ['pointerover', 'focusin'] as const) box().addEventListener(n, (e) => { if (this.open === 'town' && this.tab === 'garage') this.stand((e.target as HTMLElement).closest<HTMLElement>('[data-try]')?.dataset.try); });
    box().addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act!); });
  }
  get blocking() { return this.open !== null; }
  show(o: Screens['open']) { this.open = o; this.confirmNew = false; this.render(); }
  close() { this.open = null; box().innerHTML = ''; box().hidden = true; }
  lose(text: string) { this.defeatText = text; this.show('defeat'); }
  key(n: number) { if (this.open === 'dialog') this.act(`opt:${n}`); else if (this.open === 'town') { const t = TABS[n]; if (t) this.act(`tab:${t[0]}`); } }
  escape() {
    if (this.open === 'skills' || this.open === 'map' || this.open === 'menu' || this.open === 'journal') { this.close(); if (this.g.mode === 'town') this.show('town'); }
    else if (this.open === 'defeat') this.show('town'); else if (this.open === null) this.show('menu');
  }

  /** Щелчок по карте ставит метку на ближайший знак вопроса или цель задания. */
  private pin(e: MouseEvent, cv: HTMLCanvasElement) {
    const r = cv.getBoundingClientRect(), s = this.g.state, x = ((e.clientX - r.left) / r.width) * 1536 - 768, z = ((e.clientY - r.top) / r.height) * 1536 - 768; let best = 55, track: string | null = null;
    const near = (p: { x: number; z: number }, id: string) => { const d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; track = id; } };
    for (const id of keys(POIS)) if (!s.pois.includes(id) && E.isShown(s, id)) near(POIS[id], `p:${id}`);
    for (const t of this.g.quests.targets()) near(t, `q:${t.id}`);
    if (track) { s.track = s.track === track ? null : track; this.cb.sound('click'); this.render(); }
  }

  private act(a: string) {
    const g = this.g, s = g.state, [cmd, x = '', y = ''] = a.split(':'), t = g.town; let ok: boolean | null = null; this.hot = a;
    switch (cmd) {
      case 'play': this.cb.play(); return;
      case 'new': if (!this.confirmNew) { this.confirmNew = true; this.render(); return; } this.cb.fresh(); return;
      case 'mute': this.cb.mute(); break;
      case 'close': this.escape(); return;
      case 'opt': { const o = g.dialog?.options[+x]; if (!o || o.disabled) return this.cb.sound('no'); this.cb.sound('click'); this.close(); g.answer(+x); return; }
      case 'tab': this.tab = x as Tab; this.cat = this.pick = null; break;
      case 'cat': this.cat = (x || null) as Cat | null; this.pick = null; break;
      case 'see': this.pick = x as VehicleKind; break;
      case 'leave': this.close(); g.leaveTown(); this.cb.sound('click'); return;
      case 'person': { const c = x as CharId; g.bar = { char: c, line: CHARS[c].hello }; break; }
      case 'talk': { const o = g.bar && g.quests.options(g.bar.char)[+x]; if (!o || o.disabled) return this.cb.sound('no'); o.run(); g.refit(); this.hot = ''; break; }
      case 'track': { const id = a.slice(6); s.track = s.track === id ? null : id; break; }
      case 'journalOpen': this.show('journal'); return;
      case 'skillsOpen': this.show('skills'); return;
      case 'take': { const e = E.takeContract(s, t, +x); if (e) g.note(e, 'bad'); ok = !e; g.refit(); break; }
      case 'pay': ok = E.payDebt(s, +x); break;
      case 'buy': ok = E.buyGood(s, t, x as GoodId); if (y) while (E.buyGood(s, t, x as GoodId)); g.refit(); break;
      case 'sell': ok = E.sellGood(s, t, x as GoodId); if (y) while (E.sellGood(s, t, x as GoodId)); g.refit(); break;
      case 'repair': { const r = E.repair(s); ok = r !== 'no'; if (r === 'credit') g.note('Недостающее записано в долг'); if (r === 'part') g.note('Починили на все деньги, но не до конца'); break; }
      case 'service': ok = E.service(s, t); break;
      case 'fuel': ok = E.refuel(s, t) > 0; break;
      case 'ammo': ok = E.buyAmmo(s, x as AmmoId); break;
      case 'up': ok = E.buyUpgrade(s, x as UpgradeId); g.refit(); break;
      case 'kit': ok = E.setKit(s, x as 'tank' | 'rack'); g.refit(); break;
      case 'gun': ok = E.mountGun(s, +x, y as GunId); g.refit(); break;
      case 'car': ok = E.buyVehicle(s, x as VehicleKind); this.pick = null; g.refit(); if (ok) g.note(`${VEHICLES[x as VehicleKind].name} теперь ваш. Отец бы не поверил.`, 'good'); break;
      case 'use': ok = E.switchVehicle(s, +x); this.pick = null; if (!ok) g.note('Груз не поместится в эту машину', 'bad'); g.refit(); break;
      case 'learn': ok = learn(s, x as SkillId); g.refit(); break;
    }
    this.cb.sound(ok === null ? 'click' : ok ? 'coin' : 'no'); this.render();
  }

  render() {
    const el = box(), list = () => el.querySelector('.shelf') ?? el.querySelector('.panel'), keep = list()?.scrollTop ?? 0, tab = this.tab; el.hidden = !this.open; if (!this.open) { el.innerHTML = ''; return; }
    el.className = this.open; el.innerHTML = this[this.open](); const p = list(); if (p && this.hot !== `tab:${tab}` && !this.hot.startsWith('cat:')) p.scrollTop = keep;
    const slot = el.querySelector<HTMLElement>('#podium'); if (slot) { this.cb.podium.mount(slot); this.stand(); }
    if (this.open === 'map') this.hud.draw(el.querySelector('canvas')!, 1536);
    const f = this.hot && el.querySelector<HTMLElement>(`[data-act="${CSS.escape(this.hot)}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true }); this.hot = '';
  }

  private title() {
    const s = this.g.state, played = s.stats.seconds > 5;
    return `${panorama('title')}<div class="cover"><h1>Гесперида</h1><p class="lead-in">1921 год. Отец оставил вам долг в ${CFG.startDebt} $ и машину с дырой в полу. Торговая компания купила и то и другое. Вместе с вами.</p>
      <div class="acts">${btn('play', played ? `Продолжить, день ${s.day}` : 'Начать', false, 'main')}${played ? btn('new', this.confirmNew ? 'Точно стереть и начать?' : 'Новая игра') : ''}</div>
      <p class="keys"><kbd>WASD</kbd> езда <kbd>мышь</kbd> прицел <kbd>ЛКМ</kbd> огонь <kbd>ПКМ</kbd> мина <kbd>Пробел</kbd> ручник <kbd>E</kbd> действие <kbd>V</kbd> камера <kbd>M</kbd> карта</p><p class="small">Нужны клавиатура и мышь, подойдёт и геймпад. Черновик прототипа 0.4.</p></div>`;
  }
  private menu() {
    const s = this.g.state, st = s.stats, m = (n: number) => `${Math.floor(n / 60)} мин`;
    return `<div class="sheet"><header><h2>Пауза</h2>${btn('close', 'Вернуться', false, 'main')}</header><div class="panel two"><section><h3>Управление</h3><table>
      ${[['W A S D', 'газ, тормоз, руль'], ['Мышь', 'поворот камеры, башня идёт за прицелом'], ['ЛКМ', 'огонь'], ['ПКМ или Q', 'сбросить мину'], ['1 и 2', 'включить или выключить орудие'], ['Пробел', 'ручной тормоз, занос'], ['Shift', 'рывок, если изучен'], ['E', 'въехать, осмотреть, поговорить'], ['R', 'починка металлоломом на стоянке'], ['V', 'вид от третьего лица или сверху'], ['Колесо', 'ближе или дальше'], ['J', 'журнал заданий и репутация'], ['Tab', 'показать деньги, груз и задания'], ['M, K, N', 'карта, навыки, звук']].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table></section>
      <section><h3>Как идут дела</h3><table>${[['Время за рулём', m(st.seconds)], ['Выполнено контрактов', st.trips], ['Побеждено бандитов', st.kills], ['Поражения', st.defeats], ['Заработано', `${st.earned} $`], ['Грузовик куплен', st.secondsToMule ? `на ${Math.round(st.secondsToMule / 60)}-й минуте` : 'пока нет']].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
      <div class="acts">${btn('mute', this.cb.muted() ? 'Включить звук' : 'Выключить звук')}${btn('new', this.confirmNew ? 'Точно стереть всё?' : 'Начать заново')}</div><p class="small">${this.cb.savedOk() ? 'Игра сохраняется сама: в городах и каждые 15 секунд пути.' : 'Браузер не даёт сохранять игру. Прогресс исчезнет, когда вы закроете вкладку.'}</p></section></div></div>`;
  }
  private map() { return `<div class="sheet"><header><h2>Гесперида, западный берег</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="mapbox"><canvas width="900" height="900" aria-label="Карта местности"></canvas><p class="small">Сплошная линия: дорога. Пунктир: короткая тропа мимо лагеря бандитов. Знаки вопроса: неизведанные места, часть откроется по пути или по слухам в барах. Ромбы: цели заданий, жёлтые сюжетные. Щёлкните по знаку, чтобы вести к нему.${this.mapGoal()}</p></div></div>`; }
  private mapGoal() { const g = this.g.goal(); return g ? ` Сейчас ведём к: <b>${esc(g.name)}</b>.` : ''; }
  private journal() {
    const g = this.g, s = g.state, act = g.quests.active(), next = keys(QUESTS).find((id) => QUESTS[id].kind === 'story' && g.quests.status(id) === 'available'), done = keys(s.quests).filter((id) => s.quests[id]!.done), places = keys(POIS).filter((id) => E.isShown(s, id) && !s.pois.includes(id)).length;
    const lead = (id: string) => btn(`track:${id}`, s.track === id ? 'Ведём' : 'Вести', false, s.track === id ? 'main' : ''), card = (tag: string, title: string, text: string, b = '') => `<div class="card"><div><small>${tag}</small><b>${esc(title)}</b><p>${esc(text)}</p></div>${b}</div>`;
    return `<div class="sheet"><header><h2>Журнал</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel two"><section><h3>Задания</h3>${act.map(([id]) => card(QUESTS[id].kind === 'story' ? 'Сюжет' : 'Дополнительное', QUESTS[id].title, g.quests.goalText(id), lead(`q:${id}`))).join('')}${next ? card('Сюжет', QUESTS[next].title, `Поговорить в баре: ${CHARS[QUESTS[next].giver].name}, ${TOWNS[CHARS[QUESTS[next].giver].town].name}`) : ''}${!act.length && !next ? '<p>Новых заданий нет. Загляните в бар: у людей с восклицательным знаком есть дело.</p>' : ''}
      ${s.contracts.map((c) => card('Контракт', c.title, c.slots ? `Везём в ${TOWNS[c.to].name}` : c.type === 'salvage' ? `Собрано ${Math.min(s.scrap, c.need!)} из ${c.need}` : `Сделано ${c.progress} из ${c.need}`, c.slots && !c.lost ? lead('cargo') : '')).join('')}
      ${done.length ? `<h3>Завершено</h3><p>${done.map((id) => esc(QUESTS[id].title)).join(', ')}</p>` : ''}</section>
      <section><h3>Репутация</h3>${keys(FACTIONS).map((f) => { const F = FACTIONS[f], r = s.rep[f]; return `<div class="rep"><b><i class="sw" style="background:${F.color}"></i>${F.name}</b><span>${repTier(r).name.toLowerCase()}, ${r}</span><i class="bar scale"><i style="left:${Math.min(50, 50 + r / 2)}%;width:${Math.abs(r) / 2}%;background:${F.color}"></i></i><p class="small">С 25 очков: ${F.perk}${r >= 25 ? '. Действует' : ''}</p></div>`; }).join('')}<h3>Открытия</h3><p>Осмотрено ${s.pois.length} из ${keys(POIS).length}, на карте ещё ${places} со знаком вопроса. Остальные найдутся в дороге и по слухам.</p>${s.apples ? `<h3>Находки</h3><p><b>Золотое яблоко${s.apples > 1 ? `, ${s.apples}` : ''}.</b> Не вянет и не пахнет едой. Лучше не показывать его Компании.</p>` : ''}</section></div></div>`;
  }
  private bar(t: TownId) {
    const g = this.g, here = g.quests.present(t); if (!g.bar || !here.includes(g.bar.char)) { const c = here.find((x) => g.quests.mark(x)) ?? here[0]!; g.bar = { char: c, line: CHARS[c].hello }; }
    const c = g.bar.char, C = CHARS[c], F = FACTIONS[C.faction], r = g.state.rep[C.faction];
    return `<div class="pub"><div class="crowd">${here.map((id) => { const P = CHARS[id], m = g.quests.mark(id); return `<button data-act="person:${id}" aria-pressed="${id === c}" style="--f:${FACTIONS[P.faction].color}"><span class="mug">${portrait('none', P.look)}</span><span><b>${P.name}</b><small>${FACTIONS[P.faction].short}</small></span>${m ? `<em>${m}</em>` : ''}</button>`; }).join('')}</div>
      <div class="chatwith"><div class="face">${portrait('none', C.look)}</div><div><h2>${C.name}</h2><p class="who">${C.role}. <i class="sw" style="background:${F.color}"></i>${F.short}: ${repTier(r).name.toLowerCase()} (${r})</p><p class="line">${esc(g.bar.line)}</p><div class="opts">${g.quests.options(c).map((o, i) => `<button data-act="talk:${i}"${o.disabled ? ' disabled' : ''}><span>${esc(o.label)}</span><small>${esc(o.hint)}</small></button>`).join('')}</div></div></div></div>`;
  }
  private dialog() {
    const d = this.g.dialog!; return `<div class="talk paper"><div class="face">${portrait(d.face)}</div><div class="say"><h2>${esc(d.title)}</h2><p class="who">${esc(d.speaker)}</p><p>${esc(d.text)}</p><div class="opts">${d.options.map((o, i) => `<button data-act="opt:${i}"${o.disabled ? ' disabled' : ''}><kbd>${i + 1}</kbd><span>${esc(o.label)}</span><small>${esc(o.hint)}</small></button>`).join('')}</div></div></div>`;
  }
  private defeat() { return `<div class="talk paper"><div class="face">${portrait('smith')}</div><div class="say"><h2>Машина разбита</h2><p class="who">Механик буксира</p><p>«Живой? Тогда распишитесь. Неживые у нас бесплатно».</p><p>${esc(this.defeatText)}</p><div class="opts"><button data-act="close"><span>В город</span></button></div></div></div>`; }
  private skills() {
    const s = this.g.state;
    return `<div class="sheet"><header><h2>Навыки</h2><p>Уровень ${s.level}, опыт ${s.xp} из ${xpFor(s.level)}. ${s.points ? `Очков навыков: <b>${s.points}</b>` : 'Очко навыка даёт каждый новый уровень'}</p>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel tree">${keys(SKILLS).map((id) => { const k = SKILLS[id], n = s.skills[id]; return `<section class="t-${id}"><h3>${k.name} ${pips(n, 3)}</h3>${k.levels.map((l, i) => `<div class="skill ${i < n ? 'got' : i === n ? 'next' : ''}"><b>${l.name}</b><p>${l.text}</p>${i < n ? '<small>Изучено</small>' : i === n ? btn(`learn:${id}`, 'Изучить', s.points < 1) : '<small>Сначала предыдущий</small>'}</div>`).join('')}</section>`; }).join('')}</div></div>`;
  }
  private town() {
    const g = this.g, s = g.state, t = g.town, T = TOWNS[t], v = active(s), sp = specOf(s), rep = repTier(s.rep.company), fix = E.serviceCost(s, t), done = g.report, ch = g.charged, news = g.quests.present(t).some((c) => g.quests.mark(c));
    return `${panorama(t)}<div class="city"><header><div><h1>${T.name}</h1><p>${T.about}</p></div><div class="wallet"><b>${s.money} $</b><span class="${s.overdue ? 'bad' : ''}">долг ${s.debt} $${s.overdue ? ', просрочен' : ''}</span><span>Компания: ${rep.name.toLowerCase()} (${s.rep.company})</span></div></header>
      ${done.length || (ch && ch.result !== 'none') ? `<div class="report">${done.map((d) => `<p>${d.late ? 'С опозданием' : 'Готово'}: ${esc(d.contract.title)} <b>+${d.pay} $</b></p>`).join('')}${ch?.result === 'paid' ? `<p>Платёж по долгу за прошедшие дни <b>−${ch.sum} $</b></p>` : ch?.result === 'late' ? `<p class="bad">На платёж ${ch.sum} $ не хватило. Штраф ${CFG.lateFee} $ к долгу</p>` : ''}</div>` : ''}
      <nav>${TABS.map(([id, n]) => `<button data-act="tab:${id}" aria-pressed="${this.tab === id}">${n}${id === 'bar' && news ? ' <em>!</em>' : ''}</button>`).join('')}${btn('journalOpen', 'Журнал')}${btn('skillsOpen', `Навыки${s.points ? ` (${s.points})` : ''}`)}</nav>
      <div class="panel">${this[this.tab](t)}</div>
      <footer><span>Прочность <b>${Math.round(v.hp)}/${sp.hp}</b></span><span>Топливо <b class="${v.fuel < 9 ? 'bad' : ''}">${v.fuel.toFixed(0)}/${sp.tank} л</b></span><span>Кузов <b>${cargoUsed(s)}/${sp.cargo}</b></span><span>Металлолом <b>${s.scrap}</b></span><span>Запчасти <b>${s.parts}</b></span>${fix ? btn('service', s.money >= fix ? `Обслужить всё за ${fix} $` : 'Обслужить на все деньги', s.money < 1, 'svc') : '<span class="ok">Машина готова</span>'}${btn('leave', 'Выехать на дорогу', false, 'main')}</footer></div>`;
  }
  private office(t: TownId) {
    const s = this.g.state, T = TOWNS[t], dest = TOWNS[otherTown(t)].name, tag = { delivery: 'Доставка', express: 'Срочно', hunt: 'Охота', salvage: 'Добыча', duty: 'Запасная работа', scout: 'Разведка', smuggle: 'Контрабанда', raid: 'Налёт' };
    return `<div class="split"><aside><div class="face">${portrait(t === 'port' ? 'clerkPort' : 'clerkWells')}</div><p class="who">${T.clerk}</p><p>${T.clerkLine}</p>
      <h3>Долг</h3><p>${s.debt > 0 ? `${s.overdue ? 'Платёж просрочен: ремонт в кредит закрыт. ' : ''}За каждый прошедший день Компания берёт ${CFG.debtPayment} $, но только когда вы въезжаете в город.${E.dueSum(s) ? ` Накопилось ${E.dueSum(s)} $.` : ''}` : 'Вы никому ничего не должны. Непривычно.'}</p><div class="acts">${[15, 50].filter((n) => s.debt >= n).map((n) => btn(`pay:${n}`, `Внести ${n} $`, s.money < n)).join('')}</div></aside>
      <div class="list">${s.contracts.length ? `<h3>В работе</h3>${s.contracts.map((c) => `<div class="card taken"><div><b>${esc(c.title)}</b><p>${c.lost ? 'Груз потерян, его можно подобрать на месте боя' : c.slots ? `Везём в ${TOWNS[c.to].name}` : c.progress !== undefined ? `Сделано ${c.progress} из ${c.need}` : `Собрано ${Math.min(s.scrap, c.need!)} из ${c.need}`}</p></div><b class="pay">${c.pay} $</b></div>`).join('')}` : ''}
      <h3>Предложения</h3>${E.openOffers(s, t).map((c) => `<div class="card"><div><small>${tag[c.type]}${c.slots ? `, ${c.slots} мест.` : ''}${c.timeLeft ? `, ${Math.floor(c.timeLeft / 60)}:${String(c.timeLeft % 60).padStart(2, '0')} мин` : ''}</small><b>${esc(c.title)}</b><p>${esc(c.text)}${c.slots && c.type !== 'express' ? ` Везти в ${dest}.` : ''}</p></div><b class="pay">${c.pay} $</b>${btn(`take:${c.id}`, 'Взять')}</div>`).join('') || '<p>Сегодня всё разобрали. Новые контракты появятся завтра.</p>'}${s.level < 2 ? '<p class="note">На 2-м уровне контора доверит охоту и сбор металла, а в баре предложат работу.</p>' : s.level < 3 ? '<p class="note">На 3-м уровне в баре предложат рискованную работу.</p>' : ''}</div></div>`;
  }
  private market(t: TownId) {
    const s = this.g.state, o = otherTown(t), free = cargoFree(s);
    return `<p class="note">Цена растёт, когда вы скупаете товар, и падает, когда сбываете. За пару дней рынок остывает.</p><table class="goods"><thead><tr><th>Товар</th><th>У вас</th><th>Купить</th><th>Продать</th><th>${TOWNS[o].name} берёт по</th></tr></thead><tbody>${keys(GOODS).map((k) => { const G = GOODS[k], b = E.buyPrice(s, t, k), q = E.sellPrice(s, t, k), far = E.sellPrice(s, o, k), n = s.cargo[k] ?? 0, gain = far - b; return `<tr><td><i class="sw" style="background:${G.color}"></i>${G.name}${G.illegal ? ' <small>контрабанда</small>' : ''}</td><td><b>${n}</b></td><td>${btn(`buy:${k}`, `${b} $`, s.money < b || free < 1)}${btn(`buy:${k}:all`, 'все', s.money < b || free < 1, 'thin')}</td><td>${btn(`sell:${k}`, `${q} $`, !n)}${btn(`sell:${k}:all`, 'все', !n, 'thin')}</td><td class="${gain > 1 ? 'good' : 'dim'}">${far} $${gain > 1 ? ` (+${gain})` : ''}</td></tr>`; }).join('')}</tbody></table>`;
  }
  /** Машина, которую сейчас показывает подиум: своя, выбранная в каталоге или с примеренной деталью. */
  private tryOn(what?: string): VehicleState {
    const s = this.g.state, [cmd, x = '', y = ''] = (what ?? (this.pick ? `car:${this.pick}` : '')).split(':'), v = structuredClone(active(s));
    if (cmd === 'car') return s.garage.find((c) => c.kind === x) ?? newVehicle(x as VehicleKind);
    if (cmd === 'up') { const k = x as UpgradeId; v.upgrades[k] = Math.min(UPGRADES[k].max, v.upgrades[k] + 1); }
    if (cmd === 'kit') v.kit = x as 'tank' | 'rack';
    if (cmd === 'gun') v.guns[Math.min(+x, v.guns.length)] = y as GunId;
    return v;
  }
  private stand(what?: string) {
    const el = document.getElementById('stats'), s = this.g.state; if (!el) return;
    const v = this.tryOn(what), now = specOf(s), sp = buildSpec(v, s.skills), same = v.kind === active(s).kind; this.cb.podium.show(v);
    const row = (name: string, a: number, b: number, max: number, unit = '') => { const d = Math.round(b - a); return `<div class="stat"><span>${name}</span><i class="bar"><i style="width:${Math.min(100, (b / max) * 100)}%"></i></i><b>${Math.round(b)}${unit}</b><em class="${d > 0 ? 'good' : 'bad'}">${d ? `${d > 0 ? '+' : '−'}${Math.abs(d)}` : ''}</em></div>`; };
    const html = `<h3>${sp.name} <small>${sp.class.toLowerCase()} класс${same ? '' : s.garage.some((c) => c.kind === v.kind) ? ', в гараже' : ', не куплен'}</small></h3><div class="stats">${row('Скорость', now.vmax, sp.vmax, 125, ' км/ч')}${row('Прочность', now.hp, sp.hp, 280)}${row('Тяга', now.accel * 10, sp.accel * 10, 90)}${row('Броня, лоб', now.armor[0]!, sp.armor[0]!, 10)}${row('Броня, борт', now.armor[1]!, sp.armor[1]!, 10)}${row('Броня, корма', now.armor[2]!, sp.armor[2]!, 10)}${row('Кузов', now.cargo, sp.cargo, 22)}${row('Бак', now.tank, sp.tank, 75, ' л')}</div>`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }
  private garage(t: TownId) { return `<div class="hangar"><div class="stand"><div id="podium"></div><div id="stats"></div></div><div class="shelf">${this.cat ? `<div class="shelfhead">${btn('cat:', '← Каталоги')}<h3>${CATS.find(([c]) => c === this.cat)![1]}</h3></div>${this[this.cat](t)}` : this.menuOf()}</div></div>`; }
  private menuOf() {
    const s = this.g.state, v = active(s), sp = specOf(s), up = keys(UPGRADES).reduce((n, k) => n + v.upgrades[k], 0), max = keys(UPGRADES).reduce((n, k) => n + UPGRADES[k].max, 0);
    const line: Record<Cat, string> = { cars: `В гараже машин: ${s.garage.length}`, body: `Улучшений: ${up} из ${max}`, guns: v.guns.map((k) => WEAPONS[k].name).join(' и '), gear: v.kit === 'tank' ? 'Стоит дополнительный бак' : v.kit === 'rack' ? 'Стоит багажник на крыше' : 'Место свободно', service: `Прочность ${Math.round(v.hp)} из ${sp.hp}, топливо ${v.fuel.toFixed(0)} из ${sp.tank} л` };
    return `<h3>Каталоги</h3><div class="cats">${CATS.map(([c, n]) => `<button data-act="cat:${c}"><b>${n}</b><small>${line[c]}</small></button>`).join('')}</div>`;
  }
  private cars() {
    const s = this.g.state; return `${(['light', 'medium'] as VehicleKind[]).map((k) => { const i = s.garage.findIndex((v) => v.kind === k), b = VEHICLES[k], p = E.vehiclePrice(s, k), here = i === s.active; return `<section class="card col carcard${(this.pick ?? active(s).kind) === k ? ' here' : ''}" data-try="car:${k}"><small>${b.class} класс</small><b>${b.name}</b><p>${b.about}</p><div class="acts">${btn(`see:${k}`, 'На подиум')}${here ? '<span class="good">Вы за рулём</span>' : i >= 0 ? btn(`use:${i}`, 'Пересесть', false, 'main') : btn(`car:${k}`, `Купить за ${p} $`, s.money < p, 'main')}</div>${i < 0 && s.money < p ? `<i class="bar save"><i style="width:${(s.money / p) * 100}%"></i></i><p class="small">Накоплено ${s.money} из ${p} $</p>` : ''}</section>`; }).join('')}<section class="card col dimmed"><small>Тяжёлый класс</small><b>Почти танк</b><p>За воротами верфи что-то шипит и роняет болты, но внутрь пока не пускают.</p></section>`;
  }
  private body() {
    const s = this.g.state, v = active(s);
    return keys(UPGRADES).map((k) => { const c = E.upgradeCost(s, k); return `<div class="card" data-try="up:${k}"><div><b>${UPGRADES[k].name}</b> ${pips(v.upgrades[k], UPGRADES[k].max)}<p>${UPGRADES[k].effect}</p></div>${c ? btn(`up:${k}`, `${c.money} $${c.parts ? ` и ${c.parts} зап.` : ''}`, s.money < c.money || s.parts < c.parts) : '<span class="dim">предел</span>'}</div>`; }).join('') + `<p class="note">Запчасти снимают с подбитых машин. У вас: ${s.parts}.</p>`;
  }
  private gear() {
    const s = this.g.state, v = active(s);
    return (['tank', 'rack'] as const).map((k) => `<div class="card" data-try="kit:${k}"><div><b>${k === 'tank' ? 'Дополнительный бак' : 'Багажник на крыше'}</b><p>${k === 'tank' ? 'Бак больше в полтора раза' : 'Кузов больше на треть'}</p></div>${v.kit === k ? '<span class="dim">стоит</span>' : btn(`kit:${k}`, `${E.kitCost(s)} $`, s.money < E.kitCost(s))}</div>`).join('') + '<p class="note">Помещается что-то одно.</p>';
  }
  private guns() {
    const s = this.g.state, v = active(s), sp = specOf(s);
    return Array.from({ length: sp.guns }, (_, i) => { const cur = v.guns[i]; return `<h3>${sp.guns > 1 ? (i ? 'Площадка над кузовом' : 'Крыша кабины') : 'Башня'}: ${cur ? WEAPONS[cur].name.toLowerCase() : 'пусто'}</h3>${(['mg', 'cannon'] as GunId[]).filter((k) => k !== cur).map((k) => { const c = E.gunPrice(s, k) - (cur ? Math.round(WEAPONS[cur].price / 2) : 0); return `<div class="card" data-try="gun:${i}:${k}"><div><b>${WEAPONS[k].name}</b><p>${WEAPONS[k].about}</p></div>${btn(`gun:${i}:${k}`, c < 0 ? `+${-c} $` : `${c} $`, s.money < c || i > v.guns.length)}</div>`; }).join('')}`; }).join('') + '<p class="note">Снятое орудие засчитывают за половину цены.</p>';
  }
  private service(t: TownId) {
    const s = this.g.state, v = active(s), sp = specOf(s), cost = E.repairCost(s), need = sp.tank - v.fuel, fp = E.fuelPrice(s, t), fuel = Math.min(s.money, Math.ceil(need * fp));
    return `<div class="card"><div><b>Ремонт</b><p>${cost ? (s.money < cost && !s.overdue ? 'Недостающее запишут в долг' : 'Корпус, двигатель, колёса и орудия') : 'Чинить нечего'}</p></div>${btn('repair', cost ? `${cost} $` : 'Цела', !cost || (s.overdue && s.money < 1))}</div>
      <div class="card"><div><b>Топливо</b><p>${v.fuel.toFixed(0)} из ${sp.tank} л, на рейс уходит около ${Math.max(1, Math.round(1.7 * sp.burn * 1.15))} л</p></div>${btn('fuel', need < 0.5 ? 'Полный' : `${Math.max(1, fuel)} $`, need < 0.5 || s.money < 1)}</div>
      ${keys(AMMO).map((k) => { const A = AMMO[k], p = E.ammoPrice(s, k), use = k === 'mine' || v.guns.includes(k); return use ? `<div class="card"><div><b>${A.name}</b><p>${v.ammo[k]} из ${ammoMax(k)}, пачка ${A.pack}</p></div>${btn(`ammo:${k}`, `${p} $`, s.money < p || v.ammo[k] >= ammoMax(k))}</div>` : ''; }).join('')}`;
  }
}
