/** Значки клавиш и кнопок геймпада. Тексты пишут клавишу как <kbd>E</kbd> или [E], а здесь она превращается в кнопку того, чем игрок сейчас управляет. */
export const device = { /** Игрок держит геймпад. */ pad: false };
export type PadKey = 'A' | 'B' | 'X' | 'Y' | 'LB' | 'RB' | 'LT' | 'RT' | 'LS' | 'RS' | 'L3' | 'R3' | 'View' | 'Menu' | 'Up' | 'Down' | 'Left' | 'Right' | 'Dpad';
/** Какая кнопка геймпада делает то же, что клавиша. */
const SAME: Record<string, PadKey> = { E: 'X', Q: 'Y', R: 'X', Shift: 'B', Пробел: 'A', ЛКМ: 'RB', ПКМ: 'LB', W: 'RT', S: 'LT', M: 'View', Esc: 'Menu', V: 'R3', L: 'Up', I: 'Right', K: 'Down', J: 'Left', Tab: 'L3' };
const NAMES: Partial<Record<PadKey, string>> = { LS: 'левый стик', RS: 'правый стик', L3: 'нажать левый стик', R3: 'нажать правый стик', View: 'кнопка View', Menu: 'кнопка Menu', Up: 'крестовина вверх', Down: 'крестовина вниз', Left: 'крестовина влево', Right: 'крестовина вправо', Dpad: 'крестовина' };
const svg = (x: string) => `<svg viewBox="0 0 20 20" aria-hidden="true">${x}</svg>`;
const ARM: Partial<Record<PadKey, string>> = { Up: 'M7 1h6v6H7z', Down: 'M7 13h6v6H7z', Left: 'M1 7h6v6H1z', Right: 'M13 7h6v6h-6z', Dpad: '' };
function face(k: PadKey): string {
  if (k in ARM) return svg(`<path d="M7 1h6v6h6v6h-6v6H7v-6H1V7h6z" fill="#77796f"/><path d="${ARM[k]}" fill="#fff"/>`);
  if (k === 'View') return svg('<path d="M3 4h9v7H3zM8 9h9v7H8z" fill="#1c1d18" stroke="#fff" stroke-width="1.8"/>');
  if (k === 'Menu') return svg('<path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="#fff" stroke-width="2.2"/>');
  return k === 'LS' || k === 'L3' ? 'L' : k === 'RS' || k === 'R3' ? 'R' : k;
}
export const pad = (k: PadKey) => `<kbd class="pb p${k}" role="img" aria-label="${NAMES[k] ?? k}">${face(k)}</kbd>`;
/** Подставляет в готовую разметку значки нужного устройства. */
export function caps(html: string): string {
  if (html.includes('[')) html = html.replace(/\[(E|Q|R|B|K|Shift)\]/g, '<kbd>$1</kbd>');
  if (!device.pad || !html.includes('<kbd>')) return html;
  // Подкуп на геймпаде требует удержания, а номера ответов не нужны: ответ выбирают стиком.
  return html.replace(/<kbd>([^<]*)<\/kbd>/g, (m, k: string) => (k === 'B' ? `${pad('X')} (удерживать)` : /^\d$/.test(k) ? '' : SAME[k] ? pad(SAME[k]!) : m));
}
