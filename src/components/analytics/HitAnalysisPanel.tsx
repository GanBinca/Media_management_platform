import { Link } from 'react-router-dom';
import { CheckCircle2, Flame, Repeat2, Sparkles, Star, TrendingUp } from 'lucide-react';
import type { ContentRankingRow } from './ContentRankingTable';
import { formatNumber } from '../../utils/format';

export interface HitReasonFactor {
  label: string;
  active: boolean;
  detail: string;
}

export interface HitAnalysisItem {
  row: ContentRankingRow;
  score: number;
  ruleReasons: string[];
  factors: HitReasonFactor[];
}

interface HitAnalysisPanelProps {
  items: HitAnalysisItem[];
  reviewedContentIds: Set<string>;
  onGenerateReview: (item: HitAnalysisItem) => void;
  getContentLinkState?: (contentId: string) => Record<string, unknown>;
}

export function HitAnalysisPanel({ items, reviewedContentIds, onGenerateReview, getContentLinkState }: HitAnalysisPanelProps) {
  return (
    <div className="panel analytics-hit-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">爆款分析</p>
          <h2>自动识别值得复盘的爆款内容</h2>
          <p className="muted">按播放/阅读、互动率和收藏率相对均值识别，当前为本地数据规则判断。</p>
        </div>
      </div>
      <div className="analytics-hit-list">
        {items.map((item, index) => {
          const generated = reviewedContentIds.has(item.row.content.id);
          return (
            <article key={item.row.content.id} className="analytics-hit-card">
              <div className="analytics-hit-card-head">
                <span className="analytics-hit-rank">
                  <Flame size={16} />
                  爆款 {index + 1}
                </span>
                <span className="badge badge-orange">评分 {item.score.toFixed(1)}</span>
              </div>
              <Link className="analytics-hit-title" to={`/contents/${item.row.content.id}`} state={getContentLinkState?.(item.row.content.id)}>
                {item.row.content.title}
              </Link>
              <div className="analytics-hit-metrics">
                <span>
                  <TrendingUp size={14} />
                  {formatNumber(item.row.views)}
                </span>
                <span>
                  <Sparkles size={14} />
                  互动率 {formatPercent(item.row.engagementRate)}
                </span>
                <span>
                  <Star size={14} />
                  收藏率 {formatPercent(item.row.favoriteRate)}
                </span>
                <span>
                  <Repeat2 size={14} />
                  转发率 {formatPercent(item.row.shareRate)}
                </span>
              </div>
              <div className="analytics-hit-rule-list">
                {item.ruleReasons.map((reason) => (
                  <span key={reason}>{reason}</span>
                ))}
              </div>
              <div className="analytics-hit-factor-grid">
                {item.factors.map((factor) => (
                  <span key={factor.label} className={factor.active ? 'active' : ''} title={factor.detail}>
                    <CheckCircle2 size={14} />
                    {factor.label}
                  </span>
                ))}
              </div>
              <div className="analytics-hit-actions">
                <button className="primary-button" type="button" disabled={generated} onClick={() => onGenerateReview(item)}>
                  {generated ? '已生成复盘' : '生成复盘'}
                </button>
                <Link className="secondary-button" to={`/contents/${item.row.content.id}`} state={getContentLinkState?.(item.row.content.id)}>
                  查看内容
                </Link>
              </div>
            </article>
          );
        })}
        {!items.length ? <p className="muted">当前筛选条件下还没有达到爆款阈值的内容。</p> : null}
      </div>
    </div>
  );
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}
