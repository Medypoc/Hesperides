/** Стрелочные приборы: рисуются один раз, потом двигается только стрелка. */
const at = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(80 + Math.cos(a) * r).toFixed(1)} ${(80 + Math.sin(a) * r).toFixed(1)}`; };
export const SWEEP = 126;
/** Угол стрелки для доли шкалы от 0 до 1. */
export const angle = (k: number) => -SWEEP + Math.max(0, Math.min(1.04, k)) * SWEEP * 2;
const arc = (r: number, a: number, b: number) => `M${at(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(r, b)}`;

export interface Dial { id: string; label: string; marks: string[]; minor: number; warn?: [number, number]; body?: string; dark?: boolean }
export function dial(d: Dial): string {
  const n = d.marks.length - 1, ticks: string[] = [];
  for (let i = 0; i <= n * d.minor; i++) { const a = angle(i / (n * d.minor)), big = i % d.minor === 0; ticks.push(`<path d="M${at(63, a)}L${at(big ? 53 : 58, a)}" stroke-width="${big ? 2.6 : 1.3}"/>`); }
  const nums = d.marks.map((m, i) => { const [x, y] = at(43, angle(i / n)).split(' '); return `<text x="${x}" y="${Number(y) + 4.5}">${m}</text>`; }).join('');
  const screws = [45, 135, 225, 315].map((a) => { const [x, y] = at(72.5, a).split(' '); return `<circle cx="${x}" cy="${y}" r="2.7" fill="#6d5226"/><path d="M${Number(x) - 2} ${Number(y) - 1.2}l4 2.4" stroke="#2c2112" stroke-width="1"/>`; }).join('');
  return `<svg class="dial${d.dark ? ' night' : ''}" id="${d.id}" viewBox="0 0 160 160" role="img" aria-label="${d.label}"><circle cx="80" cy="80" r="79" fill="#241c12"/><circle cx="80" cy="80" r="77" fill="url(#brass)"/><circle cx="80" cy="80" r="68" fill="#1c1710"/>${screws}
    <circle class="plate" cx="80" cy="80" r="66"/><path class="stain" d="M30 104q12 28 42 38q-30-2-46-26z"/>${d.warn ? `<path d="${arc(60.5, angle(d.warn[0]), angle(d.warn[1]))}" fill="none" stroke="#a8392a" stroke-width="5"/>` : ''}<g class="ticks">${ticks.join('')}</g><g class="nums">${nums}</g>${d.body ?? ''}
    <g class="needle" id="${d.id}N"><path d="M80 24l3.4 60h-6.8z"/><path d="M77.4 84h5.2l1.6 15h-8.4z"/></g><circle cx="80" cy="80" r="6.5" fill="url(#brass)" stroke="#2c2112"/><path d="M27 62A56 56 0 0 1 96 26A62 62 0 0 0 27 62z" fill="#fff" opacity=".13"/></svg>`;
}
export const DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3c27a"/><stop offset=".35" stop-color="#a87c38"/><stop offset=".6" stop-color="#7a5626"/><stop offset="1" stop-color="#c29a52"/></linearGradient></svg>';
