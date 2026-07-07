import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  to?: string;
  state?: unknown;
  navigationId?: string;
  onClick?: () => void;
}

export function StatCard({ label, value, hint, icon: Icon, to, state, navigationId, onClick }: StatCardProps) {
  const content = (
    <article className={`stat-card ${to ? 'stat-card-clickable' : ''}`} data-navigation-id={navigationId}>
      <div className="stat-icon">
        <Icon size={18} />
      </div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        {hint ? <span>{hint}</span> : null}
      </div>
    </article>
  );

  if (to) {
    return (
      <Link className="stat-card-link" to={to} state={state} onClick={onClick}>
        {content}
      </Link>
    );
  }

  return content;
}
