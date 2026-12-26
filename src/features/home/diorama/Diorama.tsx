import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { unit } from '@/engine/species/crystalV2/hash';
import type { DayPart } from '@/lib/dayPart';
import { DIORAMA_PALETTES, type DioramaSpecies } from './dioramaStyle';

const KEY = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();

/**
 * Контактна тінь: м'яка пляма під предметом, зсунута від світла. Без неї
 * кристал і дерево висіли над островом; з нею — стоять на ньому.
 * Тон — та сама земля, притемнена в холодну нічну синь, а не чорне.
 */
function createShadowMaterial(tint: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTint: { value: new THREE.Color(tint).multiplyScalar(0.32).lerp(new THREE.Color('#10202a'), 0.35) }, uStrength: { value: 0.42 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        float a = pow(clamp(1.0 - r, 0.0, 1.0), 1.6) * uStrength;
        gl_FragColor = vec4(uTint, a);
      }
    `,
  });
}

/** Куди падає тінь: геть від ключового світла, по землі. */
export const DIORAMA_SHADOW_SHIFT: [number, number] = [-KEY.x, -KEY.z];

/** Частинки світла: повільно пливуть угору й пульсують. */
function createMoteMaterial(tint: string, strength: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColour: { value: new THREE.Color(tint) },
      uStrength: { value: strength },
      uTime: { value: 0 },
      uScale: { value: 400 },
      uHeight: { value: 4 },
    },
    vertexShader: /* glsl */ `
      attribute float seed;
      uniform float uTime;
      uniform float uScale;
      uniform float uHeight;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float h = mod(p.y + uTime * (0.05 + seed * 0.06), uHeight);
        p.y = h - uHeight * 0.25;
        p.x += sin(uTime * 0.4 + seed * 17.0) * 0.15;
        p.z += cos(uTime * 0.3 + seed * 11.0) * 0.15;
        // Народжується й гасне на краях шляху, а між тим — дихає.
        vAlpha = smoothstep(0.0, 0.3, h / uHeight) * smoothstep(1.0, 0.7, h / uHeight)
               * (0.5 + 0.5 * sin(uTime * 1.3 + seed * 30.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.05 + 0.05 * seed) * uScale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uStrength;
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float core = smoothstep(1.0, 0.0, r);
        float a = (pow(core, 3.0) + core * 0.3) * uStrength * vAlpha;
        gl_FragColor = vec4(uColour * a, a);
      }
    `,
  });
}

interface DioramaProps {
  species: DioramaSpecies;
  part: DayPart;
  seed: string;
  /** Радіус верхівки острівця в одиницях сцени. */
  radius: number;
  /** Висота землі (верхівки острівця) у сцені. */
  groundY: number;
  reduceMotion: boolean;
  /**
   * На скільки земля в центрі острова вища за `groundY`. Верх острова
   * дерева — купол, і пласка тінь на висоті краю ховалась під
   * травою: тінь має лягти на справжню землю під предметом.
   */
  shadowLift?: number;
}

/**
 * Спільне для кристала й дерева (ADR-0220): контактна тінь під предметом і
 * частинки світла довкола. Озеро й острів — `lake/LakeWorld.tsx` (ADR-0282).
 */
export function Diorama({ species, part, seed, radius, groundY, reduceMotion, shadowLift = 0 }: DioramaProps) {
  const palette = DIORAMA_PALETTES[species][part];
  const size = useThree((state) => state.size);
  const motes = useMemo(() => {
    const count = 70;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let k = 0; k < count; k += 1) {
      const a = unit(seed, `mote${k}:a`) * Math.PI * 2;
      const r = radius * (0.4 + 1.8 * unit(seed, `mote${k}:r`));
      positions.set([Math.cos(a) * r, unit(seed, `mote${k}:y`) * 4, Math.sin(a) * r], k * 3);
      seeds[k] = unit(seed, `mote${k}:s`);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    return g;
  }, [seed, radius]);
  const materials = useMemo(() => ({
    motes: createMoteMaterial(palette.mote, palette.moteStrength),
    shadow: createShadowMaterial(palette.ground),
  }), [palette]);

  useEffect(() => () => motes.dispose(), [motes]);
  useEffect(() => () => { for (const m of Object.values(materials)) m.dispose(); }, [materials]);

  useFrame(({ clock }) => {
    materials.motes.uniforms.uTime!.value = reduceMotion ? 0 : clock.getElapsedTime();
    materials.motes.uniforms.uScale!.value = size.height;
  });

  return (
    <group position={[0, groundY, 0]}>
      <mesh
        material={materials.shadow}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[DIORAMA_SHADOW_SHIFT[0] * radius * 0.16, shadowLift + 0.012, DIORAMA_SHADOW_SHIFT[1] * radius * 0.16]}
        scale={[radius * 0.62, radius * 0.5, 1]}
        renderOrder={1}
      >
        <planeGeometry args={[2, 2]} />
      </mesh>
      <points geometry={motes} material={materials.motes} frustumCulled={false} />
    </group>
  );
}
