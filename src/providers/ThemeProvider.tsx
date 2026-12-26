// ============================================================
// THEME PROVIDER — ніч у горах і ранок у горах (ADR-0279).
// ------------------------------------------------------------
// Одне місце в дві пори доби. Ніч типова: `:root` у `index.css` малює
// перший кадр до того, як провайдер поставить атрибут; ранок вмикає
// скрипт в `index.html`, тож холодний старт не блимає чужою темою.
//
// Системну тему не питаємо: вибір робиться в порталі й запам'ятовується.
// ============================================================
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { dayTimeOf, themeOfPart } from '@/lib/dayPart';

export type Theme = 'light' | 'dark';

/** Ключ памʼяті. Той самий, що вже читає живий харнес (`--theme=light`). */
const STORAGE_KEY = 'amore:theme';

/** Колір смуги статусу на Android — продовження екрана, а не рамка над ним. */
const STATUS_BAR: Record<Theme, string> = {
  dark: '#101417',
  light: '#f5f8f9',
};

function readStored(): Theme {
  if (typeof window === 'undefined') return 'dark';
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    // Приватний режим Safari кидає на доступі до сховища. Тема — не та річ,
    // заради якої портал має падати.
    return 'dark';
  }
}

/**
 * Портал відкривають на Головній, а її світло — від годинника (ADR-0295). Без
 * цього вдень темна тема блимала б чорним до першого кадру. Той самий вибір
 * робить скрипт в `index.html`.
 */
export function homeThemeAtStart(): Theme | null {
  return /^#?\/?$/.test(window.location.hash) ? themeOfPart(dayTimeOf(new Date()).part) : null;
}

/** Світло сторінки й колір неба над нею; `null` — як в обраній темі. */
interface Here {
  theme: Theme | null;
  sky: string | null;
}

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
  setTheme: (t: Theme) => void;
  /** Тема поверх обраної, поки відкрита сторінка зі своїм світлом. */
  setHere: (here: Here) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children, startHere = null }: { children: ReactNode; startHere?: Theme | null }) {
  const [theme, setThemeState] = useState<Theme>(readStored);

  const [here, setHere] = useState<Here>({ theme: startHere, sky: null });
  const shown = here.theme ?? theme;
  const statusBar = here.sky ?? STATUS_BAR[shown];

  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-theme', shown);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', statusBar);
  }, [shown, statusBar]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* Приватний режим — вибір діє до кінця сеансу. */
    }
  }, [theme]);

  const setTheme = useCallback((next: Theme) => setThemeState(next), []);
  const toggle = useCallback(
    () => setThemeState((current) => (current === 'dark' ? 'light' : 'dark')),
    [],
  );

  const value = useMemo(() => ({ theme, toggle, setTheme, setHere }), [theme, toggle, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme має викликатись усередині <ThemeProvider>');
  return ctx;
}

/**
 * Світло цієї сторінки замість обраної теми; `null` — обрана тема. Головна
 * живе за годинником (ADR-0295): її чорнило мусить читатись на небі, яке
 * зараз у сцені. Вибір людини не змінюється, і решта сторінок стоять на ньому.
 * `sky` — колір самого верху екрана, коли там озеро, а не сторінка (ADR-0297).
 */
export function useThemeHere(here: Theme | null, sky: string | null = null): void {
  const { setHere } = useTheme();
  useLayoutEffect(() => {
    setHere({ theme: here, sky });
    return () => setHere({ theme: null, sky: null });
  }, [here, sky, setHere]);
}
