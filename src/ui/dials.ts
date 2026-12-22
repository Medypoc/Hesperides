/** Стрелочные приборы: рисуются один раз, потом двигается только стрелка. */
const at = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return `${(80 + Math.cos(a) * r).toFixed(1)} ${(80 + Math.sin(a) * r).toFixed(1)}`; };
export const SWEEP = 126;
/** Угол стрелки для доли шкалы от 0 до 1. */
export const angle = (k: number) => -SWEEP + Math.max(0, Math.min(1.04, k)) * SWEEP * 2;
const arc = (r: number, a: number, b: number) => `M${at(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${at(r, b)}`;

/** Спидометр кольцом вокруг карты: шкала по ободу, стрелка бежит снаружи, число внизу. vmax отмечает, где машина уже не разгонится сама. */
export function gauge(top: number, vmax: number): string {
  const n = top / 20, ticks: string[] = []; for (let i = 0; i <= n * 4; i++) { const a = angle(i / (n * 4)), big = i % 4 === 0; ticks.push(`<path d="M${at(73, a)}L${at(big ? 66 : 69.5, a)}" stroke-width="${big ? 2.4 : 1.1}"/>`); }
  return `<svg class="dial" viewBox="0 0 160 160" role="img" aria-label="Скорость"><circle cx="80" cy="80" r="79.5" fill="#241c12"/><circle cx="80" cy="80" r="78" fill="url(#brass)"/><circle cx="80" cy="80" r="75" fill="#1c1710"/><circle class="plate" cx="80" cy="80" r="74"/><path d="${arc(72.2, angle(vmax / top), angle(1))}" fill="none" stroke="#a8392a" stroke-width="3"/><g class="ticks">${ticks.join('')}</g><circle cx="80" cy="80" r="64.5" fill="#1c1710"/>
    <path class="needle" id="spdN" d="M80 17l3.8-11q-3.8-2.4-7.6 0z"/><path d="M52 139h56l-4 21q-24 5-48 0z" fill="#241c12" stroke="url(#brass)" stroke-width="2"/><text class="read" id="spd" x="80" y="157.5"></text></svg>`;
}
export const DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3c27a"/><stop offset=".35" stop-color="#a87c38"/><stop offset=".6" stop-color="#7a5626"/><stop offset="1" stop-color="#c29a52"/></linearGradient></svg>';
