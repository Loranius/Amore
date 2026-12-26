// ============================================================
// Дерево v2 — матеріали світу (ADR-0218).
// ------------------------------------------------------------
// Уся сцена «намальована, а не освітлена», як кристал v2: тон грані —
// колір × м'яке світло діорами (ADR-0220) × власний зсув, пласкі грані з
// похідних позиції. Туману немає, як і в острова й неба (ADR-0224): туман
// старої луки тонув дерево в кольорі свого обрію, і на далекому зумі
// дерево ставало фіолетовим над незайманим островом.
//
// Світло — те саме, що над гірським озером (ADR-0282): світла тема — ранок,
// темна — місячна ніч.
// ============================================================
import { themeOfPart, type DayPart } from '@/lib/dayPart';
import type { TreeForm } from '@/engine/species/treeV2/geometry';
import { underSun } from '@/features/home/diorama/lake/lakePalette';
import { SOFT_NORMAL_GLSL } from '@/features/home/diorama/softNormals';
import * as THREE from 'three';
import { YEAR_FOCUS_GLSL, yearFocusUniforms, type YearFocusUniforms } from '../scene/yearFocus';
import { DIORAMA_SHADE } from '@/features/home/diorama/dioramaStyle';
import { CROWN_SHADE_GLSL, crownShadeTint, crownUniform, type CrownSphere } from '@/features/home/diorama/crownShade';

export interface TreePalette {
  /** Борозна між пластинами кори, сама кора і її освітлений бік (ADR-0284). */
  barkDeep: string;
  bark: string;
  barkLit: string;
  moss: string;
  /** Тінь усередині крони, саме листя і його освітлений верх (ADR-0283). */
  leafDeep: string;
  leaf: string;
  leafLit: string;
  leafAutumn: string;
  grass: string;
  key: string;
  keyStrength: number;
  ambient: number;
  firefly: string;
  fireflyStrength: number;
}

/**
 * Колір крони за формою дерева (ADR-0237): ялина — темна хвоя, сакура —
 * рожеве цвітіння, восени — теплий помаранч. Решта палітри спільна.
 */
export const TREE_FORM_LEAVES: Record<'spruce' | 'sakura', Record<'light' | 'dark', Pick<TreePalette, 'leafDeep' | 'leaf' | 'leafLit' | 'leafAutumn'>>> = {
  spruce: {
    light: { leafDeep: '#17452f', leaf: '#2f8055', leafLit: '#8dbd7c', leafAutumn: '#2f8055' },
    dark: { leafDeep: '#0e2a24', leaf: '#235544', leafLit: '#5d8f74', leafAutumn: '#235544' },
  },
  sakura: {
    light: { leafDeep: '#b8567c', leaf: '#f59fc0', leafLit: '#ffe3ee', leafAutumn: '#ff8a5c' },
    // Місяць холодний: денний рожевий під ним стає бузковим, тож нічні тони
    // теплі, лососеві — на екрані вони й виходять рожевими.
    dark: { leafDeep: '#5e3230', leaf: '#bd7468', leafLit: '#ecbaa8', leafAutumn: '#c2683f' },
  },
};

export const TREE_PALETTES: Record<'light' | 'dark', TreePalette> = {
  light: {
    barkDeep: '#57473a',
    bark: '#89745f',
    barkLit: '#bba78c',
    moss: '#7d9a4a',
    leafDeep: '#29502c',
    leaf: '#5f9440',
    leafLit: '#bcd069',
    leafAutumn: '#e8a53a',
    grass: '#6f9c4c',
    key: '#ffe9c8',
    keyStrength: 1.0,
    ambient: 0.55,
    firefly: '#ffd98a',
    fireflyStrength: 0.45,
  },
  dark: {
    // Ніч серед гір (ADR-0282): місячне світло, листя приглушене, а
    // світлячки — єдине тепле в кадрі.
    barkDeep: '#3d322b',
    bark: '#67584c',
    barkLit: '#93836f',
    moss: '#40603f',
    leafDeep: '#11291f',
    leaf: '#336245',
    leafLit: '#7fa968',
    leafAutumn: '#b9853a',
    grass: '#47704e',
    key: '#cfe2ee',
    keyStrength: 0.8,
    ambient: 0.46,
    firefly: '#ffdf9a',
    fireflyStrength: 1.5,
  },
};

/** Світло й небо на корі та листі за порою доби (ADR-0295). */
const TREE_LIGHT: Record<DayPart, { key: string; sky: string; strength: number }> = {
  night: { key: '#d5e6f2', sky: '#22485e', strength: 1.75 },
  morning: { key: '#ffe6a6', sky: '#bfd0b4', strength: 1.3 },
  day: { key: '#ffe9c8', sky: '#9cc8dc', strength: 1.25 },
  evening: { key: '#ffc98a', sky: '#a08a72', strength: 1.3 },
};

/** Палітра дерева цієї пори: денні барви під ранковим чи вечірнім сонцем. */
export function treePaletteAt(part: DayPart, form: TreeForm): TreePalette {
  const theme = themeOfPart(part);
  const base = form === 'oak' ? TREE_PALETTES[theme] : { ...TREE_PALETTES[theme], ...TREE_FORM_LEAVES[form][theme] };
  if (part === 'day' || part === 'night') return base;
  const lit = (hex: string) => underSun(hex, part);
  return {
    ...base,
    barkDeep: lit(base.barkDeep), bark: lit(base.bark), barkLit: lit(base.barkLit), moss: lit(base.moss),
    leafDeep: lit(base.leafDeep), leaf: lit(base.leaf), leafLit: lit(base.leafLit), leafAutumn: lit(base.leafAutumn),
    grass: lit(base.grass), key: TREE_LIGHT[part].key,
    // Надвечір світлячки прокидаються, але ніч лишається їхньою.
    fireflyStrength: part === 'evening' ? 0.9 : base.fireflyStrength,
  };
}

/** Ключ — ліворуч згори спереду, як у кристала й у двійника. */
const TREE_KEY = new THREE.Vector3(-0.55, 0.75, 0.4).normalize();

const colour = (hex: string) => new THREE.Color(hex);

/* Спільні шматки GLSL: пласка нормаль і світло. */
const LIT = /* glsl */ `
  uniform vec3 uKey;
  uniform vec3 uKeyColour;
  uniform float uKeyStrength;
  uniform float uAmbient;
  vec3 flatNormal(vec3 world) {
    vec3 n = normalize(cross(dFdx(world), dFdy(world)));
    if (dot(n, cameraPosition - world) < 0.0) n = -n;
    return n;
  }
  ${DIORAMA_SHADE}
  ${SOFT_NORMAL_GLSL}
  // М'яке пастельне світло діорами (ADR-0220). Кожен шейдер, що кличе
  // lit(), оголошує varying vWorld перед цим шматком.
  vec3 lit(vec3 base, vec3 n) {
    return dioramaShade(base, n, normalize(cameraPosition - vWorld)) * mix(vec3(1.0), uKeyColour, 0.25 * uKeyStrength);
  }
`;

function litUniforms(p: TreePalette) {
  return {
    uKey: { value: TREE_KEY.clone() },
    uKeyColour: { value: colour(p.key) },
    uKeyStrength: { value: p.keyStrength },
    uAmbient: { value: p.ambient },
  };
}

const END = /* glsl */ `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
`;

/**
 * Деревина й кора (ADR-0284). Один шейдер на дві сітки: `plates` — пластини
 * кори екземплярами (`barkPlates.ts`), без нього — сама деревина: темна
 * борозна під пластинами, гладка кора на тонких гілках (`bare`). Світло те
 * саме, що в листя, і лягає на ПЛАСКУ грань: кругле гладке світло робило
 * стовбур пластмасовим поруч із гранчастою сценою.
 */
export function createWoodMaterial(p: TreePalette, ground: number, part: DayPart, plates = false, focus: YearFocusUniforms = yearFocusUniforms(part)): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: plates ? { PLATES: '' } : {},
    uniforms: {
      ...focus,
      uKey: { value: TREE_KEY.clone() },
      uKeyColour: { value: colour(TREE_LIGHT[part].key) },
      uSky: { value: colour(TREE_LIGHT[part].sky) },
      uKeyStrength: { value: TREE_LIGHT[part].strength },
      uDeep: { value: colour(p.barkDeep) },
      uBark: { value: colour(p.bark) },
      uLit: { value: colour(p.barkLit) },
      uMoss: { value: colour(p.moss) },
      uGround: { value: ground },
    },
    vertexShader: /* glsl */ `
      attribute float owner;
      flat varying float vOwner;
      #ifdef PLATES
        attribute vec3 centre;
        attribute vec3 along;
        attribute vec3 outward;
        attribute vec4 look;
      #else
        attribute float tone;
        attribute float bare;
      #endif
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vTone;
      varying float vMoss;
      void main() {
        vOwner = owner;
        #ifdef PLATES
          // Пластина втоплена краями в деревину, а горбом стоїть над нею.
          vec3 at = centre + along * position.x * look.x
            + cross(outward, along) * position.y * look.y
            + outward * position.z * look.y;
          vNormal = mat3(modelMatrix) * outward;
          vTone = 0.28 + 0.44 * look.z;
          vMoss = look.w;
        #else
          vec3 at = position;
          vNormal = mat3(modelMatrix) * normal;
          vTone = bare * (0.42 + 1.6 * (tone - 0.94));
          vMoss = 0.0;
        #endif
        vec4 w = modelMatrix * vec4(at, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      flat varying float vOwner;
      ${YEAR_FOCUS_GLSL}
      uniform vec3 uKey;
      uniform vec3 uKeyColour;
      uniform vec3 uSky;
      uniform float uKeyStrength;
      uniform vec3 uDeep;
      uniform vec3 uBark;
      uniform vec3 uLit;
      uniform vec3 uMoss;
      uniform float uGround;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vTone;
      varying float vMoss;
      void main() {
        vec3 face = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (dot(face, cameraPosition - vWorld) < 0.0) face = -face;
        // Трохи спільної нормалі: стовбур лишається круглим, а не дзеркальцями.
        vec3 n = normalize(mix(face, normalize(vNormal), 0.3));
        float t = clamp(vTone, 0.0, 1.0);
        vec3 base = t < 0.5 ? mix(uDeep, uBark, t * 2.0) : mix(uBark, uLit, t * 2.0 - 1.0);
        base = mix(base, uMoss * (0.6 + 0.7 * t), vMoss);
        float wrap = max(0.0, (dot(n, uKey) + 0.25) / 1.25);
        // Біля самої землі небо закрите травою й корінням.
        float open = 0.55 + 0.45 * smoothstep(0.0, 0.22, vWorld.y - uGround);
        vec3 c = base * (uKeyColour * wrap * uKeyStrength + (uSky * (0.65 + 0.35 * n.y) + 0.17) * open);
        gl_FragColor = vec4(yearFocus(c, vOwner), 1.0);
        ${END}
      }
    `,
  });
}

/**
 * Листя (ADR-0283). Один шейдер на дві сітки: `cards` — окремі листки
 * екземплярами (`leafCards.ts`), без нього — темне нутро крони, на якому вони
 * сидять. Тон — рампа «тінь → листя → освітлений верх»; світло лягає на
 * купку цілком (нормаль назовні від неї), а не миготить на кожному листку.
 */
export function createLeafMaterial(p: TreePalette, ground: number, part: DayPart, cards?: { width: number }, focus: YearFocusUniforms = yearFocusUniforms(part)): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: cards ? THREE.DoubleSide : THREE.FrontSide,
    defines: cards ? { CARDS: '' } : {},
    uniforms: {
      ...focus,
      uKey: { value: TREE_KEY.clone() },
      uKeyColour: { value: colour(TREE_LIGHT[part].key) },
      uSky: { value: colour(TREE_LIGHT[part].sky) },
      uKeyStrength: { value: TREE_LIGHT[part].strength },
      uDeep: { value: colour(p.leafDeep) },
      uLeaf: { value: colour(p.leaf) },
      uLit: { value: colour(p.leafLit) },
      uAutumn: { value: colour(p.leafAutumn) },
      uWidth: { value: cards?.width ?? 1 },
      // Уночі край крони світлий від місяця й сяйва: інакше вона тоне у воді.
      uRim: { value: part === 'night' ? 2.6 : 1 },
      uTime: { value: 0 },
      uWind: { value: 1 },
      uGround: { value: ground },
    },
    vertexShader: /* glsl */ `
      attribute float owner;
      flat varying float vOwner;
      uniform float uTime;
      uniform float uWind;
      uniform float uGround;
      uniform float uWidth;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vTone;
      varying float vAutumn;
      varying float vHalf;
      #ifdef CARDS
        attribute float side;
        attribute vec3 centre;
        attribute vec3 facing;
        attribute vec3 along;
        attribute vec3 outward;
        attribute vec4 look;
      #else
        attribute float tone;
        attribute float autumn;
      #endif
      void main() {
        vOwner = owner;
        #ifdef CARDS
          float size = look.x;
          // Листок тремтить сам, понад гойдання крони: вістря, а не черешок.
          float flutter = sin(uTime * 2.3 + look.w * 40.0) * 0.16 * uWind * (0.5 + 0.5 * position.x);
          vec3 at = centre + along * position.x * size
            + cross(facing, along) * position.y * size * uWidth
            + facing * (position.z + flutter) * size;
          vec3 hold = centre;
          vNormal = mat3(modelMatrix) * mix(outward, facing, 0.35);
          vTone = look.y;
          vAutumn = look.z;
          vHalf = side;
        #else
          vec3 at = position;
          vec3 hold = position;
          vNormal = mat3(modelMatrix) * normal;
          vTone = tone;
          vAutumn = autumn;
          vHalf = 1.0;
        #endif
        vec4 w = modelMatrix * vec4(at, 1.0);
        // Той самий вітер, що в прикрас (\`createWishMaterial\`): узятий у
        // точці кріплення, тож листок їде цілим.
        vec4 h = modelMatrix * vec4(hold, 1.0);
        float lift = max(0.0, h.y - uGround);
        float phase = h.x * 1.7 + h.z * 1.3;
        w.x += sin(uTime * 1.1 + phase) * 0.018 * lift * uWind;
        w.z += cos(uTime * 0.9 + phase) * 0.012 * lift * uWind;
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      flat varying float vOwner;
      ${YEAR_FOCUS_GLSL}
      uniform vec3 uKey;
      uniform vec3 uKeyColour;
      uniform vec3 uSky;
      uniform float uKeyStrength;
      uniform vec3 uDeep;
      uniform vec3 uLeaf;
      uniform vec3 uLit;
      uniform vec3 uAutumn;
      uniform float uRim;
      varying vec3 vWorld;
      varying vec3 vNormal;
      varying float vTone;
      varying float vAutumn;
      varying float vHalf;
      void main() {
        vec3 n = normalize(vNormal);
        vec3 view = normalize(cameraPosition - vWorld);
        #ifdef CARDS
          float t = vTone;
        #else
          // Нутро крони: темне, ледь світліше вгорі.
          float t = 0.1 + 0.14 * max(0.0, n.y);
        #endif
        vec3 deep = mix(uDeep, uAutumn * 0.4, vAutumn);
        vec3 leaf = mix(uLeaf, uAutumn, vAutumn);
        vec3 lit = mix(uLit, uAutumn * 1.35, vAutumn);
        vec3 base = (t < 0.5 ? mix(deep, leaf, t * 2.0) : mix(leaf, lit, t * 2.0 - 1.0)) * vHalf;
        float wrap = max(0.0, (dot(n, uKey) + 0.3) / 1.3);
        vec3 c = base * (uKeyColour * wrap * uKeyStrength + uSky * (0.5 + 0.5 * n.y) * 0.75 + 0.1);
        #ifdef CARDS
          // Сонце чи місяць позаду просвічують край крони.
          float through = pow(max(0.0, dot(-view, normalize(vec3(0.2, 0.25, -1.0)))), 3.0) * pow(1.0 - abs(dot(n, view)), 2.0);
          c += base * uKeyColour * through * uRim;
        #endif
        gl_FragColor = vec4(yearFocus(c, vOwner), 1.0);
        ${END}
      }
    `,
  });
}

/** Листок, що падає (ADR-0289): гойдається, перевертається й гасне на землі. */
export function createFallingLeafMaterial(p: TreePalette, ground: number, part: DayPart, size: number, width: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uLeaf: { value: colour(p.leaf) },
      uLit: { value: colour(p.leafLit) },
      uKeyColour: { value: colour(TREE_LIGHT[part].key) },
      uGround: { value: ground },
      uSize: { value: size },
      uWidth: { value: width },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 from;
      attribute vec4 fall;
      uniform float uGround;
      uniform float uSize;
      uniform float uWidth;
      uniform float uTime;
      varying float vTone;
      varying vec3 vWorld;
      void main() {
        vec3 start = (modelMatrix * vec4(from, 1.0)).xyz;
        // Між падіннями листок довго не існує: їх видно по кілька, не роєм.
        float life = fract(uTime * (0.035 + 0.02 * fall.y) + fall.x) * 1.8;
        float down = min(life, 1.0);
        float swing = sin(down * (9.0 + 6.0 * fall.z) + fall.w * 6.28);
        vec3 at = start;
        at.y = mix(start.y, uGround, down * (0.75 + 0.25 * down));
        at.x += swing * 0.16 + down * (0.35 + 0.5 * fall.z);
        at.z += cos(down * 7.0 + fall.w * 9.0) * 0.12 + down * (fall.w - 0.5) * 0.7;
        float a = swing * 1.1 + fall.w * 6.28;
        float b = down * 11.0 * (fall.z - 0.3);
        vec3 along = vec3(cos(a) * cos(b), sin(b), sin(a) * cos(b));
        vec3 across = normalize(cross(along, vec3(0.2, 1.0, 0.1)));
        vec3 up = cross(across, along);
        float s = uSize * smoothstep(0.0, 0.06, life) * (1.0 - smoothstep(0.94, 1.0, life));
        at += (along * position.x + across * position.y * uWidth + up * position.z) * s;
        vTone = 0.55 + 0.45 * abs(up.y);
        vWorld = at;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uLeaf;
      uniform vec3 uLit;
      uniform vec3 uKeyColour;
      varying float vTone;
      varying vec3 vWorld;
      void main() {
        gl_FragColor = vec4(mix(uLeaf, uLit, vTone) * uKeyColour * vTone * 1.25, 1.0);
        ${END}
      }
    `,
  });
}

/** Квіти бажань: колір каналу (червоний, блакитний, зелений). */
const BLOSSOM_COLOURS = ['#ff5f7e', '#6ea8ff', '#a8f07a', '#ffffff'] as const;
/** Польові квіти вихідних: біла ромашка, жовтець, дзвоник, конюшина. */
export const FLOWER_COLOURS = ['#fff6e8', '#ffd24a', '#b58cff', '#ff8fb1'] as const;

/**
 * Дрібні квіти з кольором за індексом (`channel`). Власне світіння — їх
 * видно й у тіні крони, і вночі вони не зникають зовсім.
 */
export function createBlossomMaterial(colours: readonly string[] = BLOSSOM_COLOURS): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRed: { value: colour(colours[0]!) },
      uBlue: { value: colour(colours[1]!) },
      uGreen: { value: colour(colours[2]!) },
      uFourth: { value: colour(colours[3]!) },
    },
    vertexShader: /* glsl */ `
      attribute float channel;
      varying float vChannel;
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vChannel = channel;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRed;
      uniform vec3 uBlue;
      uniform vec3 uGreen;
      uniform vec3 uFourth;
      varying float vChannel;
      varying vec3 vWorld;
      void main() {
        vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        vec3 base = vChannel < 0.5 ? uRed : (vChannel < 1.5 ? uBlue : (vChannel < 2.5 ? uGreen : uFourth));
        float shade = 0.75 + 0.25 * abs(n.y);
        gl_FragColor = vec4(base * shade * 1.15, 1.0);
        ${END}
      }
    `,
  });
}

/**
 * Плоди й квіти бажань (яблука, квітки сакури, шишки): колір на вершину,
 * пласке освітлення граней і легке гойдання від точки, де прикраса тримається.
 */
export function createWishMaterial(ground: number, focus: YearFocusUniforms = yearFocusUniforms()): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...focus, uTime: { value: 0 }, uWind: { value: 1 }, uGround: { value: ground } },
    vertexShader: /* glsl */ `
      attribute float owner;
      flat varying float vOwner;
      attribute vec3 colour;
      attribute float sway;
      attribute vec3 anchor;
      uniform float uTime;
      uniform float uWind;
      uniform float uGround;
      varying vec3 vWorld;
      varying vec3 vColour;
      varying vec3 vNormal;
      void main() {
        vOwner = owner;
        vNormal = mat3(modelMatrix) * normal;
        vec4 w = modelMatrix * vec4(position, 1.0);
        // Прикраса їде разом із листям, за яке тримається: той самий вітер,
        // що в \`createLeafMaterial\`, узятий у точці кріплення. Без цього
        // крона й квітка гойдались кожна по-своєму, і квітка пірнала під
        // листя (власник, 2026-10-04).
        vec4 a = modelMatrix * vec4(anchor, 1.0);
        float lift = max(0.0, a.y - uGround);
        float phase = a.x * 1.7 + a.z * 1.3;
        w.x += sin(uTime * 1.1 + phase) * 0.018 * lift * uWind;
        w.z += cos(uTime * 0.9 + phase) * 0.012 * lift * uWind;
        float s = sway * uWind;
        w.x += sin(uTime * 1.4 + a.y * 7.0 + a.z * 3.0) * 0.012 * s;
        w.z += cos(uTime * 1.1 + a.x * 5.0) * 0.01 * s;
        vWorld = w.xyz;
        // Кольори вершин записані в sRGB; рендер чекає лінійних — інакше
        // червоне яблуко вицвітає до рожевого, а рожева квітка до білої.
        vColour = pow(colour, vec3(2.2));
        // Трохи ближче до камери: прикраса лежить НА листі, і там, де грань
        // кулачка вигинається, листя не має права її перекрити.
        vec4 view = viewMatrix * w;
        view.xyz += normalize(-view.xyz) * 0.02;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      flat varying float vOwner;
      ${YEAR_FOCUS_GLSL}
      varying vec3 vWorld;
      varying vec3 vColour;
      varying vec3 vNormal;
      ${SOFT_NORMAL_GLSL}
      void main() {
        vec3 n = softNormal(vNormal, vWorld);
        float light = 0.7 + 0.3 * max(0.0, dot(n, normalize(vec3(-0.45, 0.8, 0.4)))) + 0.12 * abs(n.y);
        gl_FragColor = vec4(yearFocus(vColour * light * 1.05, vOwner), 1.0);
        ${END}
      }
    `,
  });
}

/** Трава: пучки інстансами; верхівка світліша й гойдається. */
export function createGrassMaterial(p: TreePalette, crown: readonly CrownSphere[] = [], night = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...litUniforms(p), uGrass: { value: colour(p.grass) }, uTime: { value: 0 }, uWind: { value: 1 }, uCrown: { value: crownUniform(crown) }, uCrownTint: { value: crownShadeTint(night) } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWind;
      varying vec3 vWorld;
      varying float vTip;
      varying float vHue;
      void main() {
        vec4 local = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
        #endif
        vec4 w = modelMatrix * local;
        vTip = position.y;
        // Сусідні пучки одного тону, далекі — іншого: луг, а не килим.
        vHue = 0.5 + 0.5 * sin(w.x * 5.3 + sin(w.z * 4.1) * 1.7);
        w.x += sin(uTime * 1.6 + w.x * 2.1 + w.z * 1.7) * 0.04 * position.y * uWind;
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGrass;
      uniform float uTime;
      varying vec3 vWorld;
      varying float vTip;
      varying float vHue;
      ${LIT}
      ${CROWN_SHADE_GLSL}
      void main() {
        vec3 base = uGrass * mix(0.72, 1.3, clamp(vTip, 0.0, 1.0)) * mix(vec3(0.9, 0.97, 1.0), vec3(1.16, 1.06, 0.82), vHue);
        vec3 c = crownShade(base * (uAmbient + uKeyColour * uKeyStrength * 0.55), vWorld, uKey, uTime);
        gl_FragColor = vec4(c, 1.0);
        ${END}
      }
    `,
  });
}

/** Світлячки й золоті плоди: м'які кружальця, що світяться (адитивно). */
export function createGlowPointsMaterial(tint: string, strength: number, size: number, pulse: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // Колір уже помножено на альфу в шейдері; інакше адитив множив би двічі.
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColour: { value: colour(tint) },
      uStrength: { value: strength },
      uSize: { value: size },
      uTime: { value: 0 },
      uPulse: { value: pulse ? 1 : 0 },
      uScale: { value: 400 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSize;
      uniform float uPulse;
      uniform float uScale;
      attribute float seed;
      varying float vGlow;
      void main() {
        vec3 p = position;
        // Світлячок блукає маленькою вісімкою навколо свого місця.
        p.x += uPulse * sin(uTime * 0.7 + seed * 6.283) * 0.12;
        p.y += uPulse * sin(uTime * 1.1 + seed * 11.0) * 0.08;
        p.z += uPulse * cos(uTime * 0.6 + seed * 4.0) * 0.12;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vGlow = uPulse > 0.5 ? 0.35 + 0.65 * max(0.0, sin(uTime * 1.8 + seed * 20.0)) : 1.0;
        gl_PointSize = uSize * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uStrength;
      varying float vGlow;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d) * 2.0;
        float core = smoothstep(1.0, 0.0, r);
        float a = (pow(core, 3.0) * 1.0 + core * 0.25) * vGlow * uStrength;
        gl_FragColor = vec4(uColour * a, a);
      }
    `,
  });
}
