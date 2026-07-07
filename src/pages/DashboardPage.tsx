import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Eye,
  PenLine,
  Send,
  Trophy,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ContentPipeline } from '../components/contents/ContentPipeline';
import { DayScheduleEditor } from '../components/DayScheduleEditor';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { isTokenExpired } from '../services/accountAuthService';
import { isScheduledJobDue } from '../services/publishService';
import { CONTENT_STATUSES, type Account, type Content, type ContentStatus, type Metric, type Task } from '../types';
import { loadContentListScroll, restoreContentListNavigation, saveContentListScroll } from '../utils/contentListNavigation';
import { addDays, dateKey, daysBetween, formatDateTime, isSameDay } from '../utils/date';
import { formatNumber } from '../utils/format';

interface MetricContentRow {
  metric: Metric;
  content: Content;
}

const chartTooltipStyle = {
  background: 'var(--chart-tooltip-bg)',
  border: '1px solid var(--chart-tooltip-border)',
  borderRadius: '8px',
  color: 'var(--chart-tooltip-text)',
};

const chartTextStyle = {
  color: 'var(--chart-tooltip-text)',
};

export function DashboardPage() {
  const { data, addContent, updateContent, deleteContent, updateTask } = useAppData();
  const feedback = useFeedback();
  const { getAccountNames, hasReview } = useContentMeta();
  const location = useLocation();
  const [editingToday, setEditingToday] = useState(false);
  const currentListPath = `${location.pathname}${location.search}`;
  const navigationState = location.state as { restoreListPosition?: boolean; highlightId?: string } | null;

  useEffect(() => {
    if (location.hash === '#content-flow') {
      document.getElementById('content-flow')?.scrollIntoView({ block: 'start' });
    }
  }, [location.hash]);

  useLayoutEffect(() => {
    const savedPosition = loadContentListScroll();
    if (!navigationState?.restoreListPosition && savedPosition?.path !== currentListPath) return;
    return restoreContentListNavigation(currentListPath, navigationState?.highlightId);
  }, [currentListPath, navigationState?.highlightId, navigationState?.restoreListPosition]);

  const today = new Date();
  const todayStart = startOfDay(today);
  const tomorrow = addDays(todayStart, 1);
  const weekend = getThisWeekend(today);

  const todayTasks = useMemo(
    () =>
      data.tasks
        .filter((task) => !task.isDone && isSameDay(task.dueDate, today))
        .map((task) => ({ task, content: data.contents.find((content) => content.id === task.contentId) }))
        .filter(hasLinkedContent),
    [data.contents, data.tasks]
  );

  const todayProductionTasks = todayTasks
    .filter(({ task }) => ['脚本', '拍摄', '剪辑', '封面'].includes(task.type))
    .slice(0, 5);

  const todayPublishContents = data.contents
    .filter(
      (content) =>
        isSameDay(content.plannedPublishAt, today) &&
        !['published', 'tracking', 'to_review', 'archived'].includes(content.status)
    )
    .sort((a, b) => new Date(a.plannedPublishAt).getTime() - new Date(b.plannedPublishAt).getTime())
    .slice(0, 5);

  const allPendingReviews = data.contents
    .filter((content) => content.status === 'to_review' || (content.actualPublishAt && !hasReview(content.id) && content.status !== 'archived'))
    .sort((a, b) => new Date(a.actualPublishAt || a.plannedPublishAt).getTime() - new Date(b.actualPublishAt || b.plannedPublishAt).getTime());

  const todayReviewContents = allPendingReviews.slice(0, 5);
  const pendingReviews = allPendingReviews.slice(0, 6);

  const overdueTasks = data.tasks
    .filter((task) => !task.isDone && isBeforeDay(task.dueDate, todayStart))
    .map((task) => ({ task, content: data.contents.find((content) => content.id === task.contentId) }))
    .filter(hasLinkedContent)
    .slice(0, 4);

  const overduePublishContents = data.contents
    .filter(
      (content) =>
        content.plannedPublishAt &&
        isBeforeDay(content.plannedPublishAt, todayStart) &&
        !content.actualPublishAt &&
        !['published', 'tracking', 'to_review', 'archived'].includes(content.status)
    )
    .slice(0, 4);

  const todayFocusCount =
    todayPublishContents.length + todayProductionTasks.length + todayReviewContents.length + overdueTasks.length + overduePublishContents.length;

  const staleContents = data.contents
    .filter((content) => !['published', 'tracking', 'archived'].includes(content.status) && daysBetween(content.updatedAt) >= 7)
    .sort((a, b) => daysBetween(b.updatedAt) - daysBetween(a.updatedAt))
    .slice(0, 5);
  const dueScheduledJobs = data.publishJobs
    .filter((job) => isScheduledJobDue(job))
    .map((job) => ({ job, content: data.contents.find((content) => content.id === job.contentId) }))
    .filter((item): item is { job: (typeof data.publishJobs)[number]; content: Content } => Boolean(item.content))
    .slice(0, 4);
  const expiredAuthorizationAccounts = data.accounts
    .filter((account) => account.auth.status === 'authorized' && isTokenExpired(account.auth))
    .slice(0, 4);
  const decliningContents = buildDecliningContents(data.contents, data.metrics).slice(0, 4);

  const flowNodes = CONTENT_STATUSES.map((status) => {
    const contents = data.contents.filter((content) => content.status === status);
    const stalled = contents.filter(
      (content) => content.status !== 'archived' && daysBetween(content.updatedAt) >= 7
    ).length;
    return {
      status,
      count: contents.length,
      stalled,
      percentage: data.contents.length ? Math.round((contents.length / data.contents.length) * 100) : 0,
      to: getFlowDestination(status)
    };
  });

  const weekPublishedCount = data.contents.filter((content) => isCurrentWeek(content.actualPublishAt)).length;
  const weekMetrics = data.metrics.filter((metric) => isCurrentWeek(metric.recordedAt));
  const weekViews = weekMetrics.reduce((sum, metric) => sum + metric.views, 0);
  const weekFollowersGained = weekMetrics.reduce((sum, metric) => sum + metric.followersGained, 0);
  const pendingPublishContents = data.contents
    .filter(
      (content) =>
        content.status === 'scheduled' ||
        (content.plannedPublishAt && !content.actualPublishAt && !['published', 'tracking', 'to_review', 'archived'].includes(content.status))
    )
    .sort((a, b) => new Date(a.plannedPublishAt || a.updatedAt).getTime() - new Date(b.plannedPublishAt || b.updatedAt).getTime());
  const rankingMetrics = weekMetrics.length ? weekMetrics : data.metrics;
  const accountRanking = buildAccountRanking(data.accounts, rankingMetrics).slice(0, 5);
  const contentRanking = buildContentRanking(data.contents, rankingMetrics).slice(0, 5);
  const trendData = useMemo(() => buildSevenDayTrend(data.metrics), [data.metrics]);

  const postponeTask = (task: Task, target: Date) => {
    updateTask(task.id, { dueDate: moveToDateKeepTime(task.dueDate, target, 12) });
  };

  const postponeContent = (content: Content, target: Date) => {
    updateContent(content.id, { plannedPublishAt: moveToDateKeepTime(content.plannedPublishAt, target, 10) });
  };

  const markContentPublished = (content: Content) => {
    updateContent(content.id, {
      actualPublishAt: new Date().toISOString(),
      status: 'to_review'
    });
  };

  const confirmTaskCompletion = async (task: Task) => {
    const confirmed = await feedback.confirm({
      title: '确认完成这项任务？',
      description: `“${task.title}”将被标记为已完成。`,
      confirmLabel: '确认完成'
    });
    if (!confirmed) return;
    updateTask(task.id, { isDone: true });
    feedback.success('任务已完成', `「${task.title}」已标记完成。`);
  };

  const confirmTaskPostpone = async (task: Task, target: Date, targetLabel: string) => {
    const confirmed = await feedback.confirm({
      title: `确认调整到${targetLabel}？`,
      description: `“${task.title}”的截止时间将调整到${targetLabel}。`,
      confirmLabel: '确认调整'
    });
    if (!confirmed) return;
    postponeTask(task, target);
    feedback.success('任务已调整', `「${task.title}」已调整到${targetLabel}。`);
  };

  const confirmContentPostpone = async (content: Content, target: Date, targetLabel: string) => {
    const confirmed = await feedback.confirm({
      title: `确认调整到${targetLabel}？`,
      description: `“${content.title}”的计划发布时间将调整到${targetLabel}。`,
      confirmLabel: '确认调整'
    });
    if (!confirmed) return;
    postponeContent(content, target);
    feedback.success('排期已调整', `「${content.title}」已调整到${targetLabel}。`);
    highlightDashboardItem(content.id);
  };

  const confirmContentPublished = async (content: Content) => {
    const confirmed = await feedback.confirm({
      title: '确认标记为已发布？',
      description: `“${content.title}”将记录当前发布时间，并进入待复盘状态。`,
      confirmLabel: '确认已发布'
    });
    if (!confirmed) return;
    markContentPublished(content);
    feedback.success('已标记发布', `「${content.title}」已进入待复盘。`);
    highlightDashboardItem(content.id);
  };

  const rememberDashboardPosition = (contentId: string) => {
    saveContentListScroll({
      path: currentListPath,
      scrollY: window.scrollY,
      highlightId: contentId
    });
  };

  const rememberDashboardFlowPosition = () => {
    saveContentListScroll({
      path: currentListPath,
      scrollY: window.scrollY,
      highlightId: 'content-flow'
    });
  };

  const rememberDashboardModulePosition = (highlightId: string) => {
    saveContentListScroll({
      path: currentListPath,
      scrollY: window.scrollY,
      highlightId
    });
  };

  const dashboardModuleState = (highlightId: string) => ({
    from: currentListPath,
    restoreListPosition: true,
    highlightId
  });

  const detailLinkState = (contentId: string) => ({
    from: currentListPath,
    preserveListPosition: true,
    highlightId: contentId
  });

  return (
    <>
      <PageHeader
        eyebrow="今日概览"
        title="看看今天要做什么"
        description="发布、创作和复盘任务都整理在这里，按顺序完成即可。"
      />

      <section className="dashboard-top-summary" data-navigation-id="dashboard-overview">
        <div className="dashboard-section-heading">
          <div>
            <p className="eyebrow">经营总览</p>
            <h2>先看整体，再处理今天的动作</h2>
          </div>
          <span>点击卡片可进入对应模块，返回时会回到当前位置。</span>
        </div>
        <div className="stats-grid dashboard-stats-grid dashboard-overview-grid">
          <StatCard
            label="总账号数"
            value={data.accounts.length}
            hint="账号矩阵内账号"
            icon={Users}
            to="/accounts"
            state={dashboardModuleState('dashboard-overview')}
            onClick={() => rememberDashboardModulePosition('dashboard-overview')}
          />
          <StatCard
            label="本周发布数"
            value={weekPublishedCount}
            hint="按实际发布时间统计"
            icon={CalendarClock}
            to="/calendar"
            state={dashboardModuleState('dashboard-overview')}
            onClick={() => rememberDashboardModulePosition('dashboard-overview')}
          />
          <StatCard
            label="本周总播放/阅读"
            value={formatNumber(weekViews)}
            hint="本周录入数据合计"
            icon={Eye}
            to="/analytics"
            state={dashboardModuleState('dashboard-overview')}
            onClick={() => rememberDashboardModulePosition('dashboard-overview')}
          />
          <StatCard
            label="本周涨粉"
            value={formatNumber(weekFollowersGained)}
            hint="本周数据记录合计"
            icon={UserPlus}
            to="/analytics"
            state={dashboardModuleState('dashboard-overview')}
            onClick={() => rememberDashboardModulePosition('dashboard-overview')}
          />
          <StatCard
            label="待发布内容"
            value={pendingPublishContents.length}
            hint="已排期或尚未发布"
            icon={Send}
            to="/calendar?status=scheduled"
            state={dashboardModuleState('dashboard-overview')}
            onClick={() => rememberDashboardModulePosition('dashboard-overview')}
          />
          <StatCard
            label="待复盘内容"
            value={allPendingReviews.length}
            hint="发布后待沉淀"
            icon={CheckCircle2}
            to="/reviews"
            state={dashboardModuleState('dashboard-overview')}
            onClick={() => rememberDashboardModulePosition('dashboard-overview')}
          />
        </div>
      </section>

      <section className="today-mode-panel" data-navigation-id="dashboard-today">
        <div className="today-mode-header">
          <div>
            <p className="eyebrow">今日安排</p>
            <h2>今天的任务</h2>
            <p>先处理今天要发布和创作的内容；来不及的事项可以调整到明天或周末。</p>
          </div>
          <div className="today-mode-date">
            <strong>{new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(today)}</strong>
            <span>{todayFocusCount} 个待处理动作</span>
          </div>
        </div>

        <div className="today-mode-grid">
          <TodayLane
            icon={<Send size={18} />}
            title="今日发布"
            count={todayPublishContents.length}
            onEdit={() => setEditingToday(true)}
          >
            {todayPublishContents.length ? (
              todayPublishContents.map((content) => (
                <article className="today-action-card" key={content.id} data-navigation-id={content.id}>
                  <div className="today-action-main">
                    <div>
                      <StatusBadge status={content.status} />
                      <strong>{content.title}</strong>
                    </div>
                    <small>{getAccountNames(content)} · {formatDateTime(content.plannedPublishAt)}</small>
                  </div>
                  <div className="today-action-actions">
                    <button className="micro-button" type="button" onClick={() => void confirmContentPublished(content)}>
                      已发布
                    </button>
                    <button className="micro-button" type="button" onClick={() => void confirmContentPostpone(content, tomorrow, '明天')}>
                      明天
                    </button>
                    <button className="micro-button" type="button" onClick={() => void confirmContentPostpone(content, weekend, '周末')}>
                      周末
                    </button>
                    <Link className="micro-link" to={`/contents/${content.id}`} state={detailLinkState(content.id)} onClick={() => rememberDashboardPosition(content.id)}>
                      详情
                    </Link>
                  </div>
                </article>
              ))
            ) : (
              <p className="muted">今天没有安排发布，可以提前准备接下来的内容。</p>
            )}
          </TodayLane>

          <TodayLane
            icon={<PenLine size={18} />}
            title="今日创作"
            count={todayProductionTasks.length}
            onEdit={() => setEditingToday(true)}
          >
            {todayProductionTasks.length ? (
              todayProductionTasks.map(({ task, content }) => (
                <article className="today-action-card" key={task.id} data-navigation-id={content.id}>
                  <div className="today-action-main">
                    <div>
                      <span className="badge badge-blue">{task.type}</span>
                      <strong>{task.title}</strong>
                    </div>
                    <small>{content.title} · {formatDateTime(task.dueDate)}</small>
                  </div>
                  <div className="today-action-actions">
                    <button className="micro-button" type="button" onClick={() => void confirmTaskCompletion(task)}>
                      完成
                    </button>
                    <button className="micro-button" type="button" onClick={() => void confirmTaskPostpone(task, tomorrow, '明天')}>
                      明天
                    </button>
                    <button className="micro-button" type="button" onClick={() => void confirmTaskPostpone(task, weekend, '周末')}>
                      周末
                    </button>
                    <Link className="micro-link" to={`/contents/${content.id}`} state={detailLinkState(content.id)} onClick={() => rememberDashboardPosition(content.id)}>
                      内容
                    </Link>
                  </div>
                </article>
              ))
            ) : (
              <p className="muted">今天没有写稿、拍摄或剪辑任务，可以整理选题和资料。</p>
            )}
          </TodayLane>

          <TodayLane icon={<CheckCircle2 size={18} />} title="今日复盘" count={todayReviewContents.length}>
            {todayReviewContents.length ? (
              todayReviewContents.map((content) => (
                <article className="today-action-card" key={content.id} data-navigation-id={content.id}>
                  <div className="today-action-main">
                    <div>
                      <StatusBadge status={content.status} />
                      <strong>{content.title}</strong>
                    </div>
                    <small>{getAccountNames(content)} · {formatDateTime(content.actualPublishAt || content.plannedPublishAt)}</small>
                  </div>
                  <div className="today-action-actions">
                    <Link className="micro-button micro-button-dark" to={`/contents/${content.id}`} state={detailLinkState(content.id)} onClick={() => rememberDashboardPosition(content.id)}>
                      写复盘
                    </Link>
                  </div>
                </article>
              ))
            ) : (
              <p className="muted">目前没有需要复盘的内容。</p>
            )}
          </TodayLane>

          <TodayLane icon={<AlertTriangle size={18} />} title="逾期补做" count={overdueTasks.length + overduePublishContents.length}>
            {overdueTasks.length || overduePublishContents.length ? (
              <>
                {overdueTasks.map(({ task, content }) => (
                  <article className="today-action-card today-action-card-warning" key={task.id} data-navigation-id={content.id}>
                    <div className="today-action-main">
                      <div>
                        <span className="badge badge-orange">任务逾期</span>
                        <strong>{task.title}</strong>
                      </div>
                      <small>{content.title} · {formatDateTime(task.dueDate)}</small>
                    </div>
                    <div className="today-action-actions">
                      <button className="micro-button" type="button" onClick={() => void confirmTaskCompletion(task)}>
                        完成
                      </button>
                      <button className="micro-button" type="button" onClick={() => void confirmTaskPostpone(task, tomorrow, '明天')}>
                        明天
                      </button>
                    </div>
                  </article>
                ))}
                {overduePublishContents.map((content) => (
                  <article className="today-action-card today-action-card-warning" key={content.id} data-navigation-id={content.id}>
                    <div className="today-action-main">
                      <div>
                        <span className="badge badge-orange">发布逾期</span>
                        <strong>{content.title}</strong>
                      </div>
                      <small>{getAccountNames(content)} · {formatDateTime(content.plannedPublishAt)}</small>
                    </div>
                    <div className="today-action-actions">
                      <button className="micro-button" type="button" onClick={() => void confirmContentPublished(content)}>
                        已发布
                      </button>
                      <button className="micro-button" type="button" onClick={() => void confirmContentPostpone(content, tomorrow, '明天')}>
                        明天
                      </button>
                    </div>
                  </article>
                ))}
              </>
            ) : (
              <p className="muted">没有逾期事项，今天的节奏很干净。</p>
            )}
          </TodayLane>
        </div>
      </section>

      <section className="dashboard-alert-grid" data-navigation-id="dashboard-alerts">
        <DashboardAlertPanel
          title="定时发布到期"
          description="这些内容已经到发布时间，需要进入辅助发布并手动处理。"
          emptyText="当前没有到期的定时发布。"
          tone="orange"
        >
          {dueScheduledJobs.map(({ job, content }) => (
            <Link
              key={job.id}
              className="dashboard-alert-row"
              to={`/calendar?openDate=${dateKey(new Date(job.scheduledAt || content.plannedPublishAt))}&scheduleContent=${encodeURIComponent(content.id)}`}
              state={dashboardModuleState('dashboard-alerts')}
              onClick={() => rememberDashboardModulePosition('dashboard-alerts')}
            >
              <span className="badge badge-purple">定时发布</span>
              <strong>{content.title}</strong>
              <small>{formatDateTime(job.scheduledAt || content.plannedPublishAt)}</small>
            </Link>
          ))}
        </DashboardAlertPanel>

        <DashboardAlertPanel
          title="授权已失效账号"
          description="这些账号需要重新授权，避免影响后续官方授权能力。"
          emptyText="当前没有授权已失效账号。"
          tone="red"
        >
          {expiredAuthorizationAccounts.map((account) => (
            <Link
              key={account.id}
              className="dashboard-alert-row"
              to={`/accounts/${account.id}`}
              state={dashboardModuleState('dashboard-alerts')}
              onClick={() => rememberDashboardModulePosition('dashboard-alerts')}
            >
              <span className="badge badge-orange">授权已失效</span>
              <strong>{account.platform}/{account.name}</strong>
              <small>{formatDateTime(account.auth.tokenExpiresAt)}</small>
            </Link>
          ))}
        </DashboardAlertPanel>

        <DashboardAlertPanel
          title="数据明显下滑"
          description="最近一次数据低于上一条记录 30% 以上，建议检查标题、发布时间或平台匹配。"
          emptyText="暂未发现明显下滑内容。"
          tone="blue"
        >
          {decliningContents.map(({ content, dropRate }) => (
            <Link
              key={content.id}
              className="dashboard-alert-row"
              to={`/contents/${content.id}`}
              state={detailLinkState(content.id)}
              data-navigation-id={content.id}
              onClick={() => rememberDashboardPosition(content.id)}
            >
              <span className="badge badge-blue">下滑 {Math.round(dropRate * 100)}%</span>
              <strong>{content.title}</strong>
              <small>{getAccountNames(content)}</small>
            </Link>
          ))}
        </DashboardAlertPanel>
      </section>

      <ContentPipeline
        nodes={flowNodes}
        staleContents={staleContents}
        getContentLinkState={detailLinkState}
        onContentNavigate={rememberDashboardPosition}
        onNodeNavigate={rememberDashboardFlowPosition}
      />

      <section className="dashboard-insight-section" data-navigation-id="dashboard-insights">
        <div className="dashboard-section-heading">
          <div>
            <p className="eyebrow">数据洞察</p>
            <h2>看趋势、看排行，再决定下一步优化什么</h2>
          </div>
          <Link
            className="text-link"
            to="/analytics"
            state={dashboardModuleState('dashboard-insights')}
            onClick={() => rememberDashboardModulePosition('dashboard-insights')}
          >
            进入数据分析
          </Link>
        </div>

        <div className="panel dashboard-trend-panel" data-navigation-id="dashboard-trend">
          <div className="panel-header">
            <div>
              <p className="eyebrow">近 7 日数据趋势</p>
              <h2>播放/阅读与涨粉变化</h2>
            </div>
            <BarChart3 size={18} />
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={trendData}>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--chart-axis)' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--chart-axis)' }} />
                <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTextStyle} itemStyle={chartTextStyle} />
                <Line type="monotone" dataKey="播放阅读" stroke="var(--accent-700)" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="涨粉" stroke="var(--accent-300)" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="dashboard-ranking-grid" data-navigation-id="dashboard-rankings">
        <div className="panel" data-navigation-id="dashboard-account-ranking">
          <div className="panel-header">
            <div>
              <p className="eyebrow">账号表现排行</p>
              <h2>{weekMetrics.length ? '本周账号表现' : '账号累计表现'}</h2>
            </div>
            <Trophy size={18} />
          </div>
          <div className="rank-list">
            {accountRanking.map((item, index) => (
              <Link
                key={item.account.id}
                className="rank-row dashboard-rank-row"
                to={`/accounts/${item.account.id}`}
                state={dashboardModuleState('dashboard-account-ranking')}
                onClick={() => rememberDashboardModulePosition('dashboard-account-ranking')}
              >
                <strong>{index + 1}</strong>
                <span>{item.account.platform}/{item.account.name}</span>
                <small>{formatNumber(item.views)} 播放 · +{formatNumber(item.followersGained)} 粉</small>
              </Link>
            ))}
            {!accountRanking.length ? <p className="muted">录入数据后，这里会显示账号表现排行。</p> : null}
          </div>
        </div>

        <div className="panel" data-navigation-id="dashboard-content-ranking">
          <div className="panel-header">
            <div>
              <p className="eyebrow">内容表现排行</p>
              <h2>{weekMetrics.length ? '本周内容表现' : '内容累计表现'}</h2>
            </div>
            <TrendingUp size={18} />
          </div>
          <div className="rank-list">
            {contentRanking.map((item, index) => (
              <Link
                key={item.content.id}
                className="rank-row dashboard-rank-row"
                to={`/contents/${item.content.id}`}
                state={detailLinkState(item.content.id)}
                data-navigation-id={item.content.id}
                onClick={() => rememberDashboardPosition(item.content.id)}
              >
                <strong>{index + 1}</strong>
                <span>{item.content.title}</span>
                <small>{formatNumber(item.metric.views)} 播放/阅读</small>
              </Link>
            ))}
            {!contentRanking.length ? <p className="muted">录入内容数据后，这里会显示内容排行。</p> : null}
          </div>
        </div>
      </section>

      <section className="dashboard-queue-grid" data-navigation-id="dashboard-queues">
        <div className="panel" data-navigation-id="dashboard-pending-publish">
          <div className="panel-header">
            <div>
              <p className="eyebrow">待发布内容</p>
              <h2>接下来要上线的内容</h2>
            </div>
            <Link
              className="text-link"
              to="/calendar"
              state={dashboardModuleState('dashboard-pending-publish')}
              onClick={() => rememberDashboardModulePosition('dashboard-pending-publish')}
            >
              看日历
            </Link>
          </div>
          <div className="stack">
            {pendingPublishContents.slice(0, 5).map((content) => (
              <Link
                key={content.id}
                className="review-row"
                to={`/contents/${content.id}`}
                state={detailLinkState(content.id)}
                data-navigation-id={content.id}
                onClick={() => rememberDashboardPosition(content.id)}
              >
                <div>
                  <StatusBadge status={content.status} />
                  <strong>{content.title}</strong>
                </div>
                <small>{getAccountNames(content)} · {formatDateTime(content.plannedPublishAt)}</small>
              </Link>
            ))}
            {!pendingPublishContents.length ? <p className="muted">当前没有待发布内容。</p> : null}
          </div>
        </div>

        <div className="panel" data-navigation-id="dashboard-pending-review">
          <div className="panel-header">
            <div>
              <p className="eyebrow">待复盘内容</p>
              <h2>发布后还没沉淀经验</h2>
            </div>
            <Link
              className="text-link"
              to="/reviews"
              state={dashboardModuleState('dashboard-pending-review')}
              onClick={() => rememberDashboardModulePosition('dashboard-pending-review')}
            >
              去复盘库
            </Link>
          </div>
          <div className="stack">
            {pendingReviews.map((content) => (
              <Link
                key={content.id}
                className="review-row"
                to={`/contents/${content.id}`}
                state={detailLinkState(content.id)}
                data-navigation-id={content.id}
                onClick={() => rememberDashboardPosition(content.id)}
              >
                <div>
                  <StatusBadge status={content.status} />
                  <strong>{content.title}</strong>
                </div>
                <small>{getAccountNames(content)} · {formatDateTime(content.actualPublishAt || content.plannedPublishAt)}</small>
              </Link>
            ))}
            {!pendingReviews.length ? <p className="muted">当前没有待复盘内容。</p> : null}
          </div>
        </div>
      </section>

      {editingToday ? (
        <DayScheduleEditor
          date={today}
          contents={data.contents.filter((content) => isSameDay(content.plannedPublishAt, today))}
          accounts={data.accounts}
          getAccountNames={getAccountNames}
          onClose={() => setEditingToday(false)}
          onAddContent={(input) => {
            const content = addContent(input);
            feedback.success('今日安排已新增', `「${content.title}」已同步到发布日历。`);
            return content;
          }}
          onUpdateContent={(id, patch) => {
            updateContent(id, patch);
            feedback.success('今日安排已保存', '内容状态和计划时间已同步到发布日历。');
            highlightDashboardItem(id);
          }}
          onDeleteContent={(id) => {
            deleteContent(id);
            feedback.success('内容已删除', '已同步从工作台和日历移除。');
          }}
        />
      ) : null}
    </>
  );
}

function DashboardAlertPanel({
  title,
  description,
  emptyText,
  tone,
  children
}: {
  title: string;
  description: string;
  emptyText: string;
  tone: 'orange' | 'red' | 'blue';
  children: ReactNode;
}) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className={`dashboard-alert-panel dashboard-alert-${tone}`}>
      <div className="dashboard-alert-heading">
        <AlertTriangle size={17} />
        <div>
          <strong>{title}</strong>
          <p>{description}</p>
        </div>
      </div>
      <div className="dashboard-alert-list">{hasChildren ? children : <p className="muted">{emptyText}</p>}</div>
    </div>
  );
}

function TodayLane({
  icon,
  title,
  count,
  onEdit,
  children
}: {
  icon: ReactNode;
  title: string;
  count: number;
  onEdit?: () => void;
  children: ReactNode;
}) {
  return (
    <div className="today-lane">
      <div className="today-lane-header">
        <span>{icon}</span>
        <strong>{title}</strong>
        <small>{count}</small>
        {onEdit ? (
          <button className="today-lane-open" type="button" onClick={onEdit}>
            编辑当天安排
          </button>
        ) : null}
      </div>
      <div className="today-lane-body">{children}</div>
    </div>
  );
}

function hasLinkedContent(item: { task: Task; content: Content | undefined }): item is { task: Task; content: Content } {
  return Boolean(item.content);
}

function startOfDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function isBeforeDay(value: string, dayStart: Date) {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() < dayStart.getTime();
}

function getThisWeekend(base: Date) {
  const start = startOfDay(base);
  const day = start.getDay();
  const offset = day === 0 ? 0 : day === 6 ? 1 : 6 - day;
  return addDays(start, offset);
}

function moveToDateKeepTime(value: string, targetDate: Date, fallbackHour: number) {
  const source = new Date(value);
  const next = new Date(targetDate);
  const validSource = !Number.isNaN(source.getTime());
  next.setHours(validSource ? source.getHours() : fallbackHour, validSource ? source.getMinutes() : 0, 0, 0);
  return next.toISOString();
}

function getFlowDestination(status: ContentStatus) {
  if (status === 'todo') {
    return '/contents?status=todo';
  }
  if (['scripting', 'producing', 'reviewing', 'scheduled', 'published', 'tracking'].includes(status)) {
    return `/contents?status=${encodeURIComponent(status)}`;
  }
  return `/reviews?status=${encodeURIComponent(status)}`;
}

function isCurrentWeek(value: string) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  const start = startOfDay(now);
  const offset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - offset);
  const end = addDays(start, 7);
  return date.getTime() >= start.getTime() && date.getTime() < end.getTime();
}

function buildAccountRanking(accounts: Account[], metrics: Metric[]) {
  return accounts
    .map((account) => {
      const list = metrics.filter((metric) => metric.accountId === account.id);
      return {
        account,
        views: list.reduce((sum, metric) => sum + metric.views, 0),
        followersGained: list.reduce((sum, metric) => sum + metric.followersGained, 0)
      };
    })
    .filter((item) => item.views || item.followersGained)
    .sort((a, b) => b.views - a.views || b.followersGained - a.followersGained);
}

function buildContentRanking(contents: Content[], metrics: Metric[]): MetricContentRow[] {
  return metrics
    .map((metric) => {
      const content = contents.find((item) => item.id === metric.contentId);
      return content ? { metric, content } : null;
    })
    .filter((item): item is MetricContentRow => Boolean(item))
    .sort((a, b) => b.metric.views - a.metric.views);
}

function buildSevenDayTrend(metrics: Metric[]) {
  const today = startOfDay(new Date());
  return Array.from({ length: 7 }, (_, index) => {
    const day = addDays(today, index - 6);
    const key = dateKey(day);
    const list = metrics.filter((metric) => dateKey(new Date(metric.recordedAt)) === key);
    return {
      key,
      label: `${day.getMonth() + 1}/${day.getDate()}`,
      播放阅读: list.reduce((sum, metric) => sum + metric.views, 0),
      涨粉: list.reduce((sum, metric) => sum + metric.followersGained, 0)
    };
  });
}

function buildDecliningContents(contents: Content[], metrics: Metric[]) {
  return contents
    .map((content) => {
      const list = metrics
        .filter((metric) => metric.contentId === content.id)
        .sort((a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime());
      if (list.length < 2) return null;
      const [latest, previous] = list;
      if (!previous.views || latest.views >= previous.views * 0.7) return null;
      return {
        content,
        dropRate: (previous.views - latest.views) / previous.views
      };
    })
    .filter((item): item is { content: Content; dropRate: number } => Boolean(item))
    .sort((a, b) => b.dropRate - a.dropRate);
}

function highlightDashboardItem(contentId: string) {
  window.requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`[data-navigation-id="${contentId}"]`);
    if (!target) return;
    target.classList.add('operation-highlight');
    window.setTimeout(() => target.classList.remove('operation-highlight'), 2000);
  });
}
