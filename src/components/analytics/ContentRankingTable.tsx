import { Link } from 'react-router-dom';
import { ContentStatusBadge } from '../contents/ContentStatusBadge';
import type { Content } from '../../types';
import { formatNumber } from '../../utils/format';

export interface ContentRankingRow {
  content: Content;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  shares: number;
  followersGained: number;
  conversion: number;
  engagementRate: number;
  conversionRate: number;
  favoriteRate: number;
  shareRate: number;
}

interface ContentRankingTableProps {
  rows: ContentRankingRow[];
  title?: string;
  getContentLinkState?: (content: Content) => Record<string, unknown>;
}

export function ContentRankingTable({ rows, title = '内容表现排行榜', getContentLinkState }: ContentRankingTableProps) {
  return (
    <div className="panel panel-large analytics-ranking-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">内容排行榜</p>
          <h2>{title}</h2>
        </div>
      </div>
      <div className="analytics-table-scroll">
        <table className="analytics-ranking-table">
          <thead>
            <tr>
              <th>排名</th>
              <th>内容</th>
              <th>播放/阅读</th>
              <th>互动率</th>
              <th>收藏率</th>
              <th>转发率</th>
              <th>转化率</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((item, index) => (
              <tr key={item.content.id}>
                <td>
                  <strong>{index + 1}</strong>
                </td>
                <td>
                  <div className="table-title-cell">
                    <Link to={`/contents/${item.content.id}`} state={getContentLinkState?.(item.content)}>
                      {item.content.title}
                    </Link>
                    <small>
                      {item.content.type} · {item.content.category || '未分类'}
                    </small>
                  </div>
                </td>
                <td>{formatNumber(item.views)}</td>
                <td>{formatPercent(item.engagementRate)}</td>
                <td>{formatPercent(item.favoriteRate)}</td>
                <td>{formatPercent(item.shareRate)}</td>
                <td>{formatPercent(item.conversionRate)}</td>
                <td>
                  <ContentStatusBadge status={item.content.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? <p className="muted analytics-empty">当前筛选条件下还没有可分析的数据。</p> : null}
      </div>
    </div>
  );
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(2)}%`;
}
