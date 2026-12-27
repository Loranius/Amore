// ============================================================
// PageStage — сторінка стоїть на березі озера (ADR-0297).
// ------------------------------------------------------------
// Розділ — аркуш, що піднімається знизу над тим самим озером, і тоне, коли
// повертаються до героя. Сторінка, з якої йдуть, доживає рух на своєму
// місці: інакше вона зникала б за кадр, а рухався порожній ґрунт.
//
// Доживають лише Головна й розділи. «Спогади» тримають прокрутку на
// `.content`, тож замість них тоне порожній аркуш.
// ============================================================
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, useOutlet } from 'react-router-dom';
import { CROSSING_MS, crossing, type Crossing, type WorldStage } from '@/features/world/worldStage';
import type { Theme } from '@/providers/ThemeProvider';
import './pageStage.css';

interface Page {
  path: string;
  stage: WorldStage;
  theme: Theme;
  node: ReactNode;
}

interface Crossed {
  path: string;
  how: Crossing;
  leaving: (Page & { scrolled: number }) | null;
}

const calm = () => typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function PageStage({ path, stage, theme, scroller }: {
  path: string;
  stage: WorldStage;
  theme: Theme;
  scroller: RefObject<HTMLElement | null>;
}) {
  const node = useOutlet();
  const last = useRef<Page>({ path, stage, theme, node });
  const [crossed, setCrossed] = useState<Crossed>({ path, how: null, leaving: null });

  // Під час рендера, а не в ефекті: в ефекті стара сторінка вже знята, а
  // прокрутка скинута, і піднімати було б нічого.
  if (crossed.path !== path) {
    const from = last.current;
    const how = calm() ? null : crossing(from.stage, stage);
    setCrossed({
      path,
      how,
      leaving: how !== 'rise' && how !== 'sink' ? null : {
        ...from,
        node: from.stage === 'ground' ? null : from.node,
        scrolled: scroller.current?.scrollTop ?? 0,
      },
    });
  }

  useLayoutEffect(() => {
    last.current = { path, stage, theme, node };
  });
  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [path, scroller]);
  useEffect(() => {
    if (crossed.how !== 'rise' && crossed.how !== 'sink') return undefined;
    const timer = setTimeout(
      // `how` лишається: без нього сторінка, що вже стоїть, проявилась би вдруге.
      () => setCrossed((now) => (now === crossed ? { ...now, leaving: null } : now)),
      CROSSING_MS[crossed.how],
    );
    return () => clearTimeout(timer);
  }, [crossed]);

  const { leaving, how } = crossed;
  return (
    <>
      {leaving && leaving.path !== path && (
        <div
          key={leaving.path}
          className="page"
          data-stage={leaving.stage}
          data-leaving={how ?? undefined}
          data-theme={leaving.theme}
          style={{ '--scrolled': `${-leaving.scrolled}px` } as React.CSSProperties}
          inert
        >
          <div className="page-fade">{leaving.node}</div>
        </div>
      )}
      <div key={path} className="page" data-stage={stage} data-enter={how ?? undefined}>
        <div className="page-fade">{node}</div>
      </div>
      {/* Герой над розділом — теж дорога до нього. Для читача екрана й
          клавіатури вона вже є в навігації, тож тут її не повторено. */}
      {stage === 'shore' && <Link to="/" className="shore-home" aria-hidden="true" tabIndex={-1} />}
    </>
  );
}
