import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CrystalMaterialQuality } from '@/engine/material/types';
import type { Season } from '@/engine/species/grammar/season';
import { rockGrainTexture } from '@/features/home/crystal3d/scene/rockGrainTexture';
import { createIslandMaterial } from '@/features/home/crystal3d/v2/CrystalIsland';
import type { IslandMesh } from '@/features/home/crystal3d/v2/crystalIsland';
import { COLOUR_FLOW_S } from '@/features/home/crystal3d/v2/crystalV2Material';
import { buildCrystalGround } from '@/features/home/crystal3d/v2/sanctuary/crystalGround';
import type { CrownSphere } from '../crownShade';
import { ShadowSun } from '../shadowSun';
import { softNormals, softScalar } from '../softNormals';
import { buildLakeShore } from './lakeForest';
import { LAKE_DEPTH, buildLakeIsle } from './lakeGeometry';
import { createForestMaterial, createLakeSkyMaterial, createLakeWater, createMountainMaterial } from './lakeMaterials';
import { lakeMirrorOf } from './lakeMirror';
import { LAKE_PAINT, LAKE_PAINTS, type LakeTheme } from './lakePalette';
import { buildMountains, type MountainWedge } from './lakeRange';

/** Гостріше за цей кут — злам: скелі озера гранчасті, на відміну від трави. */
const ROCK_CREASE_DEG = 24;
const DRUSE_CREASE_DEG = 55;

function islandGeometry(mesh: IslandMesh, crease: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  g.setAttribute('paint', new THREE.BufferAttribute(mesh.paint, 1));
  g.setAttribute('tone', new THREE.BufferAttribute(softScalar(mesh.positions, mesh.tone, crease), 1));
  g.setAttribute('glow', new THREE.BufferAttribute(mesh.glow, 1));
  g.setAttribute('normal', new THREE.BufferAttribute(softNormals(mesh.positions, crease), 3));
  g.computeBoundingSphere();
  return g;
}

/** Далекий берег: кожна грань пласка, тож нормаль — просто її власна. */
function facetGeometry(positions: Float32Array, scalars: Record<string, Float32Array>) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  for (const [name, values] of Object.entries(scalars)) g.setAttribute(name, new THREE.BufferAttribute(values, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const mountainGeometry = ({ positions, snow, tone }: MountainWedge) => facetGeometry(positions, { snow, tone });

/** Світло кристала на озері; дерево не світиться, тож у нього цього немає. */
export interface LakeLight {
  colour: THREE.Color;
  /** Висота монарха в сцені: звідти світло й докуди сягає. */
  height: number;
  /** Друзи — спільні вихідні пари (ADR-0237). */
  druses: number;
  season: Season;
  /** Новий колір перетікає зі старого разом із кристалом (ADR-0281). */
  flows: boolean;
}

interface LakeWorldProps {
  theme: LakeTheme;
  seed: string;
  /** Радіус острова в одиницях сцени й висота землі на ньому. */
  radius: number;
  groundY: number;
  quality: CrystalMaterialQuality;
  reduceMotion: boolean;
  shadows?: boolean;
  /** Є — острів кристала; немає — острів дерева. */
  light?: LakeLight;
  /** Кулі крони дерева: їхня тінь лежить на траві (ADR-0289). */
  crown?: readonly CrownSphere[];
}

/** Сяйво над озером дерева: своє, бо дерево кольору не заробляє. */
const TREE_AURORA = new THREE.Color('#3fd6a4');

/**
 * Гірське озеро навколо героя (ADR-0282): небо, два ряди гір, ліс, вода з
 * відбиттям і скелястий острів. Героя на острів ставить сама сцена.
 */
export function LakeWorld({ theme, seed, radius, groundY, quality, reduceMotion, shadows = false, light, crown }: LakeWorldProps) {
  const crystal = light !== undefined;
  const season = light?.season ?? 'summer';
  const druses = light?.druses ?? 0;
  const height = light?.height ?? 0;
  const level = groundY - radius * LAKE_DEPTH;

  const shore = useMemo(() => {
    const mountains = buildMountains(seed, level);
    return {
      near: mountains.near.wedges.map(mountainGeometry),
      far: mountains.far.wedges.map(mountainGeometry),
      forest: buildLakeShore(seed, level).map(({ positions, paint, tone }) => facetGeometry(positions, { paint, tone })),
      mountains,
    };
  }, [seed, level]);
  const isle = useMemo(() => ({
    rock: islandGeometry(buildLakeIsle(crystal ? 'crystal' : 'tree', seed, radius, season), ROCK_CREASE_DEG),
    ground: crystal ? islandGeometry(buildCrystalGround(seed, radius, druses), DRUSE_CREASE_DEG) : null,
  }), [crystal, seed, radius, season, druses]);
  const grain = useMemo(() => rockGrainTexture(), []);

  /*
   * Один колір на воду, скелі й друзи: матеріали тримають цей самий об'єкт,
   * тож коли колір кристала перетікає, озеро перетікає з ним.
   */
  const glow = useMemo(() => new THREE.Color(0, 0, 0), []);
  const flow = useRef({ from: new THREE.Color(), to: new THREE.Color(), mix: 1, seen: false });
  const target = light ? `${light.colour.r} ${light.colour.g} ${light.colour.b}` : null;
  const flows = (light?.flows ?? false) && !reduceMotion;
  useLayoutEffect(() => {
    if (!target) return;
    const [r, g, b] = target.split(' ').map(Number) as [number, number, number];
    const f = flow.current;
    f.from.copy(glow);
    f.to.setRGB(r, g, b);
    f.mix = f.seen && flows ? 0 : 1;
    f.seen = true;
    if (f.mix === 1) glow.copy(f.to);
  }, [glow, target, flows]);

  const scenery = useMemo(() => {
    const { near, far } = shore.mountains;
    const night = theme === 'dark';
    return {
      sky: createLakeSkyMaterial(theme, quality === 'fallback' ? null : { colour: crystal ? glow : TREE_AURORA, strength: crystal ? 0.85 : 0.5 }),
      near: createMountainMaterial(theme, near.base, near.height, night ? 0.12 : 0.16),
      far: createMountainMaterial(theme, far.base, far.height, 0.36),
      forest: createForestMaterial(theme, near.base, night ? 0.1 : 0.14),
    };
  }, [shore, theme, quality, crystal, glow]);
  const water = useMemo(() => createLakeWater({
    theme,
    mirror: lakeMirrorOf(quality),
    isle: radius,
    level,
    glow,
    glowStrength: crystal ? (theme === 'dark' ? 0.7 : 0.3) : 0,
    everyFrame: reduceMotion,
  }), [theme, quality, radius, level, glow, crystal, reduceMotion]);
  const stone = useMemo(() => {
    const spill = crystal ? {
      crystalSpill: {
        colour: glow,
        strength: theme === 'dark' ? 3 : 1.1,
        centre: new THREE.Vector3(0, groundY + height * 0.2, 0),
        reach: Math.max(radius * 1.3, height * 0.9),
      },
    } : {};
    const { stone: rock, cliff, scree, wet } = LAKE_PAINT;
    const made = {
      rock: createIslandMaterial(LAKE_PAINTS[theme], undefined, { grain, shadows, stonePaints: [rock, cliff, scree, wet], ground: groundY, ...spill, ...(crown ? { crown: { spheres: crown, night: theme === 'dark' } } : {}) }),
      ground: createIslandMaterial(LAKE_PAINTS[theme], undefined, { shadows, ...spill }),
    };
    // Спільний колір — за посиланням, а не копією (див. `glow` вище).
    for (const material of Object.values(made)) material.uniforms.uSpillColour!.value = glow;
    (made.ground.uniforms.uPaint!.value as THREE.Color[])[LAKE_PAINT.gem] = glow;
    return made;
  }, [crystal, glow, theme, groundY, height, radius, grain, shadows, crown]);

  useEffect(() => () => { for (const g of [...shore.near, ...shore.far, ...shore.forest]) g.dispose(); }, [shore]);
  useEffect(() => () => { isle.rock.dispose(); isle.ground?.dispose(); }, [isle]);
  useEffect(() => () => { for (const m of Object.values(scenery)) m.dispose(); }, [scenery]);
  useEffect(() => () => { for (const m of Object.values(stone)) m.dispose(); }, [stone]);
  useEffect(() => () => water.dispose(), [water]);
  useEffect(() => () => grain?.dispose(), [grain]);

  useFrame(({ clock }, delta) => {
    const f = flow.current;
    if (f.mix < 1) {
      f.mix = Math.min(1, f.mix + Math.min(delta, 0.1) / COLOUR_FLOW_S);
      glow.lerpColors(f.from, f.to, f.mix);
    }
    // Зменшений рух: брижі завмирають посеред хвилі, а не на рівному нулі.
    const t = reduceMotion ? 3 : clock.getElapsedTime();
    scenery.sky.uniforms.uTime!.value = t;
    water.uniforms.uTime.value = t;
    stone.ground.uniforms.uTime!.value = t;
    stone.rock.uniforms.uTime!.value = t;
  });

  return (
    <>
      <mesh material={scenery.sky} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[80, 48, 32]} />
      </mesh>
      {/* Клинами: поза кадром їх відсіює сам рендерер (ADR-0292). */}
      {shore.far.map((g, k) => <mesh key={`far${k}`} geometry={g} material={scenery.far} renderOrder={-9} />)}
      {shore.near.map((g, k) => <mesh key={`near${k}`} geometry={g} material={scenery.near} renderOrder={-8} />)}
      {shore.forest.map((g, k) => <mesh key={`forest${k}`} geometry={g} material={scenery.forest} />)}
      <primitive object={water.mesh} />
      {shadows && <ShadowSun direction={LAKE_KEY} radius={radius} groundY={groundY} version={isle} />}
      <group position={[0, groundY, 0]}>
        <mesh geometry={isle.rock} material={stone.rock} castShadow receiveShadow />
        {isle.ground && <mesh geometry={isle.ground} material={stone.ground} receiveShadow />}
      </group>
    </>
  );
}

const LAKE_KEY = new THREE.Vector3(-0.45, 0.8, 0.4).normalize();
