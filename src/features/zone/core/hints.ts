// Підказки провідниці. Програти неможливо, застрягти — теж: якщо довго нічого
// не відбувається, провідниця каже наступний крок.
import type { Framing } from './dosimeter';

export type HintId = 'look' | 'follow' | 'raise' | 'turn' | 'closer' | 'shoot' | 'rest';

export interface Situation {
  /** Усі кадри цієї локації вже зроблено. */
  readonly done: boolean;
  /** Чи дістає фотоапарат звідси. */
  readonly inReach: boolean;
  readonly cameraUp: boolean;
  readonly framing: Framing;
  /** Чи дивиться гравчиня приблизно в бік кадру. */
  readonly facing: boolean;
}

export const IDLE_SECONDS = 22;
/** Стільки ніхто нічого не торкається — і провідниця засинає. */
export const SLEEP_SECONDS = 50;

export function nextHint(s: Situation): HintId {
  if (s.done) return 'rest';
  if (s.cameraUp) {
    if (s.framing === 'locked') return 'shoot';
    if (!s.inReach) return 'closer';
    return 'turn';
  }
  if (!s.facing) return 'look';
  return s.inReach ? 'raise' : 'follow';
}
