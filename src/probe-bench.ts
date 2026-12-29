/** Замер пробы: одни и те же места прежней и новой картинкой. Мир с рощами и без них строится отдельно, кадр ждём чтением пикселя. В игру не входит. */
import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './sim/game'; import { newGame } from './sim/state'; import { View } from './render/view'; import { Quality, probe } from './render/quality'; import { gateOf } from './sim/lands'; import { GROVES } from './sim/decor';
const out = document.getElementById('out')!, q = new URLSearchParams(location.search), N = +(q.get('n') ?? 40), lines: string[] = [], say = (t: string) => { lines.push(t); out.textContent = lines.join('\n'); }, nap = () => new Promise((r) => setTimeout(r, 20));
const st = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return `${(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)} ср. / ${b[(b.length * 0.95) | 0]!.toFixed(2)} худшие 5% / ${b[b.length - 1]!.toFixed(1)} макс.`; };
(async () => {
  const W = 1920, H = 1080; await RAPIER.init(); say('Карта: ' + probe().name);
  for (const land of ['home', 'high'] as const) for (const grown of land === 'home' ? [false, true] : [false]) {
    GROVES.on = grown; const s = newGame(1921); s.high = true; const g = new Game(RAPIER, s, 11); if (land === 'high') g.cross({ id: 'north', name: '', to: 'high', ...gateOf('home', 'north') } as never);
    const canvas = document.createElement('canvas'); document.getElementById('box')!.replaceChildren(canvas); const view = new View(canvas, g, new Quality('high', false, null, () => {})), R = view.renderer, gl = R.getContext() as WebGL2RenderingContext, px = new Uint8Array(4); R.setPixelRatio(1); R.setSize(W, H, false); view.cam.aspect = W / H;
    const roads = g.terrain.roads.filter((r) => r.id === 'main' || r.id === 'track'), modes: [string, boolean, boolean][] = grown ? [['+ новые деревья, прежний воздух', false, false], ['+ туман, тон, листва', true, false], ['+ лучи: всё вместе', true, true]] : land === 'high' ? [['как в 0.39.3', false, false], ['+ туман и тон', true, false], ['+ лучи: всё вместе', true, true]] : [['как в 0.39.3', false, false]], got = modes.map(() => [] as number[]);
    const shoot = () => { const a = performance.now(); view.render(1, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
    for (const m of modes) { view.air(m[1], m[2]); shoot(); }
    for (let i = 0; i < N; i++) {
      const r = roads[i % roads.length]!.pts, k = Math.floor(((i * 0.618) % 1) * (r.length - 4)) + 1, p = r[k]!, c = r[k + 1]!, v = g.player, sun = i % 2 === 0, t = s.time = sun ? (i % 4 ? 0.3 : 0.76) : 0.5, an = Math.PI * Math.min(0.88, Math.max(0.12, (t - 0.24) / 0.6));
      v.pos = { x: p.x, y: g.terrain.height(p.x, p.z) + v.half[1] + 0.75, z: p.z }; v.prevPos = { ...v.pos }; v.body.setTranslation(v.pos, true); view.camYaw = sun ? Math.atan2(Math.cos(an) * 90, -45) : Math.atan2(c.x - p.x, c.z - p.z); view.camPitch = sun ? 0 : -0.1;
      modes.forEach((m, j) => { view.air(m[1], m[2]); shoot(); shoot(); for (let n = 0; n < 4; n++) got[j]!.push(shoot()); }); if (i % 5 === 0) await nap();
    }
    say(`\n${land === 'home' ? 'Побережье' : 'Нагорье'}${grown ? ', с новыми рощами' : ''}`); modes.forEach((m, j) => say(`${m[0]}: ${st(got[j]!)} мс`)); R.dispose(); R.forceContextLoss(); await nap();
  }
  say('\nГОТОВО'); document.title = 'DONE';
})().catch((e) => { say('Ошибка: ' + (e.stack ?? e)); document.title = 'ERR'; });
