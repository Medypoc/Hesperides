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
  const info = gl.getExtension('WEBGL_debug_renderer_info'); NOTES.chip = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  if (instancing(gl)) direct(gl);
  return gl;
}

type Native = Record<string, (...a: unknown[]) => unknown>;
/**
 * Brewser подменяет вызовы drawInstanced: ради ошибки эмулятора Citron рисует каждую копию отдельно, у нас это больше тысячи вызовов за кадр.
 * Настоящей приставке это не нужно, поэтому зовём видеодрайвер напрямую. Кадр Brewser замечает по clear(), его не трогаем.
 */
function direct(gl: WebGL2RenderingContext) {
  const own = gl as unknown as Native, base = Object.getPrototypeOf(gl) as Native;
  for (const k of ['drawArraysInstanced', 'drawElementsInstanced', 'drawArrays', 'drawElements']) if (typeof base[k] === 'function') own[k] = base[k];
}
/** Проба: четыре копии точки должны лечь в четыре соседние клетки. Если драйвер рисует их неверно, остаётся обходной путь Brewser. */
function instancing(gl: WebGL2RenderingContext): boolean {
  const base = Object.getPrototypeOf(gl) as WebGL2RenderingContext, call = base.drawArraysInstanced; if (typeof call !== 'function') return false;
  const make = (type: number, text: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const v = make(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;in float n;void main(){gl_Position=vec4((p.x+n)/2.-1.,p.y*2.-1.,0.,1.);}'), f = make(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float;out vec4 c;void main(){c=vec4(1.);}'), pr = gl.createProgram()!;
  gl.attachShader(pr, v); gl.attachShader(pr, f); gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'n'); gl.linkProgram(pr); gl.useProgram(pr);
  const tex = gl.createTexture()!, fb = gl.createFramebuffer()!, vao = gl.createVertexArray()!, a = gl.createBuffer()!, b = gl.createBuffer()!, px = new Uint8Array(16);
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 4, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // Клетка 2 нарочно пустая: так видно, что копии стоят по своим местам, а не залили всё подряд.
  gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
  gl.viewport(0, 0, 4, 1); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); call.call(gl, gl.TRIANGLE_STRIP, 0, 4, 3); gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); gl.useProgram(null);
  gl.deleteFramebuffer(fb); gl.deleteTexture(tex); gl.deleteVertexArray(vao); gl.deleteBuffer(a); gl.deleteBuffer(b); gl.deleteProgram(pr); gl.deleteShader(v); gl.deleteShader(f);
  NOTES.copies = [px[0], px[4], px[8], px[12]].join(); return NOTES.copies === '255,255,0,255';
}
/** Что выяснилось о приставке, для замера в паузе. */
export const NOTES: Record<string, string> = {};

/** Средние миллисекунды на кадр по частям. «Остальное» это Brewser, видеочип и ожидание экрана. */
class Meter {
  private sum: Record<string, number> = {}; private n = 0; private from = 0; private t = 0; last = '';
  start(now: number) { if (this.from && now - this.from > 3000) { const f = (k: string) => ((this.sum[k] ?? 0) / this.n).toFixed(1); if (this.n > 20) this.last = `кадр ${((now - this.from) / this.n).toFixed(1)} мс: мир ${f('sim')}, дорога ${f('view')}, приборы ${f('hud')}, остальное ${(((now - this.from) - (this.sum.sim ?? 0) - (this.sum.view ?? 0) - (this.sum.hud ?? 0)) / this.n).toFixed(1)}`; this.reset(); } this.from ||= now; this.n++; this.t = now; }
  /** Записывает время, прошедшее с прошлой отметки. */
  mark(part: string) { const t = performance.now(); this.sum[part] = (this.sum[part] ?? 0) + t - this.t; this.t = t; }
  reset() { this.sum = {}; this.n = this.from = 0; }
}
export const meter = SWITCH ? new Meter() : null;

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
