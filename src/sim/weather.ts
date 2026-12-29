/** Погода и свет: дождь размывает грязь, туман прячет, в темноте решают фары. */
import type { Game } from './game';
import { CFG } from './data';
import { clamp } from './math';
import { lamps } from './state';

export type Sky = 'clear' | 'rain' | 'fog';
export const SKY_NAME: Record<Sky, string> = { clear: 'ясно', rain: 'дождь', fog: 'туман' };

export class Weather {
  /** Сила дождя и тумана от 0 до 1, wet отстаёт: земля сохнет не сразу. */ rain = 0; fog = 0; wet = 0; /** Тик последнего выстрела игрока. */ shot = -1e9;
  constructor(private g: Game) { this.settle(); }
  /** Сразу приводит небо и землю к текущей погоде. */
  settle() { const s = this.g.state; this.rain = +(s.sky === 'rain'); this.fog = +(s.sky === 'fog'); this.wet = Math.max(this.rain, this.wet * 0.3); this.g.terrain.damp = this.wet; }
  get dark() { return this.g.isNight(); }
  /** Горят ли фары прямо сейчас. */
  get lit() { return this.dark && this.g.state.lights && lamps(this.g.player.state); }
  /** Насколько далеко видно: 1 в ясный день. */
  get view() { return 1 - 0.74 * this.fog - 0.28 * this.rain; }
  /** С какого расстояния вас замечают. */
  get reach() {
    const S = CFG.sight, seen = (this.dark ? (this.lit ? S.lit : S.dark) : S.day) * (1 - S.fog * this.fog) * (1 - S.rain * this.rain);
    return this.g.tick - this.shot < 240 ? Math.max(seen, S.shot) : seen;
  }
  /** Во сколько раз чаще на вас выезжают: ночью всё зависит от фар. */
  get lure() { return (this.dark ? (this.lit ? 1.45 : 0.55) : 1) * (1 - 0.35 * this.fog); }
  set(k: Sky) { const s = this.g.state, [a, b] = CFG.weather[k] as [number, number]; s.sky = k; s.skyLeft = this.g.rng.range(a, b); }
  step(dt: number) {
    const g = this.g, s = g.state, to = (v: number, on: boolean, up: number, down: number) => clamp(v + dt * (on ? up : -down), 0, 1);
    if ((s.skyLeft -= dt) <= 0) {
      const was = s.sky, early = s.time > 0.18 && s.time < 0.4; this.set(was !== 'clear' ? 'clear' : g.rng.chance(early ? 0.6 : 0.35) ? 'fog' : 'rain');
      if (s.sky !== was) g.note(s.sky === 'rain' ? 'Пошёл дождь. Грязь и трава станут скользкими' : s.sky === 'fog' ? 'Ложится туман. Вас труднее заметить, но и вы видите меньше' : was === 'rain' ? 'Дождь кончился, земля ещё мокрая' : 'Туман рассеялся');
    }
    this.rain = to(this.rain, s.sky === 'rain', 0.12, 0.1); this.fog = to(this.fog, s.sky === 'fog', 0.07, 0.07); this.wet = to(this.wet, this.rain > 0.3, 0.05, 0.012); g.terrain.damp = this.wet;
  }
  toggle() { const s = this.g.state; if (!lamps(this.g.player.state)) { this.g.note('У этой кабины нет фар. Они есть у других кабин, их ставят в гараже'); return; } s.lights = !s.lights; this.g.note(s.lights ? (this.dark ? 'Фары горят. Дорогу видно, но и вас тоже' : 'Фары зажгутся с темнотой') : this.dark ? 'Фары погашены. Темно, зато вас почти не видно' : 'Ночью фары останутся погашенными'); this.g.emit({ type: 'sound', name: 'switch' }); }
}
