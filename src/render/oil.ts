/** Живописный стиль: широкие плоские мазки мастихином, цветные тени, свет ступенями. Сила мазка разная: фон спокойный, машины, лут и дорога выразительные. */
import * as THREE from 'three';
import { AIR_GLSL, airUniforms } from './air';

const N = 1024;
const hash = (i: number, k: number) => { let h = (i * 374761393 + k * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Слой мазков: ровный тон, номер мазка, второй номер. Мазок плоский, как в цифровом рисунке: без толщины краски, бликов и бороздок. */
function layer(data: Uint8Array, at: number, seed: number, many: number, len: [number, number], wide: [number, number], angle: (r: number) => number) {
  for (let i = 0; i < many; i++) {
    const h = (k: number) => hash(i, seed + k), x = h(1) * N, y = h(2) * N, a = angle(h(3)), l = len[0] + h(4) * (len[1] - len[0]), w = wide[0] + h(5) * (wide[1] - wide[0]), c = Math.cos(a), s = Math.sin(a), R = Math.ceil(Math.hypot(l, w)), id = 20 + Math.floor(h(6) * 215), two = 20 + Math.floor(h(7) * 215), slope = (h(8) - 0.5) * 0.12;
    // Край мазка рвётся плавно, крупными зубцами с редкой щетиной, а не лесенкой.
    const rows = Math.ceil(w * 2) + 2, rag = new Float32Array(rows), groove = new Float32Array(rows), wave = (r: number, step: number, k: number) => { const u = r / step, j = Math.floor(u), f = u - j, t = f * f * (3 - 2 * f); return hash(j, k) * (1 - t) + hash(j + 1, k) * t; };
    for (let r = 0; r < rows; r++) { rag[r] = wave(r, 11, seed + i * 31) * 0.17 + wave(r, 3.5, seed + i * 37) * 0.06; groove[r] = (wave(r, 2.6, seed + i * 17) - 0.5) * 0.035; }
    for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) {
      const p = (u * c + v * s) / l; if (p < -1 || p > 1) continue; const q = (v * c - u * s) / w, row = Math.floor((q + 1) * w), edge = 1 - Math.abs(q) - Math.sin(p * 5 + i) * 0.035;
      if (edge < 0 || row < 0 || row >= rows || p < -1 + rag[rows - 1 - row]! * 0.4 || p > 1 - rag[row]!) continue;
      const tone = 0.5 + groove[row]! + p * slope, k = at + (((Math.floor(y + v) & (N - 1)) * N) + (Math.floor(x + u) & (N - 1))) * 4;
      data[k] = Math.max(0, Math.min(255, tone * 255)); data[k + 1] = id; data[k + 2] = two; data[k + 3] = 255;
    }
  }
}
function paint(): THREE.DataArrayTexture {
  const d = new Uint8Array(N * N * 4 * 2);
  // Вразнобой: земля, камень, железо. Вдоль: доски, стены, стволы.
  layer(d, 0, 11, 620, [88, 184], [34, 68], (r) => r * 6.283); layer(d, N * N * 4, 77, 620, [108, 240], [28, 54], (r) => Math.PI / 2 + (r - 0.5) * 0.42);
  const t = new THREE.DataArrayTexture(d, N, N, 2); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
let sheet: THREE.DataArrayTexture | null = null;
export const OIL = { dabs: { get value() { return (sheet ??= paint()); } } };
/** Мазок в точке. Вдали мазки крупнее: гора написана тем же мастихином, что и стена рядом. */
export const OIL_GLSL = `uniform highp sampler2DArray dabs;
vec4 gDab = vec4(.5);
/* Сила мазка: у машин, лута и дороги полная, у фона слабая и вдали почти нулевая. gStar это вещь, на которую надо смотреть. */ float gForce = 1., gStar = 0.;
float calm(float near, float far, float dist) { return mix(near, far, smoothstep(22., 120., dist)); }
vec4 dab(vec2 uv, float lay, float dist) { float z = max(0., log2(dist / 26.)), f = floor(z), k = exp2(-f); vec2 a = uv * k, b = a * .5; vec4 s = textureGrad(dabs, vec3(a, lay), dFdx(uv) * k, dFdy(uv) * k); return z > f + .75 ? mix(s, textureGrad(dabs, vec3(b, lay), dFdx(uv) * k * .5, dFdy(uv) * k * .5), smoothstep(.75, 1., z - f)) : s; }
/* Мазок меняет тон и чуть уводит цвет: одни теплее, другие в бирюзу, редкие совсем смелые. */
vec3 oilColor(vec3 c, vec4 s, float bold, float rich) { float l = dot(c, vec3(.3, .55, .15)); c = max(vec3(0.), mix(vec3(l), c, rich)); c *= 1. + (s.g - .5) * .52 * gForce; c *= 1. + (s.r - .5) * .9 * gForce; bold *= gForce;
  c = mix(c, l * vec3(1.75, .82, .34), bold * .5 * step(.86, s.b)); c = mix(c, l * vec3(.5, 1.12, 1.35), bold * .45 * (1. - step(.15, s.b))); return mix(c, c * vec3(1.16, .98, .78), bold * step(.5, s.b) * .6); }
`;
/** Свет двумя ступенями с рваной границей по мазкам, тень уходит в синий и фиолетовый. */
export const OIL_LIGHT = `#if NUM_DIR_LIGHTS > 0
{ vec3 sun = directionalLights[0].color; float lit = clamp(dot(reflectedLight.directDiffuse, vec3(1.)) / (dot(diffuseColor.rgb * sun, vec3(1.)) * .3183 + 1e-3), 0., 1.5) + (gDab.g - .5) * .3 * mix(.35, 1., gForce), l = dot(diffuseColor.rgb, vec3(.3, .55, .15)), day = clamp(dot(sun, vec3(.33)) * .6, 0., 1.);
  vec3 sky = reflectedLight.indirectDiffuse, cool = mix(sky * vec3(.76, .84, 1.24), dot(sky, vec3(.3, .55, .15)) * mix(vec3(.4, .56, 1.6), vec3(.88, .46, 1.35), step(.62, gDab.b) * gForce), .3 * mix(.4, 1., gForce)) * 1.12;
  vec3 glow = sky * vec3(1.04, .98, .86) + diffuseColor.rgb * sun * .3183 * vec3(1.08, 1., .84) * (.52 + .4 * smoothstep(.62, .68, lit));
  if (gStar > 0.) glow += (diffuseColor.rgb * .5 + .1) * sun * .3183 * pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.) * gStar;
  if (airOn > 0. && gLeaf > 0.) { vec3 L = directionalLights[0].direction; float back = pow(max(dot(-normalize(vViewPosition), L), 0.), 2.5), thin = max(dot(-normal, L), 0.); glow += diffuseColor.rgb * sun * .3183 * vec3(.95, 1.4, .3) * gLeaf * (back * 1.3 + .08) * (.7 + gDab.g * .6); cool += diffuseColor.rgb * sun * .3183 * vec3(.85, 1.4, .28) * gLeaf * (back * 1.9 + thin * .16) * (.6 + gDab.g * .8); }
  outgoingLight = mix(outgoingLight, mix(cool, glow, smoothstep(.16, .32, lit)), day); }
#endif
outgoingLight += gGlow;
#ifdef USE_FOG
/* Мокрая дорога и лужи отражают небо: чем острее взгляд, тем сильнее. */
if (gPool + gSheen > 0.) { vec3 eye = normalize(vViewPosition); float flatly = 1. - max(dot(eye, normal), 0.), f = .12 + .88 * flatly * flatly * flatly; vec3 sky = fogColor * mix(vec3(.34, .45, .58), vec3(.8, .82, .86), f) + airGlow * .06; outgoingLight = mix(outgoingLight, sky, clamp(gPool * (.35 + f * .6) + gSheen * f * .55, 0., .92)); }
#endif
`;
/** Дымка ложится мазками, а не ровной пеленой. */
export const OIL_FOG = `#ifdef USE_FOG
{ float f = smoothstep(fogNear, fogFar, vFogDepth * (1. + (gDab.g - .5) * .12)); vec3 tint = fogColor; if (airOn > 0.) { vec3 way = (vec4(-vViewPosition, 0.) * viewMatrix).xyz * (1. + (gDab.g - .5) * .16); f = airAt(way, cameraPosition.y) * mix(1., .6, gStar); tint = airTint(fogColor, normalize(way)); } gl_FragColor.rgb = mix(gl_FragColor.rgb, tint * (1. + (gDab.r - .5) * .1 * f) * mix(vec3(1.), vec3(.96, .98, 1.04), step(.6, gDab.b)), f); if (airOn > 0.) gl_FragColor.rgb = grade(gl_FragColor.rgb); }
#endif`;
export const oilify = (s: { uniforms: Record<string, unknown>; fragmentShader: string }) => {
  Object.assign(s.uniforms, OIL, airUniforms);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${OIL_GLSL}${AIR_GLSL}`).replace('#include <opaque_fragment>', `${OIL_LIGHT}#include <opaque_fragment>`).replace('#include <fog_fragment>', OIL_FOG);
};
