// ============================================================
// «Політ» — архів спогадів (ADR-0286).
// ------------------------------------------------------------
// Власник, 2026-12-26: «пряма доріжка з фотографій вниз як статистика…
// сам вигляд фотографій спуском вниз також не дуже, не вистачає
// інтерактивності». Тепер гортання — рух крізь час: фото підіймаються з
// року внизу екрана, виростають до цілого кадру й відлітають.
//
//   * торкнутись переднього — відкрити спогад, дальшого — підлетіти до нього;
//   * провести вбік по передньому — решта фото того ж дня;
//   * рік унизу — карусель років (`YearDial`).
//
// Прокрутка браузерна, тож кадри рухає не React: положення пишеться прямо
// в стиль раз на кадр, а React лише міняє, які спогади взагалі намальовані.
// ============================================================
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type MouseEvent, type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import { Photo } from '@/components/ui/Photo';
import { formatMemoryDate } from './memoriesDate';
import { placeLabel } from './momentPlace';
import { markCoverMorphSource } from './coverMorph';
import { threadYears } from './memoryThread';
import { flightIndex, flightLayout, flightPose, flightWindow, trackHeight, type FlightLayout } from './memoryFlight';
import { YearDial } from './YearDial';
import type { Moment } from './useMoments';

const scrollerOf = (node: HTMLElement | null) => node?.closest<HTMLElement>('.content') ?? null;

function calmMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function MemoryFlight({ moments, unseen, startId, onPlace, children }: {
  /** Увесь архів, найновіший перший. */
  moments: readonly Moment[];
  /** Спогади партнера, складені після останнього візиту. */
  unseen: ReadonlySet<number>;
  /** Спогад, на якому пара була минулого разу; `null` — почати з найновішого. */
  startId: number | null;
  onPlace: (momentId: number) => void;
  /** Шапка модуля: стоїть на сцені, поки фото летять під нею. */
  children: ReactNode;
}) {
  const count = moments.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const prints = useRef(new Map<number, HTMLElement>());
  const position = useRef(0);
  const [layout, setLayout] = useState<FlightLayout | null>(null);
  const [current, setCurrent] = useState(0);
  const years = useMemo(() => threadYears(moments), [moments]);

  // ── Розмір сцени ─────────────────────────────────────────
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const measure = () => {
      const next = flightLayout(stage.clientWidth, stage.clientHeight, calmMotion());
      setLayout((old) => (old && old.stageWidth === next.stageWidth && old.stageHeight === next.stageHeight && old.flat === next.flat ? old : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const place = useCallback((index: number, node: HTMLElement) => {
    if (!layout) return;
    const pose = flightPose(index - position.current, index % 2 === 0 ? 1 : -1, layout);
    node.style.transform = `translate3d(${pose.x.toFixed(2)}px, ${(pose.y - layout.height / 2).toFixed(2)}px, 0) rotate(${pose.rotate.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`;
    node.style.opacity = pose.opacity.toFixed(3);
    node.style.visibility = pose.opacity <= 0 ? 'hidden' : 'visible';
    node.style.setProperty('--mf-shade', pose.shade.toFixed(3));
  }, [layout]);

  // ── Прокрутка → кадри ────────────────────────────────────
  useLayoutEffect(() => {
    const scroller = scrollerOf(rootRef.current);
    if (!scroller || !layout) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      position.current = flightIndex(scroller.scrollTop, layout, count);
      for (const [index, node] of prints.current) place(index, node);
      setCurrent(Math.round(position.current));
    };
    const onScroll = () => { frame ||= requestAnimationFrame(read); };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    read();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [layout, count, place]);

  // Кадри, що з'явились після зміни вікна, стають на місце до малювання.
  useLayoutEffect(() => {
    for (const [index, node] of prints.current) place(index, node);
  });

  // Прилипання до спогаду живе лише поки цей екран відкритий.
  useEffect(() => {
    const scroller = scrollerOf(rootRef.current);
    scroller?.setAttribute('data-flight', 'true');
    return () => scroller?.removeAttribute('data-flight');
  }, []);

  const flyTo = useCallback((index: number) => {
    const scroller = scrollerOf(rootRef.current);
    if (!scroller || !layout) return;
    if (layout.flat) {
      scroller.scrollTo({ top: index * layout.step, behavior: 'instant' });
      return;
    }
    // Далекий рік: стаємо за два кадри до нього й долітаємо — летіти крізь
    // увесь архів довше, ніж хочеться чекати.
    const away = index - position.current;
    if (Math.abs(away) > 4) {
      const near = Math.min(count - 1, Math.max(0, index - Math.sign(away) * 2));
      scroller.scrollTo({ top: near * layout.step, behavior: 'instant' });
    }
    requestAnimationFrame(() => scroller.scrollTo({ top: index * layout.step, behavior: 'smooth' }));
  }, [layout, count]);

  // ── Повернення «назад» ───────────────────────────────────
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !layout) return;
    restored.current = true;
    const index = startId === null ? -1 : moments.findIndex((m) => m.id === startId);
    if (index <= 0) return;
    // Два кадри: `Layout` прокручує нагору у своєму ефекті після наших.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      scrollerOf(rootRef.current)?.scrollTo({ top: index * layout.step, behavior: 'instant' });
    }));
  }, [layout, moments, startId]);

  const shownId = moments[current]?.id;
  useEffect(() => {
    if (shownId !== undefined) onPlace(shownId);
  }, [shownId, onPlace]);

  // ── Новий спогад: летимо до нього ────────────────────────
  const known = useRef<ReadonlySet<number> | null>(null);
  useEffect(() => {
    const before = known.current;
    known.current = new Set(moments.map((m) => m.id));
    if (!before) return;
    const fresh = moments.findIndex((m) => !before.has(m.id));
    if (fresh >= 0) flyTo(fresh);
  }, [moments, flyTo]);

  const yearIndex = Math.max(0, years.findLastIndex((y) => y.firstIndex <= current));
  const [from, to] = flightWindow(current, count);

  return (
    <div ref={rootRef} className="mf" data-flat={layout?.flat || undefined} style={layout ? { height: trackHeight(count, layout) } : undefined}>
      {layout && moments.map((moment, index) => (
        <i key={moment.id} className="mf-stop" style={{ top: index * layout.step }} aria-hidden="true" />
      ))}
      <div ref={stageRef} className="mf-stage">
        {children}
        {layout && (
          <ol
            className="mf-prints"
            style={{ '--mf-w': `${layout.width}px`, '--mf-h': `${layout.height}px` } as CSSProperties}
          >
            {moments.slice(from, to).map((moment, offset) => {
              const index = from + offset;
              return (
                <Print
                  key={moment.id}
                  moment={moment}
                  index={index}
                  total={count}
                  width={layout.width}
                  front={index === current}
                  isUnseen={unseen.has(moment.id)}
                  register={(node) => {
                    if (node) { prints.current.set(index, node); place(index, node); }
                    else prints.current.delete(index);
                  }}
                  onApproach={() => flyTo(index)}
                />
              );
            })}
          </ol>
        )}
        <YearDial years={years} moments={moments} active={yearIndex} onPick={(year) => flyTo(years[year]!.firstIndex)} />
      </div>
    </div>
  );
}

function Print({ moment, index, total, width, front, isUnseen, register, onApproach }: {
  moment: Moment;
  index: number;
  total: number;
  width: number;
  front: boolean;
  isUnseen: boolean;
  register: (node: HTMLElement | null) => void;
  onApproach: () => void;
}) {
  const title = moment.title.trim();
  const date = formatMemoryDate(moment.memory_date, 'day');
  const place = moment.place ? placeLabel(moment.place) : '';
  // Решта фото дня вантажиться, лише коли спогад хоч раз став переднім.
  const [opened, setOpened] = useState(front);
  if (front && !opened) setOpened(true);
  const [shot, setShot] = useState(0);
  const photos = opened ? moment.photos : moment.photos.slice(0, 1);
  const many = moment.photos.length > 1;

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!front) {
      event.preventDefault();
      onApproach();
      return;
    }
    markCoverMorphSource(event.currentTarget.querySelector('.mf-shots'));
  };

  return (
    <li
      ref={register}
      className="mf-print"
      data-front={front || undefined}
      style={{ zIndex: total - index }}
      aria-setsize={total}
      aria-posinset={index + 1}
    >
      <Link
        to={`/memories/${moment.id}`}
        viewTransition
        className="mf-link"
        draggable={false}
        onClick={onClick}
        onFocus={(event) => { if (!front && event.currentTarget.matches(':focus-visible')) onApproach(); }}
        aria-label={[title || date, title ? date : '', isUnseen ? 'нове від партнера' : ''].filter(Boolean).join(', ')}
      >
        <span
          className="mf-shots"
          onScroll={(event) => setShot(Math.round(event.currentTarget.scrollLeft / Math.max(1, event.currentTarget.clientWidth)))}
        >
          {photos.map((photo) => (
            <Photo key={photo.id} src={photo.photo_url} cssWidth={width} alt="" decoding="async" draggable={false} />
          ))}
        </span>
        {many && <span className="mf-count" aria-hidden="true">{front ? `${shot + 1} з ${moment.photos.length}` : moment.photos.length}</span>}
        <span className="mf-caption" aria-hidden="true">
          <b>{title || date}</b>
          <span>{[title ? date : '', place].filter(Boolean).join(' · ')}{isUnseen && <em> нове</em>}</span>
        </span>
      </Link>
    </li>
  );
}
