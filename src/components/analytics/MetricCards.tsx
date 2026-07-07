import { BarChart3, Heart, MessageCircle, Percent, Repeat2, Star, UserPlus, Zap } from 'lucide-react';
import { StatCard } from '../StatCard';
import { formatNumber } from '../../utils/format';

interface MetricCardsProps {
  totals: {
    views: number;
    likes: number;
    comments: number;
    favorites: number;
    shares: number;
    followersGained: number;
    conversion: number;
  };
  averageEngagementRate: number;
}

export function MetricCards({ totals, averageEngagementRate }: MetricCardsProps) {
  return (
    <section className="stats-grid analytics-stats-grid">
      <StatCard label="总播放/阅读" value={formatNumber(totals.views)} hint="筛选范围内合计" icon={BarChart3} />
      <StatCard label="总点赞" value={formatNumber(totals.likes)} hint="内容互动基础指标" icon={Heart} />
      <StatCard label="总评论" value={formatNumber(totals.comments)} hint="用户反馈强度" icon={MessageCircle} />
      <StatCard label="总收藏" value={formatNumber(totals.favorites)} hint="长期参考价值" icon={Star} />
      <StatCard label="总转发" value={formatNumber(totals.shares)} hint="传播扩散能力" icon={Repeat2} />
      <StatCard label="总涨粉" value={formatNumber(totals.followersGained)} hint="账号增长结果" icon={UserPlus} />
      <StatCard label="总转化" value={formatNumber(totals.conversion)} hint="目标动作记录" icon={Zap} />
      <StatCard label="平均互动率" value={formatPercent(averageEngagementRate)} hint="互动量 / 播放阅读" icon={Percent} />
    </section>
  );
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}
