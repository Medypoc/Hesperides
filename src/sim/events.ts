/** Режиссёр дороги: пять случайных событий, бандиты и находки. Следит, чтобы пауза без решения не затягивалась. */
import type { Game } from './game';
import { CFG, GOODS, TOWNS, keys, type GoodId, type ItemId, type VehicleKind } from './data';
import { addXp, changeRep, count, keep } from './state';
import { CAMP } from './terrain';
import { dist2 } from './math';

export type EventId = 'stalled' | 'convoy' | 'checkpoint' | 'smoke' | 'leak';
export const EVENT_IDS: EventId[] = ['stalled', 'convoy', 'checkpoint', 'smoke', 'leak'];

export class Director {
  toEvent = 38; toBandit = 62; last: EventId | null = null; mercy = 0;
  convoy: { truck: number; foes: number[]; joined: boolean; wait: boolean } | null = null;
  constructor(private g: Game) {}

  busy(): boolean { return !!this.convoy || this.g.things.some((t) => t.event) || this.g.hostiles().length > 0; }

  step(dt: number) {
    const g = this.g, p = g.player;
    const nearTown = keys(TOWNS).some((t) => dist2(TOWNS[t], p.pos) < 170);
    if (!nearTown && Math.abs(p.speed) > 3 && !g.quests.racing()) {
      if (!this.busy()) {
        this.toEvent -= dt;
        // Груз, ночь и дикие земли привлекают внимание: бандиты появляются чаще.
        this.toBandit -= dt * (1 + g.danger(p.pos.x, p.pos.z) * 0.22 + (count(g.state, 'whiskey') ? 0.25 : 0) + (g.isNight() ? 0.3 : 0) + (dist2(CAMP, p.pos) < 260 ? 1.2 : 0));
      }
      if (this.toEvent <= 0) { this.toEvent = g.rng.range(CFG.eventMin, CFG.eventMax); this.fire(); }
      else if (this.toBandit <= 0) { this.toBandit = g.rng.range(CFG.banditMin, CFG.banditMax); this.ambush(); }
    }
    this.watchConvoy();
  }

  fire(id?: EventId) {
    const pick = id ?? this.g.rng.pick(EVENT_IDS.filter((e) => e !== this.last && !(e === 'leak' && this.g.state.leak) && !(e === 'checkpoint' && !this.g.bridgeAhead())));
    this.last = pick;
    if (pick === 'convoy') this.attack(); else this[pick]();
  }

  /** Передышка после поражения: дорога даёт хотя бы один спокойный рейс. */
  relief() { this.mercy = Math.min(4, this.mercy + 2); this.toBandit = 150; this.toEvent = Math.max(this.toEvent, 45); }

  /** Состав засады зависит от земли под колёсами и растёт вместе с игроком. */
  ambush(n?: number, near = 120) {
    const g = this.g, first = g.spotAhead(near, 34), tier = Math.min(g.danger(first.x, first.z), g.danger(g.player.pos.x, g.player.pos.z)), power = g.state.level + (g.player.state.kind === 'medium' ? 1 : 0) + tier * 2 - this.mercy, hurt = g.player.state.hp < g.player.spec.hp * 0.6;
    if (g.state.rep.bandits >= 25) return;
    const count = n ?? (hurt || power < 5 ? 1 : power < 10 ? g.rng.int(1, 2) : power < 14 ? 2 : g.rng.int(2, 3));
    const pool: VehicleKind[] = power <= 1 ? ['jackal'] : tier === 0 ? ['jackal', 'jackal', 'miner'] : tier === 1 ? ['jackal', 'miner', 'jackal', ...(power >= 5 ? ['bull' as const] : [])] : ['jackal', 'miner', 'bull', 'bull'];
    for (let i = 0; i < count; i++) {
      const spot = i ? g.spotAhead(near + i * 14, 34) : first;
      g.spawnNpc(g.rng.pick(pool), 'bandits', spot.x, spot.z, spot.yaw + Math.PI, 'fight', i % 2 ? 1 : -1, { tier });
    }
    g.emit({ type: 'toast', text: `${count > 1 ? `Бандиты впереди: ${count} машины` : 'Бандит впереди'}${tier ? `. ${CFG.danger.names[tier]}` : ''}`, tone: 'bad' });
    g.emit({ type: 'sound', name: 'alarm' });
  }

  private stalled() {
    const g = this.g, s = g.spotAhead(150, 5.5);
    const t = g.addThing({ kind: 'stalled', x: s.x, z: s.z, yaw: s.yaw + 0.3, r: 13, label: 'Заглохшая машина', event: true, life: 100 });
    g.emit({ type: 'toast', text: 'На дороге заглохшая машина' });
    t.use = () => g.ask({
      title: 'Заглохшая машина', face: 'traveler', speaker: 'Человек в мокрой шляпе',
      text: '«Котёл цел, терпение тоже. Кончился металл на заплату. Вы ведь поедете мимо? Все едут мимо».',
      options: [
        { label: 'Помочь', hint: '−1 металлолом', disabled: g.state.scrap < 1, run: () => {
          g.state.scrap--; g.removeThing(t); g.gainXp(20);
          if (g.rng.chance(0.25)) { g.note('Пока вы чинили котёл, шляпа свистнула в два пальца. Это засада.', 'bad'); this.ambush(1, 70); }
          else { changeRep(g.state, 'company', 4); g.state.money += 18; g.note('Он платит 18 $ и обещает рассказать о вас хорошее. Репутация +4.', 'good'); }
        } },
        { label: 'Ограбить', hint: 'Репутация Компании −12', run: () => {
          const m = g.rng.int(20, 36); g.state.money += m; g.state.scrap += 2; changeRep(g.state, 'company', -12); changeRep(g.state, 'bandits', 6); g.removeThing(t);
          g.note(`${m} $ и 2 металлолома. Шляпу вы ему оставили. Благородно.`, 'bad');
        } },
        { label: 'Проехать мимо', hint: '', run: () => { g.removeThing(t); } },
      ],
    });
  }

  private smoke() {
    const g = this.g, s = g.spotAhead(180, 60);
    const t = g.addThing({ kind: 'wreckSmoke', x: s.x, z: s.z, yaw: g.rng.range(0, 6), r: 13, label: 'Дымящиеся обломки', event: true, life: 90 });
    g.emit({ type: 'toast', text: 'Дым на горизонте, в стороне от дороги' });
    const trap = g.rng.chance(0.45);
    const tier = Math.min(g.danger(s.x, s.z), g.danger(g.player.pos.x, g.player.pos.z)), ids: ItemId[] = []; let scrap = g.rng.int(2, 4) + tier;
    for (let i = g.rng.int(0, 1) + tier; i > 0; i--) ids.push('part');
    for (let i = g.rng.int(1, 2) + (tier > 1 ? 1 : 0); i > 0; i--) ids.push(g.rng.pick(keys(GOODS)) as GoodId);
    if (g.rng.chance(0.05 + tier * 0.12)) ids.push(g.rng.pick(['mg', 'shotgun', 'hmg', 'cannon'] as const));
    t.items = g.bundle(ids);
    t.use = () => {
      if (scrap) { g.state.scrap += scrap; g.gainXp(15); g.note(`Обломки: металлолом +${scrap}`, 'good'); scrap = 0; if (trap) { g.note('Мародёры тоже видели дым.', 'bad'); this.ambush(1, 75); } }
      g.openLoot(t, 'Дымящиеся обломки', 'Мотор ещё тёплый. Водитель, судя по следам, ушёл пешком и быстро.');
    };
  }

  private leak() {
    const g = this.g, s = g.state;
    g.ask({
      title: 'Течёт бак', face: 'none', speaker: 'Приборная доска',
      text: 'Стрелка топлива падает быстрее, чем вы едете. За кормой блестит дорожка, по которой вас найдёт кто угодно.',
      options: [
        { label: 'Залатать сейчас', hint: '−1 металлолом', disabled: s.scrap < 1, run: () => { s.scrap--; g.gainXp(10); g.note('Заплата держится. Топливо больше не течёт.', 'good'); } },
        { label: 'Дотянуть до города', hint: 'Расход топлива втрое выше', run: () => { s.leak = true; g.note('Бак течёт. Ремонт в гараже закроет пробоину.', 'bad'); } },
      ],
    });
  }

  private checkpoint() {
    const g = this.g, s = g.bridgeAhead(); if (!s) return;
    // Пост стоит только на мосту: в поле его просто объехали бы.
    const t = g.addThing({ kind: 'checkpoint', x: s.x, z: s.z, yaw: s.yaw, r: 17, label: 'Дорожный пост Компании', event: true, life: 120, auto: true });
    g.emit({ type: 'toast', text: 'Впереди на мосту пост Компании' });
    t.use = () => {
      const st = g.state, crates = st.contracts.filter((c) => c.type === 'smuggle' && !c.lost), whiskey = count(st, 'whiskey') + crates.length, hidden = st.skills.trade >= 3, fee = 12;
      const go = () => { g.removeThing(t); };
      g.ask({
        title: 'Дорожный пост', face: 'guard', speaker: 'Сержант Компании',
        text: whiskey && !hidden ? '«Сухой закон доехал и сюда. Что это у вас так вкусно звенит?»' : '«Сбор за проезд. За какой проезд? За тот, который вы сейчас совершаете».',
        options: [
          { label: 'Заплатить', hint: `−${fee} $`, disabled: st.money < fee, run: () => {
            st.money -= fee; go();
            if (whiskey && !hidden) { st.trunk = st.trunk.filter((i) => !(i.id === 'whiskey' && i.quest === undefined) && !crates.some((c) => c.id === i.contract)); st.contracts = st.contracts.filter((c) => !crates.includes(c)); g.refit(); g.note(`Сержант изъял виски: ${whiskey}. Протокол он тоже оставил себе.`, 'bad'); } else g.note('Шлагбаум поднят. Квитанции не будет.', 'plain');
          } },
          { label: 'Предъявить контракт Компании', hint: 'Нужна репутация 12', disabled: st.rep.company < 12, run: () => { go(); g.gainXp(10); g.note('«Свои, значит. Проезжайте и не звените».', 'good'); } },
          { label: 'Прорваться', hint: 'Репутация −10 и погоня', run: () => {
            go(); changeRep(st, 'company', -10); g.boostPlayer();
            const n = g.spawnNpc('patrol', 'company', s.x - Math.sin(s.yaw) * 45, s.z - Math.cos(s.yaw) * 45, s.yaw, 'fight', 1);
            n.brain.provoked = true; g.note('За вами погоня.', 'bad');
          } },
        ],
      });
    };
  }

  private convoyStart(joined: boolean, wait: boolean) { if (this.convoy) { this.convoy.joined = joined; this.convoy.wait = wait; } }
  private attack() {
    const g = this.g, s = g.spotAhead(150, 0);
    const truck = g.spawnNpc('hauler', 'company', s.x, s.z, s.yaw + Math.PI, 'travel', 1);
    truck.brain.tag = 'convoy'; truck.brain.roadDir = s.dir * -1;
    const strong = g.state.level + (g.player.state.kind === 'medium' ? 1 : 0) - this.mercy >= 5;
    const foes = (strong ? ['jackal', 'bull'] as const : ['jackal'] as const).map((k, i) => {
      const a = s.yaw + 1.2 + i * 2.2;
      const n = g.spawnNpc(k, 'bandits', s.x + Math.sin(a) * 26, s.z + Math.cos(a) * 26, s.yaw, 'fight', i ? -1 : 1);
      n.brain.tag = 'convoy';
      return n.v.id;
    });
    this.convoy = { truck: truck.v.id, foes, joined: false, wait: false };
    g.ask({
      title: 'Караван под огнём', face: 'none', speaker: 'Дорога впереди',
      text: 'Грузовик Компании петляет по дороге, вокруг него кружат бандиты. Водитель сигналит. Возможно, вам. Возможно, Богу.',
      options: [
        { label: 'Вступиться', hint: 'Награда и репутация Компании', run: () => { this.convoyStart(true, false); g.note('Отбейте караван. Не заденьте грузовик.', 'plain'); } },
        { label: 'Подождать и собрать остатки', hint: 'Бандиты добьют грузовик', run: () => { this.convoyStart(false, true); g.note('Вы отстали и заглушили совесть.', 'plain'); } },
        { label: 'Проехать мимо', hint: '', run: () => { this.convoyStart(false, false); } },
      ],
    });
  }

  private watchConvoy() {
    const c = this.convoy, g = this.g;
    if (!c) return;
    const truck = g.npcs.find((n) => n.v.id === c.truck), foes = g.npcs.filter((n) => c.foes.includes(n.v.id) && n.brain.mood === 'fight');
    if (!truck) { this.convoy = null; return; }
    if (!foes.length) {
      this.convoy = null; truck.brain.tag = undefined;
      if (c.joined) {
        g.state.money += 35; keep(g.state, 'part'); changeRep(g.state, 'company', 8); const ups = addXp(g.state, 40); g.levelUp(ups);
        g.note('Караван спасён. Водитель бросает вам 35 $ и запчасть и уезжает, не снижая скорости. Репутация +8.', 'good');
      }
    }
  }
  convoyLost() {
    const c = this.convoy; this.convoy = null;
    if (c?.joined) this.g.note('Грузовик каравана уничтожен. Награды не будет.', 'bad');
  }
}
