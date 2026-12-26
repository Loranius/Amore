import { ChronicleMarks } from '@/features/chronicle/ChronicleMarks';
import { useChronicleScene } from '@/features/chronicle/useChronicleScene';
import { treeYearSpots, type V3 } from '@/features/chronicle/yearSpots';
import { PORTAL_GROUND_Y } from '../scene/portalScene';
import { LAKE_SHORE_ROOM } from '@/features/home/diorama/lake/lakeGeometry';
import { treeIslandBase } from './treeIsland';
import type { PortalHeadroom } from '../scene/portalHeadroom';
import { useArtifactForms } from '@/features/world/artifactForms';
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
import { useGrowthSinceLastVisit } from '@/features/home/useGrowthSinceLastVisit';
import { useWorldGrowthReporter } from '@/features/world/growthChannel';
import { CrystalPlaceholder } from '../../CrystalPlaceholder';
import { PortalStage } from '../scene/PortalStage';
import { EvolutionRuntimeProbe, type EvolutionRuntimeMetrics } from '../evolution/EvolutionRuntimeProbe';
import { readQuality } from '../evolution/useEvolutionCrystalPipeline';
import { crystalV2GrowthEvents } from '../v2/crystalV2Frame';
import { DIORAMA_FRAME_HEIGHT, dioramaIslandRadius } from '@/features/home/diorama/dioramaStyle';
import { TreeV2World } from './TreeV2World';
import { treeV2Frame, treeV2SceneRadius } from './treeV2Frame';
import { useTreeV2 } from './useTreeV2';
import '../evolution/evolutionPreview.css';

// Шлях відкату (ADR-0218): старе дерево лишилось у коді цілим і
// вантажиться лише тоді, коли v2 не змогло зібратись.
const EvolutionTreePreviewScene = lazy(() => import('../evolution/EvolutionTreePreviewScene'));

/**
 * Дерево v2 на острові серед гірського озера (ADR-0282), на
 * тій самій камері й тих самих жестах порталу, що й кристал.
 */
export default function TreeV2Scene() {
  const time = useDayTime();
  const { freeCameraActive } = useEvolutionSandbox();
  const [reduceMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [quality] = useState(readQuality);
  const { state, isPending, error } = useTreeV2();
  const form = useArtifactForms().tree;
  const { pose, region } = useWorldPose();
  const motionMode = useWorldMotionMode();
  // Гаки — до ранніх виходів (див. той самий коментар у сцені кристала).
  const frameloop = useWorldFrameloop(Boolean(state));
  const recovery = useCanvasRecovery();
  const [runtime, setRuntime] = useState<EvolutionRuntimeMetrics | null>(null);
  const onRuntimeMetrics = useCallback((next: EvolutionRuntimeMetrics) => setRuntime(next), []);

  const snapshot = state?.snapshot;
  const growthEvents = useMemo(() => (snapshot ? crystalV2GrowthEvents(snapshot) : null), [snapshot]);
  const growth = useGrowthSinceLastVisit(growthEvents, 'tree');
  const reportGrowth = useWorldGrowthReporter();
  useEffect(() => {
    reportGrowth(growth === null ? null : { species: 'tree', summary: growth });
    return () => reportGrowth(null);
  }, [growth, reportGrowth]);

  const geometry = state?.geometry;
  const frame = useMemo(() => (geometry ? treeV2Frame(geometry) : null), [geometry]);
  const noBearings = useMemo<readonly number[]>(() => [], []);
  // Острів того самого розміру, що в кристала (ADR-0220).
  const island = frame ? dioramaIslandRadius(frame.reach * 0.9) : 0;
  // Камера тримає в кадрі острів і НАМАЛЬОВАНУ крону: дерево більше в
  // композиції (TREE_EMPHASIS), але не обрізане краєм екрана: крона
  // кривобока, а сцена повільно обертається, тож радіус — увесь розмах.
  const sceneRadius = frame ? treeV2SceneRadius(frame, island) : 0;

  // Крона стоїть ПІД назвою світу, а не на ній (ADR-0271). Лише на головній:
  // у модулях шапки над сценою немає.
  const headroom = useMemo<PortalHeadroom | null>(() => (frame && region === 'centre'
    ? {
        top: PORTAL_GROUND_Y + treeIslandBase(island) + frame.drawnTop,
        bottom: PORTAL_GROUND_Y - island * LAKE_SHORE_ROOM,
      }
    : null), [frame, island, region]);

  // «Історія росту» (ADR-0299): де стоїть гілка кожного року.
  const model = state?.model;
  const spots = useMemo(() => (model ? treeYearSpots(model, form) : []), [model, form]);
  const placement = useMemo(() => {
    if (!frame) return null;
    const base = PORTAL_GROUND_Y + treeIslandBase(island);
    return {
      place: ([x, y, z]: V3): V3 => [x * frame.scale, base + y * frame.scale, z * frame.scale],
      scale: frame.scale,
    };
  }, [frame, island]);
  const chronicle = useChronicleScene('tree', snapshot, region === 'centre', spots, placement);

  if (error) {
    console.error('[Tree v2] rollback to the previous tree:', error);
    return (
      <Suspense fallback={<CrystalPlaceholder />}>
        <EvolutionTreePreviewScene theme={themeOfPart(time.part)} />
      </Suspense>
    );
  }
  if (isPending || !state || !model || !frame) return <CrystalPlaceholder />;

  return (
    <div
      className="crystal-wrap evolution-preview-wrap"
      data-evolution-preview="ready"
      data-evolution-renderer="tree-v2"
      data-evolution-species="tree"
      data-evolution-quality={quality}
      data-day-part={time.part}
      data-evolution-runtime={runtime ? 'ready' : 'warming'}
      data-evolution-draw-calls={runtime?.drawCalls ?? ''}
      data-evolution-rendered-triangles={runtime?.triangles ?? ''}
      data-tree-version={model.version}
      data-tree-years={model.years}
      data-tree-height={model.height}
      data-tree-blossoms={model.blossoms.length}
    >
      <Canvas
        key={recovery.key}
        onCreated={recovery.onCreated}
        frameloop={frameloop}
        dpr={[1, crystalRenderScale(quality, typeof window === 'undefined' ? 2 : window.devicePixelRatio)]}
        camera={{ position: [0, 0.685, 7.1], fov: 42, far: 400 }}
        gl={{ alpha: false, antialias: quality !== 'fallback' }}
      >
        <PortalStage
          seed={hash32(model.startDate)}
          theme={themeOfPart(time.part)}
          quality={quality}
          reduceMotion={reduceMotion}
          artifactSceneRadius={sceneRadius}
          crystalsSceneRadius={sceneRadius}
          artifactSceneHeight={DIORAMA_FRAME_HEIGHT}
          veinBearings={noBearings}
          veinReach={0}
          pose={pose}
          spin={region === 'centre' ? 0 : MODULE_SPIN_RATE}
          allowOrbit={region === 'centre'}
          freeCamera={freeCameraActive}
          motionMode={motionMode}
          inspect={chronicle.inspect}
          headroom={headroom}
          world="none"
        >
          <TreeV2World
            model={model}
            geometry={state.geometry}
            focusYear={chronicle.focus?.year ?? null}
            scale={frame.scale}
            time={time}
            quality={quality}
            reduceMotion={reduceMotion}
            island={island}
            form={form}
          />
          {chronicle.marks && <ChronicleMarks spots={chronicle.marks} />}
        </PortalStage>
        <EvolutionRuntimeProbe onMetrics={onRuntimeMetrics} />
      </Canvas>
    </div>
  );
}
