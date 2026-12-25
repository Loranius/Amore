// ============================================================
// Гірське озеро (ADR-0282): небо, гори й вода — шейдери.
// ------------------------------------------------------------
// Одне небо на все (`airAt`): його малює купол, у ньому тонуть гори, ним
// же стає вода вдалині. Тому на обрії нічого не змикається швом. Кольори —
// з `lakePalette.ts`.
// ============================================================
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type { LakeMirror } from './lakeMirror';
import { AIR_STOPS, LAKE_LAND, LAKE_SKY, type LakeTheme } from './lakePalette';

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
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise21(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
               mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;

const airUniforms = (theme: LakeTheme) => {
  const sky = LAKE_SKY[theme];
  return {
    uZenith: { value: new THREE.Color(sky.zenith) },
    uMid: { value: new THREE.Color(sky.mid) },
    uHorizon: { value: new THREE.Color(sky.horizon) },
    uWarm: { value: new THREE.Color(sky.warm) },
    uWarmK: { value: sky.warmK },
    uSun: { value: new THREE.Vector3(...sky.sun).normalize() },
  };
};

export function createLakeSkyMaterial(theme: LakeTheme): THREE.ShaderMaterial {
  const sky = LAKE_SKY[theme];
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    defines: sky.stars ? { NIGHT: '' } : {},
    uniforms: {
      ...airUniforms(theme),
      uOrb: { value: new THREE.Color(sky.orb) },
      uHalo: { value: sky.halo },
      uTime: { value: 0 },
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
      uniform float uTime;
      ${AIR}
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = airAt(d);
        float near = dot(d, uSun);
        #ifdef NIGHT
          vec3 haloColour = mix(uOrb, vec3(0.45, 0.7, 0.95), 0.85);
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
          vec2 sphere = vec2(atan(d.z, d.x) * 46.0, d.y * 44.0);
          vec2 cell = floor(sphere);
          float h = hash21(cell);
          vec2 star = vec2(hash21(cell + 7.1), hash21(cell + 3.7)) * 0.6 + 0.2;
          float spark = smoothstep(0.08, 0.0, length(fract(sphere) - star)) * step(0.86, h);
          float twinkle = 0.75 + 0.25 * sin(uTime * (0.6 + h) + h * 40.0);
          c += vec3(1.0, 0.95, 0.9) * spark * smoothstep(0.1, 0.35, d.y) * (0.35 + 0.65 * hash21(cell + 1.3)) * twinkle;
        #endif
        gl_FragColor = vec4(c, 1.0);
        ${END}
      }
    `,
  });
}

/** Гори: камінь і сніг цілими гранями, підніжжя в тумані, усе — у небі. */
export function createMountainMaterial(theme: LakeTheme, base: number, height: number, haze: number): THREE.ShaderMaterial {
  const land = LAKE_LAND[theme];
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...airUniforms(theme),
      uRock: { value: new THREE.Color(land.rock) },
      uLow: { value: new THREE.Color(land.rockLow) },
      uSnow: { value: new THREE.Color(land.snow) },
      uMist: { value: new THREE.Color(land.mist) },
      uKey: { value: KEY.clone() },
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
      uniform vec3 uMist;
      uniform vec3 uKey;
      uniform float uBase;
      uniform float uHeight;
      uniform float uHaze;
      ${AIR}
      void main() {
        vec3 n = normalize(vNormal);
        if (n.y < 0.0) n = -n;
        float h = (vWorld.y - uBase) / uHeight;
        vec3 c = mix(mix(uLow, uRock, smoothstep(0.12, 0.42, h)), uSnow, vSnow) * vTone;
        vec3 fromSun = normalize(vec3(uSun.x, 0.55, uSun.z));
        c *= 0.42 + 0.85 * max(0.0, dot(n, normalize(uKey + fromSun * 0.8)));
        vec3 d = normalize(vWorld - cameraPosition);
        vec3 air = airAt(vec3(d.x, 0.02, d.z));
        c = mix(c, air, uHaze);
        c = mix(c, mix(air, uMist, 0.35), (1.0 - smoothstep(0.0, 0.34, h)) * 0.8);
        gl_FragColor = vec4(c, 1.0);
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
function createMirror(geometry: THREE.BufferGeometry, mirror: LakeMirror, uniforms: Record<string, THREE.IUniform>, everyFrame: boolean): Reflector {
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
  material.defines = { MIRROR: '' };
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
    render(...args);
  };
  return lake;
}

export interface LakeWater {
  mesh: THREE.Mesh;
  uniforms: { uTime: THREE.IUniform<number>; uGlow: THREE.IUniform<THREE.Color> };
  dispose: () => void;
}

interface LakeWaterOptions {
  theme: LakeTheme;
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

export function createLakeWater({ theme, mirror, isle, level, glow, glowStrength, everyFrame }: LakeWaterOptions): LakeWater {
  const own = {
    uDeep: { value: new THREE.Color(LAKE_LAND[theme].deep) },
    uGlow: { value: glow },
    uGlowStrength: { value: glowStrength },
    uTime: { value: 0 },
    uIsle: { value: isle },
  };
  const uniforms = { ...airUniforms(theme), ...own };
  const geometry = new THREE.CircleGeometry(WATER_RADIUS, 96);
  const mesh = mirror
    ? createMirror(geometry, mirror, uniforms, everyFrame)
    : new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT }));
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
