// ============================================================
// Стан «Історії росту» (ADR-0238, ADR-0299) — один на портал.
// ------------------------------------------------------------
// Шторка живе в DOM головної, а камера й об'єкт — у сцені під нею, в
// окремому корені React (`<Canvas>`). Контекст туди не доходить сам (див.
// коментар про `pose` у `PortalStage`), тож стан — зовнішнє сховище з
// підпискою: сцена читає його хуком ЗОВНІ полотна й передає пропом усередину.
//
// Азимут камери сцена пише сюди щокадру без підписки й перемальовування —
// лише щоб у мить відкриття камера лишилась там, де її покрутила пара.
// ============================================================
import { useSyncExternalStore } from 'react';
import type { CrystalV2Snapshot } from '@/engine/species/crystalV2/model';
import type { HomeArtifact } from '@/features/home/homeArtifact';

export interface ChronicleState {
  open: boolean;
  /** Азимут камери на мить відкриття: огляд починається з того самого боку. */
  azimuth: number;
  /** Обраний рік стосунків, 0 — перший; `null` — увесь об'єкт. */
  year: number | null;
  /** Що публікує сцена: вид і знімок, з якого він виріс. */
  subject: { species: HomeArtifact; snapshot: CrystalV2Snapshot } | null;
}

const INITIAL: ChronicleState = { open: false, azimuth: 0, year: null, subject: null };

let state: ChronicleState = INITIAL;
const listeners = new Set<() => void>();
/** Азимут камери зараз — пише сцена щокадру (без сповіщень). */
const camera = { azimuth: 0 };

function set(next: Partial<ChronicleState>): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Стан зараз, без підписки — для обробників подій і тестів. */
export function readChronicle(): ChronicleState {
  return state;
}

export function useChronicle(): ChronicleState {
  return useSyncExternalStore(subscribe, readChronicle, () => INITIAL);
}

export function reportChronicleCamera(azimuth: number): void {
  camera.azimuth = azimuth;
}

export function openChronicle(): void {
  if (state.open) return;
  set({ open: true, azimuth: camera.azimuth, year: null });
}

export function closeChronicle(): void {
  if (!state.open) return;
  set({ open: false, year: null });
}

/** Обрати рік; той самий удруге чи `null` — знову весь об'єкт. */
export function chooseYear(year: number | null): void {
  if (!state.open) return;
  set({ year: year === state.year ? null : year });
}

export function publishChronicleSubject(subject: ChronicleState['subject']): void {
  const same = state.subject?.species === subject?.species && state.subject?.snapshot === subject?.snapshot;
  if (!same) set({ subject });
}

/** Для тестів: повернути сховище до початку. */
export function resetChronicle(): void {
  state = INITIAL;
  camera.azimuth = 0;
  for (const listener of listeners) listener();
}
