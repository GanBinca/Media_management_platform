import type { AccountStatus } from '../types';

export interface AccountListFilters {
  query: string;
  platformId: string;
  groupId: string;
  status: '全部' | AccountStatus;
  sortBy: string;
  page: number;
}

export interface AccountListSnapshot {
  path: string;
  scrollY: number;
  highlightId: string;
  filters: AccountListFilters;
  createdAt: number;
}

const storageKey = 'media-ops-account-list-navigation';

export function saveAccountListSnapshot(snapshot: Omit<AccountListSnapshot, 'createdAt'>) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify({ ...snapshot, createdAt: Date.now() }));
  } catch (error) {
    console.error('Failed to save account list navigation state', error);
  }
}

export function loadAccountListSnapshot() {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isAccountListSnapshot(parsed) ? parsed : null;
  } catch (error) {
    console.error('Failed to load account list navigation state', error);
    return null;
  }
}

export function clearAccountListSnapshot() {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch (error) {
    console.error('Failed to clear account list navigation state', error);
  }
}

export function restoreAccountListPosition(currentPath: string, fallbackHighlightId = '') {
  const snapshot = loadAccountListSnapshot();
  if (!snapshot || snapshot.path !== currentPath) return undefined;

  const highlightId = fallbackHighlightId || snapshot.highlightId;
  const frame = window.requestAnimationFrame(() => {
    const target = highlightId ? document.querySelector<HTMLElement>(`[data-account-id="${highlightId}"]`) : null;
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
      target.classList.add('navigation-highlight');
      window.setTimeout(() => target.classList.remove('navigation-highlight'), 2200);
    } else {
      window.scrollTo({ top: snapshot.scrollY, behavior: 'auto' });
    }
    clearAccountListSnapshot();
  });

  return () => window.cancelAnimationFrame(frame);
}

function isAccountListSnapshot(value: unknown): value is AccountListSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.path === 'string' &&
    typeof candidate.scrollY === 'number' &&
    Number.isFinite(candidate.scrollY) &&
    typeof candidate.highlightId === 'string' &&
    typeof candidate.createdAt === 'number' &&
    isAccountListFilters(candidate.filters)
  );
}

function isAccountListFilters(value: unknown): value is AccountListFilters {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.query === 'string' &&
    typeof candidate.platformId === 'string' &&
    typeof candidate.groupId === 'string' &&
    typeof candidate.status === 'string' &&
    typeof candidate.sortBy === 'string' &&
    typeof candidate.page === 'number'
  );
}
