import { CONTENT_STATUS_LABELS, type ContentStatus } from '../../types';

const statusClass: Record<ContentStatus, string> = {
  todo: 'badge-yellow',
  scripting: 'badge-blue',
  producing: 'badge-purple',
  reviewing: 'badge-indigo',
  scheduled: 'badge-blue',
  published: 'badge-gray',
  tracking: 'badge-orange',
  to_review: 'badge-orange',
  archived: 'badge-green'
};

export function ContentStatusBadge({ status }: { status: ContentStatus }) {
  return <span className={`badge ${statusClass[status]}`}>{CONTENT_STATUS_LABELS[status]}</span>;
}
