// ============================================================
// Матеріал кристала v2 — самоцвіт (ADR-0217, вигляд — ADR-0283).
// ------------------------------------------------------------
// Світло справді йде крізь камінь: промінь погляду заломлюється на грані,
// кілька разів відбивається від внутрішніх стінок (`gemPlanes.ts`) і виходить
// у небо озера. Небо дає лише СВІТЛО: відтінок — завжди кольору кристала,
// заслужений парою (ADR-0004, ADR-0293).
//
// Нормаль рахується з похідних позиції: грань пласка за побудовою, і
// нормаль мусить бути однією на всю грань — інтерпольована дала б
// «обмилок», якого власник не хоче.
// ============================================================
import type { DayPart } from '@/lib/dayPart';
import { LAKE_PAINT, LAKE_PAINTS } from '@/features/home/diorama/lake/lakePalette';
import * as THREE from 'three';
import { SOFT_NORMAL_GLSL } from '@/features/home/diorama/softNormals';
import { DIORAMA_SHADE } from '@/features/home/diorama/dioramaStyle';
import { LAKE_LAND, LAKE_SKY } from '@/features/home/diorama/lake/lakePalette';
import { YEAR_FOCUS_GLSL, yearFocusUniforms, type YearFocusUniforms } from '../scene/yearFocus';
import { GEM_COLUMNS, type GemPlanes } from './gemPlanes';

const VERTEX = /* glsl */ `
  attribute float faceTone;
  attribute vec3 edge;
  attribute float rise;
  attribute float body;
  varying vec3 vLocal;
  varying vec3 vEye;
  varying float vTone;
  varying vec3 vEdge;
  varying float vRise;
  flat varying int vBody;
  void main() {
    vLocal = position;
    vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
    vTone = faceTone;
    vEdge = edge;
    vRise = rise;
    vBody = int(body + 0.5);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp sampler2D;
  // Стеля циклу; скільки кроків справді — вирішують пристрій і дзеркало води.
  #define MAX_BOUNCES 4
  uniform sampler2D uPlanes;
  // Один колір на всю колонію (ADR-0293).
  uniform vec3 uTint;
  uniform int uBounces;
  uniform mat4 modelMatrix;
  uniform vec3 uKey;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uDeep;
  uniform vec3 uSnow;
  uniform float uNight;
  uniform float uGlow;
  uniform float uPulse;
  uniform float uTime;
  // Відгук на нове з минулого візиту (ADR-0261, \`celebration.ts\`).
  uniform float uWave;
  uniform float uWaveAt;
  uniform float uCrown;
  uniform float uFlush;
  varying vec3 vLocal;
  varying vec3 vEye;
  varying float vTone;
  varying vec3 vEdge;
  varying float vRise;
  flat varying int vBody;
  ${YEAR_FOCUS_GLSL}

  /*
   * Що видно крізь камінь: небо, сніг гір, вода — і три «вікна» світла, бо
   * саме яскраві вікна спалахують на гранях. Майже без кольору: синє небо в
   * червоному камені дало б фіолетовий. Бічне вікно повільно ходить по колу
   * (відблиск води), тож спалах мандрує внутрішніми гранями.
   */
  vec3 surroundings(vec3 local) {
    vec3 d = normalize(mat3(modelMatrix) * local);
    vec3 sky = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.2, d.y)), uZenith, smoothstep(0.12, 0.6, d.y));
    vec3 c = d.y > 0.0 ? sky : mix(uHorizon * 0.5, uDeep, smoothstep(0.0, 0.3, -d.y));
    c = mix(c, uSnow, smoothstep(0.0, 0.03, d.y) * (1.0 - smoothstep(0.1, 0.16, d.y)) * 0.6);
    c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))), 0.8) * mix(1.0, 2.6, uNight) + 0.05;
    float key = smoothstep(0.72, 0.86, dot(d, uKey));
    float back = smoothstep(0.8, 0.93, dot(d, normalize(vec3(0.65, 0.3, -0.7))));
    float turn = 0.44 + uTime * 0.12;
    float side = smoothstep(0.86, 0.95, dot(d, normalize(vec3(cos(turn), 0.38, sin(turn)))));
    return c + vec3(1.0, 0.97, 0.92) * (key * 3.0 + back * 2.0 + side * 1.6);
  }

  /** Найближча площина попереду: відстань і її нормаль. */
  float march(vec3 p, vec3 d, out vec3 n) {
    float best = 1e3;
    n = -d;
    for (int i = 1; i < ${GEM_COLUMNS}; i++) {
      vec4 q = texelFetch(uPlanes, ivec2(i, vBody), 0);
      if (q.w > 900.0) break;
      float along = dot(q.xyz, d);
      if (along < 1e-4) continue;
      // Внутрішні грані ріжуть і саму поверхню: ті, що вже позаду, не рахуються.
      float t = (q.w - dot(q.xyz, p)) / along;
      if (t > 2e-3 && t < best) { best = t; n = q.xyz; }
    }
    return best > 900.0 ? 0.0 : best;
  }

  void main() {
    vec3 view = normalize(vEye - vLocal);
    vec3 n = normalize(cross(dFdx(vLocal), dFdy(vLocal)));
    if (dot(n, view) < 0.0) n = -n;
    float facing = max(0.0, dot(n, view));

    vec3 hue = uTint / max(uTint.r, max(uTint.g, uTint.b));
    // Кварц без бажань має бути прозорим, а товща підсилила б і його ледь
    // теплий тон до лососевого: у блідого каменю відтінок гаситься.
    float pale = smoothstep(0.3, 0.6, min(hue.r, min(hue.g, hue.b)));
    hue = mix(pow(hue, vec3(1.12)), vec3(0.93, 0.98, 1.0), pale * 0.85);
    vec3 absorb = -log(clamp(hue, 0.02, 0.985)) * 2.1 + 0.12;
    // Товщина в радіусах тіла: малий кристал такий самий насичений, як монарх.
    float girth = 0.5 / texelFetch(uPlanes, ivec2(0, vBody), 0).x;
    float inner = mix(0.3, 0.34, uNight) * (0.85 + 0.3 * uGlow) * (0.88 + 0.12 * uPulse);

    vec3 p = vLocal - n * 1e-3;
    vec3 d = refract(-view, n, 1.0 / 1.5);
    vec3 through = vec3(1.0);
    vec3 colour = vec3(0.0);
    for (int b = 0; b < MAX_BOUNCES; b++) {
      if (b >= uBounces) break;
      vec3 m;
      float t = march(p, d, m);
      float depth = t * girth;
      // Камінь світиться сам, рівно крізь товщу, — своїм кольором.
      colour += through * (1.0 - exp(-depth * 1.7)) * hue * inner;
      through *= exp(-absorb * depth);
      p += d * t;
      vec3 leaving = refract(d, -m, 1.5);
      float kept = 1.0;
      if (dot(leaving, leaving) > 0.0) {
        float x = 1.0 - max(0.0, dot(leaving, m));
        kept = 0.05 + 0.95 * x * x * x * x * x;
        colour += through * (1.0 - kept) * surroundings(leaving);
      }
      through *= kept;
      d = reflect(d, m);
      p -= m * 1e-3;
    }
    // Світло, якому кроків не вистачило, — темніший тон каменю, а не діра.
    colour += through * hue * 0.12;
    // Тон грані з моделі: сусідні грані різняться, навіть коли бачать те саме.
    colour *= mix(1.0, vTone, 0.28);

    // Темне в камені темніше, світле яскравіше (ADR-0293): у еталоні грань — це
    // плями глибокого й майже білого тону, а не рівна заливка.
    float level = dot(colour, vec3(0.3, 0.5, 0.2));
    colour *= mix(0.66, 1.16, smoothstep(0.12, 0.62, level));

    // Відблиск неба бере відтінок каменю: чисте небо на бічних гранях давало
    // сірий, і скошені площини випадали з кристала.
    float sheen = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
    vec3 mirrored = surroundings(reflect(-view, n));
    colour = mix(colour, mix(mirrored, mirrored * hue, 0.6), min(sheen, 0.5));

    // Корінь — у тіні самої друзи: там кристали тісняться один до одного.
    // Далі камінь світлішає до вістря, у межах свого відтінку (ADR-0293): так
    // побудовані всі гарні стилізовані друзи, які ми дивились.
    colour *= mix(0.5, 1.0, smoothstep(0.0, 0.42, vRise));
    colour = mix(colour, colour * 1.15 + mix(hue, vec3(1.0), 0.35) * 0.1, smoothstep(0.5, 1.0, vRise));

    // Кант у пікселях екрана. Похідна знизу обмежена: придушене ребро має
    // 1 у всіх кутах, fwidth = 0, і smoothstep(0, 0, x) дав би NaN.
    vec3 width = max(fwidth(vEdge) * 1.1, vec3(1e-5));
    vec3 near = 1.0 - smoothstep(vec3(0.0), width, vEdge);
    float rim = max(near.x, max(near.y, near.z));
    vec3 line = mix(uTint, vec3(1.0), 0.6);
    colour += line * rim * 0.36;

    /*
     * ВІДГУК НА НОВЕ (ADR-0261). Один раз за візит: хвиля світла знизу вгору
     * (спогад), спалах вершини (план), наливання кольором (бажання, медіа).
     * Поза відгуком уніформи нульові.
     */
    float band = exp(-pow((vRise - uWaveAt) / 0.09, 2.0));
    vec3 answer = mix(hue, vec3(1.0), 0.25);
    colour += answer * uWave * band * (0.6 + 0.6 * rim) * (0.4 + 0.6 * facing);
    colour += answer * uCrown * smoothstep(0.66, 0.92, vRise) * (0.7 + 1.0 * rim) * (0.4 + 0.6 * facing);
    colour += hue * uFlush * 0.45 * (0.3 + 0.7 * facing);

    /*
     * Жодного фіолетового (власник, 2026-12-25). Вибілений синій крива тону
     * виводить у лавандовий; у синьому камені зеленого тримаємо понад дві п'ятих
     * синього, а червоного — менше за зелене. Червоного й зеленого каменю це не торкається.
     */
    float blueLed = smoothstep(0.0, 0.12, (uTint.b - uTint.r) / max(uTint.b, 1e-4));
    colour.g = mix(colour.g, max(colour.g, colour.b * 0.43), blueLed);
    colour.r = mix(colour.r, min(colour.r, colour.g * 0.8), blueLed);

    gl_FragColor = vec4(yearFocus(colour, float(vBody)), 1.0);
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

export function createCrystalV2Material(tint: THREE.Color, glow: number, part: DayPart, gem: GemPlanes, focus: YearFocusUniforms = yearFocusUniforms(part)): THREE.ShaderMaterial {
  const planes = new THREE.DataTexture(gem.data, GEM_COLUMNS, gem.bodies, THREE.RGBAFormat, THREE.FloatType);
  planes.needsUpdate = true;
  const sky = LAKE_SKY[part];
  const land = LAKE_LAND[part];
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: THREE.FrontSide,
    uniforms: {
      ...focus,
      uPlanes: { value: planes },
      uBounces: { value: 2 },
      uKey: { value: KEY.clone() },
      uZenith: { value: new THREE.Color(sky.zenith) },
      uMid: { value: new THREE.Color(sky.mid) },
      uHorizon: { value: new THREE.Color(sky.horizon) },
      uDeep: { value: new THREE.Color(land.deep) },
      uSnow: { value: new THREE.Color(land.snow) },
      uNight: { value: part === 'night' ? 1 : 0 },
      uGlow: { value: glow },
      uPulse: { value: 1 },
      uTime: { value: 0 },
      uTint: { value: tint.clone() },
      uWave: { value: 0 },
      uWaveAt: { value: 0 },
      uCrown: { value: 0 },
      uFlush: { value: 0 },
    },
  });
  // Текстура площин живе рівно стільки, скільки матеріал.
  material.addEventListener('dispose', () => planes.dispose());
  return material;
}

/** За скільки секунд новий колір витісняє старий (ADR-0293): кристал і озеро. */
export const COLOUR_FLOW_S = 2.6;

export function createGeodeMaterial(
  rgb: readonly [number, number, number],
  glow: number,
  part: DayPart,
  ground: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: ROCK_VERTEX,
    fragmentShader: ROCK_FRAGMENT,
    uniforms: {
      // Уламки — з того самого теплого осипу, що й земля острова (ADR-0282):
      // холодний камінь під рожевим світлом кристала ставав бузковим.
      uRock: { value: new THREE.Color(LAKE_PAINTS[part][LAKE_PAINT.stone]) },
      uAmbient: { value: 0.55 },
      uColour: { value: linearColour(rgb) },
      uKey: { value: KEY.clone() },
      uGlow: { value: glow },
      uGround: { value: ground },
    },
  });
}
