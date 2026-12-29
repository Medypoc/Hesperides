/** Навыки на чертеже машины: каждая ветка отходит от своей части, а словами описан только выбранный навык. Решение по отзыву. */
import { PERKS, SKILLS, keys, type SkillId } from '../sim/data';
import { has, type GameState } from '../sim/state';
import { glyph, type Glyph } from './glyphs';
import { btn, pips } from './bay';

const W = 1000, H = 560, STEP = 72;
/** Куда уходит ветка: первый навык стоит у машины, следующие дальше от неё. `at` это часть машины, к которой ведёт линия. */
const ARM: Record<SkillId, { x: number; y: number; d: 1 | -1; at: [number, number]; part: string; color: string }> = {
  shoot: { x: 425, y: 122, d: -1, at: [470, 193], part: 'Орудие', color: '#e08a4a' }, mech: { x: 575, y: 122, d: 1, at: [612, 265], part: 'Двигатель', color: '#d9b45a' },
  trade: { x: 425, y: 438, d: -1, at: [441, 322], part: 'Кузов', color: '#9cc06a' }, drive: { x: 575, y: 438, d: 1, at: [618, 346], part: 'Колёса', color: '#7fbcd2' },
};
const ICON: Record<string, Glyph> = {
  roads: 'speed', drift: 'wheels', ramming: 'ram', nimble: 'drive', mudder: 'mud', asphalt: 'road', feel: 'mine', wind: 'gadget', ghost: 'ghost',
  turret: 'turret', parts: 'shoot', heavy: 'rocket', cool: 'mag', far: 'eye', close: 'near', frugal: 'swap', volley: 'volley', pyro: 'fire',
  field: 'tools', strip: 'part', stocky: 'kit', boiler: 'engine', tuner: 'tunes', tough: 'wheels', nurse: 'hp', plated: 'armor', last: 'rivet',
  haggle: 'trade', contracts: 'journal', miner: 'pick', orders: 'goods', rare: 'rare', bulk: 'stash', bribe: 'coin', tongue: 'talk', bigman: 'hat',
};
const spot = (id: SkillId, step: number, i: number, n: number): [number, number] => { const A = ARM[id]; return [A.x + A.d * STEP * step, A.y + (n > 1 ? (i ? 35 : -35) : 0)]; };
type Mark = 'got' | 'next' | 'lost' | 'far';
const state = (s: GameState, id: string): Mark => { const p = PERKS[id]!, n = s.skills[p.skill]; return has(s, id) ? 'got' : p.step < n ? 'lost' : p.step === n ? 'next' : 'far'; };
/** Что показать, когда экран открыт в первый раз: ближайший навык, который можно взять. */
export const first = (s: GameState): string => { const k = [...keys(SKILLS)].sort((a, b) => s.skills[b] - s.skills[a]).find((q) => SKILLS[q].steps[s.skills[q]]) ?? 'drive'; return (SKILLS[k].steps[s.skills[k]] ?? SKILLS[k].steps[0]!)[0]!.id; };

/** Машина сбоку, простыми линиями: чертёж, а не картинка. Часть выбранной ветки закрашена. */
function car(on: SkillId): string {
  const f = (id: SkillId) => `class="bit${id === on ? ' on' : ''}" style="--f:${ARM[id].color}"`, wheel = (x: number) => `<circle cx="${x}" cy="316" r="36"/><circle cx="${x}" cy="316" r="13"/>${[0, 45, 90, 135].map((a) => `<path d="M${x - 36} 316h72" transform="rotate(${a} ${x} 316)"/>`).join('')}`;
  return `<path class="hull" d="M338 296h322v12H338z"/><g ${f('trade')}><path d="M338 228h108v68H338zM338 250h108M338 273h108M365 228v68M392 228v68M419 228v68"/></g>
    <path class="hull" d="M450 296v-70l14-44h78l14 44v70z"/><path class="hull" d="M462 224l10-32h30v32zM510 224v-32h26l9 32z"/>
    <g ${f('mech')}><path d="M556 226h92l12 14v56H556zM576 242v40M592 242v40M608 242v40M624 242v40M660 250h9v36h-9"/></g>
    <g ${f('shoot')}><path d="M484 182v-10h34v10M490 172v-16h26v16M516 160h64v7h-64M580 158h8v11h-8M490 160h-16v8h16"/></g><g ${f('drive')}>${wheel(392)}${wheel(618)}</g>`;
}
export function plan(s: GameState, sel: string): string {
  const P = PERKS[sel]!, lines: string[] = [], nodes: string[] = [], heads: string[] = [];
  for (const id of keys(SKILLS)) {
    const A = ARM[id], n = s.skills[id], steps = SKILLS[id].steps, last = A.x + A.d * STEP * 5;
    lines.push(`<path class="lead${id === P.skill ? ' on' : ''}" style="--f:${A.color}" d="M${A.at[0]} ${A.at[1]}L${A.x} ${A.y}"/><circle cx="${A.at[0]}" cy="${A.at[1]}" r="4" fill="${A.color}"/>`);
    steps.forEach((o, k) => o.forEach((p, i) => {
      const [x, y] = spot(id, k, i, o.length); if (k) steps[k - 1]!.forEach((q, j) => { const [a, b] = spot(id, k - 1, j, steps[k - 1]!.length); lines.push(`<path class="${has(s, p.id) && has(s, q.id) ? 'done' : ''}" style="--f:${A.color}" d="M${a} ${b}L${x} ${y}"/>`); });
      const m = state(s, p.id); nodes.push(`<button data-act="perk:${p.id}" class="node ${m}${p.id === sel ? ' sel' : ''}" style="left:${(x / W) * 100}%;top:${(y / H) * 100}%;--f:${A.color}" title="${p.name}" aria-label="${p.name}" aria-pressed="${p.id === sel}">${glyph(ICON[p.id]!)}</button>`);
    }));
    heads.push(`<div class="arm" style="${A.d < 0 ? 'left' : 'right'}:${((A.d < 0 ? last - 24 : W - last - 24) / W) * 100}%;${A.y < H / 2 ? 'top:0' : 'bottom:0'};--f:${A.color}"><b>${SKILLS[id].name}</b>${pips(n, 6)}</div>`);
  }
  const m = state(s, sel), step = SKILLS[P.skill].steps[P.step]!, twin = step.find((p) => p.id !== sel), me = step.find((p) => p.id === sel)!, A = ARM[P.skill];
  const word = { got: 'Изучен', lost: `Закрыт: вы выбрали «${twin?.name}»`, next: s.points ? '' : 'Не хватает очка навыков. Его даст следующий уровень', far: `Сначала изучите предыдущие навыки ветки: ещё ${P.step - s.skills[P.skill]}` }[m];
  return `<div class="skillplan"><div class="plan"><svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><g transform="translate(0 30)">${car(P.skill)}</g>${lines.join('')}</svg>${heads.join('')}${nodes.join('')}</div>
    <aside class="perk ${m}" style="--f:${A.color}"><div class="big">${glyph(ICON[sel]!)}</div><small>${SKILLS[P.skill].name}, ступень ${P.step + 1} из 6</small><h3>${me.name}</h3><p>${me.text}</p>${twin && m !== 'got' && m !== 'lost' ? `<p class="fork">Развилка: взять можно только один навык, этот или «${twin.name}». Выбор навсегда.</p>` : ''}${word ? `<p class="state">${word}</p>` : ''}${m === 'next' ? btn(`learn:${P.skill}:${sel}`, twin ? 'Выбрать' : 'Изучить', s.points < 1, 'main') : ''}</aside></div>`;
}
