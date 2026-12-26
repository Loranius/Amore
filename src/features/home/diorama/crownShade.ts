// ============================================================
// Тінь крони на траві (ADR-0289).
// ------------------------------------------------------------
// Крона — кілька куль, тож тінь рахується точно й без карти тіней: чи
// перетинає промінь до світла якусь із куль. Сонячні плями в тіні — поле
// шуму, що повільно йде з вітром. Коштує цикл по кулях лише там, де трава.
// ============================================================
import * as THREE from 'three';

/** Куля крони в одиницях сцени: x, y, z, радіус. */
export type CrownSphere = readonly [number, number, number, number];

/** Більше куль за це на траві вже не розрізнити. */
export const CROWN_SPHERES = 20;

/** Найбільші кулі; порожні місця — нульового радіуса. */
export function crownUniform(spheres: readonly CrownSphere[]): THREE.Vector4[] {
  const largest = [...spheres].sort((a, b) => b[3] - a[3]).slice(0, CROWN_SPHERES);
  return Array.from({ length: CROWN_SPHERES }, (_, i) => new THREE.Vector4(...(largest[i] ?? [0, 0, 0, 0])));
}

export const CROWN_SHADE_GLSL = /* glsl */ `
  uniform vec4 uCrown[${CROWN_SPHERES}];
  uniform vec3 uCrownTint;
  float crownNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)),
      dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
    return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
  }
  vec3 crownShade(vec3 c, vec3 at, vec3 key, float time) {
    float shade = 0.0;
    for (int k = 0; k < ${CROWN_SPHERES}; k++) {
      if (uCrown[k].w <= 0.0) break;
      vec3 to = uCrown[k].xyz - at;
      float along = dot(to, key);
      if (along < 0.0) continue;
      shade = max(shade, 1.0 - smoothstep(0.62, 1.12, length(to - key * along) / uCrown[k].w));
    }
    vec2 drift = vec2(sin(time * 0.5), cos(time * 0.37)) * 0.05;
    float sun = smoothstep(0.56, 0.74, crownNoise((at.xz + drift) * 11.0));
    return mix(c, c * uCrownTint, shade * (1.0 - 0.75 * sun));
  }
`;

export const crownShadeTint = (night: boolean) => new THREE.Color(night ? '#7d93a3' : '#8fa6a0');
