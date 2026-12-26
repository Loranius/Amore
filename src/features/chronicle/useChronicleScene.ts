// ============================================================
// Хроніка в сцені (ADR-0238): що кожна сцена робить однаково.
// ------------------------------------------------------------
//   * публікує вид і знімок, з якого він виріс, — шторці головної;
//   * віддає дату, на яку малювати об'єкт (повзунок часу);
//   * переводить опорну точку запису в координати сцени для камери.
//
// Дотик по об'єкту нічого не відкриває (власник, 2026-12-26): хроніка
// починається лише з «Історії росту» вгорі, а об'єкт можна крутити вільно.
// ============================================================
import { useEffect, useMemo } from 'react';
import type { CrystalV2Snapshot } from '@/engine/species/crystalV2/model';
import type { PortalInspect } from '@/features/home/crystal3d/scene/PortalStage';
import type { HomeArtifact } from '@/features/home/homeArtifact';
import type { ChronicleAnchor, V3 } from './anchors';
import { publishChronicleSubject, useChronicle } from './chronicleStore';

/** Куди вид ставить об'єкт у сцені: з одиниць моделі й з часток острова. */
export interface ChroniclePlacement {
  object: (p: V3) => V3;
  island: (p: V3) => V3;
}

/** Легкий зум відкриття (власник: «легким зумом»). */
const OPEN_ZOOM = 0.82;

export function useChronicleScene(
  species: HomeArtifact,
  snapshot: CrystalV2Snapshot | undefined,
  /** Хроніка живе лише на головній: у модулі об'єкт — тло. */
  home: boolean,
  placement: ChroniclePlacement | null,
) {
  const chronicle = useChronicle();

  useEffect(() => {
    if (home && snapshot) publishChronicleSubject({ species, snapshot });
  }, [home, snapshot, species]);

  const open = home && chronicle.open;
  const inspect = useMemo<PortalInspect | null>(() => {
    if (!open) return null;
    const anchor: ChronicleAnchor | undefined = chronicle.focus?.anchor;
    if (!anchor || !placement) return { azimuth: chronicle.azimuth, point: null, zoom: OPEN_ZOOM };
    const point = anchor.space === 'island' ? placement.island(anchor.point) : placement.object(anchor.point);
    return { azimuth: chronicle.azimuth, point, zoom: anchor.zoom };
  }, [open, chronicle.azimuth, chronicle.focus, placement]);

  return { inspect, asOf: open ? chronicle.asOf : null };
}
