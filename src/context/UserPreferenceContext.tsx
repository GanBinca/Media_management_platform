import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  defaultUserPreference,
  FILTER_NAVIGATION_PAGE_IDS,
  loadUserPreference,
  saveUserPreference,
  type ContentDisplayMode,
  type ContentDisplayPageId,
  type FilterNavigationMode,
  type FilterNavigationPageId,
  type GlobalContentDisplayMode,
  type InformationDensity,
  type UserPreference
} from '../preferences/userPreferenceStorage';

interface UserPreferenceContextValue {
  preference: UserPreference;
  setFilterNavigationMode: (pageId: FilterNavigationPageId, mode: FilterNavigationMode) => void;
  setAllFilterNavigationModes: (mode: FilterNavigationMode) => void;
  setDefaultContentDisplayMode: (mode: GlobalContentDisplayMode) => void;
  setContentDisplayMode: (pageId: ContentDisplayPageId, mode: ContentDisplayMode) => void;
  setInformationDensity: (density: InformationDensity) => void;
  resetUserPreference: () => void;
}

const UserPreferenceContext = createContext<UserPreferenceContextValue | null>(null);

export function UserPreferenceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<UserPreference>(() => loadUserPreference());

  useEffect(() => {
    saveUserPreference(preference);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.density = preference.informationDensity;
    }
  }, [preference]);

  const value = useMemo<UserPreferenceContextValue>(
    () => ({
      preference,
      setFilterNavigationMode(pageId, mode) {
        setPreference((current) => ({
          ...current,
          filterNavigationModes: {
            ...current.filterNavigationModes,
            [pageId]: mode
          }
        }));
      },
      setAllFilterNavigationModes(mode) {
        setPreference((current) => ({
          ...current,
          filterNavigationModes: FILTER_NAVIGATION_PAGE_IDS.reduce<UserPreference['filterNavigationModes']>(
            (result, pageId) => ({
              ...result,
              [pageId]: mode
            }),
            { ...current.filterNavigationModes }
          )
        }));
      },
      setDefaultContentDisplayMode(mode) {
        setPreference((current) => ({
          ...current,
          defaultContentDisplayMode: mode
        }));
      },
      setContentDisplayMode(pageId, mode) {
        setPreference((current) => ({
          ...current,
          contentDisplayModes: {
            ...current.contentDisplayModes,
            [pageId]: mode
          }
        }));
      },
      setInformationDensity(density) {
        setPreference((current) => ({
          ...current,
          informationDensity: density
        }));
      },
      resetUserPreference() {
        setPreference(defaultUserPreference);
      }
    }),
    [preference]
  );

  return <UserPreferenceContext.Provider value={value}>{children}</UserPreferenceContext.Provider>;
}

export function useUserPreference() {
  const context = useContext(UserPreferenceContext);
  if (!context) {
    throw new Error('useUserPreference must be used within UserPreferenceProvider');
  }
  return context;
}
