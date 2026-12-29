/** Небо мягкого света: у горизонта цвет дымки, выше гуще, вокруг солнца сияние, поверху облака. Ничего не стоит по скорости. */
import * as THREE from 'three';
import { ORDER, SKIN } from './surface';
import { OIL, OIL_GLSL } from './oil';
import { AIR_GLSL, airUniforms } from './air';

export class Sky {
  mesh: THREE.Mesh; private u = { haze: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 1 }, gray: { value: 0 }, clock: { value: 0 }, dark: { value: 0 }, flash: { value: 0 }, surf: SKIN.surf, ...OIL, ...airUniforms };
  constructor() {
    // Небо рисуем последним и на самой дальней глубине: видеокарта считает его только там, где ничего не стоит.
    const m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 way; void main() { way = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); p.z = p.w * .999999; gl_Position = p; }',
      fragmentShader: `precision highp sampler2DArray; varying vec3 way; uniform vec3 haze, glow, sun; uniform float day, gray, clock, dark, flash;
float star(vec3 d, float n, float keep) { vec3 q = d * n, c = floor(q); vec3 h = fract(sin(vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)))) * 43758.5453); if (h.x > keep) return 0.; float r = length(fract(q) - .3 - h * .4); return smoothstep(.13, .03, r) * (.35 + h.y * .65) * (.82 + .18 * sin(clock * (.7 + h.z * 1.6) + h.y * 40.)); } uniform sampler2D surf;
${OIL_GLSL}${AIR_GLSL}
void main() {
  vec3 d = normalize(way); float up = max(0., d.y), near = max(0., dot(d, sun)); vec3 deep = mix(haze * .55, haze * vec3(.42, .62, .86), day);
  vec3 col = mix(haze, deep, (1. - exp(-up * 3.6)) * (1. - gray * .8)); col += glow * (pow(near, 6.) * .16 + pow(near, 90.) * .5) * (1. - gray);
  if (d.y > .015) { vec2 p = d.xz / (d.y + .12) * .16 + clock * .0006; float c = textureLod(surf, p, 1.).r * .65 + textureLod(surf, p * 2.7 + .4, 1.).r * .35; col = mix(col, mix(haze * 1.12, glow * .8 + haze * .5, .35 + .3 * near), smoothstep(.54, .72, c) * smoothstep(.015, .16, d.y) * .55 * (1. - gray)); }
  { float az = atan(d.x, d.z) / 6.28318; vec2 at = vec2(az * 5., asin(clamp(d.y, -1., 1.)) * 1.15 + .3); vec4 s = textureGrad(dabs, vec3(at, 0.), vec2(.0012, 0.), vec2(0., .0012)), b = textureGrad(dabs, vec3(at * vec2(2., 1.7) + .37, 0.), vec2(.002, 0.), vec2(0., .002));
    float lift = clamp(up * 1.7 + (s.g - .5) * .05, 0., 1.); vec3 low = haze * vec3(1.16, .86, .5), high = haze * vec3(.36, .62, .8), c = mix(mix(low, haze * vec3(1.12, 1.02, .84), smoothstep(.06, .3, lift)), high, smoothstep(.16, .7, lift)); c = mix(c, haze * vec3(1.25, 1.16, .98), step(.8, b.b) * step(.62, s.b) * smoothstep(.02, .12, up) * .05); c = mix(c, haze * vec3(.4, .34, .72), step(.84, s.b) * .025 * smoothstep(.1, .3, up)); c = mix(c, haze * vec3(1.35, .6, .24), (1. - step(.16, s.b)) * .03 * (1. - smoothstep(.1, .3, up)));
    { vec2 p = d.xz / (max(d.y, 0.) + .16) * .13 + clock * .0006; float n = textureLod(surf, p, 1.).r * .66 + textureLod(surf, p * 2.9 + .4, .5).r * .34; c = mix(c, haze * vec3(1.2, 1.13, 1.02), smoothstep(.47, .68, n) * smoothstep(.03, .2, d.y) * .5); } c += glow * smoothstep(.9, 1., near) * .16; c *= .985 + s.r * .03; col = mix(col, c, (1. - gray * .5) * clamp(day * 1.3, .25, 1.)); }
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  if (airOn > 0.) { float disc = smoothstep(.9975, .9992, near) * (1. - gray); vec3 mist = airTint(sRGBTransferOETF(vec4(haze, 1.)).rgb, d); gl_FragColor.rgb = grade(mix(gl_FragColor.rgb, mist, exp(-up * 7.) * .97)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1., .97, .86), disc * .9 * day); }
  /* Звёзды гаснут у горизонта, луна светит оттуда же, откуда падают ночные тени. */
  if (dark > 0.) { float clear = dark * (1. - gray), s = (star(d, 58., .11) + star(d, 104., .09) * .6) * smoothstep(.04, .3, d.y); vec3 m = d - sun * dot(d, sun); vec2 face = vec2(dot(m, normalize(vec3(sun.z, 0., -sun.x))), m.y); float r = length(face), moon = near > 0. ? smoothstep(.046, .043, r) : 0., spots = smoothstep(.5, .56, textureLod(surf, face * 5. + .3, 2.).r); gl_FragColor.rgb += vec3(.95, .93, .84) * s * clear * (1. - moon); gl_FragColor.rgb += vec3(.34, .4, .5) * exp(-r * 9.) * step(0., near) * clear * .55; gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.96, .93, .82) - spots * .13, moon * clear); }
  gl_FragColor.rgb += vec3(.5, .55, .68) * flash * mix(.4, 1., dark) * (.35 + .65 * smoothstep(.6, 0., d.y));
}` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), m); this.mesh.renderOrder = ORDER.sky; this.mesh.frustumCulled = false;
  }
  step(haze: THREE.Color, sun: THREE.Color, power: number, at: THREE.Vector3, day: number, gray: number, clock: number, dark: number, flash: number) { const u = this.u; u.haze.value.copy(haze); u.glow.value.copy(sun).multiplyScalar(Math.min(1, power / 2.5)); u.sun.value.copy(at).normalize(); u.day.value = day; u.gray.value = gray; u.clock.value = clock; u.dark.value = dark; u.flash.value = flash; }
}
