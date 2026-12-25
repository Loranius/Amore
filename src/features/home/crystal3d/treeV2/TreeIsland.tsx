import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { createIslandMaterial, meshGeometry } from '../v2/CrystalIsland';
import { buildTreeIsland } from './treeIsland';

// ============================================================
// Летючий острівець дерева (ADR-0222) — тло входу й реєстрації (ADR-0228).
// На головній дерево стоїть серед гірського озера (ADR-0282). Геометрія —
// `treeIsland.ts`; тут лише фарби й рух.
// ============================================================

/** Трава, скеля, валуни, плющ, квіти, ґрунт; 6 і 7 острівець не вживає. */
const TREE_ISLAND_PAINTS: Record<'light' | 'dark', readonly string[]> = {
  light: ['#93b56b', '#8f979a', '#b3b4ac', '#5f8f4e', '#ffe1a8', '#6e5744', '#ffffff', '#aab6ba'],
  dark: ['#4f7350', '#47545b', '#6d7a80', '#3d6446', '#f3c98a', '#42352c', '#dfe8ee', '#3a474e'],
};

interface TreeIslandProps {
  seed: string;
  theme: 'light' | 'dark';
  /** Радіус верхівки острова в одиницях сцени. */
  radius: number;
  groundY: number;
  reduceMotion: boolean;
}

export function TreeIsland({ seed, theme, radius, groundY, reduceMotion }: TreeIslandProps) {
  const built = useMemo(() => buildTreeIsland(seed, radius), [seed, radius]);
  const island = useMemo(() => meshGeometry(built.island), [built]);
  const debris = useMemo(() => meshGeometry(built.debris), [built]);
  const material = useMemo(() => createIslandMaterial(TREE_ISLAND_PAINTS[theme]), [theme]);
  const debrisRef = useRef<THREE.Group>(null);

  useEffect(() => () => { island.dispose(); debris.dispose(); }, [island, debris]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ clock }) => {
    const t = reduceMotion ? 0 : clock.getElapsedTime();
    material.uniforms.uTime!.value = t;
    if (debrisRef.current) {
      debrisRef.current.rotation.y = t * 0.03;
      debrisRef.current.position.y = Math.sin(t * 0.5) * radius * 0.02;
    }
  });

  return (
    <group position={[0, groundY, 0]}>
      <mesh geometry={island} material={material} />
      <group ref={debrisRef}>
        <mesh geometry={debris} material={material} />
      </group>
    </group>
  );
}
