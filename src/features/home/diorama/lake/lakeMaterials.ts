// ============================================================
// Гірське озеро (ADR-0282): небо, гори й вода — шейдери.
// ------------------------------------------------------------
// Одне небо на все (`airAt`): його малює купол, у ньому тонуть гори, ним
// же стає вода вдалині. Тому на обрії нічого не змикається швом. Кольори —
// з `lakePalette.ts`.
// ============================================================
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { CELL_NOISE } from '../cellNoise';
import type { LakeMirror } from './lakeMirror';
import type { DayPart } from '@/lib/dayPart';
import { AIR_STOPS, LAKE_LAND, LAKE_LOOK, LAKE_PAINTS, LAKE_SKY } from './lakePalette';

const END = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;

/** Ключ діорами: ліворуч згори спереду, той самий, що на острові. */
const KEY = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

const float = (n: number) => n.toFixed(3);

const AIR = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uWarm;
  uniform float uWarmK;
  uniform vec3 uSun;
  vec3 airAt(vec3 d) {
    float e = max(d.y, 0.0);
    vec3 c = mix(uHorizon, uMid, smoothstep(0.0, ${float(AIR_STOPS.mid)}, e));
    c = mix(c, uZenith, smoothstep(${float(AIR_STOPS.zenithFrom)}, ${float(AIR_STOPS.zenithTo)}, e));
    float side = max(0.0, dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), normalize(vec3(uSun.x, 0.0, uSun.z))));
    return mix(c, uWarm, pow(side, 6.0) * exp(-e * 16.0) * uWarmK);
  }
  ${CELL_NOISE}
`;

/** `sun` — спільний вектор сцени: сонце рухається, а матеріали не перезбираються. */
const airUniforms = (part: DayPart, sun?: THREE.Vector3) => {
  const sky = LAKE_SKY[part];
  return {
    uZenith: { value: new THREE.Color(sky.zenith) },
    uMid: { value: new THREE.Color(sky.mid) },
    uHorizon: { value: new THREE.Color(sky.horizon) },
    uWarm: { value: new THREE.Color(sky.warm) },
    uWarmK: { value: sky.warmK },
    uSun: { value: sun ?? new THREE.Vector3(...sky.sun).normalize() },
  };
};

/** Сяйво неба (`LakeLook.shine`): спільне з водою, бо на час відбиття вона його гасить. */
export type Shine = { value: number };

/** Полярне сяйво: колір — той самий об'єкт, що світить на воду, тож перетікає разом. */
export interface LakeAurora {
  colour: THREE.Color;
  strength: number;
}

/*
 * Сяйво рахується за кутом довкола, а не за площиною неба: у вузькому кадрі
 * телефона видно якихось двадцять градусів, і складка мусить бути вужча.
 */
const AURORA = /* glsl */ `
  uniform vec3 uAurora;
  uniform float uAuroraK;
  vec3 aurora(vec3 sky, vec3 d) {
    float turn = atan(d.x, -d.z) / 6.2831853;
    float veil = 0.0;
    for (int i = 0; i < 2; i++) {
      float k = float(i);
      float cells = 38.0 - 12.0 * k;
      float drift = uTime * (0.018 - 0.03 * k) + 3.7 * k;
      // Нижній край — хвиля; промені стоять на ньому й тануть догори.
      float edge = 0.085 + 0.035 * k + 0.07 * (ringNoise(turn, cells + 4.0, drift, uTime * 0.03 + k) - 0.4);
      float h = (d.y - edge) / (0.2 + 0.08 * k);
      float rays = 0.45 + 0.55 * ringNoise(turn, cells * 9.0, drift * 9.0, uTime * 0.12);
      rays *= 0.7 + 0.3 * ringNoise(turn, cells * 27.0, drift * 27.0, uTime * 0.2);
      float fold = smoothstep(0.22, 0.62, ringNoise(turn, cells - 8.0, drift + 5.3, uTime * 0.02));
      veil += smoothstep(-0.02, 0.1, h) * exp(-max(h, 0.0) * 3.0) * rays * fold * (1.0 - 0.35 * k);
    }
    veil = min(veil, 1.0) * uAuroraK;
    // Синє небо під сяйвом гасне: інакше червоне світло поверх нього фіолетове.
    return mix(sky, sky * vec3(0.3, 0.3, 0.14), min(1.0, veil * 5.5)) + uAurora * veil;
  }
`;

/*
 * Хмари лежать на одній площині високо над озером, тож удалині самі стають
 * нижчими й густішими, а довкола замикаються без шва. Масив великий і
 * суцільний: форму дають дві низькі октави, дві високі лише м'яко рвуть край.
 */
const CLOUDS = /* glsl */ `
  uniform vec3 uCloudLit;
  uniform vec3 uCloudShade;
  const mat2 CLOUD_TURN = mat2(1.6, 1.2, -1.2, 1.6);
  float cloudMass(vec2 p) {
    return 0.64 * noise21(p) + 0.36 * noise21(CLOUD_TURN * p + 7.0);
  }
  vec3 clouds(vec3 sky, vec3 d) {
    float up = max(d.y, 0.0);
    vec2 p = d.xz / (up + 0.16) * 1.9 + vec2(uTime * 0.008, 3.0);
    float mass = cloudMass(p);
    vec2 fine = CLOUD_TURN * (CLOUD_TURN * p);
    float body = 0.76 * mass + 0.16 * noise21(fine + 3.0) + 0.08 * noise21(CLOUD_TURN * fine + 11.0);
    float cover = smoothstep(0.47, 0.7, body) * smoothstep(0.02, 0.12, up) * (1.0 - smoothstep(0.42, 0.72, up));
    // Де в бік сонця хмари тонша — край світиться; у товщі й знизу вона в тіні неба.
    float lit = smoothstep(-0.16, 0.2, mass - cloudMass(p + normalize(uSun.xz) * 0.3));
    vec3 tint = mix(uCloudShade, uCloudLit, 0.25 + 0.75 * lit);
    // Біля обрію хмара тоне в тому самому теплому серпанку, що й гори.
    tint = mix(uHorizon * 1.25, tint, smoothstep(0.08, 0.26, up));
    return mix(sky, tint, cover * 0.9);
  }
`;

export function createLakeSkyMaterial(part: DayPart, aurora: LakeAurora | null = null, sun?: THREE.Vector3, shine: Shine = { value: LAKE_LOOK[part].shine }): THREE.ShaderMaterial {
  const sky = LAKE_SKY[part];
  const look = LAKE_LOOK[part];
  const shines = sky.stars && aurora !== null;
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    defines: { ...(sky.stars ? { NIGHT: '' } : {}), ...(shines ? { AURORA: '' } : {}) },
    uniforms: {
      ...airUniforms(part, sun),
      uCloudLit: { value: new THREE.Vector3(...look.cloudLit) },
      uCloudShade: { value: new THREE.Vector3(...look.cloudShade) },
      uOrb: { value: new THREE.Color(sky.orb) },
      uHalo: { value: sky.halo },
      uShine: shine,
      uTime: { value: 0 },
      ...(shines ? { uAurora: { value: aurora.colour }, uAuroraK: { value: aurora.strength } } : {}),
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        // Небо їде разом із камерою: лише поворот, без відстані.
        vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uOrb;
      uniform float uHalo;
      uniform float uShine;
      uniform float uTime;
      ${AIR}
      ${shines ? AURORA : ''}
      ${sky.stars ? '' : CLOUDS}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = airAt(d);
        #ifdef AURORA
          c = aurora(c, d);
        #endif
        #ifndef NIGHT
          c = clouds(c, d);
        #endif
        float near = dot(d, uSun);
        #ifdef NIGHT
          // Ореол світлий, а не блакитний: синє поверх червоного сяйва — бузок.
          vec3 haloColour = mix(uOrb, vec3(0.45, 0.7, 0.8), 0.45);
        #else
          vec3 haloColour = uWarm;
        #endif
        c += haloColour * uHalo * (exp((near - 1.0) * 700.0) + 0.3 * exp((near - 1.0) * 90.0));
        #ifndef NIGHT
          // Сонце: теплий диск у серпанку, без моря світла довкола.
          c = mix(c, uOrb * 1.7, smoothstep(0.99972, 0.99984, near));
        #endif
        #ifdef NIGHT
          // Місяць: рівний диск із ледь темнішими морями.
          if (near > 0.9997) {
            vec2 at = (d.xy / -d.z - uSun.xy / -uSun.z) * 190.0;
            float seas = 0.6 * noise21(at + 3.0) + 0.4 * noise21(at * 2.3 + 9.0);
            c = mix(c, uOrb * mix(0.92, 1.25, smoothstep(0.34, 0.6, seas)), smoothstep(0.99988, 0.99991, near));
          }
          // Рівно 288 клітинок на оберт: жодної зорі не розрізає шов.
          vec2 sphere = vec2(atan(d.z, d.x) / 6.2831853 * 288.0, d.y * 44.0);
          vec2 cell = floor(sphere);
          float h = hash21(cell);
          vec2 star = vec2(hash21(cell + 71.0), hash21(cell + 37.0)) * 0.6 + 0.2;
          float spark = smoothstep(0.08, 0.0, length(fract(sphere) - star)) * step(0.86, h);
          float twinkle = 0.75 + 0.25 * sin(uTime * (0.6 + h) + h * 40.0);
          c += vec3(1.0, 0.95, 0.9) * spark * smoothstep(0.1, 0.35, d.y) * (0.35 + 0.65 * hash21(cell + 13.0)) * twinkle;
        #endif
        // Ціль дзеркала 8-бітна й обрізала б сяйво до зеленавого: туди — самі фарби.
        gl_FragColor = vec4(c * uShine, 1.0);
        ${END}
      }
    `,
  });
}

/*
 * Серпанок спільний для гір і лісу: дерево на схилі мусить тонути в тому
 * самому тумані, що й схил під ним. Туман лежить над водою пасмами, а не
 * рівною смугою, інакше підніжжя гір просто зникає.
 */
const DISTANCE = /* glsl */ `
  uniform vec3 uMist;
  uniform float uFootMist;
  uniform float uBase;
  uniform float uHaze;
  vec3 lakeHaze(vec3 c, vec3 world) {
    vec3 d = normalize(world - cameraPosition);
    vec3 air = airAt(vec3(d.x, 0.02, d.z));
    c = mix(c, air, uHaze);
    float turn = atan(world.z, world.x) / 6.2831853;
    float up = world.y - uBase;
    float bed = ringNoise(turn, 34.0, 3.0, up * 0.16) * 0.65 + ringNoise(turn, 96.0, 9.0, up * 0.4) * 0.35;
    float mist = (1.0 - smoothstep(0.6, 2.2 + 4.6 * bed, up)) * (0.3 + 0.62 * bed);
    // Берег біля самої води стоїть перед туманом, а не в ньому.
    mist *= 0.16 + 0.84 * smoothstep(90.0, 104.0, length(world.xz));
    return mix(c, mix(air, uMist, 0.35), min(mist * uFootMist, 0.96));
  }
`;

const landLight = (part: DayPart, sun?: THREE.Vector3) => ({
  ...airUniforms(part, sun),
  uMist: { value: new THREE.Color(LAKE_LAND[part].mist) },
  uFootMist: { value: LAKE_LOOK[part].footMist },
  uKey: { value: KEY.clone() },
});

/** Гори: камінь і сніг цілими гранями, підніжжя в тумані, усе — у небі. */
export function createMountainMaterial(part: DayPart, base: number, height: number, haze: number, sun?: THREE.Vector3): THREE.ShaderMaterial {
  const land = LAKE_LAND[part];
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...landLight(part, sun),
      uRock: { value: new THREE.Color(land.rock) },
      uLow: { value: new THREE.Color(land.rockLow) },
      uSnow: { value: new THREE.Color(land.snow) },
      uBase: { value: base },
      uHeight: { value: height },
      uHaze: { value: haze },
    },
    vertexShader: /* glsl */ `
      attribute float snow;
      attribute float tone;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vSnow;
      varying float vTone;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormal = normal;
        vSnow = snow;
        vTone = tone;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vSnow;
      varying float vTone;
      uniform vec3 uRock;
      uniform vec3 uLow;
      uniform vec3 uSnow;
      uniform vec3 uKey;
      uniform float uHeight;
      ${AIR}
      ${DISTANCE}
      void main() {
        vec3 n = normalize(vNormal);
        if (n.y < 0.0) n = -n;
        float h = (vWorld.y - uBase) / uHeight;
        // Пласти породи: темніші й світліші смуги, трохи похилені, з хвилею.
        float along = dot(vWorld.xz, vec2(0.16, -0.12));
        float layer = noise21(vec2(vWorld.y * 1.7 + along * 1.3 + 1.6 * noise21(vWorld.xz * 0.22), along * 0.8));
        vec3 rock = mix(uLow, uRock, smoothstep(0.14, 0.44, h)) * (0.72 + 0.56 * layer);
        vec3 c = mix(rock, uSnow, vSnow) * vTone;
        vec3 fromSun = normalize(vec3(uSun.x, 0.55, uSun.z));
        float lit = max(0.0, dot(n, normalize(uKey + fromSun * 0.8)));
        c *= mix(vec3(0.34, 0.4, 0.45), vec3(1.42, 1.36, 1.28), lit);
        gl_FragColor = vec4(lakeHaze(c, vWorld), 1.0);
        ${END}
      }
    `,
  });
}

/** Ліс на березі: ті самі фарби, що на острові, у тому самому тумані, що й гори. */
export function createForestMaterial(part: DayPart, base: number, haze: number, sun?: THREE.Vector3): THREE.ShaderMaterial {
  const paints = LAKE_PAINTS[part];
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...landLight(part, sun),
      uPaint: { value: paints.map((hex) => new THREE.Color(hex)) },
      uBase: { value: base },
      uHaze: { value: haze },
    },
    vertexShader: /* glsl */ `
      attribute float paint;
      attribute float tone;
      uniform vec3 uPaint[${paints.length}];
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vColour;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormal = normal;
        vColour = uPaint[int(paint + 0.5)] * tone;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying vec3 vColour;
      uniform vec3 uKey;
      ${AIR}
      ${DISTANCE}
      void main() {
        vec3 n = normalize(vNormal);
        if (dot(n, cameraPosition - vWorld) < 0.0) n = -n;
        float lit = 0.5 + 0.5 * dot(n, uKey);
        vec3 c = vColour * mix(vec3(0.34, 0.4, 0.44), vec3(1.3, 1.24, 1.12), lit * lit);
        float far = smoothstep(84.0, 122.0, length(vWorld.xz));
        c = mix(c, airAt(vec3(vWorld.x, 0.02 * length(vWorld.xz), vWorld.z) / length(vWorld.xz)), far * uHaze);
        gl_FragColor = vec4(lakeHaze(c, vWorld), 1.0);
        ${END}
      }
    `,
  });
}

const WATER_VERTEX = /* glsl */ `
  #ifdef MIRROR
    uniform mat4 textureMatrix;
    varying vec4 vMirror;
  #endif
  varying vec3 vWorld;
  void main() {
    #ifdef MIRROR
      vMirror = textureMatrix * vec4(position, 1.0);
    #endif
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const WATER_FRAGMENT = /* glsl */ `
  #ifdef MIRROR
    uniform sampler2D tDiffuse;
    varying vec4 vMirror;
  #endif
  varying vec3 vWorld;
  uniform vec3 uDeep;
  uniform vec3 uGlow;
  uniform float uGlowStrength;
  uniform float uTime;
  uniform float uIsle;
  uniform vec3 uOrb;
  uniform float uPath;
  #ifdef FOG
    uniform vec3 uMist;
    uniform float uFog;
  #endif
  ${AIR}
  void main() {
    vec3 view = cameraPosition - vWorld;
    float far = length(view);
    view /= far;
    vec2 p = vWorld.xz;
    float r = length(p);
    // Брижі: дрібні біля камери, далі вода гладка — інакше відбиття гір рябить.
    vec2 q = p * 2.4 + vec2(uTime * 0.12, uTime * 0.05);
    float a = noise21(q) - 0.5;
    float b = noise21(q * 2.3 + 17.0) - 0.5;
    float wind = smoothstep(0.3, 0.75, 0.62 * noise21(p * 0.09 + 3.0) + 0.38 * noise21(p * 0.21 + 11.0));
    // Кола від скелі острова.
    float ring = sin(r * 9.0 / uIsle - uTime * 0.7) * exp(-(r - uIsle * 1.2) * 0.9 / uIsle) * step(uIsle, r);
    float calm = (0.45 + 0.4 * wind) / (1.0 + far * 0.05);
    vec2 ripple = vec2(a * 0.012 + b * 0.006, a * 0.03 + b * 0.022 + ring * 0.006) * calm;
    #ifdef MIRROR
      vec3 mirror = texture2D(tDiffuse, vMirror.xy / vMirror.w + ripple).rgb;
    #else
      vec3 mirror = airAt(normalize(vec3(-view.x, view.y + ripple.y * 6.0, -view.z)));
    #endif
    // Згори видно глибину, навскіс — відбиття.
    vec3 c = mix(uDeep, mirror, mix(0.5, 0.96, pow(1.0 - max(view.y, 0.0), 3.0)));
    // Світло кристала на воді: лежить біля острова й дрібниться на брижах.
    float pool = exp(-max(r - uIsle * 1.05, 0.0) * 2.3 / uIsle);
    c += uGlow * uGlowStrength * pool * (0.2 + 0.24 * max(0.0, a + b * 0.8));
    // Доріжка від місяця чи сонця (ADR-0289): окремі лежачі відблиски, що
    // спалахують і гаснуть. Клітинка рахується в кутах від камери, тож удалині
    // відблиски дрібнішають рівно, а не миготять піском.
    vec2 toSun = normalize(uSun.xz);
    vec2 look = normalize(-view.xz);
    float aside = look.x * toSun.y - look.y * toSun.x;
    float width = 0.05 + 0.1 * view.y;
    float path = exp(-aside * aside / (width * width)) * smoothstep(0.0, 0.03, view.y) * (1.0 - smoothstep(0.16, 0.42, view.y));
    vec2 grid = vec2(aside * 75.0, log(far) * 34.0);
    grid.x += hash21(vec2(floor(grid.y), 3.0)) * 7.0;
    vec2 cell = floor(grid);
    vec2 at = fract(grid) - 0.5;
    float seed = hash21(cell);
    float blink = sin(uTime * (0.7 + 1.3 * hash21(cell + 4.0)) + seed * 40.0);
    float dash = smoothstep(1.0, 0.1, length(at / vec2(0.24 + 0.24 * seed, 0.12)));
    c += uOrb * uPath * dash * step(1.0 - 0.75 * path, hash21(cell + 9.0)) * smoothstep(-0.1, 0.9, blink) * path;
    #ifdef FOG
      // Ранковий туман стелиться пасмами: навскіс крізь нього більше, ніж згори.
      vec2 bank = p * vec2(0.16, 0.34) + vec2(uTime * 0.02, uTime * 0.008);
      float veil = 0.6 * noise21(bank) + 0.4 * noise21(bank * 2.7 + 5.0);
      c = mix(c, uMist, uFog * smoothstep(0.24, 0.72, veil) * smoothstep(uIsle * 1.1, uIsle * 4.0, r) * (1.0 - 0.6 * view.y));
    #endif
    c = mix(c, airAt(vec3(-view.x, 0.015, -view.z)), smoothstep(35.0, 130.0, r) * 0.75);
    gl_FragColor = vec4(c, 1.0);
    ${END}
  }
`;

const WATER_RADIUS = 230;

/** Скільки кадрів підряд вода тримає те саме відбиття, поки камера стоїть. */
const MIRROR_IDLE_FRAMES = 3;

/**
 * Дзеркало three (`Reflector`) із двома змінами.
 *
 * Текстура 8-бітна й sRGB, а не HalfFloat: HalfFloat-цілі — підозрюваний у
 * білому тлі на пристрої власника (див. `render/envMap.ts`), а лінійні вісім
 * біт дали б смуги на нічному небі.
 *
 * Поки камера стоїть, відбиття оновлюється раз на три кадри: рухаються лише
 * брижі, а вони — у шейдері води. Так спокійна головна не малює сцену двічі.
 */
function createMirror(geometry: THREE.BufferGeometry, mirror: LakeMirror, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string>, everyFrame: boolean, shine: Shine): Reflector {
  const lake = new Reflector(geometry, {
    textureWidth: mirror.size,
    textureHeight: mirror.size,
    multisample: mirror.samples,
    clipBias: 0.001,
    shader: {
      name: 'LakeWater',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
    },
  });
  const { texture } = lake.getRenderTarget();
  texture.type = THREE.UnsignedByteType;
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = lake.material as THREE.ShaderMaterial;
  material.defines = { ...defines, MIRROR: '' };
  // `Reflector` клонує юніформи шейдера, а колір світла тут спільний з островом.
  Object.assign(material.uniforms, uniforms);

  const render = lake.onBeforeRender.bind(lake);
  const seen = { world: new THREE.Matrix4(), projection: new THREE.Matrix4() };
  let age = Infinity;
  lake.onBeforeRender = (...args) => {
    const camera = args[2];
    const still = seen.world.equals(camera.matrixWorld) && seen.projection.equals(camera.projectionMatrix);
    age += 1;
    if (!everyFrame && still && age < MIRROR_IDLE_FRAMES) return;
    age = 0;
    seen.world.copy(camera.matrixWorld);
    seen.projection.copy(camera.projectionMatrix);
    const { value } = shine;
    shine.value = 1;
    render(...args);
    shine.value = value;
  };
  return lake;
}

export interface LakeWater {
  mesh: THREE.Mesh;
  uniforms: { uTime: THREE.IUniform<number>; uGlow: THREE.IUniform<THREE.Color> };
  dispose: () => void;
}

interface LakeWaterOptions {
  part: DayPart;
  /** Спільний напрям на світило (див. `airUniforms`). */
  sun?: THREE.Vector3;
  shine?: Shine;
  mirror: LakeMirror | null;
  /** Радіус острова й рівень води у сцені. */
  isle: number;
  level: number;
  /** Колір світла на воді — той самий об'єкт, що змінює сцена; сила 0 — без нього. */
  glow: THREE.Color;
  glowStrength: number;
  /** Зменшений рух малює кадри на прохання: кожен мусить бути повним. */
  everyFrame: boolean;
}

export function createLakeWater({ part, sun, shine = { value: 1 }, mirror, isle, level, glow, glowStrength, everyFrame }: LakeWaterOptions): LakeWater {
  const { path, fog } = LAKE_LOOK[part];
  const own = {
    uDeep: { value: new THREE.Color(LAKE_LAND[part].deep) },
    uGlow: { value: glow },
    uGlowStrength: { value: glowStrength },
    uTime: { value: 0 },
    uIsle: { value: isle },
    uOrb: { value: new THREE.Color(LAKE_SKY[part].orb) },
    uPath: { value: path },
    uMist: { value: new THREE.Color(LAKE_LAND[part].mist) },
    uFog: { value: fog },
  };
  const uniforms = { ...airUniforms(part, sun), ...own };
  const defines: Record<string, string> = fog > 0 ? { FOG: '' } : {};
  const geometry = new THREE.CircleGeometry(WATER_RADIUS, 96);
  const mesh = mirror
    ? createMirror(geometry, mirror, uniforms, defines, everyFrame, shine)
    : new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, defines, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = level;
  mesh.name = 'Lake water';
  return {
    mesh,
    uniforms: own,
    dispose: () => {
      geometry.dispose();
      if (mesh instanceof Reflector) mesh.dispose();
      else (mesh.material as THREE.Material).dispose();
    },
  };
}

/**
 * Легкий туман над водою (ADR-0295): кілька низьких завіс довкола острова.
 * Видно лише дальню стінку кожної — вона за островом, тож між камерою й
 * героєм туману немає ніколи.
 */
const FOG_RINGS = [
  { reach: 2.6, tall: 0.16 },
  { reach: 6, tall: 0.42 },
  { reach: 14, tall: 1.1 },
  { reach: 30, tall: 2.3 },
] as const;
const FOG_SEGMENTS = 48;

export function buildLakeFog(isle: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const at: number[] = [];
  FOG_RINGS.forEach(({ reach, tall }, k) => {
    for (let j = 0; j < FOG_SEGMENTS; j += 1) {
      const corner = (i: number, up: number) => {
        const a = (i / FOG_SEGMENTS) * Math.PI * 2;
        positions.push(Math.cos(a) * reach * isle, up * tall * isle, Math.sin(a) * reach * isle);
        at.push(up, k);
      };
      for (const [i, up] of [[j, 0], [j, 1], [j + 1, 1], [j, 0], [j + 1, 1], [j + 1, 0]] as const) corner(i, up);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('at', new THREE.BufferAttribute(new Float32Array(at), 2));
  return g;
}

export function createFogMaterial(part: DayPart): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uMist: { value: new THREE.Color(LAKE_LAND[part].mist) },
      uFog: { value: LAKE_LOOK[part].fog },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 at;
      varying vec2 vAt;
      varying vec3 vPlace;
      void main() {
        vAt = at;
        vPlace = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uMist;
      uniform float uFog;
      uniform float uTime;
      varying vec2 vAt;
      varying vec3 vPlace;
      ${CELL_NOISE}
      void main() {
        float turn = atan(vPlace.z, vPlace.x) / 6.2831853;
        float drift = uTime * 0.02 * (1.0 + vAt.y * 0.4) + vAt.y * 5.0;
        float bank = 0.62 * ringNoise(turn, 16.0, drift, uTime * 0.02 + vAt.y) + 0.38 * ringNoise(turn, 47.0, drift * 2.3, vAt.x * 1.4 + vAt.y);
        // Верх завіси рваний, низ тане у воді: рівної смуги немає ніде.
        float body = smoothstep(0.0, 0.16, vAt.x) * (1.0 - smoothstep(0.1, 0.35 + 0.65 * bank, vAt.x));
        gl_FragColor = vec4(uMist, body * smoothstep(0.25, 0.7, bank) * uFog);
        ${END}
      }
    `,
  });
}
