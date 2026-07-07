import { ArrowLeft, BarChart3, CalendarDays, Eye, FileText, Search, TrendingUp, Users } from 'lucide-react';
import { useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { ACCOUNT_STATUS_LABELS, CONTENT_STATUSES, CONTENT_STATUS_LABELS, type Content, type ContentStatus } from '../types';
import { formatDateTime } from '../utils/date';
import { formatNumber } from '../utils/format';

type AccountContentSort = 'plannedDesc' | 'plannedAsc' | 'viewsDesc' | 'updatedDesc' | 'titleAsc';

export function AccountDetailPage() {
  const { accountId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data } = useAppData();
  const { getAccountNames, getMetric } = useContentMeta();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'全部' | ContentStatus>('全部');
  const [sortBy, setSortBy] = useState<AccountContentSort>('plannedDesc');
  const navigationState = location.state as { from?: string; restoreAccountList?: boolean; highlightId?: string } | null;
  const canReturnToSource = navigationState?.from?.startsWith('/accounts') || navigationState?.from?.startsWith('/dashboard');
  const returnPath = canReturnToSource && navigationState?.from ? navigationState.from : '/accounts';
  const backLabel = returnPath.startsWith('/dashboard') ? '返回工作台' : '返回账号矩阵';
  const account = data.accounts.find((item) => item.id === accountId);
  const relatedContents = useMemo(
    () => (account ? data.contents.filter((content) => content.accountIds.includes(account.id)) : []),
    [account, data.contents]
  );
  const filteredContents = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return relatedContents
      .filter((content) => {
        const matchKeyword =
          !keyword ||
          content.title.toLowerCase().includes(keyword) ||
          content.category.toLowerCase().includes(keyword) ||
          content.type.toLowerCase().includes(keyword) ||
          content.tags.join(',').toLowerCase().includes(keyword);
        const matchStatus = status === '全部' || content.status === status;
        return matchKeyword && matchStatus;
      })
      .sort((a, b) => sortAccountContents(a, b, sortBy, (id) => getMetric(id)?.views ?? 0));
  }, [getMetric, query, relatedContents, sortBy, status]);
  const relatedMetrics = data.metrics.filter((metric) => metric.accountId === account?.id);
  const totalViews = relatedMetrics.reduce((sum, metric) => sum + metric.views, 0);
  const totalLikes = relatedMetrics.reduce((sum, metric) => sum + metric.likes, 0);
  const weekGrowth = relatedMetrics.filter((metric) => isThisWeek(metric.recordedAt)).reduce((sum, metric) => sum + metric.followersGained, 0);
  const monthPublished = relatedContents.filter((content) => isThisMonth(content.actualPublishAt || content.plannedPublishAt)).length;
  const topContents = relatedContents
    .map((content) => ({ content, metric: getMetric(content.id) }))
    .sort((a, b) => (b.metric?.views ?? 0) - (a.metric?.views ?? 0))
    .slice(0, 5);
  const pendingPublishContents = relatedContents
    .filter((content) => content.status === 'scheduled' || (content.plannedPublishAt && !content.actualPublishAt))
    .sort((a, b) => dateTime(a.plannedPublishAt || a.updatedAt) - dateTime(b.plannedPublishAt || b.updatedAt))
    .slice(0, 5);
  const pendingReviewContents = relatedContents
    .filter((content) => ['published', 'tracking', 'to_review'].includes(content.status))
    .sort((a, b) => dateTime(b.actualPublishAt || b.plannedPublishAt) - dateTime(a.actualPublishAt || a.plannedPublishAt))
    .slice(0, 5);
  const trendData = buildAccountTrend(relatedMetrics);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [accountId]);

  const handleBack = () => {
    navigate(returnPath, {
      replace: true,
      state: returnPath.startsWith('/dashboard')
        ? {
            restoreListPosition: true,
            highlightId: navigationState?.highlightId ?? accountId
          }
        : {
            restoreAccountList: true,
            highlightId: navigationState?.highlightId ?? accountId
          }
    });
  };

  if (!account) {
    return (
      <>
        <PageHeader eyebrow="账号不存在" title="没有找到这个账号" description="它可能已经被删除，或者链接地址不正确。" />
        <button className="secondary-button fit-button" type="button" onClick={handleBack}>
          <ArrowLeft size={16} />
          {backLabel}
        </button>
      </>
    );
  }

  return (
    <>
      <button className="detail-back-button account-detail-sticky-back" type="button" onClick={handleBack}>
        <ArrowLeft size={16} />
        {backLabel}
      </button>

      <PageHeader
        eyebrow={account.platform}
        title={account.name}
        description={account.positioning || '尚未填写账号定位。'}
        actions={
          <Link className="secondary-button" to={`/analytics?accountId=${encodeURIComponent(account.id)}`}>
            <BarChart3 size={16} />
            查看账号数据
          </Link>
        }
      />

      <section className="account-detail-meta panel">
        <span className={`badge ${account.status === 'active' ? 'badge-green' : account.status === 'paused' ? 'badge-yellow' : 'badge-gray'}`}>
          {ACCOUNT_STATUS_LABELS[account.status]}
        </span>
        <span className="badge badge-blue">负责人：{account.owner || '未填写'}</span>
        {data.accountGroups
          .filter((group) => account.groupIds.includes(group.id))
          .map((group) => (
            <span className="badge badge-gray" key={group.id}>
              {group.name}
            </span>
          ))}
        {!account.groupIds.length ? <span className="badge badge-yellow">未分组</span> : null}
      </section>

      <section className="stats-grid">
        <StatCard label="粉丝数" value={formatNumber(account.followers)} hint="当前填写数据" icon={Users} />
        <StatCard label="本周涨粉" value={formatNumber(weekGrowth)} hint="来自内容数据" icon={TrendingUp} />
        <StatCard label="本月发布" value={monthPublished} hint="计划或实际发布" icon={CalendarDays} />
        <StatCard label="总播放/阅读" value={formatNumber(totalViews)} hint={`${formatNumber(totalLikes)} 次点赞`} icon={Eye} />
      </section>

      <section className="account-detail-ops-grid">
        <div className="panel account-trend-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">数据趋势</p>
              <h2>近 7 日账号表现</h2>
            </div>
            <TrendingUp size={18} />
          </div>
          <div className="mini-trend-bars">
            {trendData.map((item) => (
              <span key={item.label}>
                <i style={{ height: `${item.height}%` }} />
                <small>{item.label}</small>
              </span>
            ))}
          </div>
          <p className="muted">柱高按播放/阅读相对值展示，便于快速判断账号最近是否有波动。</p>
        </div>

        <AccountDetailQueue title="待发布内容" contents={pendingPublishContents} emptyText="当前没有待发布内容。" />
        <AccountDetailQueue title="待复盘内容" contents={pendingReviewContents} emptyText="当前没有待复盘内容。" />
      </section>

      <section className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索内容标题、栏目、类型、标签" />
        </label>
        <select value={status} onChange={(event) => setStatus(event.target.value as '全部' | ContentStatus)}>
          <option value="全部">全部状态</option>
          {CONTENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {CONTENT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as AccountContentSort)}>
          <option value="plannedDesc">按发布时间降序</option>
          <option value="plannedAsc">按发布时间升序</option>
          <option value="viewsDesc">按播放/阅读排序</option>
          <option value="updatedDesc">按最近更新排序</option>
          <option value="titleAsc">按标题排序</option>
        </select>
      </section>

      <section className="panel account-content-list-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">内容列表</p>
            <h2>这个账号下的内容</h2>
          </div>
          <FileText size={18} />
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>内容</th>
                <th>状态</th>
                <th>类型</th>
                <th>计划/实际发布时间</th>
                <th>播放/阅读</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredContents.map((content) => {
                const metric = getMetric(content.id);
                return (
                  <tr key={content.id}>
                    <td>
                      <div className="table-title-cell">
                        <Link to={`/contents/${content.id}`}>{content.title}</Link>
                        <small>{content.category || '未设置栏目'} · {getAccountNames(content)}</small>
                      </div>
                    </td>
                    <td>
                      <StatusBadge status={content.status} />
                    </td>
                    <td>{content.type}</td>
                    <td>{formatDateTime(content.actualPublishAt || content.plannedPublishAt)}</td>
                    <td>{formatNumber(metric?.views ?? 0)}</td>
                    <td>
                      <Link className="text-link" to={`/contents/${content.id}`}>
                        查看
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!filteredContents.length ? (
                <tr>
                  <td colSpan={6}>暂无符合条件的内容。</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="detail-grid account-detail-secondary-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">数据概览</p>
              <h2>表现较好的内容</h2>
            </div>
            <BarChart3 size={18} />
          </div>
          <div className="rank-list">
            {topContents.map((item, index) => (
              <Link key={item.content.id} className="rank-row" to={`/contents/${item.content.id}`}>
                <strong>{index + 1}</strong>
                <span>{item.content.title}</span>
                <small>{formatNumber(item.metric?.views ?? 0)}</small>
              </Link>
            ))}
            {!topContents.length ? <p className="muted">录入发布数据后，这里会显示内容排行。</p> : null}
          </div>
        </div>
      </section>
    </>
  );
}

function AccountDetailQueue({ title, contents, emptyText }: { title: string; contents: Content[]; emptyText: string }) {
  return (
    <div className="panel account-detail-queue">
      <div className="panel-header">
        <div>
          <p className="eyebrow">待处理</p>
          <h2>{title}</h2>
        </div>
      </div>
      <div className="stack">
        {contents.map((content) => (
          <Link key={content.id} className="review-row" to={`/contents/${content.id}`}>
            <div>
              <StatusBadge status={content.status} />
              <strong>{content.title}</strong>
            </div>
            <small>{formatDateTime(content.actualPublishAt || content.plannedPublishAt)}</small>
          </Link>
        ))}
        {!contents.length ? <p className="muted">{emptyText}</p> : null}
      </div>
    </div>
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

function isThisMonth(value: string) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return !Number.isNaN(date.getTime()) && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function sortAccountContents(a: Content, b: Content, sortBy: AccountContentSort, getViews: (contentId: string) => number) {
  if (sortBy === 'plannedAsc') return dateTime(a.actualPublishAt || a.plannedPublishAt) - dateTime(b.actualPublishAt || b.plannedPublishAt);
  if (sortBy === 'viewsDesc') return getViews(b.id) - getViews(a.id);
  if (sortBy === 'updatedDesc') return dateTime(b.updatedAt) - dateTime(a.updatedAt);
  if (sortBy === 'titleAsc') return a.title.localeCompare(b.title, 'zh-CN');
  return dateTime(b.actualPublishAt || b.plannedPublishAt) - dateTime(a.actualPublishAt || a.plannedPublishAt);
}

function dateTime(value: string) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function buildAccountTrend(metrics: ReturnType<typeof useAppData>['data']['metrics']) {
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - index));
    return date;
  });
  const rows = days.map((day) => {
    const views = metrics
      .filter((metric) => isSameDate(metric.recordedAt, day))
      .reduce((sum, metric) => sum + metric.views, 0);
    return {
      label: `${day.getMonth() + 1}/${day.getDate()}`,
      views,
      height: 0
    };
  });
  const max = Math.max(...rows.map((row) => row.views), 1);
  return rows.map((row) => ({
    ...row,
    height: Math.max(8, Math.round((row.views / max) * 100))
  }));
}

function isSameDate(value: string, day: Date) {
  const date = new Date(value);
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === day.getFullYear() &&
    date.getMonth() === day.getMonth() &&
    date.getDate() === day.getDate()
  );
}
