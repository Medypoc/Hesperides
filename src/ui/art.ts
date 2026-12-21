/** Портреты и панорамы складываются из треугольных граней, как и сам мир игры. */
import { face, hex, lit, mesher, random, type P } from './face';

export type Face = 'clerkPort' | 'clerkWells' | 'smith' | 'trader' | 'traveler' | 'guard' | 'bandit' | 'none';
/** Безымянные лица: [фон, кожа, тень, одежда, волосы, приметы]. */
const F: Record<Exclude<Face, 'none'>, string[]> = {
  clerkPort: ['#24505a', '#d3a07c', '#8b4a3a', '#e6dfcc', '#1c2422', 'mustache tie glasses'], clerkWells: ['#8a6a2c', '#c98f6a', '#6e2f28', '#2f7391', '#7a3322', 'bun soft lips glasses'],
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
/** look приходит из данных персонажа, f выбирает безымянное лицо. */
export const portrait = (f: Face, look?: string[]): string => (look ? face(look) : f === 'none' ? road() : face(F[f]));
const scenes = new Map<string, string>();
export function panorama(t: 'port' | 'wells' | 'title'): string {
  const old = scenes.get(t); if (old) return old;
  const p = facets(t);
  const sky = t === 'wells' ? ['#d9a45f', '#e8c88a', '#b5713f'] : t === 'port' ? ['#7fa3a0', '#b9cbbf', '#4c7475'] : ['#c98a52', '#eac98a', '#8b4f3c'];
  const house = (x: number, y: number, w: number, h: number, a: string, b: string) => p(a, `${x},${y} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}`) + p(b, `${x - 6},${y + 3} ${x + w * 0.4},${y - h * 0.42} ${x + w + 7},${y + 2}`) + p('#e9c46a', `${x + w * 0.2},${y + h * 0.3} ${x + w * 0.36},${y + h * 0.3} ${x + w * 0.36},${y + h * 0.55} ${x + w * 0.2},${y + h * 0.55}`);
  const der = (x: number, y: number, h: number) => `<path d="M${x},${y} L${x + h * 0.15},${y - h} L${x + h * 0.3},${y} M${x + h * 0.04},${y - h * 0.3} L${x + h * 0.26},${y - h * 0.3} L${x + h * 0.08},${y - h * 0.6} L${x + h * 0.21},${y - h * 0.6}" stroke="#3a2a22" stroke-width="5" fill="none"/>`;
  let s = p(sky[0]!, '0,0 1200,0 1200,600 0,600') + p(sky[1]!, '0,150 400,60 900,120 1200,40 1200,330 0,340', 0.8) + p(sky[2]!, '0,40 260,10 520,60 200,90', 0.5) + p('#fff', '640,90 900,70 1120,110 820,126', 0.16);
  if (t === 'title') {
    s += p('#f3cf4a', '838,120 880,104 920,122 930,164 902,196 858,194 830,164') + p('#5e6f78', '0,330 180,210 300,280 470,170 640,300 800,230 960,320 1200,240 1200,460 0,460') + p('#cfd6d2', '470,170 510,206 474,214 446,196') + p('#c3a050', '0,380 340,330 760,370 1200,340 1200,600 0,600') + p('#9b7d3c', '0,470 420,410 800,470 1200,430 1200,600 0,600') + p('#6d563f', '470,600 610,392 640,392 800,600') + p('#8a7050', '540,600 620,396 632,396 700,600')
      + p('#2a302f', '560,470 700,470 706,520 552,520') + p('#d8a02c', '574,440 684,440 700,486 560,486') + p('#a9741f', '590,396 668,396 678,444 580,444') + p('#9fc3c2', '600,406 658,406 664,434 594,434') + p('#b0603c', '604,462 654,462 654,498 604,498') + p('#23282a', '548,492 582,492 582,544 548,544') + p('#23282a', '680,492 714,492 714,544 680,544') + p('#ffe9a8', '572,470 592,470 592,484 572,484') + p('#ffe9a8', '666,470 686,470 686,484 666,484') + p('#33302e', '690,380 700,300 740,240 800,200 770,260 720,320 706,392', 0.75) + p('#4b5452', '688,372 702,372 702,446 688,446');
  } else if (t === 'port') {
    s += p('#3f7f86', '0,340 1200,320 1200,470 0,480') + p('#d5eceb', '60,372 320,364 300,372 90,380', 0.6) + p('#2b3436', '90,330 520,322 480,392 140,396') + p('#9c3f30', '130,378 490,374 480,394 142,398') + p('#e6dfcc', '200,270 380,266 380,324 200,330') + p('#a84433', '240,190 276,190 280,268 238,270') + p('#a84433', '306,190 342,190 346,266 304,268') + p('#33302e', '250,190 200,120 90,80 30,110 160,130 230,190', 0.6) + p('#a08c6b', '0,470 1200,440 1200,600 0,600') + house(700, 330, 150, 130, '#bdb39c', '#5c4a48') + house(880, 350, 120, 110, '#8b4a3a', '#4d4a48') + house(1030, 320, 170, 140, '#a89d86', '#67524e') + `<path d="M600,460 V210 M480,220 H680 M500,220 V300" stroke="#9c6b2e" stroke-width="12" fill="none"/>`;
  } else {
    s += p('#8d7a4c', '0,360 300,320 700,350 1200,310 1200,600 0,600') + der(120, 420, 250) + der(330, 400, 190) + der(980, 410, 270) + der(840, 390, 170) + p('#33302e', '1010,150 980,90 1060,30 1180,20 1120,80 1040,150', 0.6) + p('#6a5238', '0,440 1200,410 1200,600 0,600') + house(480, 340, 140, 120, '#bdb39c', '#5c4a48') + house(650, 356, 110, 100, '#97493a', '#4d4843') + p('#9aa39f', '780,350 860,350 860,440 780,440') + p('#b0603c', '780,380 860,380 860,392 780,392');
  }
  const svg = `<svg class="pano" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`; scenes.set(t, svg); return svg;
}
