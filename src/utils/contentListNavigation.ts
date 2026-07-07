export interface ContentListScrollSnapshot {
  path: string;
  scrollY: number;
  highlightId?: string;
}

const storageKey = 'media-ops-content-list-scroll';

export function saveContentListScroll(snapshot: ContentListScrollSnapshot) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(snapshot));
  } catch (error) {
    console.error('Failed to save content list scroll position', error);
  }
}

export function loadContentListScroll() {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isContentListScrollSnapshot(parsed)) return null;
    return parsed;
  } catch (error) {
    console.error('Failed to load content list scroll position', error);
    return null;
  }
}

export function clearContentListScroll() {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch (error) {
    console.error('Failed to clear content list scroll position', error);
  }
}

export function restoreContentListNavigation(currentPath: string, fallbackHighlightId = '') {
  const snapshot = loadContentListScroll();
  const highlightId = fallbackHighlightId || snapshot?.highlightId || '';
  const frame = window.requestAnimationFrame(() => {
    const target = highlightId ? document.querySelector<HTMLElement>(`[data-navigation-id="${highlightId}"]`) : null;
    if (target) {
      target.scrollIntoView({ block: 'center', behavior: 'auto' });
      target.classList.add('navigation-highlight');
      window.setTimeout(() => target.classList.remove('navigation-highlight'), 2200);
    } else if (snapshot?.path === currentPath) {
      window.scrollTo({ top: snapshot.scrollY, behavior: 'auto' });
    }
    clearContentListScroll();
  });

  return () => window.cancelAnimationFrame(frame);
}

function isContentListScrollSnapshot(value: unknown): value is ContentListScrollSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  const validHighlightId = typeof candidate.highlightId === 'undefined' || typeof candidate.highlightId === 'string';
  return typeof candidate.path === 'string' && typeof candidate.scrollY === 'number' && Number.isFinite(candidate.scrollY) && validHighlightId;
}
