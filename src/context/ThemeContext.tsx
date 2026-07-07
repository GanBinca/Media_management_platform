import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  applyThemePreference,
  loadThemePreference,
  saveThemePreference,
  type ThemeAccent,
  type ThemeMode,
  type ThemePreference
} from '../theme/themeStorage';

interface ThemeContextValue {
  preference: ThemePreference;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: ThemeAccent) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(() => loadThemePreference());

  useEffect(() => {
    applyThemePreference(preference);
    saveThemePreference(preference);
  }, [preference]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      setMode(mode) {
        setPreference((current) => ({ ...current, mode }));
      },
      setAccent(accent) {
        setPreference((current) => ({ ...current, accent }));
      }
    }),
    [preference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
