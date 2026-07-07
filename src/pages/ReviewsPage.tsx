import { BookOpen, CheckCircle2, FileText, Lightbulb, Search, TrendingDown, Trophy, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { PageHeader } from '../components/PageHeader';
import { ReviewCard } from '../components/reviews/ReviewCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { ButtonSpinner, useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { REVIEW_TYPE_LABELS, REVIEW_TYPES, type Content, type Metric, type Review, type ReviewType } from '../types';
import { formatDateTime } from '../utils/date';

const reviewIcons: Record<ReviewType, typeof Trophy> = {
  hit: Trophy,
  failure: TrendingDown,
  experience: Lightbulb,
  sop: BookOpen
};

type ReviewSort = 'updatedDesc' | 'createdDesc' | 'titleAsc' | 'typeAsc';
type ReviewView = 'all' | ReviewType | 'series';

interface ReviewedContent {
  content: Content;
  review: Review;
}

interface PendingReviewItem {
  content: Content;
  reason: string;
  priority: '高' | '中' | '低';
}

export function ReviewsPage() {
  const location = useLocation();
  const currentPath = `${location.pathname}${location.search}`;
  const navigationState = location.state as { restoreListPosition?: boolean; highlightId?: string } | null;
  const { data, upsertReview } = useAppData();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.reviews;
  const { getAccountNames, getReview, hasReview } = useContentMeta();
  const [query, setQuery] = useState('');
  const [reviewView, setReviewView] = useState<ReviewView>('all');
  const [platformId, setPlatformId] = useState('全部');
  const [accountId, setAccountId] = useState('全部');
  const [sortBy, setSortBy] = useState<ReviewSort>('updatedDesc');
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [generatingReviewId, setGeneratingReviewId] = useState('');
  const [pendingOpenReviewContentId, setPendingOpenReviewContentId] = useState('');
  const visibleAccounts = data.accounts.filter((account) => platformId === '全部' || account.platformId === platformId);
  const platformOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部平台' },
    ...data.platforms.map((platform) => ({ value: platform.id, label: platform.name }))
  ];
  const accountOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部账号' },
    ...visibleAccounts.map((account) => ({ value: account.id, label: `${account.platform}/${account.name}` }))
  ];
  const sortOptions: FilterChoiceOption<ReviewSort>[] = [
    { value: 'updatedDesc', label: '按最近更新排序' },
    { value: 'createdDesc', label: '按创建时间排序' },
    { value: 'titleAsc', label: '按标题排序' },
    { value: 'typeAsc', label: '按知识类型排序' }
  ];

  useLayoutEffect(() => {
    if (!navigationState?.restoreListPosition) return;
    const frame = window.requestAnimationFrame(() => {
      const target = navigationState.highlightId
        ? document.querySelector<HTMLElement>(`[data-review-content-id="${navigationState.highlightId}"]`)
        : null;
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'auto' });
        target.classList.add('navigation-highlight');
        window.setTimeout(() => target.classList.remove('navigation-highlight'), 2200);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [navigationState?.highlightId, navigationState?.restoreListPosition]);

  useEffect(() => {
    if (!pendingOpenReviewContentId) return;
    const review = getReview(pendingOpenReviewContentId);
    if (!review) return;
    setSelectedReview(review);
    setPendingOpenReviewContentId('');
  }, [getReview, pendingOpenReviewContentId]);

  const reviewedContents = useMemo<ReviewedContent[]>(
    () =>
      data.contents
        .map((content) => ({ content, review: getReview(content.id) }))
        .filter((item): item is ReviewedContent => Boolean(item.review)),
    [data.contents, getReview]
  );

  const filteredReviews = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return reviewedContents
      .filter(({ content, review }) => {
        const matchView = matchReviewView(review, reviewView);
        const matchPlatform =
          platformId === '全部' ||
          content.accountIds.some((id) => data.accounts.find((account) => account.id === id)?.platformId === platformId);
        const matchAccount = accountId === '全部' || content.accountIds.includes(accountId);
        const matchKeyword =
          !keyword ||
          content.title.toLowerCase().includes(keyword) ||
          review.title.toLowerCase().includes(keyword) ||
          review.reason.toLowerCase().includes(keyword) ||
          review.reusableExperience.toLowerCase().includes(keyword) ||
          review.nextOptimization.toLowerCase().includes(keyword) ||
          review.knowledgeTags.join(',').toLowerCase().includes(keyword);
        return matchView && matchPlatform && matchAccount && matchKeyword;
      })
      .sort((a, b) => sortReviews(a, b, sortBy));
  }, [accountId, data.accounts, platformId, query, reviewedContents, reviewView, sortBy]);

  const pendingReviewItems = useMemo(
    () => buildPendingReviewItems(data.contents, data.metrics, (contentId) => hasReview(contentId)).slice(0, 10),
    [data.contents, data.metrics, hasReview]
  );
  const reusableCount = reviewedContents.filter((item) => item.review?.reusableExperience.trim()).length;
  const seriesCount = reviewedContents.filter((item) => item.review?.makeSeries).length;
  const sopCount = reviewedContents.filter((item) => item.review?.knowledgeType === 'sop').length;
  const selectedContent = selectedReview ? data.contents.find((content) => content.id === selectedReview.contentId) ?? null : null;
  const contentLinkState = (contentId: string) => ({
    from: currentPath,
    restoreListPosition: true,
    highlightId: contentId
  });
  const scrollToPendingQueue = () => {
    document.getElementById('review-pending-panel')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const handleGeneratePendingReview = (item: PendingReviewItem) => {
    if (generatingReviewId) return;
    setGeneratingReviewId(item.content.id);
    window.setTimeout(() => {
      upsertReview(item.content.id, {
        title: `${item.content.title} 复盘草稿`,
        knowledgeType: item.priority === '高' ? 'hit' : 'experience',
        performanceLevel: item.priority === '高' ? '好于预期' : '符合预期',
        reason: item.reason,
        reusableExperience: '待补充：拆解标题、选题角度、发布时间、平台匹配和评论区反馈。',
        nextOptimization: '下一步：补齐数据观察结论，并沉淀可复用动作。',
        knowledgeTags: ['待沉淀', item.content.type, item.content.category].filter(Boolean),
        makeSeries: item.priority === '高'
      });
      setGeneratingReviewId('');
      setPendingOpenReviewContentId(item.content.id);
      feedback.success('已生成复盘草稿', `「${item.content.title}」已写入复盘知识库。`);
    }, 220);
  };

  return (
    <>
      <PageHeader
        eyebrow="复盘知识库"
        title="把发布结果沉淀成可复用经验"
        description="按爆款案例、失败案例、可复用经验和 SOP 沉淀归档复盘，让下一次创作少走弯路。"
      />

      <section className="review-summary-grid">
        <ReviewSummaryButton
          active={reviewView === 'all'}
          label="复盘记录"
          value={reviewedContents.length}
          hint="查看全部知识"
          icon={BookOpen}
          onClick={() => setReviewView('all')}
        />
        <ReviewSummaryButton
          active={false}
          label="待沉淀内容"
          value={pendingReviewItems.length}
          hint="优先生成复盘草稿"
          icon={FileText}
          onClick={scrollToPendingQueue}
        />
        <ReviewSummaryButton
          active={reviewView === 'experience'}
          label="可复用经验"
          value={reusableCount}
          hint="筛选有迁移价值的记录"
          icon={Lightbulb}
          onClick={() => setReviewView('experience')}
        />
        <ReviewSummaryButton
          active={reviewView === 'series'}
          label="适合系列化"
          value={seriesCount}
          hint="筛选可继续扩展的内容"
          icon={CheckCircle2}
          onClick={() => setReviewView('series')}
        />
        <ReviewSummaryButton
          active={reviewView === 'sop'}
          label="SOP 沉淀"
          value={sopCount}
          hint="筛选可固化流程"
          icon={FileText}
          onClick={() => setReviewView('sop')}
        />
      </section>

      <section id="review-pending-panel" className="panel review-priority-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">待沉淀队列</p>
            <h2>优先把值得复用的内容变成知识</h2>
            <p className="muted">按数据表现、内容状态和发布时间自动排序，先处理高价值内容。</p>
          </div>
        </div>
        <div className="review-pending-list">
          {pendingReviewItems.map((item) => (
            <article key={item.content.id} className="review-pending-card" data-review-content-id={item.content.id}>
              <div className="review-pending-main">
                <div>
                  <StatusBadge status={item.content.status} />
                  <span className={`badge ${item.priority === '高' ? 'badge-orange' : item.priority === '中' ? 'badge-yellow' : 'badge-green'}`}>
                    {item.priority}优先级
                  </span>
                  <span className="badge badge-gray">{item.priority === '高' ? '建议沉淀为爆款案例' : '建议沉淀为可复用经验'}</span>
                </div>
                <strong>{item.content.title}</strong>
                <p>{item.reason}</p>
                <small>{getAccountNames(item.content)} · {formatDateTime(item.content.actualPublishAt || item.content.plannedPublishAt)}</small>
              </div>
              <div className="row-actions button-stack">
                <button className="primary-button" type="button" disabled={generatingReviewId === item.content.id} onClick={() => handleGeneratePendingReview(item)}>
                  {generatingReviewId === item.content.id ? <ButtonSpinner /> : null}
                  {generatingReviewId === item.content.id ? '生成中' : '生成复盘草稿'}
                </button>
                <Link className="text-link" to={`/analytics?q=${encodeURIComponent(item.content.title)}`}>
                  查看数据
                </Link>
              </div>
            </article>
          ))}
          {!pendingReviewItems.length ? <p className="muted">当前没有待复盘内容。</p> : null}
        </div>
      </section>

      <section className="filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索复盘标题、经验、标签" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup
              label="平台"
              value={platformId}
              options={platformOptions}
              mode="chips"
              onChange={(value) => {
                setPlatformId(value);
                setAccountId('全部');
              }}
            />
            <FilterChoiceGroup label="账号" value={accountId} options={accountOptions} mode="chips" onChange={setAccountId} />
            <FilterChoiceGroup label="排序" value={sortBy} options={sortOptions} mode="chips" onChange={setSortBy} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select
          value={platformId}
          onChange={(event) => {
            setPlatformId(event.target.value);
            setAccountId('全部');
          }}
        >
          <option value="全部">全部平台</option>
          {data.platforms.map((platform) => (
            <option key={platform.id} value={platform.id}>
              {platform.name}
            </option>
          ))}
        </select>
        <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="全部">全部账号</option>
          {visibleAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.platform}/{account.name}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as ReviewSort)}>
          <option value="updatedDesc">按最近更新排序</option>
          <option value="createdDesc">按创建时间排序</option>
          <option value="titleAsc">按标题排序</option>
          <option value="typeAsc">按知识类型排序</option>
        </select>
          </>
        ) : null}
      </section>

      <section className="panel review-library-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">知识索引</p>
            <h2>{getReviewViewTitle(reviewView)}</h2>
            <p className="muted">{getReviewViewDescription(reviewView)} 列表只展示结论和标签，完整正文统一在二级抽屉中查看。</p>
          </div>
        </div>
        <div className="review-view-tabs">
          <button className={reviewView === 'all' ? 'active' : ''} type="button" onClick={() => setReviewView('all')}>
            全部
          </button>
          {REVIEW_TYPES.map((item) => {
            const Icon = reviewIcons[item];
            return (
              <button key={item} className={reviewView === item ? 'active' : ''} type="button" onClick={() => setReviewView(item)}>
                <Icon size={15} />
                {REVIEW_TYPE_LABELS[item]}
              </button>
            );
          })}
          <button className={reviewView === 'series' ? 'active' : ''} type="button" onClick={() => setReviewView('series')}>
            <CheckCircle2 size={15} />
            适合系列化
          </button>
        </div>

        {!filteredReviews.length ? (
          <div className="empty-state material-empty-state">
            <BookOpen size={26} />
            <strong>暂无符合条件的复盘记录</strong>
            <p>可以调整搜索条件，或从已发布内容的详情页补充复盘，沉淀为知识库记录。</p>
            <Link className="primary-button" to="/contents?status=to_review">
              去写复盘
            </Link>
          </div>
        ) : (
          <div className="review-library-list">
            {filteredReviews.map(({ content, review }) => (
              <ReviewCard
                key={review.id}
                content={content}
                review={review}
                accountNames={getAccountNames(content)}
                contentLinkState={contentLinkState(content.id)}
                onOpen={setSelectedReview}
              />
            ))}
          </div>
        )}
      </section>

      {selectedReview && selectedContent ? (
        <ReviewDetailDrawer
          review={selectedReview}
          content={selectedContent}
          accountNames={getAccountNames(selectedContent)}
          metric={data.metrics.find((metric) => metric.contentId === selectedContent.id)}
          contentLinkState={contentLinkState(selectedContent.id)}
          onClose={() => setSelectedReview(null)}
        />
      ) : null}
    </>
  );
}

function ReviewSummaryButton({
  active,
  label,
  value,
  hint,
  icon: Icon,
  onClick
}: {
  active: boolean;
  label: string;
  value: number;
  hint: string;
  icon: typeof BookOpen;
  onClick: () => void;
}) {
  return (
    <button className={active ? 'review-summary-button active' : 'review-summary-button'} type="button" onClick={onClick}>
      <span className="stat-icon">
        <Icon size={18} />
      </span>
      <span>
        <small>{label}</small>
        <strong>{value}</strong>
        <em>{hint}</em>
      </span>
    </button>
  );
}

function ReviewDetailDrawer({
  review,
  content,
  accountNames,
  metric,
  contentLinkState,
  onClose
}: {
  review: Review;
  content: Content;
  accountNames: string;
  metric?: Metric;
  contentLinkState: Record<string, unknown>;
  onClose: () => void;
}) {
  const conclusion = getReviewConclusion(review);
  const metricStats = metric
    ? [
        { label: '播放/阅读', value: metric.views },
        { label: '点赞', value: metric.likes },
        { label: '评论', value: metric.comments },
        { label: '收藏', value: metric.favorites },
        { label: '转发', value: metric.shares },
        { label: '涨粉', value: metric.followersGained }
      ]
    : [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <aside className="modal-panel review-detail-drawer" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{REVIEW_TYPE_LABELS[review.knowledgeType]}</p>
            <h2>{review.title || content.title}</h2>
            <span className="modal-subtitle">{accountNames} · {formatDateTime(review.updatedAt || review.createdAt)}</span>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭复盘详情">
            <X size={18} />
          </button>
        </div>
        <div className="review-detail-body">
          <section className="review-detail-hero">
            <small>核心结论</small>
            <strong>{conclusion}</strong>
            <div className="tag-list">
              <span className="badge badge-purple">{REVIEW_TYPE_LABELS[review.knowledgeType]}</span>
              <span className={review.makeSeries ? 'badge badge-green' : 'badge badge-gray'}>{review.makeSeries ? '适合系列化' : '单篇经验'}</span>
              <span className="badge badge-gray">{review.performanceLevel}</span>
            </div>
          </section>

          <div className="review-detail-section-grid">
            <section>
              <small>对应内容</small>
              <strong>{content.title}</strong>
            </section>
            <section>
              <small>账号与时间</small>
              <strong>{accountNames}</strong>
              <p>{formatDateTime(review.updatedAt || review.createdAt)}</p>
            </section>
          </div>

          <section>
            <small>发布数据</small>
            {metric ? (
              <div className="review-metric-grid">
                {metricStats.map((item) => (
                  <span key={item.label} className="review-metric-card">
                    <small>{item.label}</small>
                    <strong>{item.value}</strong>
                  </span>
                ))}
              </div>
            ) : (
              <p>暂无数据记录，可先在内容详情或数据分析中补充。</p>
            )}
          </section>
          <section>
            <small>表现原因</small>
            <p>{review.reason || '暂未填写。'}</p>
          </section>
          <section>
            <small>可复用经验</small>
            <p>{review.reusableExperience || '暂未填写。'}</p>
          </section>
          <section>
            <small>下一步优化</small>
            <p>{review.nextOptimization || '暂未填写。'}</p>
          </section>
          <section>
            <small>标签</small>
            <div className="tag-list">
              {review.knowledgeTags.map((tag) => (
                <span key={tag} className="badge badge-gray">
                  {tag}
                </span>
              ))}
              {review.makeSeries ? <span className="badge badge-green">适合系列化</span> : null}
            </div>
          </section>
        </div>
        <div className="modal-actions">
          <Link className="secondary-button" to={`/analytics?q=${encodeURIComponent(content.title)}`}>
            查看数据
          </Link>
          <Link className="secondary-button" to={`/contents/${content.id}`} state={contentLinkState}>
            查看内容详情
          </Link>
          <button className="primary-button" type="button" onClick={onClose}>
            关闭
          </button>
        </div>
      </aside>
    </div>
  );
}

function matchReviewView(review: Review, reviewView: ReviewView) {
  if (reviewView === 'all') return true;
  if (reviewView === 'series') return review.makeSeries;
  return review.knowledgeType === reviewView;
}

function getReviewConclusion(review: Review) {
  return review.reusableExperience || review.reason || review.nextOptimization || '这条复盘还没有形成明确结论，建议先补充原因和可复用经验。';
}

function getReviewViewTitle(reviewView: ReviewView) {
  if (reviewView === 'all') return '全部复盘';
  if (reviewView === 'series') return '适合系列化';
  return REVIEW_TYPE_LABELS[reviewView];
}

function getReviewViewDescription(reviewView: ReviewView) {
  if (reviewView === 'all') return '按最近更新查看所有知识记录。';
  if (reviewView === 'series') return '优先查看可以继续扩展成系列内容的经验。';
  return `当前仅展示${REVIEW_TYPE_LABELS[reviewView]}。`;
}

function buildPendingReviewItems(contents: Content[], metrics: Metric[], hasReview: (contentId: string) => boolean): PendingReviewItem[] {
  const averageViews = metrics.length ? metrics.reduce((sum, metric) => sum + metric.views, 0) / metrics.length : 0;
  return contents
    .filter((content) => !hasReview(content.id))
    .map((content) => {
      const metric = metrics.find((item) => item.contentId === content.id);
      const reason = buildPendingReason(content, metric, averageViews);
      if (!reason) return null;
      return {
        content,
        reason: reason.reason,
        priority: reason.priority
      };
    })
    .filter((item): item is PendingReviewItem => Boolean(item))
    .sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority) || dateTime(b.content.actualPublishAt || b.content.plannedPublishAt) - dateTime(a.content.actualPublishAt || a.content.plannedPublishAt));
}

function buildPendingReason(content: Content, metric: Metric | undefined, averageViews: number): Pick<PendingReviewItem, 'reason' | 'priority'> | null {
  if (metric && averageViews > 0 && metric.views >= averageViews * 2) {
    return { reason: `播放/阅读达到 ${metric.views}，明显高于平均值，建议沉淀为爆款或系列经验。`, priority: '高' };
  }
  if (content.status === 'to_review') {
    return { reason: '内容已进入待复盘状态，需要补充表现原因和下一步优化。', priority: '中' };
  }
  if (content.status === 'tracking') {
    return { reason: '内容正在数据跟踪阶段，适合形成阶段性观察。', priority: '中' };
  }
  if (content.actualPublishAt || content.status === 'published') {
    return { reason: '已发布但尚未沉淀复盘，建议补充一条可复用经验。', priority: '低' };
  }
  return null;
}

function priorityWeight(priority: PendingReviewItem['priority']) {
  if (priority === '高') return 3;
  if (priority === '中') return 2;
  return 1;
}

function sortReviews(a: ReviewedContent, b: ReviewedContent, sortBy: ReviewSort) {
  if (sortBy === 'createdDesc') return new Date(b.review.createdAt).getTime() - new Date(a.review.createdAt).getTime();
  if (sortBy === 'titleAsc') return a.review.title.localeCompare(b.review.title, 'zh-CN');
  if (sortBy === 'typeAsc') return REVIEW_TYPE_LABELS[a.review.knowledgeType].localeCompare(REVIEW_TYPE_LABELS[b.review.knowledgeType], 'zh-CN');
  return new Date(b.review.updatedAt).getTime() - new Date(a.review.updatedAt).getTime();
}

function dateTime(value: string) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}
