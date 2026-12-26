// ============================================================
// Рік унизу екрана й карусель років (ADR-0286).
// ------------------------------------------------------------
// Власник, 2026-12-26: «при затисканні року вискакує карусель, яку якщо
// тягнути зліва направо, переміщує на рік назад, а якщо навпаки — вперед».
//
// Жест має звичайну заміну: дотик відкриває ту саму карусель і лишає її
// відкритою, рік обирається дотиком, а з клавіатури — стрілками.
//
// Під пальцем картки рухає не React: положення пишеться прямо в стиль раз на
// кадр, а React оновлюється, лише коли стрічка перейшла на інший рік.
// ============================================================
import {
  memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type KeyboardEvent, type PointerEvent as ReactPointerEvent,
} from 'react';
import { Photo } from '@/components/ui/Photo';
import { pluralUA } from '@/lib/utils';
import type { ThreadYear } from './memoryThread';
import { dialPose, dialPosition, dialStop } from './memoryFlight';
import type { Moment } from './useMoments';

/** Крок стрічки: картка року разом із проміжком. */
const CARD = 132;
/** Скільки карток малювати обабіч: далі вони за краєм екрана. */
const NEAR = 3;
const HOLD_MS = 180;
const SLOP = 8;

const countLabel = (n: number) => `${n} ${pluralUA(n, ['спогад', 'спогади', 'спогадів'])}`;

export const YearDial = memo(function YearDial({ years, moments, active, onPick }: {
  /** Від найновішого, як і сам архів. */
  years: readonly ThreadYear[];
  moments: readonly Moment[];
  active: number;
  onPick: (yearIndex: number) => void;
}) {
  // На стрічці час іде зліва направо, тож порядок обернений.
  const strip = useMemo(() => [...years].reverse().map((year) => ({
    ...year,
    cover: moments.slice(year.firstIndex, year.firstIndex + year.count).find((m) => m.cover)?.cover,
  })), [years, moments]);
  const count = strip.length;
  const here = count - 1 - active;
  const [mode, setMode] = useState<'closed' | 'held' | 'open'>('closed');
  const [stop, setStop] = useState(here);
  const [dragging, setDragging] = useState(false);
  const press = useRef<{ id: number; x: number; start: number; timer: number; moved: boolean; wasOpen: boolean } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const position = useRef(here);
  const frame = useRef(0);
  // Після жесту браузер надсилає ще й клік; він уже нічого не означає.
  const swallowClick = useRef(false);

  const shown = mode === 'closed' ? here : stop;

  /** Розставити картки за теперішнім положенням стрічки. */
  const turn = useCallback(() => {
    frame.current = 0;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    for (const slot of wheelRef.current?.querySelectorAll<HTMLElement>('.yd-slot') ?? []) {
      const pose = dialPose(Number(slot.dataset.index) - position.current, CARD, calm);
      slot.style.transform = pose.transform;
      slot.style.zIndex = String(pose.z);
      (slot.lastElementChild as HTMLElement).style.opacity = pose.shade.toFixed(3);
    }
  }, []);

  // Щойно відкрилась чи домалювала картку — усі на місцях до малювання.
  useLayoutEffect(() => { if (mode !== 'closed') turn(); }, [mode, shown, turn]);

  useEffect(() => () => {
    if (press.current) window.clearTimeout(press.current.timer);
    cancelAnimationFrame(frame.current);
  }, []);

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

  /** Відкрита стрічка починається з року, на якому стоїть архів. */
  const open = (next: 'held' | 'open') => {
    position.current = here;
    setStop(here);
    setMode(next);
  };

  const pick = (target: number) => {
    setMode('closed');
    if (target !== here) onPick(count - 1 - target);
  };

  const move = (next: number) => {
    // Легкий поштовх на кожному році — там, де телефон це вміє.
    const reached = dialStop(next, count);
    if (reached !== dialStop(position.current, count)) {
      navigator.vibrate?.(8);
      setStop(reached);
    }
    position.current = next;
    frame.current ||= requestAnimationFrame(turn);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    swallowClick.current = false;
    const timer = window.setTimeout(() => {
      if (press.current && !press.current.wasOpen) open('held');
    }, HOLD_MS);
    press.current = { id: event.pointerId, x: event.clientX, start: mode === 'open' ? position.current : here, timer, moved: false, wasOpen: mode === 'open' };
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
      if (!p.wasOpen && mode === 'closed') open('held');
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
    if (p.moved) pick(dialStop(position.current, count));
    // Затиснули й відпустили без руху — карусель лишається під палець.
    else if (mode === 'held') setMode('open');
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && mode !== 'closed') { event.stopPropagation(); setMode('closed'); return; }
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    pick(Math.min(count - 1, Math.max(0, here + step)));
  };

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
          ref={wheelRef}
          className="yd-wheel"
          role="group"
          aria-label="Роки"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          {strip.map((item, index) => Math.abs(index - shown) <= NEAR && (
            <div key={item.year} className="yd-slot" data-index={index}>
              <button
                type="button"
                className="yd-card"
                aria-current={index === shown ? 'true' : undefined}
                aria-label={`${item.year} рік, ${countLabel(item.count)}`}
                onClick={() => pick(index)}
              >
                {item.cover ? <Photo src={item.cover.photo_url} cssWidth={152} alt="" draggable={false} /> : <span className="mt-blank" />}
                <b>{item.year}</b>
                <span>{countLabel(item.count)}</span>
              </button>
              <span className="yd-shade" aria-hidden="true" />
            </div>
          ))}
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
          onClick={() => { if (mode === 'closed') open('open'); else setMode('closed'); }}
        >
          {strip[shown]!.year}
        </button>
        <span className="yd-near" aria-hidden="true">{strip[shown + 1]?.year ?? ''}</span>
      </div>
    </div>
  );
});
