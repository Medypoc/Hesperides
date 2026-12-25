/**
 * Готовит трек для игры: режет начало, склеивает повтор без щелчка, сжимает в Opus
 * и кладёт в public/music/<имя>.js. Нужен ffmpeg.
 *
 *   node tools/track.mjs <файл.wav> <имя> <первый звук, с> <начало повтора, с> <конец повтора, с> [затухание, с] [--seam=0.035] [--gain=0]
 *
 * Точки считаются по исходному файлу. Доиграв до конца повтора, трек прыгает в его начало,
 * поэтому между точками должно быть целое число тактов. С затуханием конец трека просто уходит в тишину.
 * Для ровного шума, например дождя, берите длинный стык: `--seam=1.5`. `--gain` это усиление тихой записи в децибелах.
 * Печатает строку loop для src/data/music.json.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2), flag = (k, d) => Number(args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d), [src, name, ...nums] = args.filter((a) => !a.startsWith('--')), [head, from, to, out = 0] = nums.map(Number);
if (!src || !/^[a-z0-9-]+$/.test(name ?? '') || !(head >= 0 && from >= head && to > from)) { console.error('node tools/track.mjs файл.wav имя голова начало конец [затухание]'); process.exit(1); }
const JOIN = flag('seam', 0.035), GAIN = 10 ** (flag('gain', 0) / 20), TAIL = 0.5, KBIT = '112k', R = 48000, at = (sec) => Math.round(sec * R);

const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', src, '-f', 'f32le', '-ac', '2', '-ar', `${R}`, '-'], { maxBuffer: 2 ** 30 });
const x = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length)), a = at(head), b = at(from), c = at(to), tail = at(TAIL), seam = at(JOIN), fade = at(out);
if (c * 2 > x.length || b + tail > c || (!fade && b < seam)) { console.error(`Точки не подходят: в треке ${(x.length / 2 / R).toFixed(2)} с`); process.exit(1); }
// Хвост после точки повтора повторяет его начало: кодек сдвигает звук на доли миллисекунды, и на стыке не должно быть пустоты.
const y = new Float32Array((c - a + tail) * 2);
for (let i = 0; i < y.length / 2; i++) for (let ch = 0; ch < 2; ch++) {
  const p = a + i, left = c - p; let v = left > 0 ? x[p * 2 + ch] : x[(b - left) * 2 + ch];
  if (left > 0 && fade && left < fade) v *= Math.sin((left / fade) * Math.PI / 2) ** 2;
  if (left > 0 && !fade && left <= seam) { const k = (1 - left / seam) * Math.PI / 2; v = v * Math.cos(k) + x[(b - left) * 2 + ch] * Math.sin(k); }
  y[i * 2 + ch] = v * GAIN;
}
const raw = execFileSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', `${R}`, '-i', '-', '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', KBIT, '-f', 'ogg', '-'], { input: Buffer.from(y.buffer), maxBuffer: 2 ** 28 });
// Обычный скрипт, а не звуковой файл: страницу с диска браузер не пускает читать соседние файлы, а скрипты подключать разрешает.
writeFileSync(new URL(`../public/music/${name}.js`, import.meta.url), `(window.hesperidaMusic??={})[${JSON.stringify(name)}]="${raw.toString('base64')}";\n`);
console.log(`${name}: звук ${(raw.length / 1e6).toFixed(2)} МБ, "loop": [${+(from - head).toFixed(3)}, ${+(to - head).toFixed(3)}]`);
