/** Экраны города, диалоги, навыки, карта и пауза. */
import type { Game } from '../sim/game';
import { AMMO, CFG, GOODS, SKILLS, TOWNS, UPGRADES, VEHICLES, WEAPONS, keys, otherTown, type AmmoId, type GoodId, type GunId, type SkillId, type TownId, type UpgradeId, type VehicleKind } from '../sim/data';
import * as E from '../sim/economy';
import { active, ammoMax, cargoFree, cargoUsed, learn, repTier, specOf, xpFor } from '../sim/state';
import { OIL, panorama, portrait } from './art';
import { esc, type Hud } from './hud';

type Tab = 'office' | 'market' | 'shop' | 'garage';
const TABS: [Tab, string][] = [['office', 'Контракты'], ['market', 'Рынок'], ['shop', 'Мастерская'], ['garage', 'Гараж']];
const box = () => document.getElementById('screen')!;
const btn = (act: string, label: string, off = false, cls = '') => `<button data-act="${act}" class="${cls}"${off ? ' disabled' : ''}>${label}</button>`;
const pips = (n: number, max: number) => `<span class="pips" aria-label="${n} из ${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

export class Screens {
  open: 'title' | 'town' | 'dialog' | 'skills' | 'map' | 'menu' | 'defeat' | null = null; private tab: Tab = 'office'; private defeatText = ''; private confirmNew = false; private hot = '';
  constructor(private g: Game, private hud: Hud, private cb: { play: () => void; fresh: () => void; sound: (n: 'click' | 'coin' | 'no') => void; mute: () => boolean; muted: () => boolean; savedOk: () => boolean }) {
    document.body.insertAdjacentHTML('beforeend', OIL);
    box().addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]'); if (b && !b.disabled) this.act(b.dataset.act!); });
  }
  get blocking() { return this.open !== null; }
  show(o: Screens['open']) { this.open = o; this.confirmNew = false; this.render(); }
  close() { this.open = null; box().innerHTML = ''; box().hidden = true; }
  lose(text: string) { this.defeatText = text; this.show('defeat'); }
  key(n: number) { if (this.open === 'dialog') this.act(`opt:${n}`); else if (this.open === 'town') { const t = TABS[n]; if (t) this.act(`tab:${t[0]}`); } }
  escape() {
    if (this.open === 'skills' || this.open === 'map' || this.open === 'menu') { this.close(); if (this.g.mode === 'town') this.show('town'); }
    else if (this.open === 'defeat') this.show('town'); else if (this.open === null) this.show('menu');
  }

  private act(a: string) {
    const g = this.g, s = g.state, [cmd, x = '', y = ''] = a.split(':'), t = g.town; let ok: boolean | null = null; this.hot = a;
    switch (cmd) {
      case 'play': this.cb.play(); return;
      case 'new': if (!this.confirmNew) { this.confirmNew = true; this.render(); return; } this.cb.fresh(); return;
      case 'mute': this.cb.mute(); break;
      case 'close': this.escape(); return;
      case 'opt': { const o = g.dialog?.options[+x]; if (!o || o.disabled) return this.cb.sound('no'); this.cb.sound('click'); this.close(); g.answer(+x); return; }
      case 'tab': this.tab = x as Tab; break;
      case 'leave': this.close(); g.leaveTown(); this.cb.sound('click'); return;
      case 'skillsOpen': this.show('skills'); return;
      case 'take': { const e = E.takeContract(s, t, +x); if (e) g.note(e, 'bad'); ok = !e; g.refit(); break; }
      case 'pay': ok = E.payDebt(s, +x); break;
      case 'buy': ok = E.buyGood(s, t, x as GoodId); if (y) while (E.buyGood(s, t, x as GoodId)); g.refit(); break;
      case 'sell': ok = E.sellGood(s, t, x as GoodId); if (y) while (E.sellGood(s, t, x as GoodId)); g.refit(); break;
      case 'repair': { const r = E.repair(s); ok = r !== 'no'; if (r === 'credit') g.note('Недостающее записано в долг'); if (r === 'part') g.note('Починили на все деньги, но не до конца'); break; }
      case 'fuel': ok = E.refuel(s, t) > 0; break;
      case 'ammo': ok = E.buyAmmo(s, x as AmmoId); break;
      case 'up': ok = E.buyUpgrade(s, x as UpgradeId); g.refit(); break;
      case 'kit': ok = E.setKit(s, x as 'tank' | 'rack'); g.refit(); break;
      case 'gun': ok = E.mountGun(s, +x, y as GunId); g.refit(); break;
      case 'car': ok = E.buyVehicle(s, x as VehicleKind); g.refit(); if (ok) g.note(`${VEHICLES[x as VehicleKind].name} теперь ваш. Отец бы не поверил.`, 'good'); break;
      case 'use': ok = E.switchVehicle(s, +x); if (!ok) g.note('Груз не поместится в эту машину', 'bad'); g.refit(); break;
      case 'learn': ok = learn(s, x as SkillId); g.refit(); break;
    }
    this.cb.sound(ok === null ? 'click' : ok ? 'coin' : 'no'); this.render();
  }

  render() {
    const el = box(), keep = el.querySelector('.panel')?.scrollTop ?? 0, tab = this.tab; el.hidden = !this.open; if (!this.open) { el.innerHTML = ''; return; }
    el.className = this.open; el.innerHTML = this[this.open](); const p = el.querySelector('.panel'); if (p && this.hot !== `tab:${tab}`) p.scrollTop = keep;
    if (this.open === 'map') this.hud.draw(el.querySelector('canvas')!, 1536);
    const f = this.hot && el.querySelector<HTMLElement>(`[data-act="${CSS.escape(this.hot)}"]:not(:disabled)`); if (f) f.focus({ preventScroll: true }); this.hot = '';
  }

  private title() {
    const s = this.g.state, played = s.stats.seconds > 5;
    return `${panorama('title')}<div class="cover"><h1>Гесперида</h1><p class="lead-in">1921 год. Отец оставил вам долг в ${CFG.startDebt} $ и машину с дырой в полу. Торговая компания купила и то и другое. Вместе с вами.</p>
      <div class="acts">${btn('play', played ? `Продолжить, день ${s.day}` : 'Начать', false, 'main')}${played ? btn('new', this.confirmNew ? 'Точно стереть и начать?' : 'Новая игра') : ''}</div>
      <p class="keys"><kbd>WASD</kbd> езда <kbd>мышь</kbd> прицел <kbd>ЛКМ</kbd> огонь <kbd>ПКМ</kbd> мина <kbd>Пробел</kbd> ручник <kbd>E</kbd> действие <kbd>V</kbd> камера <kbd>M</kbd> карта</p><p class="small">Нужны клавиатура и мышь, подойдёт и геймпад. Черновик прототипа 0.1.</p></div>`;
  }
  private menu() {
    const s = this.g.state, st = s.stats, m = (n: number) => `${Math.floor(n / 60)} мин`;
    return `<div class="sheet"><header><h2>Пауза</h2>${btn('close', 'Вернуться', false, 'main')}</header><div class="panel two"><section><h3>Управление</h3><table>
      ${[['W A S D', 'газ, тормоз, руль'], ['Мышь и ЛКМ', 'прицел и огонь'], ['ПКМ или Q', 'сбросить мину'], ['1 и 2', 'включить или выключить орудие'], ['Пробел', 'ручной тормоз, занос'], ['Shift', 'рывок, если изучен'], ['E', 'въехать, осмотреть, поговорить'], ['R', 'починка металлоломом на стоянке'], ['V и колесо', 'вид и высота камеры'], ['M, K, N', 'карта, навыки, звук']].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</table></section>
      <section><h3>Как идут дела</h3><table>${[['Время за рулём', m(st.seconds)], ['Выполнено контрактов', st.trips], ['Побеждено бандитов', st.kills], ['Поражения', st.defeats], ['Заработано', `${st.earned} $`], ['Грузовик куплен', st.secondsToMule ? `на ${Math.round(st.secondsToMule / 60)}-й минуте` : 'пока нет']].map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table>
      <div class="acts">${btn('mute', this.cb.muted() ? 'Включить звук' : 'Выключить звук')}${btn('new', this.confirmNew ? 'Точно стереть всё?' : 'Начать заново')}</div><p class="small">${this.cb.savedOk() ? 'Игра сохраняется сама: в городах и каждые 15 секунд пути.' : 'Браузер не даёт сохранять игру. Прогресс исчезнет, когда вы закроете вкладку.'}</p></section></div></div>`;
  }
  private map() { return `<div class="sheet"><header><h2>Гесперида, западный берег</h2>${btn('close', 'Закрыть', false, 'main')}</header><div class="mapbox"><canvas width="900" height="900" aria-label="Карта местности"></canvas><p class="small">Сплошная линия: дорога. Пунктир: короткая тропа мимо лагеря бандитов. Вопросами отмечены неизведанные места неподалёку.</p></div></div>`; }
  private dialog() {
    const d = this.g.dialog!; return `<div class="talk"><div class="face">${portrait(d.face)}</div><div class="say"><h2>${esc(d.title)}</h2><p class="who">${esc(d.speaker)}</p><p>${esc(d.text)}</p><div class="opts">${d.options.map((o, i) => `<button data-act="opt:${i}"${o.disabled ? ' disabled' : ''}><kbd>${i + 1}</kbd><span>${esc(o.label)}</span><small>${esc(o.hint)}</small></button>`).join('')}</div></div></div>`;
  }
  private defeat() { return `<div class="talk"><div class="face">${portrait('smith')}</div><div class="say"><h2>Машина разбита</h2><p class="who">Механик буксира</p><p>«Живой? Тогда распишитесь. Неживые у нас бесплатно».</p><p>${esc(this.defeatText)}</p><div class="opts"><button data-act="close"><span>В город</span></button></div></div></div>`; }
  private skills() {
    const s = this.g.state;
    return `<div class="sheet"><header><h2>Навыки</h2><p>Уровень ${s.level}, опыт ${s.xp} из ${xpFor(s.level)}. Очков: <b>${s.points}</b></p>${btn('close', 'Закрыть', false, 'main')}</header><div class="panel skills">${keys(SKILLS).map((id) => { const k = SKILLS[id], n = s.skills[id]; return `<section><h3>${k.name}</h3>${k.levels.map((l, i) => `<div class="skill ${i < n ? 'got' : i === n ? 'next' : ''}"><b>${l.name}</b><p>${l.text}</p>${i === n ? btn(`learn:${id}`, 'Изучить', s.points < 1) : ''}</div>`).join('')}</section>`; }).join('')}</div></div>`;
  }
  private town() {
    const g = this.g, s = g.state, t = g.town, T = TOWNS[t], v = active(s), sp = specOf(s), rep = repTier(s.rep.company), done = g.report;
    return `${panorama(t)}<div class="city"><header><div><h1>${T.name}</h1><p>${T.about}</p></div><div class="wallet"><b>${s.money} $</b><span class="${s.overdue ? 'bad' : ''}">долг ${s.debt} $${s.overdue ? ', просрочен' : ''}</span><span>Компания: ${rep.name.toLowerCase()} (${s.rep.company})</span></div></header>
      ${done.length ? `<div class="report">${done.map((d) => `<p>${d.late ? 'С опозданием' : 'Готово'}: ${esc(d.contract.title)} <b>+${d.pay} $</b></p>`).join('')}</div>` : ''}
      <nav>${TABS.map(([id, n]) => `<button data-act="tab:${id}" aria-pressed="${this.tab === id}">${n}</button>`).join('')}${btn('skillsOpen', `Навыки${s.points ? ` (${s.points})` : ''}`)}</nav>
      <div class="panel">${this[this.tab](t)}</div>
      <footer><span>Прочность <b>${Math.round(v.hp)}/${sp.hp}</b></span><span>Топливо <b class="${v.fuel < 9 ? 'bad' : ''}">${v.fuel.toFixed(0)}/${sp.tank} л</b></span><span>Кузов <b>${cargoUsed(s)}/${sp.cargo}</b></span><span>Металлолом <b>${s.scrap}</b></span><span>Запчасти <b>${s.parts}</b></span>${btn('leave', 'Выехать на дорогу', false, 'main')}</footer></div>`;
  }
  private office(t: TownId) {
    const s = this.g.state, T = TOWNS[t], dest = TOWNS[otherTown(t)].name, tag = { delivery: 'Доставка', express: 'Срочно', hunt: 'Охота', salvage: 'Добыча', duty: 'Запасная работа' };
    return `<div class="split"><aside><div class="face">${portrait(t === 'port' ? 'clerkPort' : 'clerkWells')}</div><p class="who">${T.clerk}</p><p>${T.clerkLine}</p>
      <h3>Долг</h3><p>${s.debt > 0 ? `${s.overdue ? 'Платёж просрочен: ремонт в кредит закрыт. ' : ''}Каждый день в полночь Компания списывает ${CFG.debtPayment} $.` : 'Вы никому ничего не должны. Непривычно.'}</p><div class="acts">${[15, 50].filter((n) => s.debt >= n).map((n) => btn(`pay:${n}`, `Внести ${n} $`, s.money < n)).join('')}</div></aside>
      <div class="list">${s.contracts.length ? `<h3>В работе</h3>${s.contracts.map((c) => `<div class="card taken"><div><b>${esc(c.title)}</b><p>${c.lost ? 'Груз потерян, его можно подобрать на месте боя' : c.slots ? `Везём в ${TOWNS[c.to].name}` : c.type === 'hunt' ? `Подбито ${c.progress} из ${c.need}` : `Собрано ${Math.min(s.scrap, c.need!)} из ${c.need}`}</p></div><b class="pay">${c.pay} $</b></div>`).join('')}` : ''}
      <h3>Предложения</h3>${s.offers[t].map((c) => `<div class="card"><div><small>${tag[c.type]}${c.slots ? `, ${c.slots} мест.` : ''}${c.timeLeft ? `, ${Math.floor(c.timeLeft / 60)}:${String(c.timeLeft % 60).padStart(2, '0')} мин` : ''}</small><b>${esc(c.title)}</b><p>${esc(c.text)}${c.slots && c.type !== 'express' ? ` Везти в ${dest}.` : ''}</p></div><b class="pay">${c.pay} $</b>${btn(`take:${c.id}`, 'Взять')}</div>`).join('') || '<p>Сегодня всё разобрали. Новые контракты появятся завтра.</p>'}</div></div>`;
  }
  private market(t: TownId) {
    const s = this.g.state, o = otherTown(t), free = cargoFree(s);
    return `<p class="note">Цена растёт, когда вы скупаете товар, и падает, когда сбываете. За пару дней рынок остывает.</p><table class="goods"><thead><tr><th>Товар</th><th>У вас</th><th>Купить</th><th>Продать</th><th>${TOWNS[o].name} берёт по</th></tr></thead><tbody>${keys(GOODS).map((k) => { const G = GOODS[k], b = E.buyPrice(s, t, k), q = E.sellPrice(s, t, k), far = E.sellPrice(s, o, k), n = s.cargo[k] ?? 0, gain = far - b; return `<tr><td><i class="sw" style="background:${G.color}"></i>${G.name}${G.illegal ? ' <small>контрабанда</small>' : ''}</td><td><b>${n}</b></td><td>${btn(`buy:${k}`, `${b} $`, s.money < b || free < 1)}${btn(`buy:${k}:all`, 'все', s.money < b || free < 1, 'thin')}</td><td>${btn(`sell:${k}`, `${q} $`, !n)}${btn(`sell:${k}:all`, 'все', !n, 'thin')}</td><td class="${gain > 1 ? 'good' : 'dim'}">${far} $${gain > 1 ? ` (+${gain})` : ''}</td></tr>`; }).join('')}</tbody></table>`;
  }
  private shop(t: TownId) {
    const s = this.g.state, v = active(s), sp = specOf(s), cost = E.repairCost(s), need = sp.tank - v.fuel, fp = E.fuelPrice(s, t), fuel = Math.min(s.money, Math.ceil(need * fp));
    return `<div class="grid"><section><h3>Обслуживание</h3>
      <div class="card"><div><b>Ремонт</b><p>${cost ? (s.money < cost && !s.overdue ? 'Недостающее запишут в долг' : 'Корпус, двигатель, колёса и орудия') : 'Чинить нечего'}</p></div>${btn('repair', cost ? `${cost} $` : 'Цела', !cost || (s.overdue && s.money < 1))}</div>
      <div class="card"><div><b>Топливо</b><p>${v.fuel.toFixed(0)} из ${sp.tank} л, на рейс уходит около ${Math.round(1.7 * sp.burn * 1.15)} л</p></div>${btn('fuel', need < 0.5 ? 'Полный' : `${Math.max(1, fuel)} $`, need < 0.5 || s.money < 1)}</div>
      ${keys(AMMO).map((k) => { const A = AMMO[k], p = E.ammoPrice(s, k), use = k === 'mine' || v.guns.includes(k); return use ? `<div class="card"><div><b>${A.name}</b><p>${v.ammo[k]} из ${ammoMax(k)}, пачка ${A.pack}</p></div>${btn(`ammo:${k}`, `${p} $`, s.money < p || v.ammo[k] >= ammoMax(k))}</div>` : ''; }).join('')}</section>
      <section><h3>Улучшения: ${sp.name}</h3>${keys(UPGRADES).map((k) => { const c = E.upgradeCost(s, k); return `<div class="card"><div><b>${UPGRADES[k].name}</b> ${pips(v.upgrades[k], UPGRADES[k].max)}<p>${UPGRADES[k].effect}</p></div>${c ? btn(`up:${k}`, `${c.money} $${c.parts ? ` и ${c.parts} зап.` : ''}`, s.money < c.money || s.parts < c.parts) : '<span class="dim">предел</span>'}</div>`; }).join('')}
      ${(['tank', 'rack'] as const).map((k) => `<div class="card"><div><b>${k === 'tank' ? 'Дополнительный бак' : 'Багажник на крыше'}</b><p>${k === 'tank' ? 'бак больше в полтора раза' : 'кузов больше на треть'}, одно из двух</p></div>${v.kit === k ? '<span class="dim">стоит</span>' : btn(`kit:${k}`, `${E.KIT_COST} $`, s.money < E.KIT_COST)}</div>`).join('')}</section>
      <section><h3>Орудия</h3>${Array.from({ length: sp.guns }, (_, i) => { const cur = v.guns[i]; return `<div class="card col"><b>Башня ${i + 1}: ${cur ? WEAPONS[cur].name.toLowerCase() : 'пусто'}</b>${(['mg', 'cannon'] as GunId[]).filter((k) => k !== cur).map((k) => { const c = E.gunPrice(s, k) - (cur ? Math.round(WEAPONS[cur].price / 2) : 0); return `<div class="gunrow"><p>${WEAPONS[k].name}. ${WEAPONS[k].about}</p>${btn(`gun:${i}:${k}`, c < 0 ? `+${-c} $` : `${c} $`, s.money < c || i > v.guns.length)}</div>`; }).join('')}</div>`; }).join('')}<p class="note">Снятое орудие засчитывают за половину цены.</p></section></div>`;
  }
  private garage() {
    const s = this.g.state, row = (a: string, b: string | number) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`;
    return `<div class="grid cars">${(['light', 'medium'] as VehicleKind[]).map((k) => { const i = s.garage.findIndex((v) => v.kind === k), b = VEHICLES[k], p = E.vehiclePrice(s, k), here = i === s.active; return `<section class="${here ? 'here' : ''}"><h3>${b.name}</h3><p>${b.about}</p><table>${row('Класс', b.class.toLowerCase())}${row('Скорость', `${b.vmax} км/ч`)}${row('Прочность', b.hp)}${row('Броня: лоб, борт, корма', b.armor.join(', '))}${row('Кузов', `${b.cargo} мест`)}${row('Орудия', b.guns)}</table>${here ? '<p class="good">Вы за рулём</p>' : i >= 0 ? btn(`use:${i}`, 'Пересесть', false, 'main') : `${btn(`car:${k}`, `Купить за ${p} $`, s.money < p, 'main')}${s.money < p ? `<i class="bar save"><i style="width:${(s.money / p) * 100}%"></i></i><p class="small">Накоплено ${s.money} из ${p} $</p>` : ''}`}</section>`; }).join('')}<section class="dimmed"><h3>Тяжёлый класс</h3><p>Почти танк. За воротами верфи что-то шипит и роняет болты, но внутрь пока не пускают.</p></section></div>`;
  }
}
