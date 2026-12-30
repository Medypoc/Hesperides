/** Настройки сложности: пресет или свои ползунки. 100 % это баланс игры, числа пресетов в `rules.json`. */
import raw from '../data/rules.json';

export type RuleId = keyof typeof raw.sliders;
export type PresetId = keyof typeof raw.presets;
export interface Rules { preset: PresetId | 'own'; /** Свои значения ползунков, живут и пока выбран готовый пресет. */ own: Record<RuleId, number> | null; /** Враги растут вместе с игроком. */ auto: boolean }
export const RULES = raw as unknown as { sliders: Record<RuleId, { name: string; hint: string; min: number; max: number }>; step: number; presets: Record<PresetId, { name: string; fx: Record<RuleId, number> }>; own: string; /** Уровни врагов без автолевелинга, от и до. */ fixed: Record<'home' | 'high', [number, number]> };
const IDS = Object.keys(RULES.sliders) as RuleId[];
type Has = { rules: Rules };

export const newRules = (): Rules => ({ preset: 'normal', own: null, auto: true });
/** Значения всех ползунков в процентах. */
export const settings = ({ rules: r }: Has): Record<RuleId, number> => (r.preset === 'own' ? r.own! : RULES.presets[r.preset].fx);
/** Во сколько раз настройка меняет число. */
export const rule = (s: Has, id: RuleId) => settings(s)[id] / 100;
const fit = (id: RuleId, v: number) => { const S = RULES.sliders[id]; return Math.min(S.max, Math.max(S.min, Math.round(v / RULES.step) * RULES.step)); };
/** Ползунок сдвинули: дальше это особый набор, остальные значения остаются как были. */
export function tuneRule(s: Has, id: RuleId, v: number): number { const own = { ...settings(s), [id]: fit(id, v) }; s.rules = { ...s.rules, preset: 'own', own }; return own[id]; }
/** Готовый набор. «Особый» возвращает прежние свои значения, а если их не было, начинает с нынешних. */
export function pickPreset(s: Has, preset: Rules['preset']) { s.rules = { ...s.rules, preset, own: s.rules.own ?? (preset === 'own' ? { ...settings(s) } : null) }; }
/** Настройки из сохранения: чего нет или что испорчено, берётся по умолчанию. */
export function readRules(raw: unknown): Rules {
  const d = newRules(), r = raw as Partial<Rules> | null | undefined; if (!r || typeof r !== 'object') return d;
  const o = r.own && typeof r.own === 'object' ? r.own : null, own = o ? (Object.fromEntries(IDS.map((k) => [k, Number.isFinite(o[k]) ? fit(k, o[k]) : 100])) as Record<RuleId, number>) : null;
  const preset = r.preset === 'own' ? (own ? 'own' : d.preset) : r.preset && r.preset in RULES.presets ? r.preset : d.preset; return { preset, own, auto: r.auto !== false };
}
