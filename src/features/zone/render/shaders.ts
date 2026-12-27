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

const COMMON = /* glsl */ `
uniform float uTime;
uniform float uLens;
uniform float uBaseLife;
uniform float uDim;
uniform float uWaveGlow;
uniform float uSkyLife;
uniform vec4 uZones[${MAX_ZONES}];
uniform vec3 uSunDir;
uniform vec2 uResolution;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x),
             mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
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

const SKY = /* glsl */ `
vec3 quietSky(vec3 d) {
  float h = max(d.y, 0.0);
  return mix(vec3(0.335, 0.405, 0.415), vec3(0.120, 0.165, 0.190), smoothstep(0.0, 0.75, h));
}
vec3 liveSky(vec3 d) {
  float h = max(d.y, 0.0);
  float toSun = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))) * 0.5 + 0.5;
  vec3 horizon = mix(vec3(0.86, 0.36, 0.24), vec3(1.35, 0.74, 0.27), toSun);
  vec3 middle = mix(vec3(0.46, 0.26, 0.40), vec3(0.72, 0.42, 0.34), toSun);
  vec3 zenith = vec3(0.095, 0.155, 0.36);
  vec3 c = mix(horizon, middle, smoothstep(0.0, 0.26, h));
  return mix(c, zenith, smoothstep(0.14, 0.72, h));
}
vec3 horizonColor(vec3 d, float life) {
  vec3 flat_ = normalize(vec3(d.x, max(d.y, 0.0) * 0.45, d.z));
  return mix(quietSky(flat_), liveSky(flat_), life);
}
`;

const FINISH = /* glsl */ `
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

/** Місце вершини колеса: обід крутиться, кабіни лишаються рівно. */
const WHEEL_VERTEX = /* glsl */ `
#ifdef WHEEL
attribute vec2 aSpin;
uniform float uWheel;
uniform vec4 uHub;
void spin(inout vec3 p, inout vec3 n) {
  if (aSpin.y > 0.5 && aSpin.y < 1.5) {
    float s = sin(uWheel), c = cos(uWheel);
    vec2 r = p.xy - uHub.xy;
    p.xy = uHub.xy + vec2(r.x * c - r.y * s, r.x * s + r.y * c);
    n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
  } else if (aSpin.y > 1.5) {
    float a = aSpin.x + uWheel;
    p.xy += uHub.xy + vec2(cos(a), sin(a)) * uHub.w;
  }
}
#endif
#ifdef GROW
attribute vec3 aPivot;
#endif
`;

export const SURFACE_VERTEX = /* glsl */ `
attribute vec3 color;
/** x — власне світло, y — гойдання вітром, z — іржа (або найменший розмір рослини), w — фаза. */
attribute vec4 aData;
varying vec3 vColor;
varying vec4 vData;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
${WHEEL_VERTEX}
void main() {
  vec3 p = position;
  vec3 n = normal;
#ifdef WHEEL
  spin(p, n);
#endif
#ifdef GROW
  float grown = lifeAt((modelMatrix * vec4(aPivot, 1.0)).xyz);
  float back = grown * grown * (3.0 - 2.0 * grown);
  back += sin(back * 3.14159) * 0.22;
  p = aPivot + (p - aPivot) * mix(aData.z, 1.0, back);
#endif
  vec4 world = modelMatrix * vec4(p, 1.0);
#ifndef DEPTH_ONLY
  float wind = lifeAt(world.xyz) * aData.y;
  world.x += sin(uTime * 1.5 + world.x * 0.35 + world.z * 0.22 + aData.w) * wind;
  world.z += cos(uTime * 1.1 + world.z * 0.31 + aData.w) * wind * 0.6;
#endif
  vColor = color;
  vData = aData;
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const DEPTH_FRAGMENT = /* glsl */ `void main() { gl_FragColor = vec4(1.0); }`;

export const SURFACE_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying vec4 vData;
varying vec3 vWorld;
varying vec3 vNormalW;
uniform sampler2DShadow uShadow;
uniform mat4 uShadowMatrix;
${COMMON}
${SKY}
${FINISH}

float sunlight(vec3 world, vec3 n) {
  vec4 s = uShadowMatrix * vec4(world + n * 0.09, 1.0);
  vec3 c = s.xyz / s.w;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  c.z -= 0.0012;
  const float t = 1.0 / 2048.0;
  return (texture(uShadow, c + vec3(-0.7 * t, -0.3 * t, 0.0))
        + texture(uShadow, c + vec3(0.7 * t, 0.3 * t, 0.0))
        + texture(uShadow, c + vec3(-0.3 * t, 0.7 * t, 0.0))
        + texture(uShadow, c + vec3(0.3 * t, -0.7 * t, 0.0))) * 0.25;
}

void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = -toEye / dist;
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  float life = lifeAt(vWorld);
  float glow = vData.x;
  vec3 base = vColor;
  float wet = 0.0;

#ifdef GROUND
  // Бетонні плити з мохом у швах і калюжами, де стоїть небо.
  float path = 1.0 - smoothstep(26.0, 34.0, max(abs(vWorld.x), abs(vWorld.z + 6.0) * 0.72));
  vec2 slab = vWorld.xz / 2.6;
  slab.x += step(1.0, mod(slab.y, 2.0)) * 0.5;
  vec2 cell = floor(slab), f = abs(fract(slab) - 0.5);
  float tone = hash21(cell + 3.1);
  float large = vnoise(vWorld.xz * 0.16 + 4.0);
  float fine = vnoise(vWorld.xz * 2.3);
  float seam = smoothstep(0.465, 0.494, max(f.x, f.y) + (fine - 0.5) * 0.02);
  float fade = 1.0 - smoothstep(18.0, 55.0, dist);
  vec3 concrete = vec3(0.262, 0.262, 0.246) * (0.80 + tone * 0.30 * fade + (fine - 0.5) * 0.22 * fade + (large - 0.5) * 0.35);
  vec3 moss = vec3(0.105, 0.150, 0.050);
  float mossy = max(seam * 0.85 * fade, smoothstep(0.60, 0.82, large + (fine - 0.5) * 0.25) * 0.75);
  vec3 grass = vec3(0.150, 0.190, 0.062) * (0.7 + fine * 0.6);
  base = mix(grass, mix(concrete, moss, mossy), path);
  wet = smoothstep(0.60, 0.68, vnoise(vWorld.xz * 0.21 + 17.0) + (fine - 0.5) * 0.05) * path;
  base *= 1.0 - wet * 0.5;
#else
  float patchy = vnoise(vWorld.xy * 1.7 + vWorld.z * 1.3) * 0.65 + vnoise(vWorld.zy * 5.3 + vWorld.x) * 0.35;
  #ifndef GROW
  float rust = smoothstep(0.42, 0.72, patchy) * vData.z * mix(1.0, 0.28, life);
  base = mix(base, vec3(0.205, 0.082, 0.034) * (0.6 + patchy), rust);
  // Патьоки знизу догори: бетон і фарба темніють біля землі.
  base *= mix(0.74, 1.0, smoothstep(0.0, 2.2, vWorld.y + patchy * 0.8));
  #endif
#endif

  float grey = dot(base, vec3(0.30, 0.59, 0.11));

  // ── Тихо: рівне сіре небо, без сонця. ──
  float up = n.y * 0.5 + 0.5;
  vec3 still = mix(vec3(grey) * vec3(0.92, 1.0, 1.04), base, 0.34);
  still *= 1.0 - 0.72 * step(0.01, glow);
  still *= mix(vec3(0.42, 0.47, 0.49), vec3(1.16, 1.28, 1.32), up) * 0.92;

  // ── Живе: низьке сонце, довгі тіні, тепле небо. ──
  vec3 lit = vec3(0.0);
  if (life > 0.001) {
    float facing = dot(n, uSunDir);
    #ifdef GROW
    float direct = clamp(facing * 0.6 + 0.4, 0.0, 1.0);
    #else
    float direct = max(facing, 0.0);
    #endif
    float open = direct > 0.0 ? sunlight(vWorld, n) : 0.0;
    vec3 ambient = mix(vec3(0.42, 0.31, 0.33), vec3(0.50, 0.56, 0.86), up);
    vec3 half_ = normalize(uSunDir - view);
    float gloss = pow(max(dot(n, half_), 0.0), 28.0) * 0.35 * open;
    lit = base * 1.08 * (ambient + vec3(3.15, 1.86, 0.86) * direct * open) + vec3(1.0, 0.66, 0.34) * gloss;
    float twinkle = 0.78 + 0.22 * sin(uTime * 2.6 + vData.w);
    lit += vColor * glow * twinkle;
  }

  vec3 c = mix(still, lit, life);

#ifdef GROUND
  if (wet > 0.0) {
    vec3 r = reflect(view, normalize(vec3((fine - 0.5) * 0.03 * life, 1.0, (large - 0.5) * 0.03 * life)));
    float fresnel = 0.10 + 0.90 * pow(1.0 - max(-view.y, 0.0), 4.0);
    c = mix(c, mix(quietSky(r), liveSky(r), life) * 0.92, wet * fresnel);
  }
#endif

  // Туман: тихий — близька стіна, живий — золотий серпанок удалині.
  float low = exp(-max(vWorld.y, 0.0) * 0.045);
  float thick = 1.0 - exp(-pow(dist * 0.0205, 1.55) * mix(0.62, 1.0, low));
  float thin = 1.0 - exp(-pow(dist * 0.0068, 1.4) * mix(0.55, 1.0, low));
  c = mix(c, horizonColor(view, life), mix(thick, thin, life));

  c += vec3(1.6, 0.86, 0.34) * waveEdge(vWorld);
  gl_FragColor = vec4(finish(c, life), 1.0);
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
${COMMON}
${SKY}
${FINISH}
void main() {
  vec3 d = normalize(vDir);
  float life = max(uLens, uSkyLife);
  vec3 still = quietSky(d);
  // Сонце за туманом: блідий круг, на який можна дивитись.
  float s = dot(d, uSunDir);
  still += vec3(0.15, 0.17, 0.165) * smoothstep(0.90, 1.0, s);
  vec3 live = still;
  if (life > 0.001) {
    live = liveSky(d);
    vec2 plane = d.xz / (max(d.y, 0.0) + 0.16);
    float drift = uTime * 0.012;
    float cloud = vnoise(plane * vec2(1.1, 2.6) + drift) * 0.55
                + vnoise(plane * vec2(2.7, 6.1) - drift * 1.4) * 0.30
                + vnoise(plane * vec2(6.0, 13.0) + drift) * 0.15;
    float cover = smoothstep(0.50, 0.78, cloud) * smoothstep(0.02, 0.20, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y) * 0.6);
    vec3 cloudColor = mix(vec3(0.92, 0.42, 0.34), vec3(1.7, 1.05, 0.55), smoothstep(-0.4, 0.9, s));
    live = mix(live, cloudColor, cover * 0.62);
    live += vec3(1.5, 0.80, 0.30) * pow(max(s, 0.0), 9.0) * 0.55;
    live += vec3(6.0, 4.2, 2.2) * smoothstep(0.9972, 0.9986, s);
  }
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
  a *= mix(0.60, 0.07, life);
  vec3 view = normalize(vWorld - cameraPosition);
  vec3 c = horizonColor(view, life) * mix(1.12, 1.18, life);
  gl_FragColor = vec4(finish(c, life), a);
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
  vec3 c = mix(vec3(0.055, 0.066, 0.068), vec3(0.21, 0.120, 0.050), life);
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
${WHEEL_VERTEX}
void main() {
  vec3 p = position;
  vec3 n = vec3(0.0);
#ifdef WHEEL
  spin(p, n);
#endif
  vec4 world = modelMatrix * vec4(p, 1.0);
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
