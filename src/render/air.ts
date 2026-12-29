/** Воздух мягкого света: дымка, которая густеет с расстоянием и лежит в низинах, сияние со стороны солнца и лучи. */
import * as THREE from 'three';

/** Общие для всех поверхностей числа. on: 0 простая дымка, 1 новая. */
export const AIR = { on: { value: 0 }, /** Метры, на которых дымка съедает около двух третей. */ airLong: { value: 330 }, /** Высота игрока: дымка лежит в низинах. */ airBase: { value: 0 }, airSun: { value: new THREE.Vector3(0, 1, 0) }, airGlow: { value: new THREE.Color() },
  /** Тон региона: цвет дымки, теней, светлых мест, сочность и поправка зелени. */ hazeTone: { value: new THREE.Color(1, 1, 1) }, gradeLow: { value: new THREE.Color(1, 1, 1) }, gradeHigh: { value: new THREE.Color(1, 1, 1) }, gradeRich: { value: 1 }, leafTone: { value: new THREE.Color(1, 1, 1) },
  /** Ночь: светятся окна. Мокро: темнеет земля, на дорогах лужи. rainy: идёт дождь, по лужам бегут круги. */ night: { value: 0 }, wet: { value: 0 }, rainy: { value: 0 }, airTime: { value: 0 } };
/** Тона регионов: побережье это раннее лето, нагорье выгорело на солнце. */
type Tone = { haze: RGB; low: RGB; high: RGB; rich: number; leaf: RGB }; type RGB = [number, number, number];
export const TONES: Record<"home" | "high", Tone> = {
  home: { haze: [1.05, 1.0, 0.95], low: [1.0, 0.99, 1.03], high: [1.05, 1.0, 0.94], rich: 1.06, leaf: [0.7, 0.98, 0.62] },
  high: { haze: [1.1, 0.96, 0.88], low: [1.0, 0.94, 1.05], high: [1.07, 0.98, 0.9], rich: 1.06, leaf: [1, 1, 1] },
};
export function tone(land: keyof typeof TONES) { const t = TONES[land]; AIR.hazeTone.value.setRGB(...t.haze); AIR.gradeLow.value.setRGB(...t.low); AIR.gradeHigh.value.setRGB(...t.high); AIR.gradeRich.value = t.rich; AIR.leafTone.value.setRGB(...t.leaf); }
export const airUniforms = { airOn: AIR.on, airLong: AIR.airLong, airBase: AIR.airBase, airSun: AIR.airSun, airGlow: AIR.airGlow, hazeTone: AIR.hazeTone, gradeLow: AIR.gradeLow, gradeHigh: AIR.gradeHigh, gradeRich: AIR.gradeRich, leafTone: AIR.leafTone, night: AIR.night, wet: AIR.wet, rainy: AIR.rainy, airTime: AIR.airTime };
export const AIR_GLSL = `uniform float airOn, airLong, airBase; uniform vec3 airSun, airGlow, hazeTone, gradeLow, gradeHigh, leafTone; uniform float gradeRich, night, wet, rainy, airTime; /* Свет окна или фонаря и доля лужи в точке. */ vec3 gGlow = vec3(0.); float gPool = 0., gSheen = 0.; /* Лист: просвечивает против солнца. */ float gLeaf = 0.;
vec3 grade(vec3 c) { float l = dot(c, vec3(.3, .59, .11)); c = max(vec3(0.), mix(vec3(l), c, gradeRich)); return c * mix(gradeLow, gradeHigh, smoothstep(.1, .75, l)); }
vec3 leafy(vec3 c) { return airOn > 0. ? c * mix(vec3(1.), leafTone, smoothstep(1.6, 1.1, c.r / max(c.g, 1e-3))) : c; }
/* Сколько воздуха между камерой и точкой: внизу он гуще, чем на холмах. */
float airAt(vec3 way, float eye) { float far = length(way), up = way.y / 70., low = exp(-clamp((eye - airBase) / 70., -.6, 3.)), rise = abs(up) < .01 ? 1. : (1. - exp(-clamp(up, -1.2, 9.))) / clamp(up, -1.2, 9.); return 1. - exp(-pow(far / airLong * clamp(low * rise, .12, 1.7), 1.35)); }
/* Цвет воздуха: к солнцу тёплый и светлый, от солнца холоднее. */
vec3 airTint(vec3 haze, vec3 d) { float s = max(dot(d, airSun), 0.); return haze * hazeTone * mix(vec3(.9, .97, 1.06), vec3(1.05, 1., .94), s) + airGlow * (pow(s, 3.) * .13 + pow(s, 14.) * .17); }
`;
/** Та же дымка для обычных материалов: вода, щиты, провода, дым. Без неё предмет виден сквозь туман, потому что простая дымка Three.js считает иначе. */
export function airify(s: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }) {
  Object.assign(s.uniforms, airUniforms);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAirAt;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvAirAt = mvPosition.xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAirAt;\n${AIR_GLSL}`).replace('#include <fog_fragment>', `if (airOn > 0.) { vec3 way = (vec4(vAirAt, 0.) * viewMatrix).xyz; gl_FragColor.rgb = mix(gl_FragColor.rgb, airTint(fogColor, normalize(way)), airAt(way, cameraPosition.y)); gl_FragColor.rgb = grade(gl_FragColor.rgb); } else {\n#include <fog_fragment>\n}`);
}
/** Материал в той же дымке, что и всё вокруг. */
export function aired<T extends THREE.Material>(m: T): T { m.onBeforeCompile = (s) => airify(s); m.customProgramCacheKey = () => 'aired'; return m; }

const VERT = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (frag: string, uniforms: Record<string, THREE.IUniform>, o: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 at;\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...o });
/** Лучи: из готового кадра берём светлое небо у солнца, растягиваем его прочь от солнца в маленькой картинке и прибавляем к кадру. Солнце далеко за краем: ничего не считаем. */
export class Rays {
  power = 0; private shot: THREE.FramebufferTexture | null = null; private a = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); private b = this.a.clone(); private size = new THREE.Vector2(); private p = new THREE.Vector3();
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private stage = new THREE.Scene(); private eye = new THREE.Camera(); private sun = { value: new THREE.Vector2() }; private wide = { value: 1 };
  private pick = pass(`uniform sampler2D shot; uniform vec2 sun; uniform float wide; void main() { vec3 c = texture2D(shot, at).rgb; vec2 q = (at - sun) * vec2(wide, 1.); float l = dot(c, vec3(.3, .55, .15)); /* Светлая листва лучей не даёт, только небо. */ float air = smoothstep(.35, .62, c.b / max(max(c.r, c.g), .01)); gl_FragColor = vec4(vec3(smoothstep(.5, .8, l) * air * pow(smoothstep(.62, 0., length(q)), 1.6)), 1.); }`, { shot: { value: null }, sun: this.sun, wide: this.wide });
  private pull = pass(`uniform sampler2D mask; uniform vec2 sun; uniform float reach; void main() { vec2 d = (sun - at) * reach / 14.; float s = 0., k = 1., n = 0.; vec2 p = at; for (int i = 0; i < 14; i++) { vec2 q = clamp(p, vec2(.002), vec2(.998)); s += texture2D(mask, q).r * k; n += k; k *= .97; p += d; } gl_FragColor = vec4(vec3(s / n), 1.); }`, { mask: { value: null }, sun: this.sun, reach: { value: 1 } });
  private add = pass(`uniform sampler2D mask; uniform vec3 tone; uniform vec2 sun; /* Солнце открыто: лучей почти нет, иначе свет прячет врагов у горизонта. */ void main() { float open = texture2D(mask, clamp(sun, vec2(.01), vec2(.99))).r; gl_FragColor = vec4(tone * min(texture2D(mask, at).r, .5) * mix(1., .45, smoothstep(.3, .9, open)), 1.); }`, { sun: this.sun, mask: { value: null }, tone: { value: new THREE.Color() } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor });
  constructor() { this.quad.frustumCulled = false; this.stage.add(this.quad); }
  private go(r: THREE.WebGLRenderer, m: THREE.Material, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); r.render(this.stage, this.eye); }
  render(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera, sun: THREE.Vector3, tone: THREE.Color, day: number) {
    const p = this.p.copy(sun).applyQuaternion(cam.quaternion.clone().invert()); this.power = 0; if (p.z > -0.05) return;
    const v = this.p.copy(sun).multiplyScalar(100).add(cam.position).project(cam), off = Math.max(Math.abs(v.x) - 1, Math.abs(v.y) - 1, 0); this.power = day * Math.max(0, 1 - off / 0.95); if (this.power < 0.02) return;
    r.getDrawingBufferSize(this.size); const w = this.size.x, h = this.size.y, W = w >> 2, H = h >> 2;
    if (!this.shot || this.shot.image.width !== w || this.shot.image.height !== h) { this.shot?.dispose(); this.shot = new THREE.FramebufferTexture(w, h); this.shot.minFilter = this.shot.magFilter = THREE.LinearFilter; this.a.setSize(W, H); this.b.setSize(W, H); }
    this.sun.value.set(v.x / 2 + 0.5, v.y / 2 + 0.5); this.wide.value = w / h; const clear = r.autoClear, need = r.shadowMap.needsUpdate; r.autoClear = false; r.shadowMap.needsUpdate = false;
    r.copyFramebufferToTexture(this.shot); this.pick.uniforms.shot!.value = this.shot; this.go(r, this.pick, this.a);
    const u = this.pull.uniforms; u.mask!.value = this.a.texture; u.reach!.value = 0.1; this.go(r, this.pull, this.b); u.mask!.value = this.b.texture; u.reach!.value = 0.95; this.go(r, this.pull, this.a);
    this.add.uniforms.mask!.value = this.a.texture; (this.add.uniforms.tone!.value as THREE.Color).copy(tone).multiplyScalar(0.55 * this.power); this.go(r, this.add, null); r.autoClear = clear; r.shadowMap.needsUpdate = need;
  }
}
/** Гараж и картинки машин рисуем без дымки и тона региона. */
export function still(draw: () => void) { const was = AIR.on.value; AIR.on.value = 0; try { draw(); } finally { AIR.on.value = was; } }
