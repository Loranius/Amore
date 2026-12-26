// ============================================================
// «Історія росту» в сцені (ADR-0238, ADR-0299): спільне для обох видів.
// ------------------------------------------------------------
//   * публікує вид і знімок, з якого він виріс, — шторці головної;
//   * веде камеру до обраного року й віддає його сцені, щоб та прибрала
//     решту в серпанок;
//   * переводить точки років у координати сцени — для позначок.
//
// Дотик по об'єкту нічого не відкриває (власник, 2026-12-26): історія
// починається лише з «Історії росту» вгорі, а об'єкт можна крутити вільно.
// ============================================================
import { useEffect, useMemo } from 'react';
import type { CrystalV2Snapshot } from '@/engine/species/crystalV2/model';
import type { PortalInspect } from '@/features/home/crystal3d/scene/PortalStage';
import type { HomeArtifact } from '@/features/home/homeArtifact';
import { publishChronicleSubject, useChronicle } from './chronicleStore';
import { yearAzimuth, type V3, type YearSpot } from './yearSpots';

/** Наскільки близько стоїть камера: весь об'єкт і один рік. */
const WHOLE_ZOOM = 0.9;
const YEAR_ZOOM = 0.62;

export function useChronicleScene(
  species: HomeArtifact,
  snapshot: CrystalV2Snapshot | undefined,
  /** Історія живе лише на головній: у модулі об'єкт — тло. */
  home: boolean,
  spots: readonly YearSpot[],
  /** З одиниць моделі — в одиниці сцени. */
  placement: { place: (p: V3) => V3; scale: number } | null,
) {
  const chronicle = useChronicle();

  useEffect(() => {
    if (home && snapshot) publishChronicleSubject({ species, snapshot });
  }, [home, snapshot, species]);

  const open = home && chronicle.open;
  const placed = useMemo<YearSpot[]>(() => (placement ? spots.map((s) => ({
    ...s,
    root: placement.place(s.root),
    tip: placement.place(s.tip),
    centre: placement.place(s.centre),
    radius: s.radius * placement.scale,
  })) : []), [spots, placement]);
  const focus = (open ? placed.find((s) => s.year === chronicle.year) : undefined) ?? null;

  const inspect = useMemo<PortalInspect | null>(() => {
    if (!open) return null;
    if (!focus) return { azimuth: chronicle.azimuth, point: null, zoom: WHOLE_ZOOM };
    return { azimuth: yearAzimuth(placed, focus.year), point: focus.centre, zoom: YEAR_ZOOM };
  }, [open, chronicle.azimuth, focus, placed]);

  return { inspect, focus, marks: open ? placed : null };
}
