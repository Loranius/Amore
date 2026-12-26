import { LAKE_DRAW_CALLS, LAKE_TRIANGLES } from '@/features/home/diorama/lake/lakeGeometry';
import { buildCrystalV2Geometry } from '@/engine/species/crystalV2/geometry';
import { buildCrystalV2Model } from '@/engine/species/crystalV2/model';
import { useArtifactForms } from '@/features/world/artifactForms';
import { useChronicleScene, type ChroniclePlacement } from '@/features/chronicle/useChronicleScene';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { crystalRenderScale } from '@/engine/renderer';
import { hash32 } from '@/engine/species/crystalV2/hash';
import { themeOfPart } from '@/lib/dayPart';
import { useDayTime } from '@/lib/useDayTime';
import { useWorldPose } from '@/features/world/useWorldPose';
import { useWorldMotionMode } from '@/features/world/useWorldMotionMode';
import { useWorldFrameloop } from '@/features/world/useWorldStage';
import { useCanvasRecovery } from '@/features/world/canvasRecovery';
import { MODULE_SPIN_RATE } from '@/features/world/sceneDirector';
import { useEvolutionSandbox } from '@/features/home/evolutionSandbox';
import { useArrivedKinds, useGrowthSinceLastVisit } from '@/features/home/useGrowthSinceLastVisit';
import { useWorldGrowthReporter } from '@/features/world/growthChannel';
import { CrystalPlaceholder } from '../../CrystalPlaceholder';
import { PortalStage } from '../scene/PortalStage';
import {
} from '../scene/portalScene';
import { EvolutionRuntimeProbe, type EvolutionRuntimeMetrics } from '../evolution/EvolutionRuntimeProbe';
import { readQuality } from '../evolution/useEvolutionCrystalPipeline';
import { CRYSTAL_GROUND_BASELINE } from '@/engine/renderer/three';
import { DIORAMA_FRAME_HEIGHT, dioramaIslandRadius } from '@/features/home/diorama/dioramaStyle';
import { CrystalHomeWorld, castsShadows } from './CrystalHomeWorld';
import { crystalV2Frame, crystalV2GrowthEvents } from './crystalV2Frame';
import { useCrystalV2 } from './useCrystalV2';
import '../evolution/evolutionPreview.css';

// Шлях відкату (ADR-0217): старий конвеєр Evolution лишився в коді цілим і
// вантажиться лише тоді, коли v2 не змогла зібратись. Лінивий, щоб його
// шість томів не лягали в чанк головної заради гілки, куди майже не ходять.
const EvolutionCrystalPreviewScene = lazy(() => import('../evolution/EvolutionCrystalPreviewScene'));

/**
 * Кристал v2 у порталі: той самий острів, небо, камера й жести
 * (`PortalStage`), а на ньому — колонія, яку рахує одна модель.
 */
export default function CrystalV2Scene() {
  const time = useDayTime();
  const { freeCameraActive } = useEvolutionSandbox();
  const [reduceMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [quality] = useState(readQuality);
  const { state, isPending, error } = useCrystalV2();
  const { pose, region } = useWorldPose();
  const motionMode = useWorldMotionMode();
  // Гаки — до ранніх виходів нижче: інакше React ловить різну кількість
  // гаків між рендерами (див. той самий коментар у старій сцені).
  const frameloop = useWorldFrameloop(Boolean(state));
  const recovery = useCanvasRecovery();
  const [runtime, setRuntime] = useState<EvolutionRuntimeMetrics | null>(null);
  const onRuntimeMetrics = useCallback((next: EvolutionRuntimeMetrics) => setRuntime(next), []);

  const snapshot = state?.snapshot;
  const growthEvents = useMemo(() => (snapshot ? crystalV2GrowthEvents(snapshot) : null), [snapshot]);
  const growth = useGrowthSinceLastVisit(growthEvents, 'crystal');
  const reportGrowth = useWorldGrowthReporter();
  useEffect(() => {
    reportGrowth(growth === null ? null : { species: 'crystal', summary: growth });
    return () => reportGrowth(null);
  }, [growth, reportGrowth]);

  // Відгук кристала на нове: з минулого візиту (ADR-0261) і внесене щойно
  // (ADR-0281). У хроніці росту кристал показує іншу дату — там відповідати
  // нема на що.
  const celebrateKinds = useArrivedKinds(growthEvents, growth);
  const geometry = state?.geometry;
  const frame = useMemo(() => (geometry ? crystalV2Frame(geometry) : null), [geometry]);
  const noBearings = useMemo<readonly number[]>(() => [], []);
  // Острів за референсом (ADR-0221): ширший за колонію, щоб по краю стали
  // арки й колони, а центр лишився кристалу.
  const island = frame ? dioramaIslandRadius(frame.reach * 1.06) : 0;

  // Хроніка росту (ADR-0238): дотик по кристалу, камера огляду й кристал на
  // дату з повзунка. Кадр — сьогоднішній: молодий кристал видно меншим.
  const form = useArtifactForms().crystal;
  const placement = useMemo<ChroniclePlacement | null>(() => (frame ? {
    object: ([x, y, z]) => [x * frame.scale, CRYSTAL_GROUND_BASELINE + y * frame.scale, z * frame.scale],
    island: ([x, y, z]) => [x * island, CRYSTAL_GROUND_BASELINE + y * island, z * island],
  } : null), [frame, island]);
  const chronicle = useChronicleScene('crystal', snapshot, region === 'centre', placement);
  const shown = useMemo(() => {
    if (!state || !chronicle.asOf) return state ? { model: state.model, geometry: state.geometry } : null;
    const model = buildCrystalV2Model({ ...state.snapshot, asOf: chronicle.asOf });
    return { model, geometry: buildCrystalV2Geometry(model, form) };
  }, [state, chronicle.asOf, form]);

  if (error) {
    console.error('[Crystal v2] rollback to the Evolution pipeline:', error);
    return (
      <Suspense fallback={<CrystalPlaceholder />}>
        <EvolutionCrystalPreviewScene />
      </Suspense>
    );
  }
  if (isPending || !state || !frame || !shown) return <CrystalPlaceholder />;

  const { model } = shown;
  return (
    <div
      className="crystal-wrap evolution-preview-wrap"
      data-evolution-preview="ready"
      data-evolution-renderer="crystal-v2"
      data-evolution-quality={quality}
      data-day-part={time.part}
      data-evolution-bodies={1 + model.children.length}
      data-evolution-meshes={state.geometry.sparks.length > 0 ? 3 : 2}
      data-evolution-triangles={state.geometry.crystals.triangles + state.geometry.rocks.triangles}
      data-evolution-runtime={runtime ? 'ready' : 'warming'}
      data-evolution-draw-calls={runtime?.drawCalls ?? ''}
      data-evolution-composition={runtime?.composition ?? ''}
      data-evolution-rendered-triangles={runtime?.triangles ?? ''}
      data-portal-environment-draw-calls={LAKE_DRAW_CALLS}
      data-portal-environment-triangles={LAKE_TRIANGLES}
      data-crystal-version={model.version}
      data-crystal-years={model.years}
      data-crystal-children={model.children.length}
      data-crystal-hue={model.colour.hue}
      data-crystal-channel={model.colour.channel ?? 'own'}
    >
      <Canvas
        key={recovery.key}
        onCreated={recovery.onCreated}
        frameloop={frameloop}
        dpr={[1, crystalRenderScale(quality, typeof window === 'undefined' ? 2 : window.devicePixelRatio)]}
        camera={{ position: [0, 0.685, 7.1], fov: 42 }}
        gl={{ alpha: false, antialias: quality !== 'fallback' }}
        // Тіні святилища (ADR-0243) — не на слабкому профілі пристрою.
        shadows={castsShadows(quality) ? 'soft' : false}
      >
        <PortalStage
          seed={hash32(model.startDate)}
          theme={themeOfPart(time.part)}
          quality={quality}
          reduceMotion={reduceMotion}
          artifactSceneRadius={Math.max(frame.reach, island * 0.95)}
          crystalsSceneRadius={Math.max(frame.reach, island * 0.95)}
          artifactSceneHeight={DIORAMA_FRAME_HEIGHT}
          veinBearings={noBearings}
          veinReach={frame.geodeRadius}
          pose={pose}
          spin={region === 'centre' ? 0 : MODULE_SPIN_RATE}
          allowOrbit={region === 'centre'}
          freeCamera={freeCameraActive}
          motionMode={motionMode}
          inspect={chronicle.inspect}
          // Діорама замість летючого острова (ADR-0220, стиль AbyssRium).
          world="none"
        >
          <CrystalHomeWorld
            model={model}
            geometry={shown.geometry}
            frame={frame}
            island={island}
            time={time}
            quality={quality}
            reduceMotion={reduceMotion}
            shadows={castsShadows(quality)}
            {...(chronicle.asOf ? {} : { celebrate: celebrateKinds, colourFlows: true })}
          />
        </PortalStage>
        <EvolutionRuntimeProbe onMetrics={onRuntimeMetrics} />
      </Canvas>
    </div>
  );
}
