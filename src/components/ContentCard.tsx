import { ArrowRight, CalendarClock, CheckCircle2, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Content, Task } from '../types';
import { formatDateTime } from '../utils/date';
import { PriorityBadge, StatusBadge } from './StatusBadge';

interface ContentCardProps {
  content: Content;
  accountNames: string;
  tasks?: Task[];
  compact?: boolean;
  detailState?: Record<string, unknown>;
  onOpenDetail?: (content: Content) => void;
}

export function ContentCard({ content, accountNames, tasks = [], compact = false, detailState, onOpenDetail }: ContentCardProps) {
  const doneTasks = tasks.filter((task) => task.isDone).length;
  return (
    <article className={`content-card ${compact ? 'content-card-compact' : ''}`} data-navigation-id={content.id}>
      <div className="content-card-top">
        <StatusBadge status={content.status} />
        <PriorityBadge priority={content.priority} />
      </div>
      <h3>{content.title}</h3>
      <p className="muted">{accountNames}</p>
      <div className="mini-meta">
        <span>
          <CalendarClock size={14} />
          {formatDateTime(content.plannedPublishAt)}
        </span>
        <span>
          <ListChecks size={14} />
          {doneTasks}/{tasks.length || 0}
        </span>
        {content.status === 'archived' ? (
          <span>
            <CheckCircle2 size={14} />
            已完成复盘
          </span>
        ) : null}
      </div>
      <Link className="text-link" to={`/contents/${content.id}`} state={detailState} onClick={() => onOpenDetail?.(content)}>
        查看详情 <ArrowRight size={14} />
      </Link>
    </article>
  );
}
