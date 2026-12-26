// ============================================================
// Layout — єдина обгортка застосунку
// ------------------------------------------------------------
// Замінює перемикання секцій через display:none (старий router.js):
// активну сторінку рендерить <Outlet/>, навігація — з URL.
//   • Sidebar   — десктоп (CSS ховає на мобільному);
//   • BottomNav — мобільна нижня навігація;
//   • MoreMenu  — шторка «Ще» (локальний стан);
//   • Settings  — модалка (локальний стан; не роут, як і в старому коді).
// sessionStorage 'portal:lastView' більше не потрібен — стан вкладки
// тримає сам URL (F5 відкриє ту саму сторінку).
//
// .content — єдиний скрол-контейнер застосунку (.app-shell фіксований,
// сам ніколи не скролиться, див. index.css). Тому тут же:
//   • скидаємо scrollTop .content при зміні сторінки (`PageStage`, інакше
//     нова сторінка могла відкритись "серед скролу" попередньої);
//   • блокуємо скрол .content, поки відкрита шторка «Ще» чи Налаштування
//     (звичайний div коректно реагує на overflow:hidden навіть на iOS,
//     на відміну від document.body під час активного тача).
// ============================================================
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { MoreMenu } from './MoreMenu';
import { PageStage } from './PageStage';
import { SettingsModal } from '@/features/settings/SettingsModal';
import { useWishlistStorageCleanup } from '@/features/wishlist/useWishlistStorageCleanup';
import { PREFETCHED_ROUTE_CHUNKS } from '@/app/routes';
import { prefetchRouteChunks } from '@/app/routePrefetch';
import { ArtifactWorld, ArtifactWorldProvider } from '@/features/world/ArtifactWorld';
import { EvolutionConstructor } from '@/features/home/EvolutionConstructor';
import { EvolutionSandboxProvider } from '@/features/home/evolutionSandbox';
import { lakeBackdrop } from '@/features/home/diorama/lake/lakePalette';
import { worldStageForRoute } from '@/features/world/worldStage';
import { useWorldStage } from '@/features/world/useWorldStage';
import { useTheme, useThemeHere } from '@/providers/ThemeProvider';
import { themeOfPart } from '@/lib/dayPart';
import { useDayTime } from '@/lib/useDayTime';
import { useRealtime } from '@/lib/realtime';

export function Layout() {
  // Realtime живе весь час автентифікованої сесії: Layout — батьківський
  // роут під RequireAuth, монтується один раз і від'єднується на logout.
  useRealtime();
  useWishlistStorageCleanup();

  const [moreOpen, setMoreOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { pathname } = useLocation();

  // Адреса вирішує, де стоїть світ і чиє на сторінці світло: Головна живе за
  // годинником, решта — за обраною темою (ADR-0295, ADR-0297).
  const stage = worldStageForRoute(pathname);
  const { part } = useDayTime();
  const { theme } = useTheme();
  const clockTheme = stage === 'hero' ? themeOfPart(part) : null;
  useWorldStage(stage, pathname);
  useThemeHere(clockTheme, stage === 'hero' || stage === 'shore' ? lakeBackdrop(part).sky : null);

  const contentRef = useRef<HTMLElement>(null);

  // Сусіди по доку гріються на дозвіллі — див. `routePrefetch.ts`. Місце
  // тут, а не в кожній сторінці: Layout монтується один раз на сесію, і
  // прогрів мусить статись один раз, незалежно від того, з якого розділу
  // пара почала.
  useEffect(() => prefetchRouteChunks(PREFETCHED_ROUTE_CHUNKS), []);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.style.overflowY = moreOpen || settingsOpen ? 'hidden' : '';
    }
  }, [moreOpen, settingsOpen]);

  return (
    // The world wraps the whole shell rather than sitting beside the content,
    // because the bottom navigation and the "More" sheet belong to it too —
    // they are drawn over the world, not outside it (ADR-0020).
    <ArtifactWorldProvider>
      <EvolutionSandboxProvider>
        <div className="app-shell">
          {/* Mounted here, once per authenticated session. Every route change
              below leaves it alone: the WebGL context, its warmed shaders and the
              published artifact all survive, so Home → Shopping → Home is
              movement inside one place rather than two page loads. */}
          <ArtifactWorld />
          <Sidebar onOpenSettings={() => setSettingsOpen(true)} />

          <main className="content" ref={contentRef}>
            <PageStage path={pathname} stage={stage} theme={clockTheme ?? theme} scroller={contentRef} />
          </main>

          <EvolutionConstructor />
          <BottomNav onOpenMore={() => setMoreOpen(true)} />

          <MoreMenu
            open={moreOpen}
            onClose={() => setMoreOpen(false)}
            onOpenSettings={() => setSettingsOpen(true)}
          />

          <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        </div>
      </EvolutionSandboxProvider>
    </ArtifactWorldProvider>
  );
}
