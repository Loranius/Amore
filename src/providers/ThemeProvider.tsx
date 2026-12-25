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
  useMemo,
  useState,
  type ReactNode,
} from 'react';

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

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
  setTheme: (t: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readStored);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', STATUS_BAR[theme]);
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

  const value = useMemo(() => ({ theme, toggle, setTheme }), [theme, toggle, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme має викликатись усередині <ThemeProvider>');
  return ctx;
}
