/** Качество картинки: ступени, проверка видеокарты и подстройка под скорость компьютера. */
import { SWITCH } from '../platform/switch';

export interface Level {
  /** Доля от пикселей экрана по стороне. Больше единицы только на экранах с плотной сеткой. */ ratio: number;
  /** Как далеко видно, в метрах. */ sight: number;
  /** Сторона карты теней, 0 без теней. */ shadow: number;
  /** Тени обновляются раз в столько кадров. */ every: number;
  /** Дальность травы и доля кустиков от полного числа. */ grass: number; thin: number;
}
export const LEVELS: Level[] = [
  { ratio: 1.5, sight: 780, shadow: 2048, every: 1, grass: 120, thin: 1 },
  { ratio: 1, sight: 700, shadow: 2048, every: 1, grass: 110, thin: 1 },
  { ratio: 0.85, sight: 560, shadow: 1024, every: 2, grass: 85, thin: 0.7 },
  { ratio: 0.8, sight: 440, shadow: 0, every: 1, grass: 70, thin: 0.5 },
  { ratio: 0.6, sight: 360, shadow: 0, every: 1, grass: 55, thin: 0.35 },
  { ratio: 0.45, sight: 300, shadow: 0, every: 1, grass: 0, thin: 0 },
];
/** Ступени Switch: холст там всегда 1280 × 720, узкое место процессор, поэтому первой убывает дальность. */
const NX: Level[] = [
  { ratio: 1, sight: 560, shadow: 1024, every: 2, grass: 85, thin: 0.7 },
  { ratio: 1, sight: 460, shadow: 0, every: 1, grass: 65, thin: 0.45 },
  { ratio: 0.8, sight: 380, shadow: 0, every: 1, grass: 45, thin: 0.3 },
  { ratio: 0.65, sight: 310, shadow: 0, every: 1, grass: 0, thin: 0 },
];
if (SWITCH) LEVELS.splice(0, LEVELS.length, ...NX);
export const MODES = { auto: 'Авто', high: 'Красиво', mid: 'Средне', low: 'Быстро' } as const;
export type Mode = keyof typeof MODES;
const FIXED: Record<Mode, number> = { auto: 0, high: 0, mid: 2, low: 4 };
if (SWITCH) Object.assign(FIXED, { high: 0, mid: 1, low: 3 });

/** Имя того, кто на самом деле рисует, и признак, что это процессор, а не видеокарта. */
export function probe(): { name: string; soft: boolean } {
  const make = (strict: boolean) => document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: strict }) as WebGL2RenderingContext | null;
  const strict = make(true), gl = strict ?? make(false); if (!gl) return { name: '', soft: false };
  const e = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return { name, soft: !strict || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name) };
}

/** Следит за частотой кадров и в режиме «Авто» сама ищет ступень, на которой игра идёт плавно. */
export class Quality {
  index: number; fps = 0; onChange = () => {}; private times: number[] = []; private skip = 1.5; private slow = 0; private calm = 0; private floor = 0; private before = 0; private vain = 0; private locked = false;
  constructor(public mode: Mode, readonly soft: boolean, saved: number | null, private keep: (i: number) => void) { this.index = this.start(saved); }
  private start(saved: number | null) { return this.mode !== 'auto' ? FIXED[this.mode] : Math.min(LEVELS.length - 1, Math.max(0, saved ?? (this.soft ? 4 : SWITCH ? 1 : 0))); }
  get level(): Level { return LEVELS[this.index]!; }
  set(mode: Mode) { this.mode = mode; this.index = this.start(null); this.floor = this.vain = 0; this.locked = false; this.rest(); this.onChange(); }
  /** После паузы, загрузки или смены ступени первые кадры не показательны. */
  rest() { this.skip = 1.5; this.times = []; this.slow = 0; this.calm = 0; }
  private go(i: number) { this.index = i; this.keep(i); this.rest(); this.onChange(); }
  frame(dt: number) {
    if (this.skip > 0) { this.skip -= dt; return; }
    this.times.push(dt); let sum = 0; for (const t of this.times) sum += t; if (sum < 1) return;
    const mid = [...this.times].sort((a, b) => a - b)[this.times.length >> 1]!; this.times = []; this.fps = Math.round(1 / mid);
    if (this.mode !== 'auto' || this.locked) return;
    if (mid > (SWITCH ? 1 / 27 : 1 / 45)) {
      this.calm = 0; if (++this.slow < 2) return;
      // Если две ступени вниз ничего не дали, дело не в картинке: возвращаем качество и больше не трогаем.
      if (this.before && mid > this.before * 0.93) { if (++this.vain >= 2 && !this.soft) { this.locked = true; return this.go(Math.max(0, this.index - 2)); } } else this.vain = 0;
      if (this.index < LEVELS.length - 1) { this.before = mid; this.floor = this.index + 1; this.go(this.index + 1); }
    } else {
      this.slow = 0; this.before = 0; this.vain = 0;
      // Вверх поднимаемся осторожно и не возвращаемся туда, где уже тормозило.
      if (mid < 1 / 57 && ++this.calm > 10 && this.index > this.floor && !(SWITCH && this.index <= 1)) this.go(this.index - 1);
    }
  }
}
