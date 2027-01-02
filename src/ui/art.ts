/** Лица без живописного портрета складываются из треугольных граней. */
import { face, hex, lit, mesher, random, type P } from './face';
import { SCENE, painting } from './paint';
import type { Feel, TownId } from '../sim/data';

export type Face = 'smith' | 'trader' | 'traveler' | 'guard' | 'bandit' | 'none';
/** Безымянные лица: [фон, кожа, тень, одежда, волосы, приметы]. */
const F: Record<Exclude<Face, 'none'>, string[]> = {
  smith: ['#4a3a30', '#b8754f', '#5b2b22', '#4b5452', '#22201f', 'goggles stubble wide bald'], trader: ['#3e5a4c', '#c99b72', '#7a4030', '#a33f2e', '#e0d6bd', 'fedora mustache old scarf'],
  traveler: ['#4c6a69', '#bd8a68', '#59382f', '#6a5238', '#3b3a36', 'fedora sad stubble'], guard: ['#1f4f66', '#cf9872', '#70392e', '#2f7391', '#16323f', 'cap uniform mustache mean'], bandit: ['#6b2a20', '#b27a58', '#4a211c', '#2a302f', '#3a2a22', 'bandana goggles mean scar'],
};
/** Кладёт многоугольник гранями: чем он больше, тем крупнее грань. Свет падает слева сверху. */
function facets(seed: string) {
  const rnd = random(seed);
  return (c: string, pts: string, o = 1) => {
    const poly = pts.trim().split(/\s+/).map((q) => q.split(',').map(Number) as P), xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, out: string[] = [], base = hex(c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c);
    mesher(out, rnd).mesh(poly, Math.max(16, Math.min(78, Math.sqrt(w * h) / 5)), (x, y) => lit(base, 0.12 - ((x - x0) / (w || 1)) * 0.14 - ((y - y0) / (h || 1)) * 0.12), [], 0.09);
    return o < 1 ? `<g opacity="${o}">${out.join('')}</g>` : out.join('');
  };
}
let view = '';
/** Пустая дорога вместо лица: находки, поломки, письма. */
function road(): string {
  if (view) return view; const p = facets('road');
  const s = p('#c98a52', '0,0 160,0 160,120 0,120') + p('#f0c878', '92,26 108,20 122,30 124,46 112,58 96,56 86,42') + p('#5e6f78', '0,104 34,62 58,82 92,50 130,86 160,70 160,130 0,130') + p('#a88a4a', '0,112 60,100 160,114 160,200 0,200') + p('#6d563f', '48,200 78,108 86,108 126,200') + p('#3a2a22', '20,150 23,72 27,72 30,150') + p('#8b7355', '8,82 44,78 45,86 8,90') + p('#6a4a30', '12,98 40,96 40,103 12,105');
  view = `<svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`; return view;
}
/** Живописный портрет, если он нарисован. Иначе лицо из граней: look приходит из данных персонажа, f выбирает безымянное лицо. */
export const portrait = (f: Face, look?: string[], who?: string, feel?: Feel): string => painting(who, feel) ?? (look ? face(look) : f === 'none' ? road() : face(F[f]));
/** Задник города или поста: картина во весь экран, public/scenes/имя.webp. Середину закрывает окно, видны края. */
export const backdrop = (id: TownId | 'post'): string => `<img class="pano" src="${SCENE(id === 'dora' ? 'copper' : id)}" alt="" decoding="sync" draggable="false">`;
