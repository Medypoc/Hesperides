/**
 * Готовит живописный портрет для игры: обрезает до 3:4, сжимает в WebP,
 * кладёт в public/portraits/<имя>-<эмоция>.webp и записывает эмоцию в src/data/portraits.json. Нужен ffmpeg.
 *
 *   node tools/portrait.mjs <картинка> <имя>            спокойное лицо
 *   node tools/portrait.mjs <картинка> <имя> <эмоция>   одна эмоция: angry, sad, scared, sly
 *   node tools/portrait.mjs <лист> <имя> --sheet [--trim=0.012]
 *
 * Лист 2 на 2: слева вверху злость, справа вверху грусть, слева внизу страх, справа внизу улыбка.
 * Лицо не прыгает при смене эмоции, если спокойный портрет обрезан так же: `--trim=0.012`.
 * `--trim` это доля клетки, которую срезаем с каждого края: генератор часто оставляет между клетками полосу.
 * Имя это номер человека в данных: characters, cast, pois, rivals, gunners, герой `edward`, у коменданта поста `post-фракция`,
 * у встречных в дороге поле `who` в tales.json, безымянные перечислены в STRANGERS (src/sim/data.ts).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ALL = ['normal', 'angry', 'sad', 'scared', 'sly'], SHEET = ['angry', 'sad', 'scared', 'sly'], W = 480, H = 640;
const args = process.argv.slice(2), [src, name, feel = 'normal'] = args.filter((a) => !a.startsWith('--')), sheet = args.includes('--sheet'), trim = Number(args.find((a) => a.startsWith('--trim='))?.slice(7) ?? (sheet ? 0.012 : 0));
if (!src || !/^[A-Za-z0-9-]+$/.test(name ?? '') || !ALL.includes(feel) || !(trim >= 0 && trim < 0.3)) { console.error('node tools/portrait.mjs картинка имя [эмоция | --sheet] [--trim=0.012]'); process.exit(1); }
const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url)), list = path('src/data/portraits.json');

/** Клетка листа c, r из n на n: срезаем край, потом берём середину в пропорции 3:4. */
const cut = (to, n, c, r) => {
  const w = `iw/${n}*${1 - trim * 2}`, h = `ih/${n}*${1 - trim * 2}`, out = path(`public/portraits/${name}-${to}.webp`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-frames:v', '1', '-map_metadata', '-1', '-vf', `crop=${w}:${h}:iw/${n}*${c + trim}:ih/${n}*${r + trim},crop='min(iw,ih*${W / H})':'min(ih,iw*${H / W})',scale=${W}:${H}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', out]);
  console.log(`${name}-${to}: ${Math.round(statSync(out).size / 1024)} КБ`);
};
mkdirSync(path('public/portraits'), { recursive: true });
const made = sheet ? SHEET : [feel]; if (sheet) SHEET.forEach((f, i) => cut(f, 2, i % 2, i >> 1)); else cut(feel, 1, 0, 0);
const data = JSON.parse(readFileSync(list, 'utf8')), has = new Set([...(data[name] ?? []), ...made]); data[name] = ALL.filter((f) => has.has(f));
writeFileSync(list, `{\n${Object.entries(data).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v).replaceAll(',', ', ')}`).join(',\n')}\n}\n`);
if (!has.has('normal')) console.warn(`У «${name}» ещё нет спокойного лица: без него портрет в игре не появится.`);
