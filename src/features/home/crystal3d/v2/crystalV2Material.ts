// ============================================================
// Матеріал кристала v2 (ADR-0217).
// ------------------------------------------------------------
// «Кристал намальований, а не освітлений» (навичка crystal-look): тон грані —
// колір свого кристала × світло ключа × власний зсув грані, світлий кант на
// справжніх ребрах, градієнт від темнішої основи до світлішої вершини і
// відблиск лише на силуеті. Те саме правило, що в рендері Python-двійника,
// тож знімок двійника і кадр порталу кажуть одне.
//
// Нормаль рахується з похідних позиції: грань пласка за побудовою, і
// нормаль мусить бути однією на всю грань — інтерпольована дала б
// «обмилок», якого власник не хоче.
// ============================================================
import * as THREE from 'three';
import type { CrystalV2Model } from '@/engine/species/crystalV2/model';
import { SOFT_NORMAL_GLSL } from '@/features/home/diorama/softNormals';
import { DIORAMA_SHADE } from '@/features/home/diorama/dioramaStyle';

const VERTEX = /* glsl */ `
  attribute float faceTone;
  attribute vec3 edge;
  attribute float rise;
  attribute vec3 tint;
  attribute vec3 tintBefore;
  uniform float uTintMix;
  varying vec3 vWorld;
  varying float vTone;
  varying vec3 vEdge;
  varying float vRise;
  varying vec3 vTint;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vTone = faceTone;
    vEdge = edge;
    vRise = rise;
    vTint = mix(tintBefore, tint, smoothstep(0.0, 1.0, uTintMix));
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  #define BODY_LEVEL 0.72
  varying vec3 vTint;
  uniform vec3 uKey;
  uniform float uGlow;
  uniform float uPulse;
  uniform float uTime;
  uniform float uInvScale;
  // Відгук на нове з минулого візиту (ADR-0261, \`celebration.ts\`).
  uniform float uWave;
  uniform float uWaveAt;
  uniform float uCrown;
  uniform float uFlush;
  // Згладжений шум у просторі — для світла всередині тіла.
  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
  // Межі комірок Вороного в 3D: тонкі пласкі листи — тріщини в товщі каменю.
  float cellGap(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    float f1 = 8.0;
    float f2 = 8.0;
    for (int z = -1; z <= 1; z++)
    for (int y = -1; y <= 1; y++)
    for (int k = -1; k <= 1; k++) {
      vec3 g = vec3(float(k), float(y), float(z));
      vec3 r = g + hash33(i + g) - f;
      float d = dot(r, r);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
    return sqrt(f2) - sqrt(f1);
  }
  varying vec3 vWorld;
  varying float vTone;
  varying vec3 vEdge;
  varying float vRise;
  void main() {
    vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
    vec3 view = normalize(cameraPosition - vWorld);
    if (dot(n, view) < 0.0) n = -n;
    float light = max(0.0, dot(n, uKey));
    /*
     * ГРАНЧАСТИЙ LOW-POLY (ADR-0227): кристал намальований, а не освітлений —
     * кожна грань має один рівний тон, світло ключа лише підкреслює різницю.
     * Прозорість — лише легка, у серці грані (ADR-0241).
     */
    /*
     * ШАРИ КАМЕНЮ (ADR-0244, власник 2026-10-05: «монарх заблідий — багатший
     * рожевий: зовні перлинно-рожевий, усередині насичений, енергія майже
     * біла рожева; не білий цілком»). Колір той самий, заслужений: шари
     * міняють лише насиченість і світлоту ТОГО Ж відтінку.
     *
     *   * серце грані — насичений тон (колір колонії в степені 1.8: канали
     *     розходяться, відтінок лишається), темніший біля основи;
     *   * тон грані — один із трьох (геометрія), тож сусідні грані різні,
     *     як в оригінальному монарху, а не одна лососева площина;
     *   * кант — світлий тон того ж каменю, не білий (білий кант на
     *     насиченому камені читається швом форми — ADR-0177);
     *   * перлинна оболонка — лише на силуеті, де погляд ковзає по грані.
     */
    float rise = pow(vRise, 0.8);
    vec3 rich = pow(vTint, vec3(1.8));
    // Глибина каменю (ADR-0258): біля основи — темне насичене серце, до
    // вістря тон світлішає. Той самий відтінок, лише світлота й насиченість.
    vec3 inner = mix(rich * 0.22, mix(rich, vTint, 0.5) * 1.0, smoothstep(0.0, 1.0, rise));
    // Прозорий кварц (ADR-0281) світлий сам: без цього блідий тон у темній
    // товщі читався коричневим. Насичених каменів множник майже не торкає.
    float pale = min(vTint.r, min(vTint.g, vTint.b)) / max(vTint.r, max(vTint.g, vTint.b));
    inner *= 1.0 + 0.6 * pale;
    vec3 pearl = mix(vTint, vec3(1.0, 0.94, 0.97), 0.55);
    // Тон грані в степені 1.6 і серце на 0.7: глибокі грані поруч зі
    // світлими, як в оригінальному монарху (DevTools: найслабша пара 2 % → 17 %).
    vec3 colour = inner * pow(vTone, 1.6) * 0.7 * (0.62 + 0.48 * pow(light, 1.1));
    // Грані вершини ловлять небо: вістря світліше за тіло.
    colour += vTint * pow(max(0.0, n.y), 3.0) * 0.1;
    /*
     * Товща й темна сторона (ADR-0258). Грань, що дивиться на нас, показує
     * камінь наскрізь і світліша; косу світло перетинає коротко — вона темніша
     * й насиченіша. І все тіло — на рівень нижче: без цього кожна грань стояла
     * на плечі тонової кривої (медіана яскравості 0.83 від основи до вістря),
     * і перехід кольору тонув. Кант, блік і оболонка йдуть ПІСЛЯ — темне тіло
     * з ясним кантом, як у еталонних самоцвітів (навичка crystal-look).
     */
    float facingBody = max(0.0, dot(n, view));
    colour *= (0.62 + 0.5 * facingBody) * BODY_LEVEL;
    // Кант у пікселях екрана. Похідна знизу обмежена: придушене ребро має
    // 1 у всіх кутах, fwidth = 0, і smoothstep(0, 0, x) дав би NaN.
    vec3 width = max(fwidth(vEdge) * 1.2, vec3(1e-5));
    vec3 near = 1.0 - smoothstep(vec3(0.0), width, vEdge);
    float rim = max(near.x, max(near.y, near.z));
    colour = mix(colour, mix(vTint, vec3(1.0, 0.9, 0.96), 0.3) * 1.05, rim * 0.42);
    /*
     * ЗАЛОМЛЕННЯ (ADR-0260, власник: «різні відтінки рожевого, червоного й
     * майже білого»). Окремого шару тут немає навмисно: відтінки вже дають
     * три тони граней і рівень тіла (ADR-0258), «майже білий» — блиск і
     * перлина силуету. Обидва пробувані шари виміряно на кадрі: побіління
     * найсвітліших граней (0.1) і поглиблення темних знімали насиченість
     * стовбура з 0.80 до 0.64 — камінь ставав лососевим.
     */
    vec3 halfway = normalize(uKey + view);
    /*
     * БЛИСК (ADR-0259, власник: «яскравіші блиски на гранях»). Два пелюстки
     * замість одного: вузький яскравий — дзеркальний спалах грані, що
     * дивиться між світлом і нами, і широкий тихий — щоб сусідні грані теж
     * ловили світло на обороті. Грань пласка, тож спалах заливає її всю —
     * low-poly блищить гранню, а не плямою.
     */
    float hv = max(0.0, dot(n, halfway));
    float spec = pow(hv, 160.0) * 1.6 + pow(hv, 18.0) * 0.3;
    float facing = max(0.0, dot(n, view));
    // Перлинна оболонка — лише на самому силуеті (ADR-0258): у степені 2.5
    // вона вибілювала всю бічну грань до насиченості 0.2–0.4, і камінь
    // читався цукеркою — насичене серце спереду, бліді боки.
    float fresnel = pow(1.0 - facing, 4.0);
    float glint = spec * (0.6 + 0.5 * vTone);
    colour += pearl * glint * 0.75;
    colour = mix(colour, pearl, fresnel * 0.45);
    /*
     * ЕНЕРГІЯ, ЩО ПОВІЛЬНО РУХАЄТЬСЯ (ADR-0244). Три тихі шари в товщі, і
     * всі — тривимірні поля, тож не перетинають ребро малюнком на поверхні
     * (навичка crystal-look). Поле береться глибше вздовж погляду
     * (паралакс): воно рухається з поглядом інакше, ніж грань.
     *   * кишені світла — великі м'які плями, що повільно пливуть угору;
     *   * патьоки — витягнуті вздовж осі м'які смуги (а не гребінь шуму:
     *     гребінь малював тонку дугу-контур поперек монарха, ADR-0242 §7);
     *   * порошинки — рідкі цятки, що піднімаються.
     * Серце світиться вздовж осі монарха: діти отримують лише край цього
     * світла, тож монарх лишається головним.
     */
    vec3 deep = vWorld * uInvScale - view * (0.15 + 0.35 * facing);
    float axial = exp(-dot(deep.xz, deep.xz) * 2.5);
    float drift = uTime * 0.06;
    float pockets = smoothstep(0.55, 0.85, noise3(deep * 1.3 + vec3(0.0, -drift, 0.0)));
    float streaks = smoothstep(0.62, 0.9, noise3(deep * vec3(3.2, 0.45, 3.2) + vec3(0.0, -drift * 1.6, 0.0)));
    float motes = smoothstep(0.88, 0.98, noise3(deep * 9.0 + vec3(0.0, -uTime * 0.16, 0.0)));
    float core = (0.25 + 0.75 * pow(vRise, 0.7)) * (0.35 + 0.9 * axial);
    float glowScale = (0.6 + 0.4 * uGlow) * (0.8 + 0.2 * uPulse) * facing * (1.0 - rim);
    // Серце світиться КОЛЬОРОМ каменю. Біле світло, додане однаково до всіх
    // граней, вибілювало кристал і зливало грані: виміряно вимиканням у
    // DevTools — насиченість 0.38 → 0.52, кроки граней 11–18 % → 23–35 %.
    // Світло зсередини (ADR-0258): серце сильніше й ширше, тож товща
    // каменю світиться крізь грані, що дивляться на нас.
    colour += rich * core * (0.7 + 0.6 * pockets) * 0.62 * glowScale;
    // Світло з землі (ADR-0260): біля основи, де кристал виходить із породи,
    // товща найбільша, і серце світить найсильніше.
    colour += mix(rich, vTint, 0.4) * (1.0 - smoothstep(0.0, 0.28, vRise)) * 0.35 * glowScale;
    // Майже біла рожева енергія — лише в рідких патьоках і порошинках.
    float sparkle = 0.3 * streaks * axial + 0.8 * motes;
    vec3 glowTint = mix(vTint, vec3(1.0, 0.9, 0.96), 0.55 + 0.3 * motes);
    colour += glowTint * sparkle * 0.8 * glowScale;
    /*
     * ТРІЩИНКИ Й ВІЗЕРУНКИ В ТОВЩІ (ADR-0259, власник: «внутрішнє свічення,
     * тріщинки та легкі візерунки всередині»). Обидва — 3D-поля, узяті ще
     * глибше вздовж погляду, тож живуть усередині й рухаються з поглядом
     * інакше, ніж грань; малюнком на поверхні ребро вони не перетинають
     * (навичка crystal-look).
     *   * тріщини — межі комірок Вороного: тонкі пласкі листи, що ловлять
     *     світло; видно лише частину листів, решта гасне під маскою;
     *   * вуаль — м'яка хмарність ±9 % світла, не малюнок.
     */
    vec3 deeper = vWorld * uInvScale - view * (0.3 + 0.45 * facing);
    float crack = 1.0 - smoothstep(0.0, 0.04, cellGap(deeper * 1.3 + vec3(7.3, 1.9, 4.1)));
    crack *= smoothstep(0.5, 0.72, noise3(deeper * 0.7 + vec3(11.0)));
    // Світло в тріщинах і на ребрах — кольору каменю, лише трохи світліше:
    // біле світло вибілювало кристал до лососевого (виміряно кадром).
    vec3 lineTint = mix(vTint, vec3(1.0, 0.9, 0.96), 0.28);
    colour += lineTint * crack * 0.5 * facing * (1.0 - rim);
    /*
     * СВІТЛОВІ РЕБРА (ADR-0260, власник: «тонкі яскраві лінії вздовж
     * окремих ребер, ніби світло проходить крізь кристал»). Кант лише на
     * справжньому зламі (ADR-0258); тут частина кантів ще й світиться — та,
     * що лежить у світлих місцях повільного 3D-поля, тож вибір однаковий з
     * обох боків ребра й повільно пливе вгору.
     */
    float edgeLit = smoothstep(0.48, 0.72, noise3(vWorld * uInvScale * 1.4 + vec3(0.0, -drift * 0.6, 0.0)));
    colour += lineTint * rim * edgeLit * 0.5;
    colour *= 0.91 + 0.18 * noise3(deeper * 1.7 + vec3(3.0, -drift * 0.5, 5.0));
    // Іскристість (ADR-0259): рідкі блищики лише там, де грань майже ловить
    // світло, — на обороті вони спалахують і гаснуть.
    float grain = smoothstep(0.93, 0.99, noise3(vWorld * uInvScale * 46.0));
    colour += pearl * grain * pow(hv, 10.0) * 0.9;
    /*
     * ВІДГУК НА НОВЕ (ADR-0261). Один раз за візит, лише для того, що
     * справді з'явилось: хвиля світла знизу вгору (спогад), спалах граней
     * вершини (план), наливання кольором (бажання, медіа). Усе — кольором
     * каменю; поза відгуком уніформи нульові й кадр той самий, що до нього.
     */
    float waveBand = exp(-pow((vRise - uWaveAt) / 0.09, 2.0));
    colour += lineTint * uWave * waveBand * (0.55 + 0.6 * rim) * (0.4 + 0.6 * facing);
    colour += lineTint * uCrown * smoothstep(0.66, 0.92, vRise) * (0.8 + 1.2 * rim) * (0.4 + 0.6 * facing);
    colour += mix(rich, vTint, 0.5) * uFlush * 0.45 * (0.3 + 0.7 * facing);
    float alpha = mix(0.9, 1.0, max(rim, fresnel));
    alpha = max(alpha, clamp(glint * 1.5, 0.0, 1.0));
    gl_FragColor = vec4(colour, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ROCK_VERTEX = /* glsl */ `
  attribute float tone;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vTone;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = mat3(modelMatrix) * normal;
    vTone = tone;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const ROCK_FRAGMENT = /* glsl */ `
  uniform vec3 uRock;
  uniform float uGround;
  uniform vec3 uColour;
  uniform vec3 uKey;
  uniform float uGlow;
  uniform float uAmbient;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vTone;
  ${DIORAMA_SHADE}
  ${SOFT_NORMAL_GLSL}
  void main() {
    vec3 n = softNormal(vNormal, vWorld);
    vec3 view = normalize(cameraPosition - vWorld);
    // Пастельна брила діорами (ADR-0220): м'яке світло замість різкого.
    vec3 colour = dioramaShade(uRock * vTone, n, view);
    // Світло з-поміж каменів: сяйво кристала на низі жеоди.
    colour += uColour * uGlow * 0.18 * (1.0 - smoothstep(0.0, 0.25, vWorld.y - uGround));
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Ключ падає зліва згори спереду — той самий напрямок, що в двійника. */
const KEY = new THREE.Vector3(-0.5, 0.75, 0.45).normalize();

export function linearColour(rgb: readonly [number, number, number]): THREE.Color {
  return new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
}

/**
 * Колір кожної вершини колонії — колір її кристала (ADR-0281): монарх і
 * кожен рік свого тону. Один на все тіло, тож грань лишається однотонною.
 */
export function colonyTint(model: Pick<CrystalV2Model, 'colour' | 'children'>, owner: Uint16Array): Float32Array {
  const colours = [model.colour, ...model.children.map((child) => child.colour)].map(({ rgb }) => linearColour(rgb));
  const tint = new Float32Array(owner.length * 3);
  owner.forEach((body, vertex) => colours[body]!.toArray(tint, vertex * 3));
  return tint;
}

export function createCrystalV2Material(glow: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    // Трішки прозорий (власник, 2026-10-04); пише глибину, тож дальні грані
    // власного тіла не просвічують.
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    uniforms: {
      uKey: { value: KEY.clone() },
      uGlow: { value: glow },
      uPulse: { value: 1 },
      uTime: { value: 0 },
      // Одиниці сцени → одиниці моделі: поле всередині не залежить від масштабу кадру.
      uInvScale: { value: 1 },
      uTintMix: { value: 1 },
      uWave: { value: 0 },
      uWaveAt: { value: 0 },
      uCrown: { value: 0 },
      uFlush: { value: 0 },
    },
  });
}

/** За скільки секунд новий колір витісняє старий (ADR-0281): кристал і озеро. */
export const COLOUR_FLOW_S = 2.6;

export function createGeodeMaterial(
  rgb: readonly [number, number, number],
  glow: number,
  theme: 'light' | 'dark',
  ground: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ROCK_VERTEX,
    fragmentShader: ROCK_FRAGMENT,
    uniforms: {
      // Уламки — з того самого теплого осипу, що й земля острова (ADR-0282):
      // холодний камінь під рожевим світлом кристала ставав бузковим.
      uRock: { value: new THREE.Color(theme === 'dark' ? '#8a8272' : '#d8cfba') },
      uAmbient: { value: 0.55 },
      uColour: { value: linearColour(rgb) },
      uKey: { value: KEY.clone() },
      uGlow: { value: glow },
      uGround: { value: ground },
    },
  });
}
