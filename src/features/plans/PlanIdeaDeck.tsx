import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { PLAN_CATEGORIES } from './planConstants';
import { formatDateUA } from '@/features/_shared/month';
import { PlanLanding, landingDayAt, type HeldTicket } from './PlanLanding';
import { StubDate } from './PlanTicket';
import type { PlanRow } from '@/types';
import {
  DECK_DRAG_SLOP,
  DECK_TRANSITION_MS,
  deckMove,
  deckResist,
  deckStep,
  type DeckMove,
} from './ideaDeckSwipe';

// ============================================================
// Колода задумів: квитки без дати (ADR-0207, ADR-0287).
// ------------------------------------------------------------
// Питання до задуму одне — «а коли?». Відповідь тепер можна дати рукою:
// затиснути квиток, винести його на поле днів і покласти. Кнопка
// «Запланувати» відкриває те саме поле для дотику.
//
// Гортання лишилось, як просив власник (ADR-0213): вгору — наступний,
// вниз — попередній, по колу. За переднім видно два наступні — це справжні
// задуми зі своїми назвами, і дотик по назві виводить його наперед.
//
// На самій картці сторінка вертикально не гортається
// (`touch-action: pan-x`); над і під нею — як завжди.
// ============================================================

/** Відколи задум чекає — для підпису в колоді. */
function waitingSince(createdAt: string): string {
  return formatDateUA(createdAt.slice(0, 10));
}

/** Скільки тримати, щоб квиток піднявся. */
const LIFT_MS = 260;
const LAND_MS = 200;

type DeckPhase =
  | { kind: 'idle' }
  | { kind: 'drag'; offset: number }
  | { kind: 'leave'; move: DeckMove }
  | { kind: 'enter'; move: DeckMove };

function reducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function PlanIdeaDeck({ ideas, plans, onPickDate, busy }: {
  ideas: readonly PlanRow[];
  plans: readonly PlanRow[];
  onPickDate: (id: number, iso: string) => void;
  busy: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<DeckPhase>({ kind: 'idle' });
  const [landing, setLanding] = useState<{ idea: PlanRow; held: HeldTicket | null } | null>(null);
  const lift = useRef<{ id: number; timer: number; x: number; y: number; up: boolean } | null>(null);
  const cardRef = useRef<HTMLElement>(null);
  const gesture = useRef<{
    id: number; startY: number; startX: number; lastY: number; lastT: number; velocity: number; dragging: boolean;
  } | null>(null);
  // Після свайпу дотик уже не клік: інакше відпускання над кнопкою
  // «Вибрати дату» відкривало б календар посеред перегортання.
  const swallowClick = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (lift.current) window.clearTimeout(lift.current.timer);
  }, []);

  const count = ideas.length;

  const go = useCallback((move: DeckMove) => {
    if (move === 'stay' || count < 2) {
      setPhase({ kind: 'idle' });
      return;
    }
    if (reducedMotion()) {
      // §47: без подорожі — картка просто змінюється.
      setIndex((current) => deckStep(current % count, move, count));
      setPhase({ kind: 'idle' });
      return;
    }
    setPhase({ kind: 'leave', move });
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setIndex((current) => deckStep(current % count, move, count));
      setPhase({ kind: 'enter', move });
      // Два кадри: перший ставить нову картку за краєм без переходу,
      // другий уже з переходом везе її на місце.
      requestAnimationFrame(() => requestAnimationFrame(() => setPhase({ kind: 'idle' })));
    }, DECK_TRANSITION_MS);
  }, [count]);

  /*
   * Піднятий квиток веде палець, а не браузер: без цього телефон на перший
   * горизонтальний рух починає прокрутку й скасовує вказівник.
   */
  useEffect(() => {
    const hold = (event: TouchEvent) => { if (lift.current?.up && event.cancelable) event.preventDefault(); };
    document.addEventListener('touchmove', hold, { passive: false });
    return () => document.removeEventListener('touchmove', hold);
  }, []);

  const closeLanding = useCallback(() => setLanding(null), []);

  if (count === 0) return null;

  // Індекс може пережити зміну списку (задум дістав дату й пішов), тож
  // беремо його по колу, а не довіряємо збереженому числу.
  const position = index % count;
  const idea = ideas[position]!;
  const cat = PLAN_CATEGORIES[idea.category];
  // Дальший перший: ближчий лягає поверх нього.
  const behind = [2, 1].filter((step) => step < count);

  const pick = (iso: string) => {
    setLanding(null);
    onPickDate(idea.id, iso);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (phase.kind === 'leave' || landing) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    swallowClick.current = false;
    const card = event.currentTarget;
    const { pointerId, clientX: x, clientY: y } = event;
    lift.current = {
      id: pointerId, x, y, up: false,
      timer: window.setTimeout(() => {
        if (!lift.current) return;
        lift.current.up = true;
        gesture.current = null;
        swallowClick.current = true;
        navigator.vibrate?.(12);
        try { card.setPointerCapture(pointerId); } catch { /* вказівник уже зник */ }
        setLanding({ idea, held: { x, y, over: null, landed: null } });
      }, LIFT_MS),
    };
    gesture.current = {
      id: event.pointerId,
      startY: event.clientY,
      startX: event.clientX,
      lastY: event.clientY,
      lastT: event.timeStamp,
      velocity: 0,
      dragging: false,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const l = lift.current;
    if (l?.id === event.pointerId) {
      if (l.up) {
        const over = landingDayAt(event.clientX, event.clientY)?.iso ?? null;
        if (over && over !== landing?.held?.over) navigator.vibrate?.(8);
        setLanding({ idea, held: { x: event.clientX, y: event.clientY, over, landed: null } });
        return;
      }
      if (Math.hypot(event.clientX - l.x, event.clientY - l.y) > DECK_DRAG_SLOP) {
        window.clearTimeout(l.timer);
        lift.current = null;
      }
    }
    const g = gesture.current;
    if (g === null || g.id !== event.pointerId) return;
    const dy = event.clientY - g.startY;
    if (!g.dragging) {
      // Горизонтальний рух — не наш: він може бути прокруткою чогось поруч.
      if (Math.abs(event.clientX - g.startX) > Math.abs(dy)) {
        if (Math.abs(event.clientX - g.startX) > DECK_DRAG_SLOP) gesture.current = null;
        return;
      }
      if (count < 2 || Math.abs(dy) < DECK_DRAG_SLOP) return;
      g.dragging = true;
      swallowClick.current = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* вказівник уже зник */ }
    }
    const dt = event.timeStamp - g.lastT;
    if (dt > 0) g.velocity = (event.clientY - g.lastY) / dt;
    g.lastY = event.clientY;
    g.lastT = event.timeStamp;
    const height = cardRef.current?.offsetHeight ?? 200;
    setPhase({ kind: 'drag', offset: deckResist(dy, height) });
  };

  const finish = (event: ReactPointerEvent<HTMLElement>, cancelled: boolean) => {
    const l = lift.current;
    if (l?.id === event.pointerId) {
      window.clearTimeout(l.timer);
      lift.current = null;
      if (l.up) {
        const target = cancelled ? null : landingDayAt(event.clientX, event.clientY);
        // Не донесли до дня — поле лишається, день можна обрати дотиком.
        if (!target) { setLanding(cancelled ? null : { idea, held: null }); return; }
        const box = target.cell.getBoundingClientRect();
        setLanding({ idea, held: {
          x: event.clientX, y: event.clientY, over: target.iso,
          landed: { x: box.left + box.width / 2, y: box.top + box.height / 2 },
        } });
        window.setTimeout(() => pick(target.iso), reducedMotion() ? 0 : LAND_MS);
        return;
      }
    }
    const g = gesture.current;
    gesture.current = null;
    if (g === null || g.id !== event.pointerId || !g.dragging) return;
    // Палець, що зупинився перед відпусканням, не кидає.
    const still = event.timeStamp - g.lastT > 80;
    const height = cardRef.current?.offsetHeight ?? 200;
    const move = cancelled
      ? 'stay'
      : deckMove(event.clientY - g.startY, still ? 0 : g.velocity, height, count);
    go(move);
  };

  const cardStyle = ((): React.CSSProperties => {
    switch (phase.kind) {
      case 'drag':
        return { transform: `translateY(${phase.offset}px)`, transition: 'none' };
      case 'leave':
        return {
          transform: `translateY(${phase.move === 'next' ? '-70%' : '70%'})`,
          opacity: 0,
        };
      case 'enter':
        return {
          transform: `translateY(${phase.move === 'next' ? '28%' : '-28%'}) scale(0.96)`,
          opacity: 0,
          transition: 'none',
        };
      default:
        return {};
    }
  })();

  return (
    <section className="pf-deck" aria-label="Задуми без дати" aria-roledescription="карусель">
      <header className="pf-deck-head">
        <h2>Задуми без дати</h2>
        <span aria-live="polite">{position + 1} з {count}</span>
      </header>
      <div className="pf-deck-stack">
      {behind.map((step) => {
        const next = ideas[(position + step) % count]!;
        return (
          <button key={next.id} type="button" className="pf-peek" data-step={step} aria-label={`Показати: ${next.title}`} onClick={() => setIndex((position + step) % count)}>
            {next.title}
          </button>
        );
      })}
      <article
        ref={cardRef}
        className="tk tk--idea pf-card"
        data-lifted={landing?.held ? 'true' : undefined}
        style={cardStyle}
        tabIndex={count > 1 ? 0 : undefined}
        aria-label={count > 1 ? `${idea.title}. Свайп угору — наступний задум, униз — попередній.` : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finish(event, false)}
        onPointerCancel={(event) => finish(event, true)}
        onContextMenu={(event) => { if (lift.current) event.preventDefault(); }}
        onClickCapture={(event) => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || count < 2) return;
          if (event.key === 'ArrowDown') { event.preventDefault(); go('next'); }
          if (event.key === 'ArrowUp') { event.preventDefault(); go('prev'); }
        }}
      >
        <div className="tk-main">
          <div className="tk-stub"><StubDate plan={idea} /></div>
          <div className="tk-body">
            <h3><Link to={`/plans/${idea.id}`} draggable={false}>{idea.title}</Link></h3>
            <p className="tk-when"><cat.Icon size={16} /> Чекає від {waitingSince(idea.created_at)}</p>
            <button type="button" className="btn pf-card-date" disabled={busy} onClick={() => setLanding({ idea, held: null })}>
              Запланувати
            </button>
          </div>
        </div>
      </article>
      </div>
      <p className="pf-deck-hint">Затисніть квиток і покладіть на день</p>
      {landing && (
        <PlanLanding idea={landing.idea} plans={plans} held={landing.held} onPick={pick} onClose={closeLanding} />
      )}
    </section>
  );
}
