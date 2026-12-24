/** Небо мягкого света: у горизонта цвет дымки, выше гуще, вокруг солнца сияние, поверху облака. Ничего не стоит по скорости. */
import * as THREE from 'three';
import { SKIN } from './surface';

export class Sky {
  mesh: THREE.Mesh; private u = { haze: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, day: { value: 1 }, gray: { value: 0 }, clock: { value: 0 }, surf: SKIN.surf };
  constructor() {
    const m = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 way; void main() { way = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p; }',
      fragmentShader: `precision highp sampler2DArray; varying vec3 way; uniform vec3 haze, glow, sun; uniform float day, gray, clock; uniform highp sampler2DArray surf;
void main() {
  vec3 d = normalize(way); float up = max(0., d.y), near = max(0., dot(d, sun)); vec3 deep = mix(haze * .55, haze * vec3(.42, .62, .86), day);
  vec3 col = mix(haze, deep, (1. - exp(-up * 3.6)) * (1. - gray * .8)); col += glow * (pow(near, 6.) * .16 + pow(near, 90.) * .5) * (1. - gray);
  if (d.y > .015) { vec2 p = d.xz / (d.y + .12) * .16 + clock * .0006; float c = textureLod(surf, vec3(p, 0.), 1.).r * .65 + textureLod(surf, vec3(p * 2.7 + .4, 0.), 1.).r * .35; col = mix(col, mix(haze * 1.12, glow * .8 + haze * .5, .35 + .3 * near), smoothstep(.54, .72, c) * smoothstep(.015, .16, d.y) * .55 * (1. - gray)); }
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), m); this.mesh.renderOrder = -100; this.mesh.frustumCulled = false;
  }
  step(haze: THREE.Color, sun: THREE.Color, power: number, at: THREE.Vector3, day: number, gray: number, clock: number) { const u = this.u; u.haze.value.copy(haze); u.glow.value.copy(sun).multiplyScalar(Math.min(1, power / 2.5)); u.sun.value.copy(at).normalize(); u.day.value = day; u.gray.value = gray; u.clock.value = clock; }
}
