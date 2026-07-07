import type { ContentStatus, Priority } from '../types';
import { ContentStatusBadge } from './contents/ContentStatusBadge';

const priorityClass: Record<Priority, string> = {
  高: 'priority-high',
  中: 'priority-medium',
  低: 'priority-low'
};

export function StatusBadge({ status }: { status: ContentStatus }) {
  return <ContentStatusBadge status={status} />;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`priority ${priorityClass[priority]}`}>{priority}</span>;
}
