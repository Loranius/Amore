import { SOFT_NORMAL_GLSL, softNormals, softScalar } from '@/features/home/diorama/softNormals';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { DIORAMA_SHADE } from '@/features/home/diorama/dioramaStyle';
import { CROWN_SHADE_GLSL, crownShadeTint, crownUniform, type CrownSphere } from '@/features/home/diorama/crownShade';
import { rockGrainTexture } from '../scene/rockGrainTexture';
import { SHADOW_FRAGMENT_PARS, SHADOW_TINT, SHADOW_VERTEX, SHADOW_VERTEX_PARS, shadowLightUniforms } from '@/features/home/diorama/shadowSun';
import { PAINT, buildCrystalIsland, type IslandMesh } from './crystalIsland';

// ============================================================
// Матеріал каменю й трави — спільний для летючих острівців і гірського
// озера (`createIslandMaterial`), і летючий острівець кристала: плити,
// колони з плющем, скеля (ADR-0221, ADR-0242). Від ADR-0282 острівець —
// лише тло входу й реєстрації; на головній кристал стоїть серед озера.
// Геометрія — `crystalIsland.ts`; тут фарби.
// ============================================================

const END = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;

const KEY = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

/** Фарби: бруківка, скеля, камінь руїн, плющ, самоцвіт, земля між плитами. */
/**
 * Гранчастий low-poly за референсом (ADR-0227): плити майже білі з лілом,
 * колони — теплий білий камінь, підошва — насичений фіолетовий, плющ
 * соковито-зелений.
 */
/*
 * Природна гама (власник, 2026-10-06: «руїни менш білими/пластиковими …
 * платформа природніша»): плити — теплий сірий камінь, руїни — вивітрений
 * пісковик, скеля — темний сланцево-ліловий камінь замість насиченого
 * синього, земля — бура. Лілове лишається лише в тіні скелі.
 */
/*
 * Святилище (ADR-0242, власник 2026-10-05: «зелень доповнює рожеве, а не
 * домінує»): плющ — м'якший і прохолодніший зелений; скеля — світліший
 * лілово-сланцевий камінь замість майже чорного (підошва читалась дірою);
 * 8 — дрібні рожеві квіти, 9 — світліші пласти породи в підошві.
 */
const ISLAND_PAINTS: Record<'light' | 'dark', readonly string[]> = {
  light: ['#d2ccc0', '#7f8b8f', '#c4b8a4', '#6a9a5c', '#ffd9a0', '#77644f', '#ffffff', '#8b989c', '#f6d9a0', '#a2adaf'],
  dark: ['#8f9290', '#3f4c54', '#8f8a80', '#4d7a55', '#f3c98a', '#4c4036', '#dfe8ee', '#2b363d', '#e9c48c', '#5f6f77'],
};

/**
 * Серпанок для далекого оточення (ADR-0224): що далі від осі острова, то
 * ближче колір до повітря сцени. Рахується від осі, а не від камери, —
 * інакше на далекому зумі тонув би й сам острів.
 */
export interface IslandHaze {
  colour: string;
  from: number;
  to: number;
  strength: number;
}

/**
 * Матеріал острова: фарба з палітри, м'яке світло діорами. Палітра
 * будь-якої довжини.
 */
/**
 * Поверхня каменю (ADR-0243): скелі озера й острівець кристала. Летючий
 * острівець дерева ділить цей матеріал і нічого з цього не отримує.
 */
export interface IslandSurface {
  /**
   * Зерно каменю (`rockGrainTexture`): сіра безшовна карта, накладена з
   * трьох боків (triplanar), тож на колоні не тягнеться й не має шва.
   * Лягає лише на камінь — не на плющ, квіти, самоцвіти й хмари.
   */
  grain?: THREE.Texture | null;
  /**
   * Які фарби палітри — камінь, тобто отримують зерно. Типово — усе, крім
   * плюща, самоцвітів, хмар і квітів (слоти 3, 4, 6, 8 палітри кристала).
   * Острів вулкана має іншу палітру й передає лише плато, скелю й брили.
   */
  stonePaints?: readonly number[];
  /**
   * Руїни (фарба 2) темніють і зеленіють до землі, з патьоками — лише в
   * святилищі кристала. У палітрі рифу слот 2 — брили, і без цього прапорця
   * уламки вулкана зеленіли (виміряно в DevTools, ADR-0246).
   */
  mossyRuins?: boolean;
  /** Висота землі святилища у сцені: від неї темніє й зеленіє низ колон. */
  ground?: number;
  /**
   * Тіні від справжньої карти тіней three.js (напрямлене світло з
   * `castShadow`). Шейдер бере маску тіні тим самим `getShadowMask()`, що й
   * `ShadowMaterial`, і темнить нею лише освітлений бік.
   */
  shadows?: boolean;
  /**
   * Відблиск кристала на оточенні (ADR-0260, власник: «кристал освітлює
   * камені, колони, рослини та землю навколо себе — тоді він не виглядає
   * наклеєним на сцену»). Колір колонії, що спадає з відстанню від центру
   * кристала; грані, повернуті до нього, ловлять більше.
   */
  crystalSpill?: { colour: THREE.Color; strength: number; centre: THREE.Vector3; reach: number };
  /** Тінь крони на землі (ADR-0289): кулі крони у сцені. */
  crown?: { spheres: readonly CrownSphere[]; night: boolean };
}


export function createIslandMaterial(paints: readonly string[], haze?: IslandHaze, surface?: IslandSurface): THREE.ShaderMaterial {
  const count = paints.length;
  const grain = surface?.grain ?? null;
  const stoneTest = surface?.stonePaints
    ? surface.stonePaints.map((k) => `i == ${Math.round(k)}`).join(' || ') || 'false'
    : 'i != 3 && i != 4 && i != 6 && i != 8';
  const shadows = surface?.shadows === true;
  const own = {
    uPaint: { value: paints.map((hex) => new THREE.Color(hex)) },
    uKey: { value: KEY.clone() },
    uAmbient: { value: 0.52 },
    uTime: { value: 0 },
    uHaze: { value: new THREE.Color(haze?.colour ?? '#000000') },
    uHazeRange: { value: new THREE.Vector3(haze?.from ?? 1, haze?.to ?? 2, haze?.strength ?? 0) },
    uGrain: { value: grain },
    uGround: { value: surface?.ground ?? 0 },
    uShadowTint: { value: SHADOW_TINT.clone() },
    uSpillColour: { value: surface?.crystalSpill?.colour.clone() ?? new THREE.Color(0, 0, 0) },
    uSpillStrength: { value: surface?.crystalSpill?.strength ?? 0 },
    uSpillCentre: { value: surface?.crystalSpill?.centre.clone() ?? new THREE.Vector3() },
    uSpillReach: { value: surface?.crystalSpill?.reach ?? 1 },
    ...(surface?.crown ? { uCrown: { value: crownUniform(surface.crown.spheres) }, uCrownTint: { value: crownShadeTint(surface.crown.night) } } : {}),
  };
  const defines: Record<string, string> = {};
  if (grain) defines.USE_STONE_GRAIN = '';
  if (surface?.mossyRuins) defines.USE_MOSSY_RUINS = '';
  if (surface?.crystalSpill) defines.USE_CRYSTAL_SPILL = '';
  if (surface?.crown) defines.USE_CROWN_SHADE = '';
  if (shadows) defines.USE_DIORAMA_SHADOWS = '';
  return new THREE.ShaderMaterial({
    // Обидва боки: віяла кришок плит і кавалків закручені як прийдеться, а
    // нормаль шейдер однаково повертає до камери. Перший кадр показав
    // бруківку білою сіткою — кришки відсікались, лишались самі стінки.
    side: THREE.DoubleSide,
    defines,
    // Маска тіні three приходить лише в матеріал зі світлом: тоді рендерер
    // кладе в нього карти тіней і їхні матриці.
    lights: shadows,
    uniforms: shadows ? { ...shadowLightUniforms(), ...own } : own,
    vertexShader: /* glsl */ `
      attribute float paint;
      attribute float tone;
      attribute float glow;
      varying vec3 vWorld;
      varying float vPaint;
      varying float vTone;
      varying float vGlow;
      varying vec3 vNormal;
      ${SHADOW_VERTEX_PARS}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vNormal = mat3(modelMatrix) * normal;
        vPaint = paint;
        vTone = tone;
        vGlow = glow;
        ${SHADOW_VERTEX}
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uPaint[${count}];
      uniform vec3 uSpillColour;
      uniform float uSpillStrength;
      uniform vec3 uSpillCentre;
      uniform float uSpillReach;
      uniform vec3 uKey;
      uniform float uAmbient;
      uniform float uTime;
      uniform vec3 uHaze;
      uniform vec3 uHazeRange;
      uniform sampler2D uGrain;
      uniform float uGround;
      uniform vec3 uShadowTint;
      varying vec3 vWorld;
      varying float vPaint;
      varying float vTone;
      varying float vGlow;
      varying vec3 vNormal;
      ${SHADOW_FRAGMENT_PARS}
      ${DIORAMA_SHADE}
      ${SOFT_NORMAL_GLSL}
      ${surface?.crown ? CROWN_SHADE_GLSL : ''}
      #ifdef USE_CRYSTAL_SPILL
        // Каустика (ADR-0289): самоцвіт кидає на землю не пляму, а живу сітку.
        float gemNet(vec2 p, float t) {
          float a = 1.0 - abs(sin(p.x + 1.1 * sin(p.y * 1.3 + t)));
          float b = 1.0 - abs(sin(p.y * 1.1 - t * 0.7 + 1.2 * sin(p.x * 0.8 - t * 0.6)));
          return pow(max(a, b), 7.0) + 0.6 * pow(a * b, 3.0);
        }
      #endif
      #ifdef USE_STONE_GRAIN
        // Зерно з трьох проєкцій, змішаних за нормаллю: без розгортки й без
        // шва; середина карти 0.86 — ділимо, щоб зерно не пригасило камінь.
        float stoneGrain(vec3 p, vec3 n) {
          vec3 w = pow(abs(n), vec3(4.0));
          w /= (w.x + w.y + w.z);
          float g = texture2D(uGrain, p.zy * 1.7).r * w.x
                  + texture2D(uGrain, p.xz * 1.7).r * w.y
                  + texture2D(uGrain, p.xy * 1.7).r * w.z;
          return g / 0.86;
        }
      #endif
      void main() {
        // Обтічне світло на гранчастому острові (власник, 2026-10-04).
        vec3 n = softNormal(vNormal, vWorld);
        vec3 view = normalize(cameraPosition - vWorld);
        int i = int(vPaint + 0.5);
        vec3 base = uPaint[0];
        for (int k = 1; k < ${count}; k++) if (k == i) base = uPaint[k];
        vec3 albedo = base * vTone;
        // Камінь — фарби з \`stonePaints\` (типово все, крім плюща, самоцвітів, хмар і квітів).
        bool stone = ${stoneTest};
        #ifdef USE_STONE_GRAIN
          if (stone) {
            albedo *= mix(1.0, stoneGrain(vWorld, n), 0.85);
            // Руїни (2): низ темніший і зеленіє — колона століттями стоїть
            // у вологій землі; на прямовисних гранях — темні патьоки згори.
            #ifdef USE_MOSSY_RUINS
            if (i == 2) {
              float h = vWorld.y - uGround;
              float foot = 1.0 - smoothstep(0.0, 0.32, h);
              albedo *= mix(1.0, 0.72, foot);
              albedo = mix(albedo, uPaint[3] * 0.55, foot * 0.28);
              float side = 1.0 - abs(n.y);
              float streak = texture2D(uGrain, vec2(dot(vWorld.xz, vec2(3.1, 2.3)), vWorld.y * 0.35)).r;
              albedo *= mix(1.0, smoothstep(0.55, 1.0, streak) * 0.25 + 0.78, side * 0.7);
            }
            #endif
          }
        #endif
        vec3 c = dioramaShade(albedo, n, view);
        c = dioramaShadow(c, n, uKey, uShadowTint);
        #ifdef USE_CROWN_SHADE
          if (n.y > 0.2) c = crownShade(c, vWorld, uKey, uTime);
        #endif
        #ifdef USE_CRYSTAL_SPILL
          // Відблиск кристала (ADR-0260): спадає до \`uSpillReach\` (квадратичний
          // спад гасив його вже біля самих кристалів — виміряно кадром),
          // грань, повернута до кристала, ловить утричі більше за відвернуту.
          vec3 toCrystal = uSpillCentre - vWorld;
          float spillDist = length(toCrystal);
          float spillFall = 1.0 - smoothstep(0.0, uSpillReach, spillDist);
          float spillFace = 0.25 + 0.75 * max(0.0, dot(n, toCrystal / max(spillDist, 1e-4)));
          float net = gemNet(vWorld.xz * 6.5, uTime * 0.45) * smoothstep(0.35, 0.8, n.y);
          c += albedo * uSpillColour * uSpillStrength * spillFall * spillFace * (0.72 + 1.5 * net);
        #endif
        // Самоцвіти в скелі світяться самі й повільно дихають.
        c = mix(c, base * (1.25 + 0.2 * sin(uTime * 1.3 + vWorld.x * 3.0)), vGlow * 0.85);
        float haze = smoothstep(uHazeRange.x, uHazeRange.y, length(vWorld)) * uHazeRange.z;
        c = mix(c, uHaze, haze);
        gl_FragColor = vec4(c, 1.0);
        ${END}
      }
    `,
  });
}

/** Пологіше за цей кут — світло плавне; гостріше — злам (край скелі, ребро брили). */
export const ISLAND_CREASE_DEG = 55;

export function meshGeometry(mesh: IslandMesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  g.setAttribute('paint', new THREE.BufferAttribute(mesh.paint, 1));
  g.setAttribute('tone', new THREE.BufferAttribute(softScalar(mesh.positions, mesh.tone, ISLAND_CREASE_DEG), 1));
  g.setAttribute('glow', new THREE.BufferAttribute(mesh.glow, 1));
  g.setAttribute('normal', new THREE.BufferAttribute(softNormals(mesh.positions, ISLAND_CREASE_DEG), 3));
  g.computeBoundingSphere();
  return g;
}

/** М'яке кругле сяйво (для основи кристала й самоцвітів). */
function createGlowMaterial(tint: string, strength: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    uniforms: { uColour: { value: new THREE.Color(tint) }, uStrength: { value: strength }, uPulse: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uStrength;
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        float a = pow(smoothstep(1.0, 0.0, r), 2.2) * uStrength * uPulse;
        gl_FragColor = vec4(uColour * a, a);
      }
    `,
  });
}

interface CrystalIslandProps {
  seed: string;
  theme: 'light' | 'dark';
  /** Радіус верхівки острова в одиницях сцени. */
  radius: number;
  groundY: number;
  /** Колір сяйва в основі кристала — колір колонії. */
  glowColour: THREE.Color;
  /** Висота монарха в сцені — сяйво під нього. */
  crystalHeight: number;
  reduceMotion: boolean;
  /** Друзи-самоцвіти на плитах — спільні вихідні пари (ADR-0237). */
  druses?: number;
}

/** Летючий острівець кристала — тло входу й реєстрації (ADR-0228). */
export function CrystalIsland({ seed, theme, radius, groundY, glowColour, crystalHeight, reduceMotion, druses = 0 }: CrystalIslandProps) {
  const built = useMemo(() => buildCrystalIsland(seed, radius, druses), [seed, radius, druses]);
  const island = useMemo(() => meshGeometry(built.island), [built]);
  const debris = useMemo(() => meshGeometry(built.debris), [built]);
  const ground = useMemo(() => meshGeometry(built.ground), [built]);
  const glowHex = `#${glowColour.getHexString()}`;
  // Зерно каменю — одна сіра карта 256² (ADR-0243).
  const grain = useMemo(() => rockGrainTexture(), []);
  useEffect(() => () => grain?.dispose(), [grain]);
  const materials = useMemo(() => {
    // Земля кристала світиться його кольором, а не сталим рожевим самоцвітів.
    const groundPaints = ISLAND_PAINTS[theme].map((hex, i) => (i === PAINT.gem ? glowHex : hex));
    const spill = {
      colour: new THREE.Color(glowHex),
      strength: theme === 'dark' ? 4.0 : 2.5,
      centre: new THREE.Vector3(0, groundY + crystalHeight * 0.2, 0),
      reach: Math.max(radius * 1.05, crystalHeight * 0.9),
    };
    return {
      island: createIslandMaterial(ISLAND_PAINTS[theme], undefined, { grain, ground: groundY, mossyRuins: true, crystalSpill: spill }),
      ground: createIslandMaterial(groundPaints, undefined, { crystalSpill: spill }),
      // ADR-0260: кристал світить із землі, біля самої землі.
      core: createGlowMaterial(glowHex, theme === 'dark' ? 0.2 : 0.14),
    };
  }, [theme, glowHex, grain, groundY, crystalHeight, radius]);
  const debrisRef = useRef<THREE.Group>(null);

  useEffect(() => () => { island.dispose(); debris.dispose(); ground.dispose(); }, [island, debris, ground]);
  useEffect(() => () => { for (const m of Object.values(materials)) m.dispose(); }, [materials]);

  useFrame(({ clock }) => {
    const t = reduceMotion ? 0 : clock.getElapsedTime();
    materials.island.uniforms.uTime!.value = t;
    materials.ground.uniforms.uTime!.value = t;
    materials.core.uniforms.uPulse!.value = 0.85 + 0.15 * Math.sin(t * 0.9);
    // Уламки повільно пливуть довкола й гойдаються.
    if (debrisRef.current) {
      debrisRef.current.rotation.y = t * 0.03;
      debrisRef.current.position.y = Math.sin(t * 0.5) * radius * 0.02;
    }
  });

  return (
    <group position={[0, groundY, 0]}>
      <mesh geometry={island} material={materials.island} />
      <mesh geometry={ground} material={materials.ground} />
      <group ref={debrisRef}>
        <mesh geometry={debris} material={materials.island} />
      </group>
      {/* Сяйво в основі кристала — біля самої землі: вище воно лягало
          круглим ореолом поперек монарха (ADR-0242). */}
      <Billboard position={[0, crystalHeight * 0.06, 0]}>
        <mesh material={materials.core} renderOrder={5}>
          <planeGeometry args={[crystalHeight * 0.85, crystalHeight * 0.5]} />
        </mesh>
      </Billboard>
    </group>
  );
}
