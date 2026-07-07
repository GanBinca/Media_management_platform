import { Eye, TrendingUp, Users } from 'lucide-react';
import { StatCard } from '../StatCard';
import type { Account, Metric } from '../../types';
import { formatNumber } from '../../utils/format';

interface AccountStatsPanelProps {
  accounts: Account[];
  metrics: Metric[];
}

export function AccountStatsPanel({ accounts, metrics }: AccountStatsPanelProps) {
  const totalFollowers = accounts.reduce((sum, account) => sum + account.followers, 0);
  const weekGrowth = metrics.filter((metric) => isThisWeek(metric.recordedAt)).reduce((sum, metric) => sum + metric.followersGained, 0);
  const totalViews = metrics.reduce((sum, metric) => sum + metric.views, 0);

  return (
    <section className="stats-grid">
      <StatCard label="账号数量" value={accounts.length} hint="当前筛选下的账号" icon={Users} />
      <StatCard label="粉丝合计" value={formatNumber(totalFollowers)} hint="按当前填写数据统计" icon={Users} />
      <StatCard label="本周涨粉" value={formatNumber(weekGrowth)} hint="来自已录入数据" icon={TrendingUp} />
      <StatCard label="总播放/阅读" value={formatNumber(totalViews)} hint="账号数据合计" icon={Eye} />
    </section>
  );
}

function isThisWeek(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  const start = new Date(now);
  const day = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - day);
  start.setHours(0, 0, 0, 0);
  return date.getTime() >= start.getTime();
}
