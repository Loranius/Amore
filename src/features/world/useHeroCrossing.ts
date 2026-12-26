import { useEffect, useLayoutEffect, useReducer, useRef, type RefObject } from 'react';
import type { HomeArtifact } from '../home/homeArtifact';
import {
  GATHER_MS,
  LONGEST_WAIT_MS,
  PART_MS,
  advanceCrossing,
  captureHero,
  onHeroPainted,
  openingCrossing,
  type HeroCrossing,
} from './heroCrossing';
import { useWorldStageNow } from './useWorldStage';

/** Веде перехід між героями: таймери й останній кадр старої сцени. */
export function useHeroCrossing(artifact: HomeArtifact, scene: boolean): HeroCrossing & { ghost: RefObject<HTMLCanvasElement | null> } {
  const [state, send] = useReducer(advanceCrossing, null, () => openingCrossing(artifact, scene));
  const ghost = useRef<HTMLCanvasElement>(null);
  const onStage = useWorldStageNow() === 'hero';
  const { phase } = state;

  // До малювання: туман рушає в тому ж кадрі, що й вибір.
  useLayoutEffect(() => { send({ type: 'chosen', artifact }); }, [artifact]);
  useEffect(() => onHeroPainted(() => send({ type: 'painted' })), []);

  useEffect(() => {
    if (phase === 'gathering') {
      // На березі й у розділах туману не видно — міняємо одразу.
      const timer = setTimeout(() => {
        if (ghost.current) captureHero(ghost.current);
        send({ type: 'covered', artifact });
      }, onStage ? GATHER_MS : 0);
      return () => clearTimeout(timer);
    }
    if (phase === 'parting') {
      const timer = setTimeout(() => send({ type: 'parted' }), PART_MS);
      return () => clearTimeout(timer);
    }
    // Поза головною кадрів нема: там мовчання сцени — не збій.
    if (phase === 'waiting' && onStage) {
      const timer = setTimeout(() => send({ type: 'painted' }), LONGEST_WAIT_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [phase, artifact, onStage]);

  return { ...state, ghost };
}
