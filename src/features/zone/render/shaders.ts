// Одне світло на всю гру.
// ------------------------------------------------------------
// Світ існує у двох станах одночасно: тихий (холодний туман, вицвілий колір,
// ніщо не рухається) і живий (низьке тепле сонце, вогні, вітер). Який із них
// видно в точці, вирішує `lifeAt`: у видошукачі — живий завжди, надворі —
// лише там, куди вже докотилась хвиля від зробленого кадру.
//
// Постобробки нема навмисно. Bloom і ACES через HalfFloat-цілі вже давали
// білий екран на пристрої власника (ADR-0007, ADR-0173), та й зайвий
// повноекранний прохід коштує кадрів. Зерно, віньєтка й тон рахуються тут,
// у тому самому фрагменті; сяйво ламп — ореолами (`halo`).

export const MAX_ZONES = 4;

export const COMMON = /* glsl */ `
uniform float uTime;
uniform float uLens;
uniform float uBaseLife;
uniform float uDim;
uniform float uWaveGlow;
uniform float uSkyLife;
uniform vec4 uZones[${MAX_ZONES}];
/** Скільки ще рухається межа кожної зони: 1 — біжить, 0 — стала. */
uniform float uStir[${MAX_ZONES}];
/** У скільки разів межа тут дрібніша за вуличну: і край, і сяйво на ньому. */
uniform float uSeam;
/** Вище за це мала пляма не сягає, метрів: стеля чекає на велику хвилю. */
uniform float uLid;
uniform vec3 uSunDir;
uniform vec2 uResolution;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
/**
 * Випадкове число вузла сітки. Саме цілими: спільний кут двох клітинок кожна
 * рахує по-своєму (i + 1 проти i), і дробовий хеш на частині телефонів давав їм
 * різне — шум рвався рівними лініями. Цілі всюди однакові.
 */
float knot(vec2 cell) {
  uvec2 q = uvec2(ivec2(cell)) * uvec2(1597334677u, 3812015801u);
  uint n = q.x ^ q.y;
  n = (n ^ (n >> 15)) * 2246822519u;
  n = (n ^ (n >> 13)) * 3266489917u;
  return float((n ^ (n >> 16)) >> 8) / 16777216.0;
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(knot(i), knot(i + vec2(1, 0)), f.x),
             mix(knot(i + vec2(0, 1)), knot(i + vec2(1, 1)), f.x), f.y);
}

/** 0 — тихо, 1 — живе. */
float lifeAt(vec3 p) {
  float life = max(uLens, uBaseLife);
  for (int i = 0; i < ${MAX_ZONES}; i++) {
    float r = uZones[i].w;
    if (r > 0.0) life = max(life, 1.0 - smoothstep(r - 7.0, r, distance(p, uZones[i].xyz)));
  }
  return life;
}
/** Тепла кромка хвилі, що біжить від кадру. */
float waveEdge(vec3 p) {
  float edge = 0.0;
  for (int i = 0; i < ${MAX_ZONES}; i++) {
    float r = uZones[i].w;
    if (r > 0.0) edge = max(edge, exp(-abs(distance(p, uZones[i].xyz) - r + 3.0) * 0.55));
  }
  return edge * uWaveGlow * (1.0 - uLens);
}
`;

export const SKY = /* glsl */ `
vec3 quietSky(vec3 d) {
  float h = max(d.y, 0.0);
#ifdef NIGHT
  return mix(vec3(0.034, 0.050, 0.082), vec3(0.010, 0.017, 0.038), smoothstep(0.0, 0.6, h));
#endif
  return mix(vec3(0.505, 0.545, 0.555), vec3(0.300, 0.340, 0.365), smoothstep(0.0, 0.8, h));
}
vec3 liveSky(vec3 d) {
  float h = max(d.y, 0.0);
#ifdef DUSK
  // Сонце щойно сіло: над обрієм ще жарина, вище — синє, що густішає на очах.
  float west = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))) * 0.5 + 0.5;
  vec3 ember = mix(vec3(0.085, 0.085, 0.165), vec3(0.62, 0.235, 0.115), west * west * west);
  vec3 violet = mix(vec3(0.040, 0.058, 0.135), vec3(0.150, 0.092, 0.170), west * west);
  return mix(mix(ember, violet, smoothstep(0.0, 0.22, h)), vec3(0.010, 0.020, 0.062), smoothstep(0.12, 0.62, h));
#elif defined(NIGHT)
  // Місто внизу ще не спить: над обрієм його світло.
  return mix(vec3(0.074, 0.070, 0.092), vec3(0.010, 0.018, 0.048), smoothstep(0.0, 0.42, h));
#else
  float toSun = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))) * 0.5 + 0.5;
  vec3 horizon = mix(vec3(0.62, 0.50, 0.42), vec3(1.12, 0.74, 0.36), toSun);
  vec3 middle = mix(vec3(0.27, 0.36, 0.50), vec3(0.46, 0.44, 0.46), toSun);
  vec3 zenith = vec3(0.070, 0.165, 0.40);
  vec3 c = mix(horizon, middle, smoothstep(0.0, 0.26, h));
  return mix(c, zenith, smoothstep(0.14, 0.72, h));
#endif
}
vec3 horizonColor(vec3 d, float life) {
  vec3 flat_ = normalize(vec3(d.x, max(d.y, 0.0) * 0.45, d.z));
  return mix(quietSky(flat_), liveSky(flat_), life);
}
`;

/** Сонячна сітка, яку вода кидає на дно, а від неї — на стелю. */
export const RIPPLES = /* glsl */ `
float ripples(vec2 p, float time) {
  vec2 q = p;
  float sum = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    q += vec2(sin(q.y * 1.7 + time * (0.9 + k * 0.2) + k * 2.1), cos(q.x * 1.9 - time * (0.7 + k * 0.25) + k)) * 0.42;
    sum += 1.0 / (0.12 + abs(sin(q.x * 1.45 + k) + cos(q.y * 1.3 - k)));
  }
  return min(sum * 0.11, 1.6);
}
`;

export const FINISH = /* glsl */ `
vec3 finish(vec3 c, float life) {
  c *= mix(1.0, uDim, 1.0 - uLens);
  c = max(c, 0.0);
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  // Плівка: тіні тихого світу трохи сині, живого — трохи теплі.
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c += mix(vec3(-0.012, 0.004, 0.014), vec3(0.018, 0.004, -0.012), life) * (1.0 - l);
  vec2 q = gl_FragCoord.xy / uResolution - 0.5;
  c *= 1.0 - dot(q, q) * 0.55 * (1.0 - uLens);
  // Зерно стрибає 12 разів на секунду, як кадр плівки, а не як шум екрана.
  vec2 g = floor(gl_FragCoord.xy) + mod(floor(uTime * 12.0), 64.0) * vec2(37.0, 17.0);
  float grain = fract(52.9829189 * fract(dot(g, vec2(0.06711056, 0.00583715)) + hash21(g * 0.37))) - 0.5;
  return c + grain * mix(0.062, 0.036, life) * (1.0 - l * 0.6);
}
`;

export const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`;

export const SKY_FRAGMENT = /* glsl */ `
varying vec3 vDir;
/** Панорама хмар: лише щільність, колір дає кожен світ свій. */
uniform sampler2D uClouds;
${COMMON}
${SKY}
${FINISH}
void main() {
  vec3 d = normalize(vDir);
  float life = max(uLens, uSkyLife);
  float s = dot(d, uSunDir);
  // Хмари лежать стелею: над головою великі, до обрію — тоншими смугами.
  vec2 at = d.xz / (max(d.y, 0.0) + 0.16) * 0.085;
  at.x += uTime * 0.0007 * life;
  // Сусідні пікселі біля обрію беруть далекі точки стелі — дрібний рівень їх згладжує.
  float cloud = textureLod(uClouds, at * vec2(1.0, 4.0), 2.5 * (1.0 - smoothstep(0.0, 0.3, d.y))).g;
  float veil = smoothstep(0.0, 0.16, d.y);
  vec3 still = quietSky(d) * mix(1.0, 0.62 + 0.78 * cloud, veil * 0.85);
  still += vec3(0.16, 0.17, 0.165) * smoothstep(0.86, 1.0, s);
  vec3 live = still;
#ifdef NIGHT
  // Місяць на місці сонця: повний, з темними морями й тихим вінцем, хмари пливуть поверх.
  live = liveSky(d);
  still = quietSky(d);
  float veiled = smoothstep(0.50, 0.84, cloud) * veil;
  vec2 dome = d.xz / (d.y + 0.35) * 46.0;
  vec2 cell = floor(dome);
  float star = step(0.94, knot(cell + 300.0)) * smoothstep(0.16, 0.0, length(fract(dome) - 0.5 - 0.28 * (vec2(knot(cell + 700.0), knot(cell + 900.0)) - 0.5)));
  float disc = smoothstep(0.99905, 0.99925, s);
  float seas = 0.74 + 0.26 * smoothstep(0.35, 0.65, vnoise((d.xy - uSunDir.xy) * 95.0 + 5.0));
  vec3 lights = vec3(0.75, 0.80, 1.0) * star * (0.45 + 0.30 * sin(uTime * 1.3 + knot(cell) * 40.0)) * smoothstep(0.04, 0.30, d.y) * (1.0 - disc)
    + vec3(0.95, 1.00, 1.05) * disc * seas + vec3(0.16, 0.21, 0.32) * pow(max(s, 0.0), 60.0);
  vec3 passing = vec3(0.040, 0.052, 0.082) + vec3(0.22, 0.27, 0.36) * pow(max(s, 0.0), 14.0);
  live = mix(live + lights, passing, veiled * 0.75);
  still = mix(still + lights * 0.8, passing * 0.8, veiled * 0.85);
#elif defined(DUSK)
  live = liveSky(d);
  vec3 dimCloud = mix(vec3(0.030, 0.036, 0.075), vec3(0.42, 0.165, 0.130), pow(max(dot(d, uSunDir) * 0.5 + 0.5, 0.0), 4.0));
  float veiled = smoothstep(0.50, 0.84, cloud) * veil;
  live = mix(live, dimCloud, veiled * 0.7);
  // Зорі: рідкі, рівні й ледь тремтять; хмара їх ховає.
  vec2 dome = d.xz / (d.y + 0.35) * 46.0;
  vec2 cell = floor(dome);
  float star = step(0.955, knot(cell + 300.0));
  float shine = smoothstep(0.16, 0.0, length(fract(dome) - 0.5 - 0.28 * (vec2(knot(cell + 700.0), knot(cell + 900.0)) - 0.5)));
  live += vec3(0.75, 0.80, 1.0) * star * shine * (0.45 + 0.30 * sin(uTime * 1.3 + knot(cell) * 40.0)) * smoothstep(0.10, 0.42, d.y) * (1.0 - veiled);
#else
  if (life > 0.001) {
    live = liveSky(d);
    float cover = smoothstep(0.46, 0.80, cloud) * veil;
    vec3 cloudColor = mix(vec3(0.74, 0.62, 0.60), vec3(1.45, 1.08, 0.74), smoothstep(-0.5, 0.9, s));
    live = mix(live, cloudColor * (0.72 + 0.5 * cloud), cover * 0.75);
    live += vec3(1.5, 0.80, 0.30) * pow(max(s, 0.0), 9.0) * 0.55;
    live += vec3(6.0, 4.2, 2.2) * smoothstep(0.9972, 0.9986, s);
  }
#endif
  gl_FragColor = vec4(finish(mix(still, live, life), life), 1.0);
}
`;

/** Прошарки туману: широкі картки, розвернуті до камери. */
export const MIST_VERTEX = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aCard;
varying vec2 vUv2;
varying vec3 vWorld;
varying float vSeed;
${COMMON}
void main() {
  vec3 center = aCenter;
  center.x += sin(uTime * 0.05 + aCard.z * 6.0) * 2.4;
  vec3 forward = normalize(vec3(cameraPosition.x - center.x, 0.0, cameraPosition.z - center.z));
  vec3 right = vec3(forward.z, 0.0, -forward.x);
  vec3 world = center + right * position.x * aCard.x + vec3(0.0, position.y * aCard.y, 0.0);
  vUv2 = position.xy * 2.0;
  vWorld = world;
  vSeed = aCard.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const MIST_FRAGMENT = /* glsl */ `
varying vec2 vUv2;
varying vec3 vWorld;
varying float vSeed;
${COMMON}
${SKY}
${FINISH}
void main() {
  float life = lifeAt(vWorld);
  float dist = distance(vWorld, cameraPosition);
  float shape = smoothstep(1.0, 0.1, length(vUv2));
  float billow = vnoise(vUv2 * vec2(2.4, 1.6) + vSeed * 31.0 + uTime * 0.045) * 0.65
               + vnoise(vUv2 * vec2(5.1, 3.4) - vSeed * 17.0 - uTime * 0.03) * 0.35;
  float a = shape * smoothstep(0.22, 0.85, billow) * smoothstep(1.5, 9.0, dist);
  a *= mix(0.30, 0.05, life);
  vec3 view = normalize(vWorld - cameraPosition);
  vec3 c = horizonColor(view, life) * mix(1.12, 1.18, life);
  gl_FragColor = vec4(finish(c, life), a);
}
`;

/** Пара з бляшаного комина: клуб росте, відпливає за вітром і міняє колір з кожним новим подихом. */
export const STEAM_VERTEX = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aCard;
varying vec2 vUv2;
varying vec3 vWorld;
varying float vAge;
varying float vTurn;
${COMMON}
void main() {
  float breath = uTime * 0.16 + aCard.z;
  vAge = fract(breath);
  vTurn = floor(breath) + floor(aCard.z * 7.0);
  vec3 center = aCenter + vec3(vAge * vAge * 1.5, vAge * 2.6, vAge * 0.5);
  vec3 forward = normalize(cameraPosition - center);
  vec3 right = normalize(vec3(forward.z, 0.0, -forward.x));
  vec3 world = center + (right * position.x + cross(forward, right) * position.y) * aCard.x * (0.35 + 1.5 * vAge);
  vUv2 = position.xy * 2.0;
  vWorld = world;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const STEAM_FRAGMENT = /* glsl */ `
varying vec2 vUv2;
varying vec3 vWorld;
varying float vAge;
varying float vTurn;
${COMMON}
${FINISH}
void main() {
  float body = smoothstep(1.0, 0.15, length(vUv2) + 0.35 * (vnoise(vUv2 * 2.2 + vTurn * 5.0 + uTime * 0.2) - 0.5));
  float a = body * smoothstep(0.0, 0.12, vAge) * smoothstep(1.0, 0.35, vAge) * 0.62;
  float which = mod(vTurn, 3.0);
  vec3 c = which < 0.5 ? vec3(0.26, 0.60, 0.96) : which < 1.5 ? vec3(0.44, 0.76, 1.0) : vec3(0.16, 0.46, 0.88);
  gl_FragColor = vec4(finish(c * (0.72 + 0.3 * vUv2.y), 1.0), a);
}
`;

/** Промені сонця: довгі смуги вздовж його напрямку, розвернуті до камери. */
export const SHAFT_VERTEX = /* glsl */ `
attribute vec3 aCenter;
attribute vec4 aCard;
varying vec2 vUv2;
varying vec3 vWorld;
varying float vSeed;
${COMMON}
void main() {
  vec3 toEye = normalize(cameraPosition - aCenter);
  vec3 side = normalize(cross(uSunDir, toEye));
  vec3 world = aCenter + side * position.x * aCard.x + uSunDir * position.y * aCard.y;
  vUv2 = position.xy * 2.0;
  vWorld = world;
  vSeed = aCard.z;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const SHAFT_FRAGMENT = /* glsl */ `
varying vec2 vUv2;
varying vec3 vWorld;
varying float vSeed;
${COMMON}
void main() {
  float life = lifeAt(vWorld);
  float across = 1.0 - abs(vUv2.x);
  across = across * across * (3.0 - 2.0 * across);
  float along = smoothstep(-1.0, -0.4, vUv2.y) * smoothstep(1.0, 0.1, vUv2.y);
  float dust = 0.72 + 0.28 * vnoise(vec2(vUv2.x * 2.0 + vSeed * 9.0, vUv2.y * 3.0 + uTime * 0.06));
  float near = smoothstep(2.0, 12.0, distance(vWorld, cameraPosition));
  vec3 c = mix(vec3(0.0), vec3(0.16, 0.092, 0.038), life);
  c *= mix(1.0, uDim, 1.0 - uLens);
  gl_FragColor = vec4(c * across * along * dust * near, 1.0);
}
`;

/** Ореоли ламп і тепла порошинка в повітрі — те, що інакше робив би Bloom. */
export const HALO_VERTEX = /* glsl */ `
attribute vec3 color;
/** x — розмір у метрах, y — фаза, z — сила, w — 1 для пилинок, що пливуть. */
attribute vec4 aHalo;
uniform float uPointScale;
varying vec3 vColor;
varying float vPower;
${COMMON}
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  if (aHalo.w > 0.5) {
    world.x += sin(uTime * 0.31 + aHalo.y * 5.0) * 1.3;
    world.y += sin(uTime * 0.23 + aHalo.y * 9.0) * 0.8;
    world.z += cos(uTime * 0.27 + aHalo.y * 7.0) * 1.3;
  }
  float life = lifeAt(world.xyz);
  float twinkle = 0.78 + 0.22 * sin(uTime * 2.6 + aHalo.y);
  if (aHalo.w > 0.5) twinkle = 0.45 + 0.55 * sin(uTime * 1.1 + aHalo.y * 13.0);
  vec4 view = viewMatrix * world;
  float dist = max(-view.z, 0.1);
  vColor = color;
  vPower = life * life * aHalo.z * max(twinkle, 0.0) * mix(1.0, uDim, 1.0 - uLens) * exp(-dist * 0.006);
  gl_Position = projectionMatrix * view;
  gl_PointSize = vPower > 0.004 ? clamp(aHalo.x * uPointScale / dist, 1.0, 220.0) : 0.0;
}
`;

export const HALO_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vPower;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float soft = (1.0 - d) * (1.0 - d);
  gl_FragColor = vec4(vColor * vPower * (soft * 0.55 + pow(1.0 - d, 6.0) * 0.8), 1.0);
}
`;

/** Ластівки: їх у тихому місті нема, вони прилітають разом зі світлом. */
export const BIRD_VERTEX = /* glsl */ `
/** x — радіус кола, y — висота, z — фаза, w — швидкість. */
attribute vec4 aOrbit;
uniform vec3 uFlock;
varying float vLife;
varying vec3 vWorld;
${COMMON}
void main() {
  float a = aOrbit.z + uTime * aOrbit.w;
  float wobble = sin(uTime * 0.4 + aOrbit.z * 3.0);
  vec3 center = uFlock + vec3(cos(a) * aOrbit.x, aOrbit.y + wobble * 1.4, sin(a) * aOrbit.x * 0.7);
  float life = lifeAt(center);
  vec3 p = position;
  float flap = sin(uTime * 9.0 + aOrbit.z * 11.0) * smoothstep(-0.3, 0.5, sin(uTime * 0.7 + aOrbit.z * 5.0));
  p.y += abs(p.x) * flap * 0.75;
  float heading = a + 1.5708;
  float s = sin(heading), c = cos(heading);
  p = vec3(p.x * s + p.z * c, p.y, -p.x * c + p.z * s);
  vec3 world = center + p * life;
  vWorld = world;
  vLife = life;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

export const BIRD_FRAGMENT = /* glsl */ `
varying float vLife;
varying vec3 vWorld;
${COMMON}
${SKY}
${FINISH}
void main() {
  if (vLife < 0.02) discard;
  vec3 view = vWorld - cameraPosition;
  float dist = length(view);
  vec3 c = mix(vec3(0.030, 0.030, 0.050), horizonColor(view / dist, 1.0), 1.0 - exp(-dist * 0.006));
  gl_FragColor = vec4(finish(c, 1.0), 1.0);
}
`;

/** Тінь-пляма під предметом: у тумані сонця нема, а стояти на землі треба. */
export const CONTACT_VERTEX = /* glsl */ `
attribute vec2 aDisc;
varying vec2 vDisc;
varying vec3 vWorld;
void main() {
  vDisc = aDisc;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const CONTACT_FRAGMENT = /* glsl */ `
varying vec2 vDisc;
varying vec3 vWorld;
void main() {
  float d = length(vDisc);
  float a = smoothstep(1.0, 0.15, d) * 0.55 * exp(-distance(vWorld, cameraPosition) * 0.028);
  gl_FragColor = vec4(0.02, 0.028, 0.035, a);
}
`;
