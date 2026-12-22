/** Сборка для Nintendo Switch (Brewser): признак сборки, названия кнопок и обход особенностей тамошнего WebGL. В браузерной сборке SWITCH всегда false, и всё это вырезается. */
declare const __SWITCH__: boolean;
export const SWITCH: boolean = typeof __SWITCH__ !== 'undefined' && __SWITCH__;

/** Клавиша на клавиатуре и что нажать вместо неё на консоли. Раскладку читает src/input/pad.ts. */
const KEY: Record<string, string> = { ЛКМ: 'ZR', ПКМ: 'R', Q: 'Y', Пробел: 'L', Shift: 'ZL', E: 'A', R: 'X', I: 'Крест\u00a0вправо', J: 'Крест\u00a0влево', Tab: 'Крест\u00a0вверх', L: 'Крест\u00a0вниз', M: 'Минус', K: 'Плюс', Esc: 'Плюс', V: 'Правый стик', B: 'Левый стик' };
const WORDS: [string, string][] = [
  ['<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>', '<kbd>Левый стик</kbd>'], ['<kbd>W</kbd> газ', '<kbd>Левый стик</kbd> вверх: газ, вниз: тормоз'], ['<kbd>A</kbd> и <kbd>D</kbd> руль', '<kbd>Левый стик</kbd> вбок: руль'],
  ['Мышь крутит камеру', '<kbd>Правый стик</kbd> крутит камеру'], ['Поведите мышью', 'Поведите правым стиком'], ['правой кнопкой мыши или Q', 'кнопкой Y'], ['клавишей Q', 'кнопкой Y'], ['нажмите R:', 'нажмите X:'], ['Shift: ', 'ZL: '],
  ['прямо в бою: клавиша B', 'прямо в бою: нажмите левый стик'], ['клавиша K', 'откройте паузу кнопкой «Плюс»'], ['Щёлкните по месту, чтобы вести к нему.', 'Наведите стрелку на место и нажмите A, чтобы вести к нему.'],
  ['Перетаскивайте вещи мышью: на машину, в багажник и обратно. Щёлкните по слоту, чтобы увидеть, что в него ставится. Двойной щелчок перекладывает вещь, правая кнопка поворачивает.', 'Держите A и ведите вещь стиком или крестом: на машину, в багажник и обратно. Y сразу перекладывает вещь, X поворачивает. Нажмите A на слоте, чтобы увидеть, что в него ставится.'],
];
/** Меняет в тексте клавиши на кнопки консоли. Дважды к одному тексту не применять: R станет X. */
export function keyText(html: string): string {
  if (!SWITCH) return html; for (const [a, b] of WORDS) if (html.includes(a)) html = html.replaceAll(a, b);
  return html.replace(/<kbd>([^<]+)<\/kbd>/g, (all, k: string) => (/^\d$/.test(k) ? '' : KEY[k] ? `<kbd>${KEY[k]}</kbd>` : all));
}
export const TITLE_KEYS = '<p class="keys"><b>Левый стик</b> езда, <b>правый стик</b> прицел, <b>ZR</b> и <b>R</b> огонь, <b>L</b> ручник, <b>A</b> действие, <b>Плюс</b> пауза и все кнопки</p>';
export const MENU_KEYS: [string, string][] = [['Левый стик', 'газ, тормоз, руль'], ['Правый стик', 'камера, башня идёт за прицелом'], ['ZR, R', 'огонь из первого и второго орудия'], ['Y', 'оснастка: мины, дым, масло или ремкомплект'], ['L', 'ручной тормоз, занос'], ['ZL', 'рывок, если изучен'], ['A', 'въехать, осмотреть, поговорить'], ['X', 'починка запчастью: 3 секунды на стоянке'], ['Крест вправо', 'багажник'], ['Крест влево', 'журнал'], ['Крест вверх', 'держать: деньги, груз и задания'], ['Крест вниз', 'фары'], ['Минус', 'карта'], ['Нажать стик', 'правый: вид сверху, левый: подкуп, если изучен'], ['В меню', 'стик или крест ведёт стрелку, A выбор, B назад, L и R вкладки, ZL и ZR разделы, правый стик листает']];

/**
 * Brewser переписывает шейдеры, где есть кубические и теневые сэмплеры, и ломает этим почти все материалы Three.js.
 * Игре они не нужны, у Three.js остались только в выключенных ветках, поэтому убираем сами слова до того, как текст увидит Brewser.
 */
export function context(canvas: HTMLCanvasElement, more: WebGLContextAttributes = {}): WebGL2RenderingContext | undefined {
  if (!SWITCH) return undefined;
  const gl = canvas.getContext('webgl2', { alpha: true, depth: true, stencil: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', ...more }) as WebGL2RenderingContext | null; if (!gl) return undefined;
  const set = gl.shaderSource; gl.shaderSource = (s, text) => set.call(gl, s, text.replace(/\b(?:samplerCubeShadow|samplerCube|sampler2DShadow|sampler2DArrayShadow)\b/g, 'sampler2D'));
  return gl;
}

/** Консоли разработчика на Switch нет: ошибку пишем поверх игры, чтобы её можно было сфотографировать. */
let shown = 0;
export function report(e: unknown) {
  console.error(e); if (shown++) return; const p = document.createElement('pre'); p.id = 'fault'; p.textContent = `Ошибка, сфотографируйте этот текст\n${e instanceof Error ? `${e.message}\n${(e.stack ?? '').split('\n').slice(0, 9).join('\n')}` : String(e)}`; document.body.append(p); setTimeout(() => { p.remove(); shown = 0; }, 20000);
}

/** Чего нет в среде Brewser, а игре нужно. */
if (SWITCH) {
  const g = globalThis as unknown as Record<string, unknown>;
  const clone = (v: unknown): unknown => (Array.isArray(v) ? v.map(clone) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v);
  g.structuredClone ??= clone; g.CSS ??= { escape: (s: string) => s.replace(/["\\\]]/g, '\\$&') };
}

/** location.reload() в Brewser ничего не делает, поэтому после «Новой игры» просим запустить игру заново. */
export function restart() { const p = document.createElement('pre'); p.id = 'fault'; p.className = 'again'; p.textContent = 'Новая игра готова. Нажмите HOME, закройте программу и запустите «Гесперида» снова.'; document.body.append(p); }

/**
 * Сохранения и настройки лежат файлами в папке игры: только туда Brewser пускает без особых прав.
 * Его localStorage с виду работает, но отказ в записи на карту молча глотает, и после выхода всё пропадает.
 */
interface Disk { readFileSync(path: string): ArrayBuffer | null; writeFileSync(path: string, text: string): void }
const FOLDER = 'sdmc:/switch/brewser/apps/com.medypoc.hesperida/', disk = () => (globalThis as unknown as { Switch: Disk }).Switch;
function read(file: string): string | null { try { const b = disk().readFileSync(FOLDER + file); return b?.byteLength ? new TextDecoder().decode(b) : null; } catch { return null; } }
function write(file: string, text: string): boolean { try { disk().writeFileSync(FOLDER + file, text); return true; } catch (e) { console.error(e); return false; } }
const parse = (t: string | null): unknown => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
/** Копия нужна на случай, если консоль выключили посреди записи: один из двух файлов всегда цел. */
export const saveFile = (text: string) => write('save.bak', text) && write('save.json', text);
export const loadFile = () => parse(read('save.json')) ?? parse(read('save.bak'));
let prefs: Record<string, string> | null = null;
export function prefFile(name: string, value?: string): string | null {
  prefs ??= (parse(read('prefs.json')) as Record<string, string> | null) ?? {}; if (value !== undefined && prefs[name] !== value) { prefs[name] = value; write('prefs.json', JSON.stringify(prefs)); }
  return prefs[name] ?? null;
}
