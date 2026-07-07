export const THEME_MODES = ['light', 'dark'] as const;
export const THEME_ACCENTS = ['gray', 'blue', 'green', 'pink', 'orange'] as const;

export type ThemeMode = (typeof THEME_MODES)[number];
export type ThemeAccent = (typeof THEME_ACCENTS)[number];

export interface ThemePreference {
  mode: ThemeMode;
  accent: ThemeAccent;
}

const THEME_STORAGE_KEY = 'media-ops-theme-preference-v1';

const defaultTheme: ThemePreference = {
  mode: 'light',
  accent: 'gray'
};

export function loadThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return defaultTheme;

  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return defaultTheme;
    const parsed: unknown = JSON.parse(raw);
    return isThemePreference(parsed) ? parsed : defaultTheme;
  } catch (error) {
    console.error('Failed to load theme preference.', error);
    return defaultTheme;
  }
}

export function saveThemePreference(preference: ThemePreference) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(preference));
  } catch (error) {
    console.error('Failed to save theme preference.', error);
  }
}

export function applyThemePreference(preference: ThemePreference) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = preference.mode;
  document.documentElement.dataset.accent = preference.mode === 'dark' ? 'gray' : preference.accent;
}

function isThemePreference(value: unknown): value is ThemePreference {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return isThemeMode(candidate.mode) && isThemeAccent(candidate.accent);
}

function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && THEME_MODES.includes(value as ThemeMode);
}

function isThemeAccent(value: unknown): value is ThemeAccent {
  return typeof value === 'string' && THEME_ACCENTS.includes(value as ThemeAccent);
}
