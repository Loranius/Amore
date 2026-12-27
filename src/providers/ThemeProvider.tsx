// ============================================================
// THEME PROVIDER — ніч у горах і ранок у горах (ADR-0279, ADR-0302).
// ------------------------------------------------------------
// Тему вибирає годинник пристрою, а не людина. Розділи темні з 18 до 6;
// Головна — лише з півночі до 6, бо її чорнило стоїть на небі сцени, а
// вечірнє небо світле. Той самий вибір робить скрипт в `index.html`, тож
// перший кадр не блимає чужою темою. На межі портал перемикається сам.
// ============================================================
import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

import { pageThemeOfPart, themeOfPart } from '@/lib/dayPart';
import { useDayTime } from '@/lib/useDayTime';

export type Theme = 'light' | 'dark';

/** Колір смуги статусу на Android — продовження екрана, а не рамка над ним. */
const STATUS_BAR: Record<Theme, string> = {
  dark: '#101417',
  light: '#f5f8f9',
};

/** Що видно на цій сторінці від озера. */
interface Here {
  /** Чорнило сторінки стоїть просто на небі сцени: це Головна. */
  onSky: boolean;
  /** Колір неба над сторінкою; `null` — над нею її власний ґрунт. */
  sky: string | null;
}

const PAGE: Here = { onSky: false, sky: null };

/** Портал відкривають на Головній: її світло потрібне ще до першої сторінки. */
const startsAtHome = () => typeof window !== 'undefined' && /^#?\/?$/.test(window.location.hash);

interface ThemeContextValue {
  theme: Theme;
  setHere: (here: Here) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { part } = useDayTime();
  const [{ onSky, sky }, setHere] = useState<Here>(() => ({ onSky: startsAtHome(), sky: null }));
  const theme = onSky ? themeOfPart(part) : pageThemeOfPart(part);
  const statusBar = sky ?? STATUS_BAR[theme];

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', statusBar);
  }, [theme, statusBar]);

  const value = useMemo(() => ({ theme, setHere }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme має викликатись усередині <ThemeProvider>');
  return ctx;
}

/** Де стоїть сторінка: на небі сцени, під смугою неба чи на власному ґрунті (ADR-0297). */
export function usePageLight(onSky: boolean, sky: string | null): void {
  const { setHere } = useTheme();
  useLayoutEffect(() => {
    setHere({ onSky, sky });
    return () => setHere(PAGE);
  }, [onSky, sky, setHere]);
}
