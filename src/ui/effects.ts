/** Значки последствий у вариантов ответа. Смысл несёт подпись, цвет только помогает. */
import type { Effect } from '../sim/game';
import { FACTIONS, type FactionId } from '../sim/data';

const ART: Record<Effect['icon'], string> = {
  coin: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5v7M10 6H7a1.2 1.2 0 0 0 0 2h2a1.2 1.2 0 0 1 0 2H6"/>',
  flag: '<path d="M3.5 14V2.5h8.5l-2 3 2 3H3.5"/>',
  gear: '<circle cx="8" cy="8" r="2.2"/><circle cx="8" cy="8" r="4.6" stroke-dasharray="2.4 1.2" stroke-width="2.6"/>',
  gun: '<path d="M2 6h9v3H7l-1.5 4H3.5L4.5 9H2zM11 7.5h3.5"/>',
  skull: '<path d="M4 10.5a5 5 0 1 1 8 0v2.5H4zM6.5 13v-1.500M9.5 13v-1.5"/><circle cx="6" cy="7.5" r=".9"/><circle cx="10" cy="7.5" r=".9"/>',
  star: '<path d="M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.200L8 11.400l-3.7 2.1.8-4.200L2 6.400l4.2-.5z"/>',
};
/** Ряд значков под ответом. */
export const effectRow = (l?: Effect[]) => (!l?.length ? '' : `<span class="fx">${l.map((e) => `<span class="${e.good ? 'up' : 'down'}"${e.faction ? ` style="--f:${FACTIONS[e.faction as FactionId].color}"` : ''}><svg viewBox="0 0 16 16" aria-hidden="true">${ART[e.icon]}</svg>${e.text}</span>`).join('')}</span>`);
