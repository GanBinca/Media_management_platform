import { AlertTriangle, Award, Flame, RefreshCw, Search, TrendingUp, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AccountTrendChart, type TrendPoint } from '../components/analytics/AccountTrendChart';
import { AudienceInsightPanel } from '../components/analytics/AudienceInsightPanel';
import { ContentRankingTable, type ContentRankingRow } from '../components/analytics/ContentRankingTable';
import { HitAnalysisPanel, type HitAnalysisItem, type HitReasonFactor } from '../components/analytics/HitAnalysisPanel';
import { MetricCards } from '../components/analytics/MetricCards';
import { PlatformCompareChart, type ComparePoint } from '../components/analytics/PlatformCompareChart';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { PageHeader } from '../components/PageHeader';
import { useAppData } from '../context/AppDataContext';
import { ButtonSpinner, useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { CONTENT_TYPES, PERFORMANCE_LEVELS, type Account, type Content, type ContentType, type Metric, type SyncJob } from '../types';
import { canUseBackendSync, createSyncJob, loadBackendMetrics, loadSyncJobs, retrySyncJob } from '../services/syncService';
import { formatDate } from '../utils/date';

const ALL_FILTER = 'all';
const VIEW_HIT_MULTIPLE = 2;
const ENGAGEMENT_HIT_MULTIPLE = 1.5;
const FAVORITE_HIT_MULTIPLE = 1.2;
const FAVORITE_RATE_GAP = 0.002;

type RangeFilter = '7d' | '30d' | '90d' | 'custom';
type RankingSort = 'viewsDesc' | 'engagementDesc' | 'favoritesDesc' | 'sharesDesc' | 'conversionDesc';
type SelectFilter = typeof ALL_FILTER;

interface MetricRow {
  metric: Metric;
  content: Content;
  account: Account | null;
}

interface MetricTotals {
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  shares: number;
  followersGained: number;
  conversion: number;
}

interface HitBenchmark {
  averageViews: number;
  averageEngagementRate: number;
  averageFavoriteRate: number;
}

const emptyTotals: MetricTotals = {
  views: 0,
  likes: 0,
  comments: 0,
  favorites: 0,
  shares: 0,
  followersGained: 0,
  conversion: 0
};

export function AnalyticsPage() {
  const { data, upsertReview } = useAppData();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.analytics;
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const accountParam = searchParams.get('accountId');
  const platformParam = searchParams.get('platformId');
  const initialAccount = data.accounts.find((account) => account.id === accountParam) ?? null;
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [range, setRange] = useState<RangeFilter>(readRangeFilter(searchParams.get('range')) ?? '30d');
  const [customStart, setCustomStart] = useState(searchParams.get('start') ?? getDateInputValue(-30));
  const [customEnd, setCustomEnd] = useState(searchParams.get('end') ?? getDateInputValue(0));
  const [platformId, setPlatformId] = useState<SelectFilter | string>(initialAccount?.platformId ?? platformParam ?? ALL_FILTER);
  const [accountId, setAccountId] = useState<SelectFilter | string>(initialAccount?.id ?? ALL_FILTER);
  const [contentType, setContentType] = useState<SelectFilter | ContentType>(readContentType(searchParams.get('contentType')) ?? ALL_FILTER);
  const [rankingSort, setRankingSort] = useState<RankingSort>(readRankingSort(searchParams.get('rankingSort')) ?? 'viewsDesc');
  const [audienceAccountId, setAudienceAccountId] = useState('');
  const [backendMetrics, setBackendMetrics] = useState<Metric[]>([]);
  const [syncJobs, setSyncJobs] = useState<SyncJob[]>([]);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [hitDrawerOpen, setHitDrawerOpen] = useState(false);

  const visibleAccounts = useMemo(
    () => data.accounts.filter((account) => platformId === ALL_FILTER || account.platformId === platformId),
    [data.accounts, platformId]
  );
  const rangeOptions: FilterChoiceOption<RangeFilter>[] = [
    { value: '7d', label: '近 7 天' },
    { value: '30d', label: '近 30 天' },
    { value: '90d', label: '近 90 天' },
    { value: 'custom', label: '自定义' }
  ];
  const platformOptions: FilterChoiceOption<SelectFilter | string>[] = [
    { value: ALL_FILTER, label: '全部平台' },
    ...data.platforms.map((platform) => ({ value: platform.id, label: platform.name }))
  ];
  const accountOptions: FilterChoiceOption<SelectFilter | string>[] = [
    { value: ALL_FILTER, label: '全部账号' },
    ...visibleAccounts.map((account) => ({ value: account.id, label: `${account.platform}/${account.name}` }))
  ];
  const contentTypeOptions: FilterChoiceOption<SelectFilter | ContentType>[] = [
    { value: ALL_FILTER, label: '全部内容类型' },
    ...CONTENT_TYPES.map((item) => ({ value: item, label: item }))
  ];
  const analyticsMetrics = backendMetrics.length ? backendMetrics : data.metrics;
  const latestSyncJob = syncJobs[0] ?? null;

  const rows = useMemo<MetricRow[]>(() => {
    const keyword = query.trim().toLowerCase();
    return analyticsMetrics
      .map((metric) => {
        const account = data.accounts.find((item) => item.id === metric.accountId) ?? null;
        const content = data.contents.find((item) => item.id === metric.contentId) ?? buildAccountMetricContent(metric, account);
        return { metric, content, account };
      })
      .filter((row): row is MetricRow => Boolean(row))
      .filter(({ metric, content }) => {
        const matchRange = isInRange(metric.recordedAt, range, customStart, customEnd);
        const matchPlatform = platformId === ALL_FILTER || metric.platformId === platformId;
        const matchAccount = accountId === ALL_FILTER || metric.accountId === accountId;
        const matchType = contentType === ALL_FILTER || content.type === contentType;
        const matchKeyword =
          !keyword ||
          content.title.toLowerCase().includes(keyword) ||
          content.category.toLowerCase().includes(keyword) ||
          content.type.toLowerCase().includes(keyword) ||
          content.tags.join(',').toLowerCase().includes(keyword);
        return matchRange && matchPlatform && matchAccount && matchType && matchKeyword;
      });
  }, [accountId, analyticsMetrics, contentType, customEnd, customStart, data.accounts, data.contents, platformId, query, range]);

  const totals = useMemo(() => aggregateRows(rows), [rows]);
  const averageEngagementRate = safeRate(totalInteractions(totals), totals.views);

  const trendData = useMemo(() => {
    const map = new Map<string, TrendPoint>();
    rows.forEach(({ metric }) => {
      const key = formatDate(metric.recordedAt);
      const current = map.get(key) ?? { name: key, views: 0, interactions: 0, followersGained: 0 };
      current.views += metric.views;
      current.interactions += metricInteractions(metric);
      current.followersGained += metric.followersGained;
      map.set(key, current);
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const platformData = useMemo(
    () => data.platforms.map((platform) => aggregateCompare(platform.name, rows.filter(({ metric }) => metric.platformId === platform.id))),
    [data.platforms, rows]
  );

  const accountData = useMemo(
    () =>
      visibleAccounts.map((account) =>
        aggregateCompare(`${account.platform}/${account.name}`, rows.filter(({ metric }) => metric.accountId === account.id))
      ),
    [rows, visibleAccounts]
  );

  const contentTypeData = useMemo(
    () => CONTENT_TYPES.map((type) => aggregateCompare(type, rows.filter(({ content }) => content.type === type))),
    [rows]
  );

  const allRankingRows = useMemo(() => buildContentRanking(rows), [rows]);
  const rankingRows = useMemo(
    () => [...allRankingRows].sort((a, b) => sortRankingRows(a, b, rankingSort)).slice(0, 10),
    [allRankingRows, rankingSort]
  );
  const hitBenchmark = useMemo(() => buildHitBenchmark(allRankingRows), [allRankingRows]);
  const hitItems = useMemo(() => buildHitAnalysisItems(allRankingRows, hitBenchmark).slice(0, 8), [allRankingRows, hitBenchmark]);
  const reviewedContentIds = useMemo(() => new Set(data.reviews.map((review) => review.contentId)), [data.reviews]);
  const bestPlatform = useMemo(() => [...platformData].sort((a, b) => b.views - a.views || b.followersGained - a.followersGained)[0], [platformData]);
  const bestGrowthAccount = useMemo(
    () => [...accountData].sort((a, b) => b.followersGained - a.followersGained || b.views - a.views)[0],
    [accountData]
  );
  const bestGrowthAccountEntity = useMemo(() => {
    if (!bestGrowthAccount) return null;
    return visibleAccounts.find((account) => `${account.platform}/${account.name}` === bestGrowthAccount.name) ?? null;
  }, [bestGrowthAccount, visibleAccounts]);
  const reviewCandidate = hitItems[0]?.row ?? rankingRows[0] ?? null;
  const weakContentType = useMemo(
    () => [...contentTypeData].filter((item) => item.views > 0).sort((a, b) => a.views - b.views || a.interactions - b.interactions)[0],
    [contentTypeData]
  );

  const audienceAccounts = visibleAccounts.length ? visibleAccounts : data.accounts;
  const activeAudienceAccountId = audienceAccountId || audienceAccounts[0]?.id || '';
  const selectedAudienceInsight =
    data.audienceInsights.find((insight) => insight.accountId === activeAudienceAccountId) ?? null;
  const analyticsReturnPath = buildAnalyticsReturnPath({
    query,
    range,
    customStart,
    customEnd,
    platformId,
    accountId,
    contentType,
    rankingSort
  });
  const contentLinkState = (contentId: string) => ({
    from: analyticsReturnPath,
    preserveListPosition: true,
    highlightId: contentId
  });

  useEffect(() => {
    if (!audienceAccounts.length && audienceAccountId) {
      setAudienceAccountId('');
      return;
    }
    if (audienceAccounts.length && !audienceAccounts.some((account) => account.id === audienceAccountId)) {
      setAudienceAccountId(audienceAccounts[0].id);
    }
  }, [audienceAccountId, audienceAccounts]);

  useEffect(() => {
    void refreshBackendSyncState(false);
  }, []);

  const refreshBackendSyncState = async (showMessage: boolean) => {
    if (!canUseBackendSync()) {
      if (showMessage) setSyncMessage('当前显示本地演示指标。');
      if (showMessage) feedback.info('当前为本地演示数据', '数据分析使用本地演示指标。');
      return;
    }

    setSyncLoading(true);
    try {
      const [metrics, jobs] = await Promise.all([loadBackendMetrics(), loadSyncJobs()]);
      setBackendMetrics(metrics);
      setSyncJobs(jobs);
      if (showMessage) {
        setSyncMessage(metrics.length ? `已读取服务端同步指标 ${metrics.length} 条。` : '暂未产生新的同步指标。');
        feedback.success('同步数据已读取', metrics.length ? `已读取服务端同步指标 ${metrics.length} 条。` : '暂未产生新的同步指标。');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '读取同步数据失败。';
      setSyncMessage(message);
      feedback.error('读取同步数据失败', message);
    } finally {
      setSyncLoading(false);
    }
  };

  const handleRunSync = async () => {
    if (!canUseBackendSync()) {
      setSyncMessage('当前使用本地演示数据，暂不能自动同步平台指标。');
      feedback.warning('暂不能自动同步', '你仍然可以手动记录发布结果和复盘数据。');
      return;
    }

    const targetAccountId = accountId === ALL_FILTER ? '' : accountId;
    const targetPlatformId = platformId === ALL_FILTER ? data.platforms[0]?.id ?? '' : platformId;

    if (!targetAccountId && !targetPlatformId) {
      setSyncMessage('请先选择一个平台或账号后再同步。');
      return;
    }

    setSyncLoading(true);
    setSyncMessage('');
    try {
      await createSyncJob(
        targetAccountId
          ? { dimension: 'account', accountId: targetAccountId }
          : { dimension: 'platform', platformId: targetPlatformId }
      );
      const [metrics, jobs] = await Promise.all([loadBackendMetrics(), loadSyncJobs()]);
      setBackendMetrics(metrics);
      setSyncJobs(jobs);
      setSyncMessage('同步任务已完成，指标已刷新。');
      feedback.success('同步完成', '指标已刷新。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建同步任务失败。';
      setSyncMessage(message);
      feedback.error('同步失败', message);
    } finally {
      setSyncLoading(false);
    }
  };

  const handleRetryLatestSync = async () => {
    if (!latestSyncJob) return;

    setSyncLoading(true);
    setSyncMessage('');
    try {
      await retrySyncJob(latestSyncJob.id);
      const [metrics, jobs] = await Promise.all([loadBackendMetrics(), loadSyncJobs()]);
      setBackendMetrics(metrics);
      setSyncJobs(jobs);
      setSyncMessage('同步任务已重试，Metric 已刷新。');
      feedback.success('同步重试完成', 'Metric 已刷新。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '重试同步任务失败。';
      setSyncMessage(message);
      feedback.error('重试同步失败', message);
    } finally {
      setSyncLoading(false);
    }
  };

  const handleGenerateReview = (item: HitAnalysisItem) => {
    const activeFactors = item.factors.filter((factor) => factor.active);
    const factorLabels = activeFactors.map((factor) => factor.label);
    const factorText = factorLabels.length ? factorLabels.join('、') : '核心指标表现突出';
    upsertReview(item.row.content.id, {
      title: `${item.row.content.title} 爆款复盘`,
      knowledgeType: 'hit',
      performanceLevel: PERFORMANCE_LEVELS[0],
      reason: `系统识别为爆款：${item.ruleReasons.join('；')}。主要原因字段：${factorText}。`,
      reusableExperience: `可复用经验：围绕「${factorText}」继续拆解标题、选题角度、发布时间和平台适配方式，形成同主题系列内容。`,
      nextOptimization: '下一步建议：复盘评论区高频问题，提炼二次选题，并在表现最好的平台优先做同主题延展。',
      knowledgeTags: ['爆款案例', ...factorLabels, item.row.content.type, item.row.content.category].filter(Boolean),
      makeSeries: true
    });
    feedback.success('已生成复盘草稿', `「${item.row.content.title}」已写入复盘知识库。`);
  };

  return (
    <>
      <PageHeader
        eyebrow="数据分析"
        title="数据分析中心"
        description="按时间、平台、账号和内容类型查看运营表现，快速判断哪些账号、内容和平台值得继续投入。"
      />

      <section className="panel analytics-sync-panel">
        <div>
          <p className="eyebrow">平台数据同步</p>
          <h2>{backendMetrics.length ? '当前使用服务端同步指标' : '当前使用本地演示指标'}</h2>
          <span className={`badge ${backendMetrics.length ? 'badge-green' : 'badge-blue'}`}>数据来源：{backendMetrics.length ? '服务端' : '本地演示'}</span>
          <p>
            {latestSyncJob
              ? `最近同步：${syncStatusLabel(latestSyncJob.status)} · ${formatSyncTime(latestSyncJob.finishedAt || latestSyncJob.startedAt || latestSyncJob.createdAt)}`
              : '暂无同步任务记录。你可以手动记录发布结果并进入复盘。'}
          </p>
          {latestSyncJob?.failureReason ? <p className="danger-text">失败原因：{latestSyncJob.failureReason}</p> : null}
          {syncMessage ? <p className="muted">{syncMessage}</p> : null}
        </div>
        <div className="row-actions">
          <button className="secondary-button" type="button" disabled={syncLoading} onClick={() => void refreshBackendSyncState(true)}>
            {syncLoading ? <ButtonSpinner /> : <RefreshCw size={16} />}
            读取同步数据
          </button>
          <button className="primary-button" type="button" disabled={syncLoading} onClick={handleRunSync}>
            {syncLoading ? <ButtonSpinner /> : <RefreshCw size={16} />}
            {syncLoading ? '同步中...' : '同步当前筛选'}
          </button>
          {latestSyncJob?.status === 'failed' ? (
            <button className="secondary-button danger-text" type="button" disabled={syncLoading} onClick={handleRetryLatestSync}>
              重试失败任务
            </button>
          ) : null}
        </div>
      </section>

      <section className="filter-bar analytics-filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索内容标题、栏目、标签" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="时间" value={range} options={rangeOptions} mode="chips" onChange={setRange} />
            <FilterChoiceGroup
              label="平台"
              value={platformId}
              options={platformOptions}
              mode="chips"
              onChange={(value) => {
                setPlatformId(value);
                setAccountId(ALL_FILTER);
              }}
            />
            <FilterChoiceGroup label="账号" value={accountId} options={accountOptions} mode="chips" onChange={setAccountId} />
            <FilterChoiceGroup label="类型" value={contentType} options={contentTypeOptions} mode="chips" onChange={setContentType} />
          </>
        ) : null}
        <select className={filterNavigationMode === 'chips' ? 'preference-hidden' : ''} value={range} onChange={(event) => setRange(event.target.value as RangeFilter)}>
          <option value="7d">近 7 天</option>
          <option value="30d">近 30 天</option>
          <option value="90d">近 90 天</option>
          <option value="custom">自定义</option>
        </select>
        {range === 'custom' ? (
          <div className="analytics-custom-range">
            <input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} />
            <span>至</span>
            <input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} />
          </div>
        ) : null}
        <select
          className={filterNavigationMode === 'chips' ? 'preference-hidden' : ''}
          value={platformId}
          onChange={(event) => {
            setPlatformId(event.target.value);
            setAccountId(ALL_FILTER);
          }}
        >
          <option value={ALL_FILTER}>全部平台</option>
          {data.platforms.map((platform) => (
            <option key={platform.id} value={platform.id}>
              {platform.name}
            </option>
          ))}
        </select>
        <select className={filterNavigationMode === 'chips' ? 'preference-hidden' : ''} value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value={ALL_FILTER}>全部账号</option>
          {visibleAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.platform}/{account.name}
            </option>
          ))}
        </select>
        <select className={filterNavigationMode === 'chips' ? 'preference-hidden' : ''} value={contentType} onChange={(event) => setContentType(event.target.value as SelectFilter | ContentType)}>
          <option value={ALL_FILTER}>全部内容类型</option>
          {CONTENT_TYPES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </section>

      <MetricCards totals={totals} averageEngagementRate={averageEngagementRate} />

      <section className="analytics-conclusion-grid">
        <ConclusionCard
          icon={<Award size={18} />}
          label="表现最佳平台"
          title={bestPlatform?.name ?? '暂无数据'}
          description={`${formatMetricNumber(bestPlatform?.views ?? 0)} 播放/阅读，+${formatMetricNumber(bestPlatform?.followersGained ?? 0)} 涨粉`}
        />
        <ConclusionCard
          icon={<TrendingUp size={18} />}
          label="涨粉最高账号"
          title={bestGrowthAccount?.name ?? '暂无数据'}
          description={`近筛选范围 +${formatMetricNumber(bestGrowthAccount?.followersGained ?? 0)} 粉`}
          to={bestGrowthAccountEntity ? '/accounts' : undefined}
          state={bestGrowthAccountEntity ? { restoreAccountList: true, highlightId: bestGrowthAccountEntity.id, from: `${location.pathname}${location.search}` } : undefined}
        />
        <ConclusionCard
          icon={<Award size={18} />}
          label="最值得复盘内容"
          title={reviewCandidate?.content.title ?? '暂无数据'}
          description={reviewCandidate ? `${formatMetricNumber(reviewCandidate.views)} 播放/阅读，互动率 ${formatRate(reviewCandidate.engagementRate)}` : '筛选范围暂无内容数据'}
          to={reviewCandidate ? `/contents/${reviewCandidate.content.id}` : undefined}
          state={reviewCandidate ? contentLinkState(reviewCandidate.content.id) : undefined}
        />
        <ConclusionCard
          icon={<AlertTriangle size={18} />}
          label="需要调整的内容类型"
          title={weakContentType?.name ?? '暂无数据'}
          description={weakContentType ? `当前仅 ${formatMetricNumber(weakContentType.views)} 播放/阅读，可检查选题或平台匹配` : '暂无可比较的内容类型'}
        />
      </section>

      <section className="analytics-first-screen">
        <AccountTrendChart data={trendData} />
      </section>

      <section className="analytics-compare-grid">
        <PlatformCompareChart title="平台对比" description="判断不同平台的流量、互动和涨粉表现。" data={platformData} />
        <PlatformCompareChart title="账号对比" description="对比账号矩阵中各账号的阶段表现。" data={accountData} />
        <PlatformCompareChart title="内容类型对比" description="查看图文、短视频、长视频等内容形态的产出效果。" data={contentTypeData} />
      </section>

      <section className="analytics-ranking-section">
        <div className="analytics-ranking-sort">
          <span>排行榜排序</span>
          <select value={rankingSort} onChange={(event) => setRankingSort(event.target.value as RankingSort)}>
            <option value="viewsDesc">按播放/阅读</option>
            <option value="engagementDesc">按互动率</option>
            <option value="favoritesDesc">按收藏率</option>
            <option value="sharesDesc">按转发率</option>
            <option value="conversionDesc">按转化率</option>
          </select>
        </div>
        <ContentRankingTable
          rows={rankingRows}
          title={rankingTitle(rankingSort)}
          getContentLinkState={(content) => contentLinkState(content.id)}
        />
      </section>

      <section className="analytics-hit-summary-section">
        <HitAnalysisSummary items={hitItems} onOpen={() => setHitDrawerOpen(true)} />
      </section>

      <section className="analytics-audience-section">
        <AudienceInsightPanel
          accounts={audienceAccounts}
          insight={selectedAudienceInsight}
          selectedAccountId={activeAudienceAccountId}
          onSelectAccount={setAudienceAccountId}
        />
      </section>

      {hitDrawerOpen ? (
        <div className="modal-backdrop" onClick={() => setHitDrawerOpen(false)}>
          <section className="modal-panel analytics-hit-drawer" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="eyebrow">爆款分析</p>
                <h2>值得展开复盘的内容</h2>
                <span className="modal-subtitle">当前按播放/阅读、互动率和收藏率相对均值做本地规则识别。</span>
              </div>
              <button className="icon-button" type="button" onClick={() => setHitDrawerOpen(false)} aria-label="关闭爆款分析">
                <X size={18} />
              </button>
            </div>
            <HitAnalysisPanel
              items={hitItems}
              reviewedContentIds={reviewedContentIds}
              onGenerateReview={handleGenerateReview}
              getContentLinkState={contentLinkState}
            />
          </section>
        </div>
      ) : null}
    </>
  );
}

function HitAnalysisSummary({ items, onOpen }: { items: HitAnalysisItem[]; onOpen: () => void }) {
  const topItem = items[0];

  return (
    <article className="panel analytics-hit-summary-card">
      <div>
        <p className="eyebrow">爆款分析</p>
        <h2>{topItem ? `发现 ${items.length} 条值得复盘的爆款内容` : '暂未发现达到阈值的爆款内容'}</h2>
        <p>
          {topItem
            ? `当前最值得复盘：${topItem.row.content.title}，播放/阅读 ${formatMetricNumber(topItem.row.views)}，互动率 ${formatRate(topItem.row.engagementRate)}。`
            : '继续积累数据后，这里会自动识别高播放、高互动或高收藏内容。'}
        </p>
      </div>
      <button className="primary-button" type="button" onClick={onOpen} disabled={!items.length}>
        <Flame size={16} />
        打开爆款窗口
      </button>
    </article>
  );
}

function ConclusionCard({
  icon,
  label,
  title,
  description,
  to,
  state
}: {
  icon: ReactNode;
  label: string;
  title: string;
  description: string;
  to?: string;
  state?: Record<string, unknown>;
}) {
  const content = (
    <article className={`analytics-conclusion-card ${to ? 'analytics-conclusion-card-clickable' : ''}`}>
      <span>{icon}</span>
      <div>
        <small>{label}</small>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </article>
  );
  return to ? <Link to={to} state={state}>{content}</Link> : content;
}

interface AnalyticsReturnState {
  query: string;
  range: RangeFilter;
  customStart: string;
  customEnd: string;
  platformId: string;
  accountId: string;
  contentType: string;
  rankingSort: RankingSort;
}

function buildAnalyticsReturnPath(state: AnalyticsReturnState) {
  const params = new URLSearchParams();
  if (state.query) params.set('q', state.query);
  params.set('range', state.range);
  if (state.range === 'custom') {
    params.set('start', state.customStart);
    params.set('end', state.customEnd);
  }
  if (state.platformId !== ALL_FILTER) params.set('platformId', state.platformId);
  if (state.accountId !== ALL_FILTER) params.set('accountId', state.accountId);
  if (state.contentType !== ALL_FILTER) params.set('contentType', state.contentType);
  params.set('rankingSort', state.rankingSort);
  return `/analytics?${params.toString()}`;
}

function readRangeFilter(value: string | null): RangeFilter | null {
  return value === '7d' || value === '30d' || value === '90d' || value === 'custom' ? value : null;
}

function readContentType(value: string | null): SelectFilter | ContentType | null {
  if (!value) return null;
  if (value === ALL_FILTER) return ALL_FILTER;
  return CONTENT_TYPES.includes(value as ContentType) ? (value as ContentType) : null;
}

function readRankingSort(value: string | null): RankingSort | null {
  if (
    value === 'viewsDesc' ||
    value === 'engagementDesc' ||
    value === 'favoritesDesc' ||
    value === 'sharesDesc' ||
    value === 'conversionDesc'
  ) {
    return value;
  }
  return null;
}

function buildAccountMetricContent(metric: Metric, account: Account | null): Content {
  const title = account ? `${account.platform}/${account.name} 账号同步数据` : '未绑定账号同步数据';

  return {
    id: `account-metric-${metric.id}`,
    topicId: '',
    title,
    status: 'tracking',
    type: '其他',
    accountIds: metric.accountId ? [metric.accountId] : [],
    category: '账号同步',
    tags: ['后端同步'],
    priority: '中',
    plannedPublishAt: '',
    actualPublishAt: '',
    publishUrl: '',
    script: '',
    coverNote: '',
    productionNote: '',
    createdAt: metric.recordedAt,
    updatedAt: metric.recordedAt,
    remark: '由后端同步任务写入的账号级 Metric。'
  };
}

function syncStatusLabel(status: SyncJob['status']) {
  if (status === 'success') return '同步成功';
  if (status === 'running') return '同步中';
  if (status === 'failed') return '同步失败';
  if (status === 'cancelled') return '已取消';
  return '等待同步';
}

function formatSyncTime(value: string) {
  if (!value) return '暂无时间';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '暂无时间';
  return date.toLocaleString('zh-CN', { hour12: false });
}

function buildContentRanking(rows: MetricRow[]): ContentRankingRow[] {
  const grouped = new Map<string, MetricRow[]>();
  rows.forEach((row) => {
    const list = grouped.get(row.content.id) ?? [];
    list.push(row);
    grouped.set(row.content.id, list);
  });
  return Array.from(grouped.values()).map((groupRows) => {
    const content = groupRows[0].content;
    const totals = aggregateRows(groupRows);
    return {
      content,
      ...totals,
      engagementRate: safeRate(totalInteractions(totals), totals.views),
      conversionRate: safeRate(totals.conversion, totals.views),
      favoriteRate: safeRate(totals.favorites, totals.views),
      shareRate: safeRate(totals.shares, totals.views)
    };
  });
}

function buildHitBenchmark(rows: ContentRankingRow[]): HitBenchmark {
  if (!rows.length) {
    return { averageViews: 0, averageEngagementRate: 0, averageFavoriteRate: 0 };
  }
  return {
    averageViews: rows.reduce((sum, row) => sum + row.views, 0) / rows.length,
    averageEngagementRate: rows.reduce((sum, row) => sum + row.engagementRate, 0) / rows.length,
    averageFavoriteRate: rows.reduce((sum, row) => sum + row.favoriteRate, 0) / rows.length
  };
}

function buildHitAnalysisItems(rows: ContentRankingRow[], benchmark: HitBenchmark): HitAnalysisItem[] {
  return rows
    .map((row) => {
      const ruleReasons = buildHitRuleReasons(row, benchmark);
      if (!ruleReasons.length) return null;
      return {
        row,
        ruleReasons,
        factors: buildHitReasonFactors(row, benchmark),
        score: buildHitScore(row, benchmark)
      };
    })
    .filter((item): item is HitAnalysisItem => Boolean(item))
    .sort((a, b) => b.score - a.score);
}

function buildHitRuleReasons(row: ContentRankingRow, benchmark: HitBenchmark) {
  const reasons: string[] = [];
  if (benchmark.averageViews > 0 && row.views > benchmark.averageViews * VIEW_HIT_MULTIPLE) {
    reasons.push(`播放/阅读高于平均值 ${VIEW_HIT_MULTIPLE} 倍`);
  }
  if (benchmark.averageEngagementRate > 0 && row.engagementRate > benchmark.averageEngagementRate * ENGAGEMENT_HIT_MULTIPLE) {
    reasons.push(`互动率高于平均值 ${ENGAGEMENT_HIT_MULTIPLE} 倍`);
  }
  if (
    benchmark.averageFavoriteRate > 0 &&
    (row.favoriteRate > benchmark.averageFavoriteRate * FAVORITE_HIT_MULTIPLE ||
      row.favoriteRate - benchmark.averageFavoriteRate >= FAVORITE_RATE_GAP)
  ) {
    reasons.push('收藏率明显高于平均值');
  }
  return reasons;
}

function buildHitReasonFactors(row: ContentRankingRow, benchmark: HitBenchmark): HitReasonFactor[] {
  const titleText = row.content.title;
  const searchText = `${row.content.title} ${row.content.category} ${row.content.tags.join(' ')} ${row.content.remark}`.toLowerCase();
  const titleAttractive = titleText.length >= 12 || /[0-9?？：:！!]/.test(titleText);
  const hotRelated = ['热点', '趋势', '爆款', '增长', '数据', '评论', '复盘', '直播'].some((word) => searchText.includes(word));
  const painClear = ['如何', '怎么', '提升', '问题', '痛点', '清单', '方法', '避免', '低'].some((word) => searchText.includes(word));
  const publishTimeReasonable = isPublishTimeReasonable(row.content.actualPublishAt || row.content.plannedPublishAt);
  const platformFitHigh =
    row.content.accountIds.length > 0 &&
    (row.views >= benchmark.averageViews || row.engagementRate >= benchmark.averageEngagementRate || row.favoriteRate >= benchmark.averageFavoriteRate);
  return [
    { label: '标题吸引力', active: titleAttractive, detail: titleAttractive ? '标题长度、数字或疑问表达更容易触发点击。' : '标题还可以进一步增强具体收益点。' },
    { label: '热点相关', active: hotRelated, detail: hotRelated ? '内容与增长、数据、评论、直播或复盘等高关注话题相关。' : '暂未识别到明显热点线索。' },
    { label: '痛点明确', active: painClear, detail: painClear ? '标题或标签中包含明确问题、方法或提升方向。' : '痛点表达还可以更直接。' },
    { label: '发布时间合理', active: publishTimeReasonable, detail: publishTimeReasonable ? '发布时间落在常见浏览高峰段。' : '发布时间不在高峰段，后续可继续测试。' },
    { label: '平台匹配度高', active: platformFitHigh, detail: platformFitHigh ? '该内容在已绑定账号上的指标高于筛选均值。' : '平台适配度需要继续验证。' }
  ];
}

function buildHitScore(row: ContentRankingRow, benchmark: HitBenchmark) {
  const viewScore = benchmark.averageViews ? row.views / benchmark.averageViews : 0;
  const engagementScore = benchmark.averageEngagementRate ? row.engagementRate / benchmark.averageEngagementRate : 0;
  const favoriteScore = benchmark.averageFavoriteRate ? row.favoriteRate / benchmark.averageFavoriteRate : 0;
  return viewScore * 35 + engagementScore * 35 + favoriteScore * 30;
}

function sortRankingRows(a: ContentRankingRow, b: ContentRankingRow, sortBy: RankingSort) {
  if (sortBy === 'engagementDesc') return b.engagementRate - a.engagementRate;
  if (sortBy === 'favoritesDesc') return b.favoriteRate - a.favoriteRate;
  if (sortBy === 'sharesDesc') return b.shareRate - a.shareRate;
  if (sortBy === 'conversionDesc') return b.conversionRate - a.conversionRate;
  return b.views - a.views;
}

function rankingTitle(sortBy: RankingSort) {
  if (sortBy === 'engagementDesc') return '互动率最高的内容';
  if (sortBy === 'favoritesDesc') return '收藏率最高的内容';
  if (sortBy === 'sharesDesc') return '转发率最高的内容';
  if (sortBy === 'conversionDesc') return '转化率最高的内容';
  return '播放/阅读最高的内容';
}

function aggregateCompare(name: string, rows: MetricRow[]): ComparePoint {
  const totals = aggregateRows(rows);
  return {
    name,
    views: totals.views,
    interactions: totalInteractions(totals),
    followersGained: totals.followersGained,
    conversion: totals.conversion
  };
}

function aggregateRows(rows: MetricRow[]): MetricTotals {
  return rows.reduce(
    (sum, row) => ({
      views: sum.views + row.metric.views,
      likes: sum.likes + row.metric.likes,
      comments: sum.comments + row.metric.comments,
      favorites: sum.favorites + row.metric.favorites,
      shares: sum.shares + row.metric.shares,
      followersGained: sum.followersGained + row.metric.followersGained,
      conversion: sum.conversion + row.metric.conversion
    }),
    emptyTotals
  );
}

function metricInteractions(metric: Metric) {
  return metric.likes + metric.comments + metric.favorites + metric.shares;
}

function totalInteractions(totals: MetricTotals) {
  return totals.likes + totals.comments + totals.favorites + totals.shares;
}

function safeRate(numerator: number, denominator: number) {
  return denominator > 0 ? numerator / denominator : 0;
}

function formatMetricNumber(value: number) {
  return new Intl.NumberFormat('zh-CN', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value);
}

function formatRate(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function isInRange(value: string, range: RangeFilter, customStart: string, customEnd: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  if (range === 'custom') {
    const start = customStart ? new Date(`${customStart}T00:00:00`) : null;
    const end = customEnd ? new Date(`${customEnd}T23:59:59`) : null;
    return (!start || date.getTime() >= start.getTime()) && (!end || date.getTime() <= end.getTime());
  }
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const start = new Date();
  start.setDate(start.getDate() - days);
  start.setHours(0, 0, 0, 0);
  return date.getTime() >= start.getTime();
}

function isPublishTimeReasonable(value: string) {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const hour = date.getHours();
  return (hour >= 7 && hour <= 10) || (hour >= 12 && hour <= 13) || (hour >= 18 && hour <= 22);
}

function getDateInputValue(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
