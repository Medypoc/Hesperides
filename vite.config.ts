import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
/** Собираем один обычный скрипт: такую сборку можно открыть двойным щелчком по index.html, без сервера. */
const classic: Plugin = { name: 'classic-script', enforce: 'post', transformIndexHtml: (h) => h.replace(/<script type="module" crossorigin/g, '<script defer').replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"') };
/** Раскрывает :is(a,b) в список селекторов и выбрасывает правила с :has: ни того ни другого Brewser не знает. */
const flat = (sel: string): string => { const note = /^(?:\s*\/\*[\s\S]*?\*\/)*/.exec(sel)![0], out: string[] = []; let depth = 0, cur = '';
  for (const c of sel.slice(note.length)) { if (c === '(') depth++; if (c === ')') depth--; if (c === ',' && !depth) { out.push(cur); cur = ''; } else cur += c; } out.push(cur);
  const open = (x: string): string[] => { const m = /:is\(([^()]*)\)/.exec(x); return m ? m[1]!.split(',').flatMap((p) => open(x.slice(0, m.index) + p.trim() + x.slice(m.index + m[0].length))) : [x]; };
  return note + (out.flatMap(open).filter((x) => !x.includes(':has(')).join(',') || '.never'); };
/**
 * Сборка для Nintendo Switch: `npm run build:switch`, результат в dist-switch. Шрифты лежат рядом с игрой, потому что сети может не быть.
 * Движок Brewser берёт одно начертание на семейство, поэтому жирный шрифт это отдельное семейство. Наведение показывает класс hov: мыши там нет.
 */
const console_: Plugin = {
  name: 'switch', enforce: 'pre',
  transform(code, id) {
    // В Brewser события страницы приходят в window, а это не тот же объект, что глобальный.
    if (/\/src\/.*\.ts$/.test(id)) return code.replace(/(^|[^.\w])((?:add|remove)EventListener\()/gm, '$1window.$2');
    if (!/src\/style\.css$/.test(id.split('?')[0]!)) return; let css = code.replace(/:hover/g, '.hov').replace(/font:700 ([^;}]*?)var\(--num\)/g, 'font:400 $1var(--numb)').replace(/font:700 ([^;}]*?)"PT Sans",/g, 'font:400 $1"PT Sans Bold","PT Sans",');
    css = css.replace(/([^{}]+)\{/g, (_, sel: string) => `${/^\s*@/.test(sel) ? sel : flat(sel)}{`);
    // Цвета из :root подставляем сразу: внутри теней и градиентов переменные Brewser не раскрывает.
    const root = new Map([...code.matchAll(/--([a-z0-9]+):(#[0-9a-f]+)[;}]/g)].map((m) => [m[1]!, m[2]!])); css = css.replace(/var\(--([a-z0-9]+)\)/g, (m, n: string) => root.get(n) ?? m);
    css = css.replace(/background:conic-gradient\([^;]*;/g, '');
    css = css.replace(/^--(grain|scratch|rivets):.*$/gm, (m, n: string) => `--${n}:linear-gradient(#0000,#0000)${m.endsWith('}') ? '}' : ';'}`); // Прозрачность в коротких шестнадцатеричных цветах там теряется, пишем её явно.
    const rgba = (h: string) => { const p = h.length === 4 ? [...h].map((c) => parseInt(c + c, 16)) : [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16)); return `rgba(${p[0]},${p[1]},${p[2]},${+(p[3]! / 255).toFixed(3)})`; };
    return `${css}\n${readFileSync(new URL('./src/switch.css', import.meta.url), 'utf8')}`.replace(/#([0-9a-f]{8}|[0-9a-f]{4})(?![0-9a-z_-])/gi, (_, h: string) => rgba(h)).replaceAll('./fonts/', 'sdmc:/switch/brewser/apps/com.medypoc.hesperida/fonts/');
  },
  transformIndexHtml: { order: 'pre', handler: (h) => h.replace(/<link [^>]*fonts\.g[^>]*>\n?/g, '').replace('<canvas id="view"></canvas>', '<canvas id="view"></canvas><canvas id="glass"></canvas>') },
};
export default defineConfig(({ mode }) => {
  const nx = mode === 'switch';
  return {
    base: './', plugins: nx ? [console_, classic] : [classic], publicDir: nx ? 'switch' : 'public', define: { __SWITCH__: JSON.stringify(nx) }, test: { testTimeout: 30000 },
    build: { outDir: nx ? 'dist-switch' : 'dist', target: 'es2022', modulePreload: false, chunkSizeWarningLimit: 8000, assetsInlineLimit: 0, rollupOptions: { output: { format: 'iife', entryFileNames: 'game.js', assetFileNames: '[name][extname]' } } },
  };
});
