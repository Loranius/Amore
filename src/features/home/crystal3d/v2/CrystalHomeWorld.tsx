import { useEffect, type ComponentProps } from 'react';
import { useThree } from '@react-three/fiber';
import type { CrystalV2Geometry } from '@/engine/species/crystalV2/geometry';
import type { CrystalV2Model } from '@/engine/species/crystalV2/model';
import { seasonOf } from '@/engine/species/grammar/season';
import { CRYSTAL_GROUND_BASELINE } from '@/engine/renderer/three';
import { Diorama } from '@/features/home/diorama/Diorama';
import { LakeWorld } from '@/features/home/diorama/lake/LakeWorld';
import type { CrystalMaterialQuality } from '@/engine/material/types';
import { CrystalV2Object } from './CrystalV2Object';
import { linearColour } from './crystalV2Material';
import type { CrystalV2Frame } from './crystalV2Frame';

export { castsShadows } from '@/features/home/diorama/shadowSun';

interface CrystalHomeWorldProps {
  model: CrystalV2Model;
  geometry: CrystalV2Geometry;
  frame: CrystalV2Frame;
  /** Радіус верхівки острова в сцені (`dioramaIslandRadius`). */
  island: number;
  theme: 'light' | 'dark';
  /** Профіль пристрою: від нього дзеркало озера (ADR-0282). */
  quality: CrystalMaterialQuality;
  reduceMotion: boolean;
  /** Види нових подій для відгуку кристала (ADR-0261). */
  celebrate?: readonly string[];
  /** Новий колір перетікає зі старого, а не перемикається (ADR-0281). */
  colourFlows?: boolean;
  /** Лише лабораторія: зупинити відгук на цій миті, секунди. */
  celebrateAt?: number;
  /** Справжні тіні (ADR-0243); полотно мусить бути створене з `shadows`. */
  shadows?: boolean;
  /** Дотик хроніки росту (ADR-0238) — лише на справжній головній. */
  tap?: ComponentProps<'group'>;
}

/**
 * Світ Crystal Home усередині `PortalStage`: гірське озеро з островом
 * (ADR-0282), частинки світла й колонія. Один компонент на портал і на лабораторію
 * (`crystal-home-lab.html`), тож те, що інспектує DevTools у лабораторії, —
 * ті самі об'єкти, що бачить пара, а не схожа копія.
 */
export function CrystalHomeWorld({ model, geometry, frame, island, theme, quality, reduceMotion, shadows = false, tap, celebrate, celebrateAt, colourFlows = false }: CrystalHomeWorldProps) {
  // Карта тіней малюється лише на зміну (острів нерухомий): колонія на іншу
  // дату хроніки — інша тінь.
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    if (shadows) gl.shadowMap.needsUpdate = true;
  }, [gl, shadows, geometry]);
  return (
    <>
      <Diorama
        species="crystal"
        theme={theme}
        seed={model.startDate}
        radius={island}
        groundY={CRYSTAL_GROUND_BASELINE}
        reduceMotion={reduceMotion}
      />
      <LakeWorld
        theme={theme}
        seed={model.startDate}
        radius={island}
        groundY={CRYSTAL_GROUND_BASELINE}
        quality={quality}
        reduceMotion={reduceMotion}
        shadows={shadows}
        light={{
          colour: linearColour(model.colour.rgb),
          height: frame.height,
          druses: model.druses,
          season: seasonOf(model.asOf),
          flows: colourFlows,
        }}
      />
      <group {...tap}>
        <CrystalV2Object
          model={model}
          geometry={geometry}
          scale={frame.scale}
          theme={theme}
          quality={quality}
          reduceMotion={reduceMotion}
          colourFlows={colourFlows}
          {...(celebrate ? { celebrate } : {})}
          {...(celebrateAt !== undefined ? { celebrateAt } : {})}
        />
      </group>
    </>
  );
}
