/** Живописные портреты: файлы public/portraits/имя-эмоция.webp, список в src/data/portraits.json, готовит их tools/portrait.mjs. */
import { PORTRAITS, TOWNS, keys, type Feel } from '../sim/data';
import type { Dialog, Option } from '../sim/game';

/** Временные портреты, пока нет своих: чьё лицо показать вместо этого человека. У кого нет и такого, того рисует face.ts по приметам. */
const STAND_IN: Record<string, string> = { agnes: 'mine' };
/** Какую картинку взять: нужную эмоцию, а если её ещё нет, спокойное лицо. Нет и его, значит портрета нет совсем. */
export function pick(who?: string, feel: Feel = 'normal'): string | null {
  who = who && STAND_IN[who] ? STAND_IN[who] : who; const has = who ? PORTRAITS[who] : undefined; return has?.includes('normal') ? `${who}-${has.includes(feel) ? feel : 'normal'}` : null;
}
/** Загруженные картинки держим здесь, чтобы лицо в разговоре менялось без мигания. Пока картинки нет, рисуем лицо из граней. */
const ready = new Map<string, HTMLImageElement>();
const url = (name: string) => `./portraits/${name}.webp`;
/** Картина главного меню: слева светлое место под название и кнопки. */
export const COVER = './title.webp';
export const SCENE = (id: string) => `./scenes/${id}.webp`;
export function loadPortraits() {
  for (const src of [COVER, ...[...keys(TOWNS), 'post'].map(SCENE)]) new Image().src = src;
  for (const [who, feels] of Object.entries(PORTRAITS)) for (const f of feels ?? []) { const n = `${who}-${f}`, i = new Image(); i.onload = () => ready.set(n, i); i.onerror = () => console.warn(`Портрет не загрузился: ${n}`); i.src = url(n); }
}
/** Кто на картине смотрит влево. Собеседник стоит слева, а герой справа, поэтому их зеркалим: в разговоре люди смотрят друг на друга. */
const LEFT = new Set(['amos', 'airship', 'ashworth', 'burke', 'cemetery', 'cole', 'conrad', 'cricket', 'grist', 'hamlet', 'hank', 'hotel', 'iris', 'nan', 'osip', 'singh', 'surveyor', 'tailor', 'tow', 'tweed', 'vane', 'widow', 'windmill', 'zhuk']);
/** Герой в разговоре: на своей картине он смотрит вправо, а нужно влево, на собеседника. */
export const hero = (feel?: Feel) => painting('edward', feel, true);
export function painting(who?: string, feel?: Feel, flip = LEFT.has(who ?? '')): string | null {
  const n = [pick(who, feel), pick(who)].find((k) => k && ready.has(k)); return n ? `<img class="oil${flip ? ' flip' : ''}" src="${url(n)}" alt="" decoding="sync" draggable="false">` : null;
}
/** Чей портрет светится, пока игрок читает: того, чья реплика прозвучала последней. Второй в это время затемнён. */
export function speaks(d: Pick<Dialog, 'log' | 'fresh' | 'look' | 'who'>): 'you' | 'them' {
  if (!d.look && !d.who) return 'you'; return d.log?.slice(d.fresh ?? 0).filter((l) => l.who).at(-1)?.who === 'you' ? 'you' : 'them';
}
/** Вариант это слова или поступок героя, а не «Дальше»: пока на него смотрят, светится герой. */
export const heroic = (o: Pick<Option, 'label' | 'kind'>) => o.kind !== 'skip' && !/^(Дальше|Ехать дальше)$/.test(o.label);
