/** Поверхности: земля, дороги, дома, машины. Всё написано мазками (oil.ts), отдельных файлов картинок нет:
 *  страница, открытая с диска двойным щелчком, загрузить их не может. */
import * as THREE from 'three';
import { LEAF_GLSL, LEAVES } from './sprigs';
import { oilify } from './oil';

/** Из чего сделана вещь: от этого зависят блеск, ржавчина и направление мазков. */
export const S = { none: 0, grass: 1, soil: 2, gravel: 3, sand: 4, rock: 5, brick: 6, siding: 7, plaster: 8, tiles: 9, stone: 10, cobble: 11, wood: 12, woodh: 13, paint: 14, plate: 15, iron: 16, brass: 17, rubber: 18, cloth: 19, leaves: 20, bark: 21, ribs: 22, glass: 23, /** Окна домов и фонари: ночью светятся. */ pane: 24 } as const;
const N = 512, LAYERS = Object.keys(S).length, each = (o: Record<number, number>) => Array.from({ length: LAYERS }, (_, i) => o[i] ?? 0);

/** Блеск слоя: металл ловит небо и солнце, дерево и ткань нет. */
const GLOSS = each({ [S.paint]: 0.55, [S.plate]: 0.4, [S.iron]: 0.6, [S.brass]: 1.2, [S.rubber]: 0.12, [S.glass]: 1.3, [S.pane]: 0.8 });
/** Слои, которые ржавеют. */
const RUSTY = each({ [S.paint]: 1, [S.plate]: 1, [S.iron]: 0.8 });
/** Полная потёртость: дробная часть номера слоя в вершине. */
export const WEAR = 0.45;
/** Очередь рисования: сначала сплошное, потом листва и трава с прозрачным фоном, потом небо. Закрытое ближним видеокарта не считает. */
export const ORDER = { crown: 1, lawn: 2, sky: 3 };
/** Номер вместо слоя у веточек с прозрачным фоном: их картинка в sprigs.ts. */
export const LEAF = 40;

/** Повторяемый случайный узор: сумма по нескольким частотам. */
const hash = (i: number, j: number, k: number) => { let h = (i * 374761393 + j * 668265263 + k * 974634777) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function cloud(first: number, octaves: number, seed: number, fade = 0.55): Float32Array {
  const out = new Float32Array(N * N); let total = 0;
  for (let o = 0, p = first, a = 1; o < octaves; o++, p *= 2, a *= fade) {
    total += a; const g = new Float32Array(p * p); for (let j = 0; j < p; j++) for (let i = 0; i < p; i++) g[j * p + i] = hash(i, j, seed + o * 17);
    const at = new Int32Array(N), w = new Float32Array(N); for (let i = 0; i < N; i++) { const u = (i * p) / N; at[i] = u | 0; const f = u - at[i]!; w[i] = f * f * (3 - 2 * f); }
    for (let y = 0; y < N; y++) { const j = at[y]! * p, J = ((at[y]! + 1) % p) * p, v = w[y]!; for (let x = 0; x < N; x++) { const i = at[x]!, I = (i + 1) % p, u = w[x]!, m = g[j + i]! + (g[j + I]! - g[j + i]!) * u, n = g[J + i]! + (g[J + I]! - g[J + i]!) * u; out[y * N + x]! += (m + (n - m) * v) * a; } }
  }
  for (let i = 0; i < out.length; i++) out[i]! /= total; return out;
}
/** Облачный узор: крупные пятна на земле, рваный край дороги, облака. */
function paint(): THREE.DataTexture {
  const big = cloud(4, 6, 1), data = new Uint8Array(N * N * 4); let sum = 0; for (const v of big) sum += v; sum /= big.length;
  big.forEach((v, k) => { data.fill(Math.min(255, (v / sum) * 127.5), k * 4, k * 4 + 3); data[k * 4 + 3] = 255; });
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
let sheet: THREE.DataTexture | null = null;
/** detail: 1 мазки видны, 0 простая заливка. */
export const SKIN = { surf: { get value() { return (sheet ??= paint()); } }, detail: { value: 1 }, /** Мягкий свет: затемнение у земли. */ soft: { value: 1 } };

const HEAD = `uniform sampler2D surf; uniform float detail, soft;
const float GLOSS[${LAYERS}] = float[${LAYERS}](${GLOSS.map((v) => v.toFixed(2)).join(',')}), RUSTY[${LAYERS}] = float[${LAYERS}](${RUSTY.map((v) => v.toFixed(2)).join(',')});
`;
type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const wire = (s: Shader, vert: string, vmain: string, frag: string, color: string) => {
  Object.assign(s.uniforms, SKIN);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vert}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vmain}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}${frag}`).replace('#include <color_fragment>', `#include <color_fragment>\n${color}`);
};
/** Крона между камерой и машиной редеет точками, чтобы лес не прятал игрока. eye и car двигает View. */
export const CANOPY = { eye: { value: new THREE.Vector3() }, car: { value: new THREE.Vector3() } };
/** Один ветер на всё: порыв приходит изредка и бежит по земле волной. Листву и флаги он качает вместе. */
const WIND = `
#ifndef WIND
#define WIND
uniform float wind; float gustAt(vec3 tree) { return smoothstep(.25, 1., sin(wind * .31 - tree.x * .021 + tree.z * 1.5) * sin(wind * .137 + tree.y * .017 + tree.z * 2.)); }
#endif
`;
/** Полотнище флага: `flap` это сторона, куда оно тянется от древка, и расстояние до него (`Builder.sail()`). Ход тот же, что у листьев, только складка бежит вдвое чаще. */
const FLY = `
attribute vec3 flap;
void fly(out vec3 shift, inout vec3 n) { shift = vec3(0.); if (flap.z <= 0.) return; vec3 tree = vec3(modelMatrix[3].xz, 0.);
#ifdef USE_INSTANCING
  tree = vec3(instanceMatrix[3].xz, fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453));
#endif
  float t = wind * (.75 + tree.z * .5) + tree.z * 40., gust = gustAt(tree), d = flap.z, a = t * 2.54 - d * 2.1, b = t * 1.8 - d * 3.4, k = min(d, 2.6) * .055 * (1. + gust * 1.9);
  vec3 off = vec3(flap.y, 0., -flap.x); shift = off * (sin(a) + sin(b) * .45) * k; shift.y = -d * d * .022 * (1. - gust);
  n = normalize(n + vec3(flap.x, 0., flap.y) * dot(n, off) * (cos(a) * 2.1 + cos(b) * 1.5) * k); }`;
/** Тень флага качается вместе с ним. */
export const flagShade = new THREE.MeshDepthMaterial();
flagShade.onBeforeCompile = (s) => { Object.assign(s.uniforms, LEAVES); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${WIND}${FLY}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 blown, up = vec3(0., 1., 0.); fly(blown, up); transformed += blown;'); };
/** Листья чуть качает ветер, чем дальше от земли, тем сильнее. */
const SWAY = `
attribute vec2 leaf; varying vec2 vLeaf;
void sway(inout vec3 p) { vLeaf = vec2(leaf.x, leaf.y > 1.5 ? leaf.y - 2. : leaf.y); if (leaf.x <= 0.) return; vec3 tree = vec3(0.);
#ifdef USE_INSTANCING
  tree = vec3(instanceMatrix[3].x, instanceMatrix[3].z, fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453));
#endif
  /* У каждого дерева свой ход и сдвиг, ветки качаются вразнобой. */
  float t = wind * (.75 + tree.z * .5) + tree.z * 40., gust = gustAt(tree), a = p.x * .8 + p.z * .7, b = p.y * .9 - p.x * .5;
  vec3 slow = vec3(sin(t * .9 + a) + sin(t * .53 + b * 1.3) * .7, sin(t * 1.27 + b) * .35, cos(t * .71 + a * .6) + sin(t * 1.13 - b) * .5);
  p += slow * min(.055, .012 + p.y * .006) * (1. + gust * 1.9); }`;
/** Тень от листвы тоже с просветами. */
function lace(): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, LEAVES);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${WIND}${SWAY}`).replace('#include <project_vertex>', 'sway(transformed); if (leaf.y > 1.5) transformed = vec3(0.);\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; uniform sampler2D sprigs;').replace('void main() {', 'void main() {\nif (vLeaf.x > 0. && texture2D(sprigs, vLeaf).a < .4) discard;'); }; return m;
}
/** Модели: слой лежит в вершинах (`mat`), мазки ложатся по грани в метрах модели. grime темнит у земли, crown это деревья. Дома и деревья это фон, мазки на них слабые, машины и вещи (hull) главные. */
function clad(o: { side?: THREE.Side; grime?: boolean; crown?: boolean; color?: number; /** Люди и мелочь: выглядят как вещи, но в дымке тонут наравне с домами. */ plain?: boolean } = {}): THREE.MeshLambertMaterial {
  const back = !!(o.grime || o.crown), m = new THREE.MeshLambertMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide, alphaToCoverage: !!o.crown, color: o.color ?? 0xffffff });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LEAVES); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 blown; fly(blown, objectNormal);');
    wire(s, `${WIND}${FLY}\nattribute float mat; flat varying float vMat; varying vec3 vAt, vUp;`, 'transformed += blown; vMat = mat; vAt = position; vUp = normal;', 'flat varying float vMat; varying vec3 vAt, vUp;', `
${o.crown ? `bool leafy = vMat > ${LEAF - 1}.; int lay = leafy ? 0 : int(vMat + .02);` : 'int lay = int(vMat + .02);'} vec3 face = abs(normalize(cross(dFdx(vAt), dFdy(vAt)))); bool wide = face.x > face.z * 1.03 + .02; vec2 suv = face.y > max(face.x, face.z) * 1.02 + .01 ? (wide ? vec2(vAt.z, vUp.x < 0. ? vAt.x : -vAt.x) : vec2(vAt.x, vUp.z < 0. ? vAt.z : -vAt.z)) / vec2(1., max(.6, face.y)) : vec2(wide ? vAt.z : vAt.x, vAt.y);
float gloss = GLOSS[lay] * detail * (.5 + wet * .35), far = length(vViewPosition); gStar = ${back ? '0.' : '1.'}; gClear = ${back || o.plain ? '0.' : '1.'}; gForce = ${back ? 'calm(.13, .06, far)' : 'calm(.16, .1, far)'};
if (lay == ${S.pane} && night > 0.) { /* Жёлтые стёкла горят все, из тёмных только часть: хозяева уже спят. */ float warm = step(diffuseColor.b * 1.15, diffuseColor.r), some = step(.56, vMat - float(lay)); gGlow = vec3(1., .62, .26) * night * (warm * .95 + (1. - warm) * some * .55); }
if (lay > 0 && detail > 0.) {
  /* Доски, стволы и крыши пишем вдоль, остальное вразнобой. */ bool turn = lay == ${S.siding} || lay == ${S.woodh}, along = turn || lay == ${S.wood} || lay == ${S.bark} || lay == ${S.tiles};
  gDab = dab((turn ? suv.yx : suv) / ${o.grime ? '5.2' : '2.6'}, along ? 1. : 0., far); diffuseColor.rgb = oilColor(diffuseColor.rgb, gDab, ${back ? '1.04' : '1.2'});
  /* Тон почти ровный, живость даёт шум: крупный меняет его пятнами, мелкий виден только вблизи. Доски и стволы шум тянет вдоль. */ vec2 run = along ? (turn ? suv.yx : suv) * vec2(1., .16) : suv; float broad = texture2D(surf, run / ${o.grime ? '7.' : '3.1'} + .13).r - .5, mid = texture2D(surf, run / ${o.grime ? '1.9' : '.9'} + .37).r - .5, close = smoothstep(${o.grime ? '30., 7.' : '18., 5.'}, far), fine = close > 0. ? grit(run * ${o.grime ? '22.' : '34.'}) * .6 + grit(run * ${o.grime ? '53.' : '80.'}) * .4 - .5 : 0.;
  diffuseColor.rgb *= 1. + broad * .2 + mid * .16 * smoothstep(70., 20., far) + fine * .15 * close;
  /* Ржавчина проступает мягкими пятнами, их тем больше, чем сильнее вещь потёрта. */ float worn = (vMat - float(lay)) * .5, red = smoothstep(.66 - worn, .82 - worn, .5 + broad * .7 + mid * .5 + fine * .12) * RUSTY[lay] * .5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .1, .05), red); gloss *= 1. - red; }
${o.grime ? 'if (lay > 0) { float low = vAt.y; diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.6, .54, .47), vec3(1.), smoothstep(-.1, 1.5, low)), soft); }' : ''}`);
    // Блеск без отражений: металл светлеет там, где отразил бы небо, и ловит солнце, если грань не в тени.
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#if NUM_DIR_LIGHTS > 0
if (gloss > 0.) { vec3 eyeward = normalize(vViewPosition), back = reflect(-eyeward, normal), sun = directionalLights[0].color; float sky = dot(back, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz)), rim = pow(1. - max(dot(eyeward, normal), 0.), 3.);
  outgoingLight *= 1. + gloss * (smoothstep(-.3, .8, sky) * .85 - .32 + rim * .5);
  float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb * sun, vec3(1.)) * .2 + 1e-3), 0., 1.);
  outgoingLight += gloss * lit * pow(max(dot(back, directionalLights[0].direction), 0.), 22.) * sun * .07 * (diffuseColor.rgb * 1.6 + .2); }
#endif
#include <opaque_fragment>`);
    oilify(s); if (!o.crown) return;
    Object.assign(s.uniforms, CANOPY);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot;${WIND}${SWAY}`).replace('#include <project_vertex>', 'sway(transformed);\n#include <project_vertex>\nvec4 spot = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nspot = instanceMatrix * spot;\n#endif\nvSpot = (modelMatrix * spot).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSpot; varying vec2 vLeaf;\nuniform vec3 eye;\nuniform vec3 car;\n${LEAF_GLSL}`).replace('void main() {', 'void main() {\nvec3 ray = car - eye; float along = clamp(dot(vSpot - eye, ray) / dot(ray, ray), 0.0, 0.94), off = distance(vSpot, eye + ray * along);\nif (off < 4.2 && off < 1.4 + 2.8 * fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.00584))))) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vMat > 39.) { vec4 s = sprig(vLeaf, diffuseColor.rgb); if (s.a < .3) discard; gLeaf = 1.; s.rgb = leafy(s.rgb); diffuseColor = vec4(s.rgb, clamp((s.a - .5) / max(fwidth(s.a), 1e-3) + .5, 0., 1.)); }')
      // Лист светится одинаково с обеих сторон: нормаль у него от всей кроны.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (leafy) normal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => `clad${o.grime ? 'g' : ''}${o.crown ? 'c' : ''}${o.plain ? 'p' : ''}`; return m;
}
/** cladding постройки, cliffs обрывы, hull машины и вещи, plain люди и мелочь, crown деревья, char сгоревшие машины. */
export const cladding = clad({ grime: true }), cliffs = clad({ grime: true, side: THREE.DoubleSide }), hull = clad(), /** Люди, кусты, столбы: фон. */ plain = clad({ plain: true }), crown = clad({ grime: true, crown: true, side: THREE.DoubleSide }), char = clad({ color: 0x6b645d }), /** Полотнище, которое красят отдельно. */ dyed = () => clad({ plain: true });
crown.userData.depth = lace(); crown.userData.order = ORDER.crown;
/** Земля: четыре доли (трава, почва, песок, скала), остаток гравий. Это фон: мазок еле заметен и вдали пропадает. */
export const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
ground.onBeforeCompile = (s) => { wire(s, 'attribute vec4 kind; varying vec4 vKind; varying vec3 vAt;', 'vKind = kind; vAt = position;', 'varying vec4 vKind; varying vec3 vAt;', `
if (detail > 0.) { float away = length(vViewPosition), spots = texture2D(surf, vAt.xz / 57.).r; diffuseColor.rgb *= mix(vec3(1.), vec3(.84, .92, .7), vKind.x * smoothstep(-.03, .04, diffuseColor.g - diffuseColor.r)) * (.88 + spots * .24);
  diffuseColor.rgb = mix(diffuseColor.rgb, leafy(diffuseColor.rgb), vKind.x * .75);
  diffuseColor.rgb *= 1. - wet * mix(.3, .14, vKind.x);
  gDab = dab(mix(vAt.xz, vec2(vAt.x + vAt.z, vAt.y * 1.4), step(.5, vKind.w)) / 28., 0., away); gForce = calm(.14, .07, away); diffuseColor.rgb = oilColor(diffuseColor.rgb, gDab, .92);
  vec2 flat2 = mix(vAt.xz, vec2(vAt.x + vAt.z, vAt.y * 1.4), step(.5, vKind.w)); float mid = texture2D(surf, flat2 / 7.7 + .37).r - .5, close = smoothstep(34., 6., away), fine = close > 0. ? grit(flat2 * 8.) * .6 + grit(flat2 * 21.) * .4 - .5 : 0.; diffuseColor.rgb *= 1. + mid * .2 * smoothstep(120., 30., away) + fine * .16 * close; }`); oilify(s); };
/** Дороги: место поперёк полотна лежит в вершинах. Край обрывается мазками, а не по линейке. Дорога светлее и чётче поля, чтобы её было видно. */
export const paving = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
paving.onBeforeCompile = (s) => { wire(s, 'attribute vec2 bed; varying float vRim; varying vec3 vAt;', 'vRim = bed.y; vAt = position;', `varying float vRim; varying vec3 vAt;`, `
if (detail > 0.) { float away = length(vViewPosition); gDab = dab(vAt.xz / 14., 0., away); if (vRim > .02 && vRim + (gDab.g - .5) * .4 + (texture2D(surf, vAt.xz / 23.).r - .5) * 1.1 > .62) discard;
  /* Полотно почти одного тона: мазок еле заметен, а живость даёт шум. Крупный меняет тон пятнами, средний кладёт утоптанный грунт, мелкий это песок и камешки вблизи. */
  gForce = calm(.17, .1, away); diffuseColor.rgb = oilColor(diffuseColor.rgb * 1.05, gDab, .94);
  float big = texture2D(surf, vAt.xz / 41.).r - .5, mid = texture2D(surf, vAt.zx / 6.3 + .37).r - .5, fine = grit(vAt.xz * 9.) * .6 + grit(vAt.xz * 23.) * .4 - .5, close = smoothstep(34., 6., away);
  diffuseColor.rgb *= 1. + big * .34 + mid * .26 * smoothstep(120., 30., away) + fine * .2 * close; diffuseColor.rgb *= 1. - .22 * close * smoothstep(.86, .93, grit(vAt.xz * 4.3));
  /* Лужи собираются в низких пятнах полотна и высыхают с краёв. В дождь по ним бегут круги. */
  if (wet > 0.) { float low = texture2D(surf, vAt.xz / 19. + .61).r + mid * .22, pool = smoothstep(.0, .035, .415 - (1. - wet) * .13 - low) * smoothstep(.4, .1, vRim) * smoothstep(150., 90., away); diffuseColor.rgb *= 1. - wet * .34; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.5, .52, .56), pool); gPool = pool; gSheen = wet * .8;
    if (rainy > 0. && pool > 0. && away < 40.) { vec2 c = floor(vAt.xz * 2.2), f = fract(vAt.xz * 2.2) - .5; float h = speck(c + 7.), t = fract(airTime * (.9 + h * .5) + h * 9.), r = length(f); gPool += rainy * (1. - t) * .5 * smoothstep(.05, .0, abs(r - t * .46)) * smoothstep(40., 20., away) * pool; } } }`); oilify(s); };
