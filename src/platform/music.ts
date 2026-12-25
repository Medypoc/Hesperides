/** Музыка: темы езды и боя у каждой локации, тема города, плавные переходы между ними и повтор без паузы. */
import data from '../data/music.json';
import type { Game } from '../sim/game';
import type { LandId } from '../sim/lands';
import { dist2 } from '../sim/math';

export type Theme = 'drive' | 'fight';
/** Что играть сейчас: в городе своя тема, она одна на все города. */
export type Scene = Theme | 'town';
/** Ползунки громкости: вся игра, музыка, эффекты. Значения от 0 до 100. */
export type Dial = keyof typeof data.volume;
type Track = { loop: number[]; gain: number };
export const MUSIC = data as Omit<typeof data, 'tracks' | 'lands'> & { tracks: Record<string, Track>; lands: Partial<Record<LandId, Record<Theme, string[]>>> };
export const DIALS: Record<Dial, string> = { all: 'Общая', music: 'Музыка', fx: 'Эффекты' };
/** Ухо слышит громкость не линейно: с квадратом середина ползунка и звучит как середина. */
export const gainOf = (v: number) => (Math.max(0, Math.min(100, v)) / 100) ** 2;

/** Решает, какая тема звучит. Бой начинается почти сразу, а заканчивается, когда врагов рядом нет уже несколько секунд. */
export class Mood {
  theme: Theme = 'drive'; /** Сколько боёв уже началось: по этому счёту чередуются боевые темы. */ fights = 0; private t = 0;
  step(dt: number, foes: boolean) {
    const F = MUSIC.foes; if (foes === (this.theme === 'fight')) this.t = 0; else if ((this.t += dt) >= (foes ? F.wait : F.calm)) { this.theme = foes ? 'fight' : 'drive'; this.t = 0; if (foes) this.fights++; }
    return this.theme;
  }
  rest() { this.theme = 'drive'; this.t = 0; }
}
/** Враг дерётся рядом. Бой уже идёт, тогда считается и тот, кто отъехал дальше. */
export const foesNear = (g: Game, theme: Theme) => { const l = g.hostiles(); return theme === 'fight' ? l.length > 0 : l.some((n) => dist2(n.v.pos, g.player.pos) < MUSIC.foes.near); };
/** Игрок в городе или на посту. Разговор в баре тоже идёт в городе. */
export const inTown = (g: Pick<Game, 'mode' | 'back'>) => g.mode === 'town' || (g.mode === 'dialog' && g.back === 'town');
/** Трек для сцены. Боевые темы идут по очереди, каждый бой берёт следующую. */
export const songFor = (scene: Scene, land: LandId, fights: number): string | null => {
  const list = scene === 'town' ? MUSIC.town : MUSIC.lands[land]?.[scene]; return list?.[scene === 'fight' ? Math.max(0, fights - 1) % list.length : 0] ?? null;
};
/** Место в треке через `sec` секунд после `from`, с учётом повтора. */
export const placeIn = (from: number, sec: number, [a, b]: number[]) => { const p = from + sec; return p < b! ? p : a! + ((p - a!) % (b! - a!)); };

type Voice = { src: AudioBufferSourceNode; gain: GainNode; began: number; from: number; stops: number };
export class Music {
  readonly mood = new Mood(); private vol: number = MUSIC.volume.music; /** До этого времени музыка звучит в полную силу и в меню: игрок крутит её ползунок. */ private demo = 0; private bus: GainNode; private level = -1; private bank = new Map<string, AudioBuffer | null>(); private voices = new Map<string, Voice>(); private spot = new Map<string, number>(); private now: string | null = null; private scene: Scene = 'drive';
  constructor(private ctx: AudioContext, out: AudioNode) { this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(out); }

  tune(v: number, show: boolean) { this.vol = v; if (show) this.demo = this.ctx.currentTime + 3; }
  /** `aside`: открыт экран, музыка отходит на второй план. В городе она и так тише дорожной, это число `gain` у трека. */
  step(dt: number, g: Game, aside: boolean) {
    const town = inTown(g); if (town) this.mood.rest(); else if (!aside) this.mood.step(dt, foesNear(g, this.mood.theme));
    const level = gainOf(this.vol) * (aside && !town && this.ctx.currentTime > this.demo ? MUSIC.aside : 1); if (level !== this.level) { this.level = level; this.bus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.12); }
    const set = MUSIC.lands[g.terrain.land]; this.keep([...MUSIC.town, ...Object.values(set ?? {}).flat()]);
    const scene = town ? 'town' : this.mood.theme; this.turn(scene, this.vol > 0 ? songFor(scene, g.terrain.land, this.mood.fights) : null);
  }
  /** Держим в памяти только треки этой локации: несжатая минута занимает около 23 МБ. */
  private keep(names: string[]) {
    for (const n of this.bank.keys()) if (!names.includes(n) && !this.voices.has(n)) { this.bank.delete(n); this.spot.delete(n); }
    if (this.vol > 0) for (const n of names) if (!this.bank.has(n)) { this.bank.set(n, null); void fetchTrack(this.ctx, n).then((b) => { if (this.bank.has(n)) this.bank.set(n, b); }).catch((e) => console.warn(`Музыка не загрузилась: ${n}`, e)); }
  }
  private turn(scene: Scene, name: string | null) {
    const t = this.ctx.currentTime; for (const [n, v] of this.voices) if (v.stops <= t) this.voices.delete(n);
    if (name === this.now && (!name || this.voices.has(name))) return; if (name && !this.bank.get(name)) return; // Трек ещё грузится: доигрывает прежний.
    const F = MUSIC.fade, was = this.scene, first = !this.now, war = scene === 'fight', move = war ? F.out : scene === 'town' || was === 'town' ? F.town : F.after; this.scene = scene;
    if (this.now && this.now !== name) this.drop(this.now, move); this.now = name; if (name) this.raise(name, war ? F.fight : first ? F.in : move, scene !== 'drive');
  }
  /** Тема езды продолжается с того места, где её прервал бой, а темы боя и города каждый раз начинаются сначала. */
  private raise(name: string, sec: number, anew: boolean) {
    const c = this.ctx, t = c.currentTime, T = MUSIC.tracks[name]!, old = this.voices.get(name); if (old) { ramp(old.gain.gain, T.gain, t, sec); old.src.stop(t + 1e6); old.stops = Infinity; return; }
    const src = c.createBufferSource(), gain = c.createGain(), from = anew ? 0 : this.spot.get(name) ?? 0; src.buffer = this.bank.get(name)!; src.loop = true; src.loopStart = T.loop[0]!; src.loopEnd = T.loop[1]!; src.connect(gain).connect(this.bus);
    gain.gain.value = 0; ramp(gain.gain, T.gain, t, sec); src.start(t, from); this.voices.set(name, { src, gain, began: t, from, stops: Infinity });
  }
  private drop(name: string, sec: number) {
    const v = this.voices.get(name); if (!v) return; const t = this.ctx.currentTime; ramp(v.gain.gain, 0, t, sec); v.src.stop(t + sec + 0.05); v.stops = t + sec + 0.05; this.spot.set(name, placeIn(v.from, t - v.began, MUSIC.tracks[name]!.loop));
  }
}
const ramp = (p: AudioParam, to: number, t: number, sec: number) => { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); p.linearRampToValueAtTime(to, t + sec); };

/** Трек лежит в скрипте `music/имя.js`: страница, открытая с диска двойным щелчком, может подключить скрипт, но не прочитать звуковой файл. */
export async function fetchTrack(ctx: AudioContext, name: string): Promise<AudioBuffer> {
  const box = window as unknown as { hesperidaMusic?: Record<string, string> };
  await new Promise<void>((ok, no) => { const s = document.createElement('script'); s.src = `./music/${name}.js`; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error(s.src)); }; document.head.append(s); });
  const text = atob(box.hesperidaMusic![name]!), raw = new Uint8Array(text.length); delete box.hesperidaMusic![name]; for (let i = 0; i < raw.length; i++) raw[i] = text.charCodeAt(i);
  return ctx.decodeAudioData(raw.buffer);
}
