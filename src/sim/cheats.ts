/** Команды консоли: деньги, машины, репутация и переезд. Окно консоли лежит в src/ui/console.ts, здесь только разбор строки и само действие. */
import type { Game } from './game';
import { CFG, FACTIONS, FIRST, MAKES, OWN, TOWNS, VEHICLES, keys, type FactionId, type TownId, type VehicleKind } from './data';
import { parkNew, switchVehicle } from './economy';
import { changeRep, specOf } from './state';
import { ROLE_NAME } from './gang';
import { SEE } from './quests';
import { LANDS, landAt, type LandId } from './lands';

export interface Reply { text: string; ok: boolean }
const yes = (text: string): Reply => ({ text, ok: true }), no = (text: string): Reply => ({ text, ok: false });
const CARS: VehicleKind[] = [...OWN, ...MAKES];
const ALL = ['все', 'all'], CAP = 9_999_999, /** Сколько врагов можно вызвать разом. */ MOST = 12;
/** Регистр, кавычки, дефисы и «ё» значения не имеют. */
const plain = (t: string) => t.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]/g, '');
/** Ищет вещь по номеру из данных или по началу любого её имени. */
function find<T extends string>(list: readonly T[], names: (id: T) => string[], word: string): T | null {
  const w = plain(word); if (!w) return null; const all = (id: T) => [id, ...names(id)].map(plain);
  return list.find((id) => all(id).includes(w)) ?? (w.length > 2 ? list.find((id) => all(id).some((n) => n.startsWith(w))) : undefined) ?? null;
}
const WHO: Record<FactionId, string[]> = { company: ['компания'], british: ['британцы'], prospectors: ['старатели'], bandits: ['братство', 'бандиты'] };
const LAND: Record<LandId, string[]> = { home: ['побережье', 'coast'], high: ['нагорье', 'красное нагорье', 'highland'] };
const list = (l: string[]) => l.join(', ');

interface Command { names: string[]; use: string; about: string; run: (g: Game, args: string[]) => Reply }
const COMMANDS: Command[] = [
  { names: ['деньги', 'money'], use: 'деньги 5000', about: 'прибавить деньги, с минусом отнять', run: money },
  { names: ['машина', 'car'], use: 'машина маммот', about: 'получить машину и сесть за руль, «машина все» ставит в гараж все', run: car },
  { names: ['репутация', 'реп', 'rep'], use: 'репутация компания 60', about: 'поставить репутацию от −100 до 100, «+10» прибавляет, «все» меняет у всех', run: rep },
  { names: ['уровень', 'level'], use: 'уровень 8', about: `поставить уровень от 1 до ${CFG.maxLevel}, за каждый новый даётся очко навыков`, run: level },
  { names: ['очки', 'points'], use: 'очки 5', about: 'прибавить очки навыков, с минусом отнять', run: points },
  { names: ['враги', 'враг', 'foes'], use: 'враги 6 3', about: `вызвать бандитов: сначала уровень, потом сколько машин, не больше ${MOST}`, run: foes },
  { names: ['переход', 'go'], use: 'переход нагорье', about: 'переехать в другую локацию или к любому городу', run: go },
  { names: ['туман', 'карта', 'fog'], use: 'туман', about: 'убрать туман войны с карты обеих локаций', run: fog },
  { names: ['последствия', 'see'], use: 'последствия', about: 'показать или спрятать, к чему ведёт каждый выбор в разговоре', run: see },
  { names: ['помощь', 'help'], use: 'помощь', about: 'этот список', run: () => yes(help()) },
];
export const help = () => COMMANDS.map((c) => `${c.use} (${c.names.at(-1)}): ${c.about}`).join('\n');

/** Выполняет строку из консоли. */
export function cheat(g: Game, line: string): Reply {
  const [word = '', ...args] = line.trim().split(/\s+/), c = COMMANDS.find((k) => k.names.includes(word.toLowerCase()));
  if (!c) return no(`Нет команды «${word}». Список команд: помощь`);
  if (g.leaving || (g.mode !== 'drive' && g.mode !== 'town')) return no('Сейчас нельзя: закончите разговор или осмотр');
  const r = c.run(g, args); if (r.ok && c.run !== go) g.emit({ type: 'save' }); return r;
}

function fog(g: Game): Reply { g.fog.lift(); return yes('Тумана на карте больше нет. Тайные места по-прежнему появляются, когда вы в них побываете'); }

function see(g: Game): Reply {
  const s = g.state, on = !s.marks.includes(SEE); s.marks = on ? [...s.marks, SEE] : s.marks.filter((m) => m !== SEE); return yes(on ? 'Последствия выбора видны всегда' : 'Последствия выбора видны только с навыком «Торг»');
}

function money(g: Game, [n = '']: string[]): Reply {
  if (!/^[+-]?\d+$/.test(n)) return no('Сколько? Например: деньги 5000');
  const s = g.state; s.money = Math.min(CAP, Math.max(0, s.money + Number(n))); return yes(`Теперь у вас ${s.money} $`);
}

function level(g: Game, [n = '']: string[]): Reply {
  if (!/^\d+$/.test(n) || +n < 1 || +n > CFG.maxLevel) return no(`Какой? От 1 до ${CFG.maxLevel}, например: уровень 8`);
  const s = g.state, up = +n - s.level; s.level = +n; s.xp = 0; s.points += Math.max(0, up); if (up > 0) g.levelUp(up); g.refit(); g.refreshOffers(); return yes(`Теперь у вас уровень ${s.level}, очков навыков: ${s.points}`);
}

function points(g: Game, [n = '']: string[]): Reply {
  if (!/^[+-]?\d{1,3}$/.test(n)) return no('Сколько? Например: очки 5');
  const s = g.state; s.points = Math.max(0, s.points + Number(n)); return yes(`Очков навыков: ${s.points}`);
}

/** Бандиты нужного уровня рядом с игроком, лучше там, где он их не видит. Предел локации и мир с Братством здесь не действуют. */
function foes(g: Game, args: string[]): Reply {
  const [lv, n = '1', more] = args.join(' ').split(/[\s-]+/).filter(Boolean); if (!lv || more || !/^\d+$/.test(lv) || !/^\d+$/.test(n) || +lv < 1 || +lv > 30 || +n < 1 || +n > MOST) return no(`Например: враги 6 3, это три машины шестого уровня. Уровень от 1 до 30, машин не больше ${MOST}`);
  if (g.mode !== 'drive') return no('Сначала выезжайте из города'); if (g.prologue.on) return no('Сначала закончите обучение');
  const p = g.player.pos, kinds: VehicleKind[] = ['jackal', 'jackal', 'bull', 'jackal', 'miner'], names: string[] = [];
  for (let i = 0; i < +n; i++) {
    const a = g.player.yaw + (i % 2 ? 1 : -1) * (0.3 + i * 0.25), at = g.hide(p.x, p.z, 55, 130) ?? g.clearSpot(p.x + Math.sin(a) * 70, p.z + Math.cos(a) * 70, a + Math.PI, 1), k = g.spawnNpc(kinds[i % kinds.length]!, 'bandits', at.x, at.z, at.yaw, 'fight', i % 2 ? -1 : 1, { level: +lv, tier: Math.min(3, Math.floor(+lv / 4)) });
    k.brain.provoked = true; names.push(`${k.v.spec.name}${k.brain.role && ROLE_NAME[k.brain.role] ? ` (${ROLE_NAME[k.brain.role]})` : ''}`);
  }
  return yes(`Уровень ${lv}, машин: ${n}. ${list(names)}`);
}

function car(g: Game, args: string[]): Reply {
  const s = g.state, word = args.join(' '), names = list(CARS.map((k) => `${VEHICLES[k].name} (${k})`)); if (!word) return no(`Какую? ${names}`);
  // Свой «Льюис» в каждом гнезде: без орудий на дороге делать нечего.
  const add = (k: VehicleKind) => { const v = parkNew(s, k); v.guns = v.guns.map(() => FIRST); v.fuel = VEHICLES[k].tank; };
  if (ALL.includes(word.toLowerCase())) { const l = CARS.filter((k) => !s.garage.some((v) => v.kind === k)); l.forEach(add); return yes(l.length ? `В гараже теперь все машины, новых: ${l.length}. Пересесть: машина и её имя` : 'Все машины уже в гараже'); }
  const k = find(CARS, (id) => [VEHICLES[id].name], word); if (!k) return no(`Нет машины «${word}». Есть: ${names}`);
  const name = VEHICLES[k].name; let i = s.garage.findIndex((v) => v.kind === k); if (i === s.active) return no(`Вы уже за рулём: ${name}`);
  const fresh = i < 0; if (fresh) { add(k); i = s.garage.length - 1; }
  if (!switchVehicle(s, i)) return fresh ? yes(`${name} стоит в гараже. Пересесть сейчас нельзя: груз не помещается или контракт требует другой машины`) : no('Пересесть нельзя: груз не помещается или контракт требует другой машины');
  g.fixing = null; g.refit(); return yes(`Вы за рулём: ${name}. Прочность ${specOf(s).hp}`);
}

function rep(g: Game, args: string[]): Reply {
  const n = args.at(-1) ?? '', who = args.slice(0, -1).join(' '), s = g.state, ids = keys(FACTIONS);
  if (!who || !/^[+-]?\d+$/.test(n)) return no(`Например: репутация компания 60. Фракции: ${list(ids.map((f) => `${WHO[f][0]} (${f})`))}, все (all)`);
  const f = find(ids, (id) => [...WHO[id], FACTIONS[id].name], who), l = ALL.includes(who.toLowerCase()) ? ids : f ? [f] : []; if (!l.length) return no(`Нет фракции «${who}». Есть: ${list(ids.map((k) => WHO[k][0]!))}, все`);
  // Именно changeRep, а не favor: команда не должна ссорить с врагами фракции.
  for (const k of l) changeRep(s, k, n[0] === '+' ? Number(n) : Number(n) - s.rep[k]); g.refreshOffers();
  return yes(list(l.map((k) => `${FACTIONS[k].short}: ${s.rep[k]}`)));
}

function go(g: Game, args: string[]): Reply {
  const word = args.join(' '), /* Нагорье в новой игре закрыто. */ fresh = g.state.coast === 'new', towns = keys(TOWNS).filter((t) => !fresh || landAt(TOWNS[t].x, TOWNS[t].z) === 'home'), lands = keys(LANDS).filter((k) => !fresh || k === 'home'), where = `${list(lands.map((k) => `${LAND[k][0]} (${k})`))}, ${list(towns.map((t) => `${TOWNS[t].name} (${t})`))}`; if (!word) return no(`Куда? ${where}${g.terrain.lay.zones ? `, ${list(g.terrain.lay.zones.map((z) => z[0]))}` : ''}`);
  const spot = (g.terrain.lay.zones ?? []).find((z) => z[0].toLowerCase().startsWith(word.toLowerCase())); if (spot) { g.hop(spot[1], spot[2]); return yes(`Едем: ${spot[0]}`); }
  const land = find(lands, (k) => LAND[k], word), town: TownId | null = land ? null : find(towns, (t) => [TOWNS[t].name], word); if (!land && !town) return no(`Нет места «${word}». Есть: ${where}`);
  if (land && land === g.terrain.land) return no(`Вы уже здесь: ${LANDS[land].name}`);
  g.warp(land ?? landAt(TOWNS[town!].x, TOWNS[town!].z), town); return yes(`Едем: ${land ? LANDS[land].name : TOWNS[town!].name}`);
}
