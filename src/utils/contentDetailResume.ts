export interface ContentDetailResumeSnapshot {
  contentId: string;
  from: string;
  highlightId: string;
  createdAt: number;
}

const storageKey = 'media-ops-content-detail-resume';
const maxAgeMs = 1000 * 60 * 60 * 6;

export function saveContentDetailResume(snapshot: Omit<ContentDetailResumeSnapshot, 'createdAt'>) {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify({ ...snapshot, createdAt: Date.now() }));
  } catch (error) {
    console.error('Failed to save content detail resume state', error);
  }
}

export function loadContentDetailResume() {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isContentDetailResumeSnapshot(parsed)) return null;
    if (Date.now() - parsed.createdAt > maxAgeMs) {
      clearContentDetailResume();
      return null;
    }
    return parsed;
  } catch (error) {
    console.error('Failed to load content detail resume state', error);
    return null;
  }
}

export function clearContentDetailResume() {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch (error) {
    console.error('Failed to clear content detail resume state', error);
  }
}

function isContentDetailResumeSnapshot(value: unknown): value is ContentDetailResumeSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.contentId === 'string' &&
    typeof candidate.from === 'string' &&
    typeof candidate.highlightId === 'string' &&
    typeof candidate.createdAt === 'number' &&
    Number.isFinite(candidate.createdAt)
  );
}
