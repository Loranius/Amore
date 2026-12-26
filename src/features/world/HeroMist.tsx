import type { CSSProperties, RefObject } from 'react';
import type { DayPart } from '@/lib/dayPart';
import { lakeBackdrop } from '../home/diorama/lake/lakePalette';
import type { CrossingPhase } from './heroCrossing';
import './heroMist.css';

/**
 * Туман над озером між героями (ADR-0299). Рухаються лише `transform` і
 * `opacity`: їх веде композитор, тож туман пливе й тоді, коли головний потік
 * зайнятий збіркою нової сцени.
 */
export function HeroMist({ phase, part, ghost }: { phase: CrossingPhase; part: DayPart; ghost: RefObject<HTMLCanvasElement | null> }) {
  const { sky, horizon, water } = lakeBackdrop(part);
  return (
    <div
      className="hero-mist"
      data-phase={phase}
      style={{ '--mist-sky': sky, '--mist-horizon': horizon, '--mist-water': water } as CSSProperties}
    >
      {/* Останній кадр старого героя: тане в тумані, а не зникає. */}
      <canvas ref={ghost} className="hero-mist__ghost" />
      <div className="hero-mist__veil" />
      <div className="hero-mist__bank" data-from="left"><i /></div>
      <div className="hero-mist__bank" data-from="right"><i /></div>
      <div className="hero-mist__bank" data-from="water"><i /></div>
    </div>
  );
}
