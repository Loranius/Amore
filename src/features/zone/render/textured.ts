// Матеріали з фактурою й запеченим світлом.
// ------------------------------------------------------------
// Карту світла пораховано наперед (`tools/zone_assets/scene.py`): червоний —
// скільки неба бачить точка, зелений — скільки сонця, синій — скільки відбили
// сусіди. Тихий світ бере лише небо, живий — усі три зі своїми кольорами. Тож
// тіні тут справжні, м'які й нічого не коштують телефону щокадру.
//
// Міст два: занедбане (`NOW`) і те саме цілим (`THEN`). Видошукач бачить лише
// ціле, тихе місто — лише занедбане, тож за прохід малюється одне. Обидва разом
// потрібні, тільки поки між ними лежить межа (`CUT`): тоді кожне відкидає
// чужий бік. Без межі `discard` у шейдері нема навмисно — він забирає в
// телефона дешеве відсіювання закритих пікселів.
import { COMMON, FINISH, MAX_ZONES, RIPPLES, SKY } from './shaders';

/** Туман обох світів: тихий ховає далекі квартали, живий — золотить їх. */
export const HAZE = /* glsl */ `
vec3 haze(vec3 c, vec3 view, float dist, float height, float life) {
  float low = exp(-max(height, 0.0) * 0.022);
  float thick = 1.0 - exp(-pow(dist * 0.0038, 1.5) * mix(0.72, 1.0, low));
  float thin = 1.0 - exp(-pow(dist * 0.0030, 1.5) * mix(0.6, 1.0, low));
  return mix(c, horizonColor(view, life), mix(thick, thin, life));
}
`;

export const EPOCH = /* glsl */ `
/** Наскільки край плями тут далі чи ближче за рівне коло, метрів. */
float roughAt(vec3 p) {
  p *= uSeam;
  return ((vnoise(p.xz * 0.9 + p.y * 0.7) - 0.5) * 3.0 + (vnoise(p.xz * 3.1 - p.y * 2.3) - 0.5) * 0.9) / uSeam;
}
/** Більше нуля — тут уже стоїть місто, яким воно було. Край рваний, як у плями на папері. */
float wholeAt(vec3 p) {
  float whole = -99.0;
  float rough = roughAt(p) - max(p.y - uLid, 0.0) * 4.0;
  for (int i = 0; i < ${MAX_ZONES}; i++) {
    if (uZones[i].w > 0.0) whole = max(whole, uZones[i].w - 3.5 - distance(p, uZones[i].xyz) + rough);
  }
  return whole;
}
/**
 * Річ із коренем не ріжеться: вона цілком там, де корінь. Поки межа біжить, річ
 * виростає; коли межа стала — або стоїть уся, або її нема, без недорослих.
 */
float standsAt(vec3 root) {
  float whole = -99.0;
  float soft = 0.0;
  float rough = roughAt(root) - max(root.y - uLid, 0.0) * 4.0;
  for (int i = 0; i < ${MAX_ZONES}; i++) {
    if (uZones[i].w <= 0.0) continue;
    float here = uZones[i].w - 3.5 - distance(root, uZones[i].xyz) + rough;
    if (here > whole) { whole = here; soft = uStir[i]; }
  }
  float edge = max(1.6 * soft, 0.001);
  return smoothstep(-edge, edge, whole);
}
`;

/** Лише для фрагментів: чуже місто відкидаємо, своє має сталу міру життя. */
export const OWN_LIFE = /* glsl */ `
#ifdef ROOTED
varying float vRooted;
#endif
float seam = 0.0;
float ownLife(vec3 p) {
#ifdef CUT
  #ifdef ROOTED
  // Річ із коренем уже вирішила за себе у вершинах: різати її не можна.
  if (vRooted < 0.5) {
  #else
  {
  #endif
    float whole = wholeAt(p);
  #ifdef THEN
    if (whole <= 0.0) discard;
  #else
    if (whole > 0.0) discard;
  #endif
    seam = exp(-abs(whole) * 2.6 * uSeam) * 0.42;
  }
#endif
#if defined(THEN)
  return 1.0;
#elif defined(NOW)
  return 0.0;
#else
  return lifeAt(p);
#endif
}
vec3 seamGlow(vec3 p) {
  return vec3(1.6, 0.86, 0.34) * (waveEdge(p) + seam);
}
`;

const LIT = /* glsl */ `
#ifdef DUSK
/** Чи вже засвітилось тут: вогні йдуть за гравчинею. Ледь тліють вони й до того. */
float lampsAt(vec3 p) {
  return 0.10 + 0.90 * lifeAt(p);
}
#endif
/** Світло точки: l.r — небо, l.g — сонце, l.b — відбите. */
vec3 litBy(vec3 base, vec3 l, float life) {
  float grey = dot(base, vec3(0.30, 0.59, 0.11));
  vec3 still = mix(vec3(grey) * vec3(0.95, 1.0, 1.02), base, 0.80) * vec3(1.10, 1.14, 1.14) * (l.r * 1.0 + 0.03);
#ifdef DUSK
  // Вечір: зелений канал — лампи, а не сонце; небо лишає тільки синю тінь.
  return base * (vec3(0.070, 0.092, 0.205) * l.r + vec3(2.35, 1.30, 0.54) * l.g + vec3(1.5, 0.80, 0.36) * l.b);
#endif
#ifdef NIGHT
  // Ніч: у зеленому каналі місяць, у синьому — лампи. Тиха кімната має лише місяць і небо.
  still = mix(vec3(grey), base, 0.62) * (vec3(0.44, 0.60, 0.92) * l.r + vec3(1.00, 1.35, 1.95) * l.g + vec3(0.78, 0.86, 1.05) * l.b + vec3(0.030, 0.038, 0.055));
  return mix(still, base * (vec3(0.10, 0.14, 0.27) * l.r + vec3(0.50, 0.68, 1.05) * l.g + vec3(2.55, 1.56, 0.78) * l.b), life);
#endif
  vec3 alive = base * (vec3(0.40, 0.50, 0.76) * l.r + vec3(2.25, 1.55, 0.86) * l.g + vec3(1.3, 0.90, 0.54) * l.b);
  return mix(still, alive, life);
}
`;

export const TEXTURED_VERTEX = /* glsl */ `
attribute vec4 aTint;
attribute vec2 aLight;
varying vec4 vTint;
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
#ifdef ROOTED
/** xy — корінь на землі (x і z гри), z — чи є він у цієї вершини. */
attribute vec3 aStand;
varying float vRooted;
${EPOCH}
#endif
#ifdef CABIN
/** Кабіна висить рівно: обід несе її по колу, а не крутить. */
attribute float aAngle;
uniform float uWheel;
uniform float uRim;
#endif
void main() {
  vec3 p = position;
  vec3 n = normal;
#ifdef CABIN
  p.xy += vec2(cos(aAngle + uWheel), sin(aAngle + uWheel)) * uRim;
#endif
#ifdef ROOTED
  vRooted = aStand.z;
  #ifdef CUT
  if (aStand.z > 0.5) {
    vec3 root = vec3(aStand.x, 0.0, aStand.y);
    #ifdef THEN
    p = root + (p - root) * standsAt(root);
    #else
    p = root + (p - root) * (1.0 - standsAt(root));
    #endif
  }
  #endif
#endif
  vec4 world = modelMatrix * vec4(p, 1.0);
  vTint = vec4(aTint.rgb * 2.0, aTint.a);
  vUv = uv;
  vLight = aLight;
  vWorld = world.xyz;
  vNormalW = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const TEXTURED_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uLight;
/** Фарба поверх вершинного тону: одна сітка колеса служить обом містам. */
uniform vec3 uPaint;
varying vec4 vTint;
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
${SKY}
${HAZE}
${FINISH}
${EPOCH}
${OWN_LIFE}
${LIT}
#ifdef RIPPLED
${RIPPLES}
#endif
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = -toEye / dist;
  float life = ownLife(vWorld);
  vec4 map = texture2D(uMap, vUv);
#ifdef FRESH
  // Свіжа фарба: від іржавого тону лишається тільки те, де деталь світліша чи темніша.
  vec3 base = map.rgb * uPaint * mix(1.0, clamp(dot(vTint.rgb, vec3(0.67)), 0.0, 1.3), 0.35);
#else
  vec3 base = map.rgb * vTint.rgb * uPaint;
#endif
#ifndef FLAT
  // Та сама фактура, розтягнута всемеро: плитка перестає вгадуватись здалеку.
  float broad = texture2D(uMap, vUv * 0.143 + 0.37).g / max(textureLod(uMap, vec2(0.5), 12.0).g, 0.02);
  base *= mix(1.0, broad, 0.55);
#endif
  float glow = vTint.a;
#ifdef BAKED
  vec3 l = texture2D(uLight, vLight).rgb;
  l *= l;
  l.b *= 0.5;
#elif defined(LIT_VERTICES)
  // Відбите вже додано до неба; тут воно лише трохи зігріває тінь.
  vec3 l = vec3(vLight, 0.12 * vLight.x);
#else
  vec3 n = normalize(vNormalW);
  if (!gl_FrontFacing) n = -n;
  float up = n.y * 0.5 + 0.5;
  vec3 l = vec3(mix(0.42, 1.0, up) * mix(0.72, 1.0, smoothstep(0.0, 5.0, vWorld.y)), max(dot(n, uSunDir), 0.0), 0.10 * (1.0 - up));
#endif
#ifdef DUSK
  #ifndef BAKED
    #ifdef FRESH
  // Колесо сяє від власних вогнів: знизу й з лиця тепліше, верхні грані лишаються в синьому.
  l = vec3(0.8, 0.07 + 0.20 * (0.5 - 0.5 * n.y) + 0.15 * abs(dot(n, view)), 0.05);
    #elif defined(GUEST)
  // Гості перед колесом: гірлянди світять у лице, а колесо обводить край.
  l = vec3(0.85, 0.05 + 0.40 * pow(0.5 + 0.5 * dot(n, normalize(vec3(0.30, 0.62, 0.72))), 2.0) + 0.30 * pow(1.0 - max(dot(n, -view), 0.0), 3.0), 0.05);
    #elif !defined(LIT_VERTICES)
  l.gb = vec2(0.0);
    #endif
  #endif
  l.gb *= lampsAt(vWorld);
#endif
#if defined(NIGHT) && defined(LIT_VERTICES)
  l.b = 0.45 * l.r;
#elif defined(NIGHT) && !defined(BAKED)
  // Кімната лежить по від'ємний бік вікон. Надворі світло ламп дістає лише те, що дивиться в шибку зблизька.
  float room_ = 1.0 - smoothstep(0.10, 0.20, vWorld.z);
  l = mix(vec3(l.r, l.g, 0.85 * max(0.25 - 0.75 * n.z, 0.0) * exp(-max(vWorld.z, 0.0) * 0.7)), vec3(0.35, 0.0, 0.20 + 0.20 * up), room_);
  // Поза фотоапаратом лампи не горять: на живе в темній кімнаті падає вдвічі менше.
  l.b *= mix(0.5, 1.0, uLens);
#endif
  vec3 c = litBy(base, l, life);
#ifdef GLOSS
  // Мокре й гумове: край ловить небо, а сонце лягає на нього плямою.
  vec3 bounced = reflect(view, n);
  c += vec3(0.50, 0.60, 0.72) * (0.24 * pow(1.0 - max(dot(n, -view), 0.0), 3.5) + 0.05 * smoothstep(0.1, 0.9, bounced.y));
  c += vec3(1.02, 0.98, 0.92) * (pow(max(dot(bounced, uSunDir), 0.0), 48.0) + 0.35 * pow(max(dot(bounced, normalize(vec3(0.35, 0.75, 0.55) * sign(-view + 0.001))), 0.0), 34.0));
#endif
#ifdef SHINE
  // Поліроване: небо вгорі, темна смуга лісу на обрії, земля внизу. Карти оточення нема — усе рахує сам шейдер.
  vec3 back = reflect(view, n);
  vec3 above = mix(quietSky(back) * 1.5, liveSky(back), life);
  vec3 below = mix(vec3(0.085, 0.095, 0.098), vec3(0.150, 0.125, 0.085), life) * (1.0 + 0.5 * max(-back.y, 0.0));
  vec3 seen = mix(below, above, smoothstep(0.02, 0.16, back.y + 0.05 * sin(back.x * 9.0 + back.z * 7.0)));
  c = mix(c, seen * mix(vec3(1.0), base, SHINE), SHINE + (1.0 - SHINE) * 0.75 * pow(1.0 - max(dot(n, -view), 0.0), 5.0));
  c += vec3(2.6, 2.0, 1.3) * life * (0.25 + 0.75 * SHINE) * pow(max(dot(back, uSunDir), 0.0), 220.0);
#endif
#ifdef RIPPLED
  // Сонце, відбите водою: повільна сітка на стелі й стінах.
  c += base * vec3(0.95, 0.80, 0.58) * ripples(vWorld.xz * 0.8 + vWorld.y * 0.5, uTime * 0.8) * 0.16;
#endif
#ifdef LAMPS
  // Табло світяться самі; де на них лампочки (стільки їх уздовж сторони), кожна блимає у своєму ритмі.
  float lamp = 0.35;
#if LAMPS > 0
  float own = knot(floor(vUv * float(LAMPS)));
  // Поле лампочок кругле: кути картинки — просто фарба.
  float field = step(length((floor(vUv * float(LAMPS)) + 0.5) / float(LAMPS) - 0.5), 0.5 - 0.4 / float(LAMPS));
  lamp = field * (0.15 + 0.95 * pow(0.5 + 0.5 * sin(uTime * (0.5 + own * 1.4) + own * 43.0), 5.0));
#endif
  c += base * lamp;
#endif
#ifdef FACADE
  // Шибки: у текстурі їх позначено прозорістю. Світиться кожна четверта.
  float pane = smoothstep(0.75, 0.55, map.a);
  vec2 flat_ = floor(vUv * 4.0) + floor(vWorld.xz * 0.05).x;
#ifdef DUSK
  // Увечері світиться більша половина вікон, і кожне своїм теплом.
  float lamp_ = hash21(flat_);
  glow = pane * step(0.42, lamp_) * (0.7 + 1.5 * fract(lamp_ * 7.0)) * lampsAt(vWorld);
#elif defined(NIGHT)
  float lamp_ = hash21(flat_);
  glow = pane * step(0.62, lamp_) * (0.5 + 1.1 * fract(lamp_ * 7.0));
#else
  glow = pane * step(0.70, hash21(flat_));
#endif
#endif
#if defined(FACADE) && defined(THEN)
  vec3 mirrored = reflect(view, normalize(vNormalW));
  c = mix(c, liveSky(vec3(mirrored.x, abs(mirrored.y), mirrored.z)), pane * 0.34);
#endif
  float flicker = 0.92 + 0.08 * sin(uTime * 1.7 + vWorld.x * 3.1);
#ifdef FACADE
  // Світло кімнати проходить крізь штори з фактури: колір стіни до нього не домішується,
  // інакше шибка вибілюється. Удень лампа за вікном ледь помітна.
  #if defined(THEN) && !defined(DUSK) && !defined(NIGHT)
  const float LAMP = 0.42;
  #else
  const float LAMP = 1.0;
  #endif
  vec3 room = vec3(1.15, 0.62, 0.24) * (0.30 + 0.95 * map.rgb) * LAMP * glow * flicker;
  #ifdef THEN
  c += room;
  #else
  c += room * life;
  #endif
#elif defined(THEN)
  c += (vec3(1.25, 0.68, 0.24) * 0.34 + vTint.rgb * 0.95) * glow * flicker;
#else
  c += (vec3(1.25, 0.68, 0.24) * 0.8 + vTint.rgb * 0.3) * glow * life * flicker;
#endif
#ifdef TREASURE
  // Знахідка ледь світиться сама: її видно й у сірому місті.
  float pulse = 0.65 + 0.35 * sin(uTime * 2.1 + vWorld.x * 9.0);
  c *= mix(1.0, 0.62, life);
  c += vTint.rgb * vTint.a * pulse * 0.28;
  float rim = pow(1.0 - max(dot(normalize(vNormalW), -view), 0.0), 3.0);
  c += vec3(0.45, 1.0, 0.35) * rim * vTint.a * pulse * 0.30;
#endif
  c = haze(c, view, dist, vWorld.y, life);
  c += seamGlow(vWorld);
  gl_FragColor = vec4(finish(c, life), 1.0);
}
`;

/**
 * Дзеркало: відбиток знято заздалегідь самою ж грою з точки перед ним
 * (`scripts/live/zone-mirror.mjs`), тож світло й плівка в ньому вже є.
 */
export const MIRROR_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vWorld;
${COMMON}
${EPOCH}
${OWN_LIFE}
void main() {
  float life = ownLife(vWorld);
  vec3 c = texture2D(uMap, vUv).rgb * mix(1.0, uDim, 1.0 - uLens);
  gl_FragColor = vec4(c + seamGlow(vWorld), 1.0);
}
`;

/** Ціла шибка: крізь неї видно справжню кімнату, а навскоси — небо. */
export const GLASS_FRAGMENT = /* glsl */ `
varying vec4 vTint;
varying vec2 vUv;
varying vec2 vLight;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
${SKY}
${HAZE}
${FINISH}
${EPOCH}
${OWN_LIFE}
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = -toEye / dist;
  float life = ownLife(vWorld);
  vec3 n = normalize(vNormalW);
  if (dot(n, view) > 0.0) n = -n;
  // Жодні дві шибки не стоять рівно: кожна ловить своє небо.
  vec2 pane = floor(vec2(vWorld.x + vWorld.z, vWorld.y) * 0.6);
  n = normalize(n + (vec3(hash21(pane), hash21(pane + 7.0), hash21(pane + 13.0)) - 0.5) * 0.045);
  vec3 r = reflect(view, n);
  r.y = abs(r.y);
  float fresnel = 0.14 + 0.80 * pow(1.0 - abs(dot(n, view)), 3.0);
#ifdef NIGHT
  const vec3 SPARK = vec3(0.55, 0.65, 0.85);
#else
  const vec3 SPARK = vec3(5.0, 3.4, 1.7);
#endif
  vec3 c = mix(quietSky(r), liveSky(r) + SPARK * smoothstep(0.985, 0.999, dot(r, uSunDir)), life);
  c = haze(c, view, dist, vWorld.y, life) + seamGlow(vWorld);
  gl_FragColor = vec4(finish(c, life), clamp(fresnel + seam, 0.0, 1.0));
}
`;

/** Земля: асфальт і ґрунт зустрічаються за маскою плану, у западинах стоїть вода. */
export const TERRAIN_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const TERRAIN_FRAGMENT = /* glsl */ `
uniform sampler2D uAsphalt;
uniform sampler2D uSoil;
uniform sampler2D uMask;
uniform sampler2D uLight;
/** x, z — середина карти, z — її сторона в метрах. */
uniform vec3 uArea;
varying vec3 vWorld;
${COMMON}
${SKY}
${HAZE}
${FINISH}
${EPOCH}
${OWN_LIFE}
${LIT}
void main() {
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = -toEye / dist;
  float life = ownLife(vWorld);
  vec2 plan = (vWorld.xz - uArea.xy) / uArea.z;
  float inside = 1.0 - smoothstep(0.46, 0.5, max(abs(plan.x), abs(plan.y)));
  vec2 at = plan + 0.5;
  at.y = 1.0 - at.y;
#if defined(THEN) && defined(WILD)
  // Лісова підстилка: глиця й мох; дорога рівна, узбіччя — утоптаний пісок.
  vec3 floor_ = texture2D(uSoil, vWorld.xz / 5.0).rgb;
  floor_ *= mix(1.0, texture2D(uSoil, vWorld.zx / 37.0).g / max(textureLod(uSoil, vec2(0.5), 12.0).g, 0.02), 0.6);
  vec3 road = texture2D(uAsphalt, vWorld.xz / 6.0).rgb;
  float mask = texture2D(uMask, at).r * inside;
  float soft = max(fwidth(mask), 0.02);
  float paved = smoothstep(0.5 - soft, 0.5 + soft, mask);
  float verge = smoothstep(0.04, 0.4, mask + (floor_.r - 0.1) * 1.2) * (1.0 - paved);
  vec3 base = mix(mix(floor_, vec3(0.30, 0.235, 0.155), verge * 0.7), road, paved);
#elif defined(THEN)
  // Плити з рівними швами, стрижений газон, між ними бордюр.
  vec3 slabs = texture2D(uAsphalt, vWorld.xz / 6.0).rgb;
  slabs *= mix(1.0, texture2D(uAsphalt, vWorld.zx / 47.0 + 0.2).g / max(textureLod(uAsphalt, vec2(0.5), 12.0).g, 0.02), 0.22);
  vec3 lawn = texture2D(uSoil, vWorld.xz / 5.0).rgb * vec3(0.92, 0.66, 0.78);
  lawn *= mix(1.0, texture2D(uSoil, vWorld.zx / 37.0).g / max(textureLod(uSoil, vec2(0.5), 12.0).g, 0.02), 0.6);
  float mask = texture2D(uMask, at).r * inside;
  float soft = max(fwidth(mask), 0.02);
  float paved = smoothstep(0.5 - soft, 0.5 + soft, mask);
  float kerb = paved * (1.0 - smoothstep(0.66 - soft, 0.66 + soft, mask));
  vec3 base = mix(lawn, slabs, paved);
  base = mix(base, vec3(0.56, 0.55, 0.52), kerb);
#else
  vec3 asphalt = texture2D(uAsphalt, vWorld.xz / 9.0).rgb;
  float slab = texture2D(uAsphalt, vWorld.zx / 57.0 + 0.2).g / max(textureLod(uAsphalt, vec2(0.5), 12.0).g, 0.02);
  asphalt *= mix(1.0, slab, 0.6);
  // Під ногами плитка в дев'ять метрів розмита: зблизька додаємо дрібне зерно з неї ж.
  float close = 1.0 - smoothstep(3.0, 14.0, dist);
  float grit = close > 0.0 ? texture2D(uAsphalt, vWorld.zx / 1.7).g / max(textureLod(uAsphalt, vec2(0.5), 12.0).g, 0.02) : 1.0;
  asphalt *= mix(1.0, grit, 0.55 * close);
  vec3 soil = texture2D(uSoil, vWorld.xz / 5.0).rgb * mix(1.0, grit, 0.35 * close);
  float patch_ = texture2D(uSoil, vWorld.zx / 31.0).g / max(textureLod(uSoil, vec2(0.5), 12.0).g, 0.02);
  soil *= mix(1.0, patch_, 0.7);
  float mask = texture2D(uMask, at).r * inside;
  // Ґрунт заходить на асфальт спершу по темних тріщинах.
  float paved = smoothstep(0.32, 0.68, mask + (asphalt.g - 0.17) * 1.6 * (1.0 - abs(mask * 2.0 - 1.0)));
  vec3 base = mix(soil, asphalt, paved);
#endif
  vec3 l = mix(vec3(1.0, 1.0, 0.0), texture2D(uLight, at).rgb, inside);
  l *= l;
  l.b *= 0.5;
#ifdef DUSK
  l.g *= inside;
  l.gb *= lampsAt(vWorld);
#else
  l.g = mix(uSunDir.y, l.g, inside);
#ifdef NIGHT
  l.b = 0.0;
#endif
#endif

#ifndef THEN
  float puddle = vnoise(vWorld.xz * 0.17 + 17.0) + (vnoise(vWorld.xz * 1.9) - 0.5) * 0.07;
  float damp = smoothstep(0.60, 0.78, puddle) * paved;
  float wet = smoothstep(0.765, 0.795, puddle) * paved * (1.0 - smoothstep(30.0, 60.0, dist));
  base *= 1.0 - damp * 0.38;
  vec3 c = litBy(base, l, life);
  if (wet > 0.0) {
    vec2 ripple = vec2(vnoise(vWorld.xz * 3.0 + uTime * 0.6), vnoise(vWorld.zx * 3.0 - uTime * 0.5)) - 0.5;
    vec3 r = reflect(view, normalize(vec3(ripple.x * 0.035 * life, 1.0, ripple.y * 0.035 * life)));
    float fresnel = 0.08 + 0.92 * pow(1.0 - max(-view.y, 0.0), 4.0);
    c = mix(c, mix(quietSky(r), liveSky(r), life) * (0.35 + 0.65 * l.r), wet * fresnel);
  }
#else
  vec3 c = litBy(base, l, life);
#endif
  c = haze(c, view, dist, 0.0, life);
  c += seamGlow(vWorld);
  gl_FragColor = vec4(finish(c, life), 1.0);
}
`;

export const FOLIAGE_VERTEX = /* glsl */ `
/** xyz — тон, w — фаза гойдання. */
attribute vec4 aTint;
/** x — небо, y — сонце, z — висота вершини над землею в метрах, w — 1 для квітів, що розкриваються. */
attribute vec4 aPlant;
attribute vec3 aRoot;
varying vec2 vUv;
varying vec3 vTint;
varying vec3 vShade;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
${EPOCH}
void main() {
  vec3 p = position;
#ifdef THEN
  float life = 1.0;
  float grown = 1.0;
#else
  float life = 0.0;
  // У тихому місті бутони стулені.
  float grown = mix(1.0, 0.42, aPlant.w);
#endif
#ifdef CUT
  // Рослина цілком належить тому місту, де її корінь: одне в'яне, друге росте.
  float here = standsAt(aRoot);
  #ifdef THEN
  grown *= here;
  #else
  grown *= 1.0 - here;
  #endif
#endif
  p = aRoot + (p - aRoot) * grown;
  // Вітер є лише в живому світі: у тихому не ворушиться ані травинка.
  float bend = life * aPlant.z * (0.011 + 0.03 / (1.0 + aPlant.z));
  p.x += sin(uTime * 1.35 + aRoot.x * 0.31 + aRoot.z * 0.2 + p.y * 0.35) * bend;
  p.z += cos(uTime * 1.05 + aRoot.z * 0.27 + aTint.w) * bend * 0.7;
  vUv = uv;
  vTint = aTint.rgb;
  vShade = vec3(aPlant.x * mix(0.62, 1.0, smoothstep(0.0, 1.0, uv.y)), aPlant.y, aPlant.w);
  vWorld = p;
  vNormalW = normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

export const FOLIAGE_FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
varying vec2 vUv;
varying vec3 vTint;
varying vec3 vShade;
varying vec3 vWorld;
varying vec3 vNormalW;
${COMMON}
${SKY}
${HAZE}
${FINISH}
${LIT}
void main() {
  vec4 map = texture2D(uMap, vUv);
  // Дрібні рівні текстури з'їдають листя: здалеку дерева лисіли б.
  vec2 dx = dFdx(vUv) * 2048.0, dy = dFdy(vUv) * 2048.0;
  float lod = max(0.0, 0.5 * log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)));
  float a = map.a * (1.0 + lod * 0.24);
  a = (a - 0.5) / max(fwidth(a), 0.0001) + 0.5;
  vec3 toEye = cameraPosition - vWorld;
  float dist = length(toEye);
  vec3 view = -toEye / dist;
  // Картка, повернута ребром, видає себе: ховаємо її, поки видно дві інші.
  float edge = abs(dot(normalize(vNormalW.xz), normalize(view.xz + 1e-5)));
  a *= smoothstep(0.08, 0.30, edge) * smoothstep(0.35, 1.1, dist);
  if (a < 0.04) discard;
#ifdef THEN
  float life = 1.0;
#else
  float life = 0.0;
#endif
  vec3 base = map.rgb * vTint;
  float through = 0.40 + 0.34 * edge;
  vec3 l = vec3(vShade.x * 0.92, vShade.y * through, 0.05);
  // Низьке сонце жовтить листя до лимонного: у живому світі відтягуємо його в зелене.
  float grey = dot(base, vec3(0.30, 0.59, 0.11));
  #ifdef WILD
  // Хвоя й сама темно-зелена, а руді стовбури хай лишаються рудими.
  base = mix(base, vec3(grey) * vec3(0.86, 1.08, 0.56), 0.22 * life * (1.0 - vShade.z));
#else
  base = mix(base, vec3(grey) * vec3(0.80, 1.06, 0.50), 0.62 * life * (1.0 - vShade.z));
#endif
#ifdef DUSK
  l = vec3(l.r, l.g * lampsAt(vWorld), 0.0);
#elif defined(NIGHT)
  l = vec3(l.r, l.g * 0.30, 0.0);
#else
  l.g *= mix(1.0, 0.72, life);
#endif
  vec3 c = litBy(base, l, life);
  c = haze(c, view, dist, vWorld.y, life);
  c += vec3(1.6, 0.86, 0.34) * waveEdge(vWorld);
  gl_FragColor = vec4(finish(c, life), clamp(a, 0.0, 1.0));
}
`;
