// ============================================================
// Рік унизу екрана й карусель років (ADR-0286).
// ------------------------------------------------------------
// Власник, 2026-12-26: «при затисканні року вискакує карусель, яку якщо
// тягнути зліва направо, переміщує на рік назад, а якщо навпаки — вперед».
//
// Жест має звичайну заміну: дотик відкриває ту саму карусель і лишає її
// відкритою, рік обирається дотиком, а з клавіатури — стрілками.
// ============================================================
import {
  useEffect, useRef, useState,
  type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent,
} from 'react';
import { Photo } from '@/components/ui/Photo';
import { pluralUA } from '@/lib/utils';
import type { ThreadYear } from './memoryThread';
import { dialPosition, dialStop } from './memoryFlight';
import type { Moment } from './useMoments';

/** Крок стрічки: картка року разом із проміжком. */
const CARD = 132;
const HOLD_MS = 180;
const SLOP = 8;

const countLabel = (n: number) => `${n} ${pluralUA(n, ['спогад', 'спогади', 'спогадів'])}`;

export function YearDial({ years, moments, active, onPick }: {
  /** Від найновішого, як і сам архів. */
  years: readonly ThreadYear[];
  moments: readonly Moment[];
  active: number;
  onPick: (yearIndex: number) => void;
}) {
  // На стрічці час іде зліва направо, тож порядок обернений.
  const strip = [...years].reverse();
  const count = strip.length;
  const here = count - 1 - active;
  const [mode, setMode] = useState<'closed' | 'held' | 'open'>('closed');
  const [position, setPosition] = useState(here);
  const [dragging, setDragging] = useState(false);
  const press = useRef<{ id: number; x: number; start: number; timer: number; moved: boolean; wasOpen: boolean } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Після жесту браузер надсилає ще й клік; він уже нічого не означає.
  const swallowClick = useRef(false);

  // Поки карусель закрита, вона стоїть на році під пальцем.
  if (mode === 'closed' && position !== here) setPosition(here);

  useEffect(() => () => { if (press.current) window.clearTimeout(press.current.timer); }, []);

  useEffect(() => {
    if (mode !== 'open') return undefined;
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMode('closed');
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [mode]);

  if (count === 0) return null;
  const year = strip[here]!;
  if (count === 1) return <div className="yd"><p className="yd-only">{year.year}</p></div>;

  const pick = (stop: number) => {
    setMode('closed');
    setPosition(stop);
    if (stop !== here) onPick(count - 1 - stop);
  };

  const move = (next: number) => {
    // Легкий поштовх на кожному році — там, де телефон це вміє.
    if (dialStop(next, count) !== dialStop(position, count)) navigator.vibrate?.(8);
    setPosition(next);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    swallowClick.current = false;
    const timer = window.setTimeout(() => {
      if (press.current && !press.current.wasOpen) setMode('held');
    }, HOLD_MS);
    press.current = { id: event.pointerId, x: event.clientX, start: position, timer, moved: false, wasOpen: mode === 'open' };
    if (event.currentTarget.classList.contains('yd-now')) event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    const dx = event.clientX - p.x;
    if (!p.moved) {
      if (Math.abs(dx) < SLOP) return;
      p.moved = true;
      window.clearTimeout(p.timer);
      if (!p.wasOpen) setMode('held');
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    move(dialPosition(p.start, dx, CARD, count));
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const p = press.current;
    if (!p || p.id !== event.pointerId) return;
    window.clearTimeout(p.timer);
    press.current = null;
    setDragging(false);
    swallowClick.current = p.moved || mode === 'held';
    if (event.type === 'pointercancel') { setMode('closed'); return; }
    if (p.moved) pick(dialStop(position, count));
    // Затиснули й відпустили без руху — карусель лишається під палець.
    else if (mode === 'held') setMode('open');
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && mode !== 'closed') { event.stopPropagation(); setMode('closed'); return; }
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const stop = Math.min(count - 1, Math.max(0, here + step));
    if (stop !== here) onPick(count - 1 - stop);
  };

  const shown = mode === 'closed' ? here : dialStop(position, count);

  return (
    <div
      ref={rootRef}
      className="yd"
      data-mode={mode}
      data-dragging={dragging || undefined}
      onKeyDown={onKeyDown}
      onClickCapture={(event) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        event.stopPropagation();
      }}
    >
      {mode !== 'closed' && (
        <div
          className="yd-wheel"
          role="group"
          aria-label="Роки"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          {strip.map((item, index) => {
            const away = index - position;
            const cover = moments.slice(item.firstIndex, item.firstIndex + item.count).find((m) => m.cover)?.cover;
            return (
              <button
                key={item.year}
                type="button"
                className="yd-card"
                aria-current={index === shown ? 'true' : undefined}
                aria-label={`${item.year} рік, ${countLabel(item.count)}`}
                style={{
                  '--away': away.toFixed(3),
                  '--far': Math.min(1.6, Math.abs(away)).toFixed(3),
                  zIndex: 100 - Math.round(Math.abs(away) * 10),
                } as CSSProperties}
                onClick={() => pick(index)}
              >
                {cover ? <Photo src={cover.photo_url} cssWidth={152} alt="" draggable={false} /> : <span className="mt-blank" />}
                <b>{item.year}</b>
                <span>{countLabel(item.count)}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="yd-row">
        <span className="yd-near" aria-hidden="true">{strip[shown - 1]?.year ?? ''}</span>
        <button
          type="button"
          className="yd-now"
          aria-expanded={mode !== 'closed'}
          aria-label={`${year.year} рік, ${countLabel(year.count)}. Вибрати інший рік`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onContextMenu={(event) => event.preventDefault()}
          onClick={() => setMode((m) => (m === 'closed' ? 'open' : 'closed'))}
        >
          {strip[shown]!.year}
        </button>
        <span className="yd-near" aria-hidden="true">{strip[shown + 1]?.year ?? ''}</span>
      </div>
    </div>
  );
}
