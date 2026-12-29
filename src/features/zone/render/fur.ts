// Шерсть. Пасма вже виліплені (`tools/zone_assets/dog.py`), тут лише світло:
// темний корінь, світліший кінчик і небо, що ковзає по чорній спині — без нього
// чорна коргі зливається в пляму.
import { COMMON, FINISH, SKY } from './shaders';

export const FUR_VERTEX = /* glsl */ `
/** rgb — масть під коренем, розділена навпіл. */
attribute vec4 aTint;
varying vec3 vCoat;
/** x — від кореня до кінчика, y — блиск. */
varying vec2 vStrand;
varying vec3 vWorld;
varying vec3 vNormalW;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 coat = aTint.rgb * 2.0;
  vCoat = coat * coat;
  vStrand = uv;
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const FUR_FRAGMENT = /* glsl */ `
varying vec3 vCoat;
varying vec2 vStrand;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
${SKY}
${FINISH}
void main() {
  vec3 view = normalize(vWorld - cameraPosition);
  // Пасмо світимо з боку, на який воно лягло, хоч яким лицем воно до нас.
  vec3 n = normalize(vNormalW);
  float life = lifeAt(vWorld);
  float gloss = vStrand.y;
  float up = n.y * 0.5 + 0.5;
  float grounded = mix(0.55, 1.0, smoothstep(0.0, 0.22, vWorld.y));
  vec3 base = vCoat * mix(0.55, 1.22, vStrand.x);
  float rim = pow(1.0 - max(dot(n, -view), 0.0), 3.0);
  vec3 r = reflect(view, n);

  vec3 still = base * mix(vec3(0.42, 0.47, 0.49), vec3(1.16, 1.26, 1.30), up) * grounded;
  still += quietSky(vec3(0.0, 0.4, 1.0)) * rim * (0.10 + 0.05 * up) * vStrand.x;
  // Око й ніс чорні спереду й дзеркалять небо лише по краю.
  float mirror = gloss * (0.05 + 0.55 * rim);
  still += quietSky(r) * mirror;

  float wrap = max((dot(n, uSunDir) + 0.35) / 1.35, 0.0);
  vec3 alive = base * (mix(vec3(0.42, 0.31, 0.33), vec3(0.50, 0.56, 0.86), up) * grounded + vec3(2.9, 1.8, 0.9) * wrap * wrap);
#ifdef DUSK
  alive = base * (vec3(0.30, 0.34, 0.62) * (0.4 + 0.6 * up) + vec3(3.0, 1.75, 0.80) * (0.25 + 0.75 * wrap) * lifeAt(vWorld)) * grounded;
#elif defined(NIGHT)
  still *= vec3(0.62, 0.74, 0.98);
  alive = base * (vec3(0.42, 0.38, 0.44) * (0.4 + 0.6 * up) + vec3(2.6, 1.6, 0.85) * (0.2 + 0.5 * up) * smoothstep(uBaseLife, 1.0, life)) * grounded;
#endif
  // Проти сонця край шерсті загоряється.
  float back = max(dot(view, uSunDir), 0.0);
  alive += vec3(1.5, 0.86, 0.38) * rim * (0.16 + 0.9 * back * back) * vStrand.x;
  alive += liveSky(r) * mirror + vec3(4.0, 2.8, 1.5) * pow(max(dot(r, uSunDir), 0.0), 60.0) * gloss;

  vec3 c = mix(still, alive, life) + vec3(1.6, 0.86, 0.34) * waveEdge(vWorld) * 0.4;
  gl_FragColor = vec4(finish(c, life), 1.0);
}
`;
