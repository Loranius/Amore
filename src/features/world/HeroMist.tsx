import { useMemo, type CSSProperties, type RefObject } from 'react';
import type { DayPart } from '@/lib/dayPart';
import { lakeBackdrop } from '../home/diorama/lake/lakePalette';
import type { CrossingPhase } from './heroCrossing';
import { MIST_HEIGHT, MIST_WIDTH, mistPixels } from './mistTexture';
import './heroMist.css';

type Rgb = readonly [number, number, number];
/** Уночі туман світить не білим, а місячним. Той самий тон — `--mist-light`. */
const NIGHT_LIGHT: Rgb = [127, 163, 176];
const DAY_LIGHT: Rgb = [255, 255, 255];

/** `#rrggbb` → байти каналів. */
function rgbOf(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

function flowImage(light: Rgb, shade: Rgb): string | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = MIST_WIDTH;
  canvas.height = MIST_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return undefined;
  context.putImageData(new ImageData(mistPixels(light, shade), MIST_WIDTH, MIST_HEIGHT), 0, 0);
  return `url(${canvas.toDataURL()})`;
}

/**
 * Туман над озером між героями (ADR-0299). Рухаються лише `transform` і
 * `opacity`: їх веде композитор, тож туман пливе й тоді, коли головний потік
 * зайнятий збіркою нової сцени.
 */
export function HeroMist({ phase, part, ghost }: { phase: CrossingPhase; part: DayPart; ghost: RefObject<HTMLCanvasElement | null> }) {
  const { sky, horizon, water } = lakeBackdrop(part);
  const flow = useMemo(() => ({
    backgroundImage: flowImage(part === 'night' ? NIGHT_LIGHT : DAY_LIGHT, rgbOf(water)),
  }), [part, water]);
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
      <div className="hero-mist__flow" data-depth="far" style={flow} />
      <div className="hero-mist__flow" data-depth="mid" style={flow} />
      <div className="hero-mist__flow" data-depth="near" style={flow} />
    </div>
  );
}
