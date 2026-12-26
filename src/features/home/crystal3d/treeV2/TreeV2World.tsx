import { softNormals } from '@/features/home/diorama/softNormals';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { themeOfPart, type DayTime } from '@/lib/dayPart';
import { unit } from '@/engine/species/crystalV2/hash';
import { treeV2Skeleton, type TreeForm, type TreeV2Geometry } from '@/engine/species/treeV2/geometry';
import type { TreeV2Model } from '@/engine/species/treeV2/model';
import { useYearFocus } from '../scene/yearFocus';
import { faceOwners, leafOwner, pointOwners, woodOwner } from './yearOwner';
import { PORTAL_GROUND_Y } from '../scene/portalScene';
import type { CrystalMaterialQuality } from '@/engine/material/types';
import { Diorama } from '@/features/home/diorama/Diorama';
import { LakeWorld } from '@/features/home/diorama/lake/LakeWorld';
import { buildGrassTuft, clearGrassFromRoots, grassInstances, tuckGrassUnderCanopy } from './meadow';
import { LEAF_WIDTH, buildLeafCards, type LeafCards } from './leafCards';
import { buildBarkPlates, minBarkRadius, type BarkPlates } from './barkPlates';
import { crownSpheres } from './crownSpheres';
import { buildFallingLeaves } from './fallingLeaves';
import { TreeIsland } from './TreeIsland';
import { treeIslandBase, treeIslandGround } from './treeIsland';
import {
  FLOWER_COLOURS,
  createBlossomMaterial,
  createFallingLeafMaterial,
  createWishMaterial,
  createGlowPointsMaterial,
  createGrassMaterial,
  createLeafMaterial,
  createWoodMaterial,
  treePaletteAt,
} from './treeV2Materials';

/** Кулачки листя згладжуються цілком; гострі складки «спідничок» ялини лишаються. */
const LEAF_CREASE_DEG = 65;

/** Пучків трави: луг, а не поодинокі стеблини (ADR-0289). */
const GRASS_COUNT: Record<CrystalMaterialQuality, number> = { high: 1400, balanced: 900, low: 450, fallback: 200 };

function toneGeometry(positions: Float32Array, tone: Float32Array, extra?: Record<string, Float32Array>) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('tone', new THREE.BufferAttribute(tone, 1));
  for (const [name, values] of Object.entries(extra ?? {})) g.setAttribute(name, new THREE.BufferAttribute(values, 1));
  g.computeBoundingSphere();
  return g;
}

function pointsGeometry(positions: Float32Array, seed: string, tag: string) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const seeds = new Float32Array(positions.length / 3).map((_, i) => unit(seed, `${tag}${i}`));
  g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  g.computeBoundingSphere();
  return g;
}

/** Наскільки нутро крони менше за саму крону: листки сидять на ньому, а не в ньому. */
const CROWN_CORE = 0.86;

/** Маси крони, стягнуті до своїх центрів; хвоя ялини лишається як є. */
function crownCore({ leaves, crown }: TreeV2Geometry): Float32Array {
  if (crown.length === 0) return leaves.positions;
  const perMass = leaves.positions.length / crown.length;
  return leaves.positions.map((x, i) => {
    const c = crown[Math.floor(i / perMass)]!.centre[i % 3]!;
    return c + (x - c) * CROWN_CORE;
  });
}

/** Листок: ромб, зігнутий по жилці. Друга половина темніша (`side`). */
const LEAF_SHAPE = {
  position: new Float32Array([-1, 0, 0, 0, 1, 0.16, 1.1, 0, -0.1, -1, 0, 0, 1.1, 0, -0.1, 0, -1, 0.16]),
  side: new Float32Array([1, 1, 1, 0.86, 0.86, 0.86]),
};

/**
 * Пластина кори: витягнутий шестикутник із гребенем трохи збоку. Краї нижчі за
 * поверхню (z < 0), тож між пластиною й деревиною немає щілини.
 */
const PLATE_SHAPE = (() => {
  const rim = [[-1, 0.2], [-0.72, 0.9], [0.5, 1], [1, -0.15], [0.7, -0.9], [-0.45, -1]].map(([x, y]) => [x!, y!, -0.2]);
  const [low, high] = [[-0.6, 0.15, 0.2], [0.55, 0.1, 0.27]];
  const tri = [
    [rim[0], low, rim[1]], [rim[1], low, high], [rim[1], high, rim[2]], [rim[2], high, rim[3]],
    [rim[3], high, rim[4]], [rim[4], high, low], [rim[4], low, rim[5]], [rim[5], low, rim[0]],
  ];
  return new Float32Array(tri.flat(2) as number[]);
})();

function barkGeometry(plates: BarkPlates): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(PLATE_SHAPE, 3));
  for (const name of ['centre', 'along', 'outward'] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(plates[name], 3));
  g.setAttribute('look', new THREE.InstancedBufferAttribute(plates.look, 4));
  g.instanceCount = plates.count;
  return g;
}

function leafCardGeometry(cards: LeafCards): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(LEAF_SHAPE.position, 3));
  g.setAttribute('side', new THREE.BufferAttribute(LEAF_SHAPE.side, 1));
  for (const name of ['centre', 'facing', 'along', 'outward'] as const) g.setAttribute(name, new THREE.InstancedBufferAttribute(cards[name], 3));
  g.setAttribute('look', new THREE.InstancedBufferAttribute(cards.look, 4));
  g.instanceCount = cards.count;
  return g;
}

/** Польові квіти вихідних: крихітні октаедри над травою, колір за індексом. */
function flowerGeometry(positions: Float32Array, tint: Float32Array, scale: number, island: number, outer: number) {
  const out: number[] = [];
  const channel: number[] = [];
  const s = 0.045;
  const octa = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const faces = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
  for (let k = 0; k < tint.length; k += 1) {
    // Квіти моделі розкидані ширше за острів: вони стискаються радіально
    // до його краю (ADR-0220), порядок і густота лишаються ті самі.
    const squeeze = Math.min(1, (island * 0.88) / Math.max(1e-6, outer * scale));
    const x = positions[k * 3]! * squeeze;
    const z = positions[k * 3 + 2]! * squeeze;
    // Квітка стоїть на куполі трави (ADR-0222), а не на рівній землі.
    // Група дерева піднята на пласку середину купола — віднімаємо підйом.
    const ground = (0.03 + treeIslandGround(island, Math.hypot(x, z) * scale) - treeIslandBase(island)) / scale;
    for (const face of faces) {
      for (const i of face) {
        const v = octa[i]!;
        out.push(x + v[0]! * s, ground + 0.07 + v[1]! * s * 0.35, z + v[2]! * s);
        channel.push(tint[k]!);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out), 3));
  g.setAttribute('channel', new THREE.BufferAttribute(new Float32Array(channel), 1));
  return g;
}

interface TreeV2WorldProps {
  model: TreeV2Model;
  geometry: TreeV2Geometry;
  /** Одиниці моделі → одиниці сцени (див. `treeV2Frame`). */
  scale: number;
  time: DayTime;
  reduceMotion: boolean;
  /** Радіус острівця діорами в одиницях сцени (ADR-0220). */
  island: number;
  /**
   * Профіль пристрою: від нього дзеркало озера (ADR-0282). Без нього озера
   * немає — дерево на летючому острівці, як на тлі входу (ADR-0228).
   */
  quality?: CrystalMaterialQuality;
  /** Форма дерева: колір крони (ADR-0237). Геометрію форми вже несе `geometry`. */
  form?: TreeForm;
  /** Рік у фокусі «Історії росту» (ADR-0299): решта — в серпанку. */
  focusYear?: number | null;
}

/**
 * Дерево на острові серед гірського озера (ADR-0282): озеро, острів, трава
 * й квіти на куполі, дерево.
 *
 * Земля стоїть на тій самій лінії, що й острів кристала
 * (`PORTAL_GROUND_Y`), тож камера порталу кадрує дерево тими самими
 * правилами, що й кристал, і жест повороту той самий.
 */
export function TreeV2World({ model, geometry, scale, time, reduceMotion, island, quality, form = 'oak', focusYear = null }: TreeV2WorldProps) {
  const seed = model.startDate;
  const { part } = time;
  const focus = useYearFocus(focusYear === null ? null : focusYear + 1, part, reduceMotion);
  const palette = useMemo(() => treePaletteAt(part, form), [part, form]);

  // ── Світ (не залежить від дерева) ────────────────────────
  // Під самим стовбуром трави немає: густі пучки там читались «бахромою»
  // (власник, 2026-10-06); корені трава оминає (`clearGrassFromRoots`).
  const clear = Math.max(0.25, geometry.height * scale * 0.06, geometry.baseReach * scale);
  const grass = useMemo(
    () => clearGrassFromRoots(tuckGrassUnderCanopy(grassInstances(seed, clear, island * 0.92, GRASS_COUNT[quality ?? 'low']), geometry.leaves.positions, scale), geometry.buttresses, scale),
    [seed, clear, island, geometry, scale, quality],
  );
  const crown = useMemo(() => crownSpheres(geometry, scale, PORTAL_GROUND_Y + treeIslandBase(island)), [geometry, scale, island]);
  const tuft = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(buildGrassTuft(), 3));
    return g;
  }, []);
  const grassRef = useRef<THREE.InstancedMesh>(null);

  // ── Дерево ──────────────────────────────────────────────
  const wood = useMemo(() => {
    const g = toneGeometry(geometry.wood.positions, geometry.wood.tone);
    g.setAttribute('normal', new THREE.BufferAttribute(geometry.wood.normal, 3));
    // Тонка гілка без пластин — сама кора; товста — борозна під ними.
    const bare = minBarkRadius(geometry);
    g.setAttribute('bare', new THREE.BufferAttribute(Float32Array.from(geometry.wood.tone, (_, v) => (geometry.wood.grain[Math.floor(v / 3) * 4 + 3]! < bare ? 1 : 0.55)), 1));
    return g;
  }, [geometry]);
  const leaves = useMemo(
    () => {
      const core = crownCore(geometry);
      const g = toneGeometry(core, geometry.leaves.tone, { autumn: geometry.leaves.autumn });
      g.setAttribute('normal', new THREE.BufferAttribute(softNormals(core, LEAF_CREASE_DEG), 3));
      return g;
    },
    [geometry],
  );
  const { cards, falling, leafSize } = useMemo(() => {
    const built = buildLeafCards(seed, geometry, form, quality ?? 'low');
    const drop = buildFallingLeaves(seed, built, reduceMotion ? 'fallback' : quality ?? 'fallback');
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(LEAF_SHAPE.position, 3));
    g.setAttribute('from', new THREE.InstancedBufferAttribute(drop.from, 3));
    g.setAttribute('fall', new THREE.InstancedBufferAttribute(drop.fall, 4));
    g.instanceCount = drop.count;
    return { cards: leafCardGeometry(built), falling: drop.count > 0 ? g : null, leafSize: (built.look[0] ?? 0) * scale };
  }, [seed, geometry, form, quality, reduceMotion, scale]);
  const bark = useMemo(() => barkGeometry(buildBarkPlates(seed, geometry, form, quality ?? 'low')), [seed, geometry, form, quality]);
  const blossoms = useMemo(() => {
    if (geometry.wishes.positions.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(geometry.wishes.positions, 3));
    g.setAttribute('colour', new THREE.BufferAttribute(geometry.wishes.colour, 3));
    g.setAttribute('sway', new THREE.BufferAttribute(geometry.wishes.sway, 1));
    g.setAttribute('anchor', new THREE.BufferAttribute(geometry.wishes.anchor, 3));
    // Яблука й шишки — круглі на світлі; пелюстки пласкі й так.
    g.setAttribute('normal', new THREE.BufferAttribute(softNormals(geometry.wishes.positions, LEAF_CREASE_DEG), 3));
    return g;
  }, [geometry]);
  const flowers = useMemo(
    () => (geometry.flowers.tint.length > 0 ? flowerGeometry(geometry.flowers.positions, geometry.flowers.tint, scale, island, geometry.meadowRadius) : null),
    [geometry, scale, island],
  );
  const fruits = useMemo(
    () => (geometry.fruits.length > 0 ? pointsGeometry(geometry.fruits, seed, 'fruit') : null),
    [geometry, seed],
  );
  const fireflies = useMemo(
    () => (geometry.fireflies.length > 0 ? pointsGeometry(geometry.fireflies, seed, 'fly') : null),
    [geometry, seed],
  );

  /*
   * Чия кожна грань — лише коли пара вперше обрала рік: до того номерів ніхто
   * не читає (без атрибута шейдер бачить нуль), і вхід на головну за них не
   * платить.
   */
  const asked = useRef(false);
  if (focusYear !== null) asked.current = true;
  const owned = asked.current;
  useLayoutEffect(() => {
    if (!owned) return;
    const skeleton = treeV2Skeleton(model, form);
    const [leaf, branch] = [leafOwner(skeleton), woodOwner(skeleton)];
    const array = (g: THREE.BufferGeometry, name: string) => g.getAttribute(name).array as Float32Array;
    wood.setAttribute('owner', new THREE.BufferAttribute(faceOwners(array(wood, 'position'), branch), 1));
    bark.setAttribute('owner', new THREE.InstancedBufferAttribute(pointOwners(array(bark, 'centre'), branch), 1));
    leaves.setAttribute('owner', new THREE.BufferAttribute(faceOwners(array(leaves, 'position'), leaf), 1));
    cards.setAttribute('owner', new THREE.InstancedBufferAttribute(pointOwners(array(cards, 'centre'), leaf), 1));
    blossoms?.setAttribute('owner', new THREE.BufferAttribute(pointOwners(array(blossoms, 'anchor'), leaf), 1));
  }, [owned, model, form, wood, bark, leaves, cards, blossoms]);

  // ── Матеріали ───────────────────────────────────────────
  const materials = useMemo(() => ({
    grass: createGrassMaterial(palette, crown, part === 'night'),
    falling: createFallingLeafMaterial(palette, PORTAL_GROUND_Y, part, leafSize * 1.15, LEAF_WIDTH[form]),
    wood: createWoodMaterial(palette, PORTAL_GROUND_Y, part, false, focus),
    bark: createWoodMaterial(palette, PORTAL_GROUND_Y, part, true, focus),
    leaves: createLeafMaterial(palette, PORTAL_GROUND_Y, part, undefined, focus),
    cards: createLeafMaterial(palette, PORTAL_GROUND_Y, part, { width: LEAF_WIDTH[form] }, focus),
    blossoms: createWishMaterial(PORTAL_GROUND_Y, focus),
    flowers: createBlossomMaterial(FLOWER_COLOURS),
    // Плоди віх — ягоди, що світяться рожевим (власник, 2026-10-05).
    fruits: createGlowPointsMaterial('#ff8fc0', 1.3, 0.3, false),
    fireflies: createGlowPointsMaterial(palette.firefly, palette.fireflyStrength, 0.12, true),
  }), [palette, part, form, crown, leafSize, focus]);

  useEffect(() => {
    const mesh = grassRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    grass.forEach((g, i) => {
      // Трава на куполі острова (ADR-0222): висота — з його форми.
      dummy.position.set(g.x, g.y + treeIslandGround(island, Math.hypot(g.x, g.z)) - 0.01, g.z);
      dummy.rotation.set(0, g.turn, 0);
      dummy.scale.setScalar(g.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    // Сфера відсікання — ПІСЛЯ матриць (урок старого лугу: інакше вона
    // завбільшки з одну травинку і весь луг зникає з кадру).
    mesh.computeBoundingSphere();
  }, [grass, island]);

  useEffect(() => () => {
    for (const g of [tuft, wood, bark, leaves, cards, falling, blossoms, flowers, fruits, fireflies]) g?.dispose();
  }, [tuft, wood, bark, leaves, cards, falling, blossoms, flowers, fruits, fireflies]);
  useEffect(() => () => {
    for (const m of Object.values(materials)) m.dispose();
  }, [materials]);

  useFrame(({ clock, size }) => {
    const t = reduceMotion ? 0 : clock.getElapsedTime();
    const wind = reduceMotion ? 0 : 1;
    for (const m of [materials.leaves, materials.cards, materials.grass, materials.blossoms]) {
      m.uniforms.uTime!.value = t;
      m.uniforms.uWind!.value = wind;
    }
    materials.falling.uniforms.uTime!.value = t;
    for (const m of [materials.fireflies, materials.fruits]) {
      m.uniforms.uTime!.value = t;
      m.uniforms.uScale!.value = size.height;
    }
  });

  return (
    <>
      {quality ? (
        <>
          <LakeWorld seed={seed} time={time} radius={island} groundY={PORTAL_GROUND_Y} quality={quality} reduceMotion={reduceMotion} crown={crown} />
          <Diorama species="tree" part={part} seed={seed} radius={island} groundY={PORTAL_GROUND_Y} reduceMotion={reduceMotion} shadowLift={treeIslandBase(island)} />
        </>
      ) : (
        <TreeIsland seed={seed} theme={themeOfPart(part)} radius={island} groundY={PORTAL_GROUND_Y} reduceMotion={reduceMotion} />
      )}
      <group position={[0, PORTAL_GROUND_Y, 0]}>
        <instancedMesh ref={grassRef} args={[tuft, materials.grass, grass.length]} frustumCulled={false} />
        {/* Дерево стоїть на пласкій середині купола, а не під нею (ADR-0222). */}
        <group position={[0, treeIslandBase(island), 0]} scale={scale}>
          <mesh geometry={wood} material={materials.wood} />
          <mesh geometry={bark} material={materials.bark} frustumCulled={false} />
          <mesh geometry={leaves} material={materials.leaves} />
          {/* Екземпляри розкидані шейдером: сфери відсікання в сітки немає. */}
          <mesh geometry={cards} material={materials.cards} frustumCulled={false} />
          {falling && <mesh geometry={falling} material={materials.falling} frustumCulled={false} />}
          {blossoms && <mesh geometry={blossoms} material={materials.blossoms} />}
          {flowers && <mesh geometry={flowers} material={materials.flowers} />}
          {fruits && <points geometry={fruits} material={materials.fruits} />}
          {fireflies && <points geometry={fireflies} material={materials.fireflies} />}
        </group>
      </group>
    </>
  );
}
