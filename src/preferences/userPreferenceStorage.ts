export const FILTER_NAVIGATION_MODES = ['select', 'chips'] as const;
export const FILTER_NAVIGATION_PAGE_IDS = ['accounts', 'topics', 'contents', 'calendar', 'materials', 'analytics', 'reviews'] as const;
export const CONTENT_DISPLAY_PAGE_IDS = ['accounts', 'topics', 'contents', 'materials', 'reviews'] as const;
export const GLOBAL_CONTENT_DISPLAY_MODES = ['card', 'list', 'compact'] as const;
export const INFORMATION_DENSITIES = ['comfortable', 'standard', 'compact'] as const;
export const CONTENT_DISPLAY_MODE_OPTIONS = {
  accounts: ['card', 'list'],
  topics: ['cards', 'board'],
  contents: ['cards', 'table'],
  materials: ['card', 'list'],
  reviews: ['card', 'list']
} as const;

export type FilterNavigationMode = (typeof FILTER_NAVIGATION_MODES)[number];
export type FilterNavigationPageId = (typeof FILTER_NAVIGATION_PAGE_IDS)[number];
export type ContentDisplayPageId = (typeof CONTENT_DISPLAY_PAGE_IDS)[number];
export type ContentDisplayMode = (typeof CONTENT_DISPLAY_MODE_OPTIONS)[ContentDisplayPageId][number];
export type GlobalContentDisplayMode = (typeof GLOBAL_CONTENT_DISPLAY_MODES)[number];
export type InformationDensity = (typeof INFORMATION_DENSITIES)[number];

export interface UserPreference {
  filterNavigationModes: Record<FilterNavigationPageId, FilterNavigationMode>;
  defaultContentDisplayMode: GlobalContentDisplayMode;
  contentDisplayModes: Record<ContentDisplayPageId, ContentDisplayMode>;
  informationDensity: InformationDensity;
}

const USER_PREFERENCE_STORAGE_KEY = 'media-ops-user-preference-v1';

const defaultFilterNavigationModes: Record<FilterNavigationPageId, FilterNavigationMode> = {
  accounts: 'select',
  topics: 'select',
  contents: 'select',
  calendar: 'select',
  materials: 'select',
  analytics: 'select',
  reviews: 'select'
};

const defaultContentDisplayModes: Record<ContentDisplayPageId, ContentDisplayMode> = {
  accounts: 'card',
  topics: 'cards',
  contents: 'cards',
  materials: 'card',
  reviews: 'card'
};

export const defaultUserPreference: UserPreference = {
  filterNavigationModes: defaultFilterNavigationModes,
  defaultContentDisplayMode: 'card',
  contentDisplayModes: defaultContentDisplayModes,
  informationDensity: 'standard'
};

export function loadUserPreference(): UserPreference {
  if (typeof window === 'undefined') return defaultUserPreference;

  try {
    const raw = window.localStorage.getItem(USER_PREFERENCE_STORAGE_KEY);
    if (!raw) return defaultUserPreference;
    const parsed: unknown = JSON.parse(raw);
    return normalizeUserPreference(parsed);
  } catch (error) {
    console.error('Failed to load user preference.', error);
    return defaultUserPreference;
  }
}

export function saveUserPreference(preference: UserPreference) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(USER_PREFERENCE_STORAGE_KEY, JSON.stringify(preference));
  } catch (error) {
    console.error('Failed to save user preference.', error);
  }
}

function normalizeUserPreference(value: unknown): UserPreference {
  if (!value || typeof value !== 'object') return defaultUserPreference;
  const candidate = value as Record<string, unknown>;
  const rawModes = candidate.filterNavigationModes;
  const modeMap = rawModes && typeof rawModes === 'object' ? rawModes as Record<string, unknown> : {};
  const rawDisplayModes = candidate.contentDisplayModes;
  const displayModeMap = rawDisplayModes && typeof rawDisplayModes === 'object' ? rawDisplayModes as Record<string, unknown> : {};

  return {
    filterNavigationModes: FILTER_NAVIGATION_PAGE_IDS.reduce<Record<FilterNavigationPageId, FilterNavigationMode>>(
      (result, pageId) => ({
        ...result,
        [pageId]: isFilterNavigationMode(modeMap[pageId]) ? modeMap[pageId] : defaultFilterNavigationModes[pageId]
      }),
      { ...defaultFilterNavigationModes }
    ),
    defaultContentDisplayMode: isGlobalContentDisplayMode(candidate.defaultContentDisplayMode)
      ? candidate.defaultContentDisplayMode
      : defaultUserPreference.defaultContentDisplayMode,
    contentDisplayModes: CONTENT_DISPLAY_PAGE_IDS.reduce<Record<ContentDisplayPageId, ContentDisplayMode>>(
      (result, pageId) => ({
        ...result,
        [pageId]: isContentDisplayMode(pageId, displayModeMap[pageId]) ? displayModeMap[pageId] : defaultContentDisplayModes[pageId]
      }),
      { ...defaultContentDisplayModes }
    ),
    informationDensity: isInformationDensity(candidate.informationDensity)
      ? candidate.informationDensity
      : defaultUserPreference.informationDensity
  };
}

export function isFilterNavigationMode(value: unknown): value is FilterNavigationMode {
  return typeof value === 'string' && FILTER_NAVIGATION_MODES.includes(value as FilterNavigationMode);
}

export function isContentDisplayMode<TPageId extends ContentDisplayPageId>(
  pageId: TPageId,
  value: unknown
): value is (typeof CONTENT_DISPLAY_MODE_OPTIONS)[TPageId][number] {
  return typeof value === 'string' && (CONTENT_DISPLAY_MODE_OPTIONS[pageId] as readonly string[]).includes(value);
}

export function isGlobalContentDisplayMode(value: unknown): value is GlobalContentDisplayMode {
  return typeof value === 'string' && GLOBAL_CONTENT_DISPLAY_MODES.includes(value as GlobalContentDisplayMode);
}

export function isInformationDensity(value: unknown): value is InformationDensity {
  return typeof value === 'string' && INFORMATION_DENSITIES.includes(value as InformationDensity);
}
