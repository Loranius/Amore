// ============================================================
// THEME PROVIDER — ніч у горах і ранок у горах (ADR-0279, ADR-0302).
// ------------------------------------------------------------
// Одне місце в дві пори доби, і пору вибирає годинник пристрою, а не людина:
// з півночі до шостої — ніч, решта — світло. Той самий вибір робить скрипт в
// `index.html`, тож перший кадр не блимає чужою темою. На межі портал
// перемикається сам (`useDayTime`).
// ============================================================
import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';

import { themeOfPart } from '@/lib/dayPart';
import { useDayTime } from '@/lib/useDayTime';

export type Theme = 'light' | 'dark';

/** Колір смуги статусу на Android — продовження екрана, а не рамка над ним. */
const STATUS_BAR: Record<Theme, string> = {
  dark: '#101417',
  light: '#f5f8f9',
};

interface ThemeContextValue {
  theme: Theme;
  /** Колір неба над сторінкою; `null` — над нею її власний ґрунт. */
  setSky: (sky: string | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme = themeOfPart(useDayTime().part);
  const [sky, setSky] = useState<string | null>(null);
  const statusBar = sky ?? STATUS_BAR[theme];

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', statusBar);
  }, [theme, statusBar]);

  const value = useMemo(() => ({ theme, setSky }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme має викликатись усередині <ThemeProvider>');
  return ctx;
}

/** Колір самого верху екрана, коли там озеро, а не сторінка (ADR-0297). */
export function useSkyAbove(sky: string | null): void {
  const { setSky } = useTheme();
  useLayoutEffect(() => {
    setSky(sky);
    return () => setSky(null);
  }, [sky, setSky]);
}
