import { CalendarPlus, Database, ExternalLink, FilePlus2, Heart, Lightbulb, Search, Star, Target, TrendingUp } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { AiDraftPanel } from '../components/ai/AiDraftPanel';
import { DateTimePicker } from '../components/DateTimePicker';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { StatCard } from '../components/StatCard';
import { TopicForm } from '../components/TopicForm';
import { TopicCard, type TopicCardItem } from '../components/topics/TopicCard';
import { TopicKanban } from '../components/topics/TopicKanban';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { useContentMeta } from '../hooks/useContentMeta';
import {
  CONTENT_TYPES,
  PRIORITIES,
  TOPIC_STAGES,
  TOPIC_STAGE_LABELS,
  type Account,
  type Content,
  type ContentInput,
  type HotTopic,
  type HotTopicPlatform,
  type IdeaScore,
  type MaterialInput,
  type Platform,
  type Topic,
  type TopicInput,
  type TopicStage
} from '../types';
import {
  getHotTopics,
  HOT_TOPIC_PLATFORM_LABELS,
  HOT_TOPIC_TREND_LABELS,
  type HotTopicPlatformFilter,
  type HotTopicSort
} from '../services/hotTopicsService';
import { restoreContentListNavigation, saveContentListScroll } from '../utils/contentListNavigation';
import { formatDateTime, fromDateTimeInput, toDateTimeInputValue } from '../utils/date';
import type { FilterNavigationMode } from '../preferences/userPreferenceStorage';

type FocusFilter = '全部' | '高分选题' | '验证中' | '已暂缓';
type TopicView = 'cards' | 'board';
type TopicSort = 'scoreDesc' | 'plannedAsc' | 'updatedDesc' | 'priorityDesc' | 'titleAsc';
type TopicPageTab = 'topics' | 'hot';

interface TopicScheduleTarget {
  topic: Topic;
  content?: Content;
}

export function TopicsPage() {
  const { data, addTopic, updateTopic, deleteTopic, addContent, updateContent, deleteContent, addMaterial, updateHotTopic } = useAppData();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.topics;
  const { getAccountNames } = useContentMeta();
  const [activeTab, setActiveTab] = useState<TopicPageTab>('topics');
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState<'全部' | TopicStage>('全部');
  const [focus, setFocus] = useState<FocusFilter>('全部');
  const view = preference.contentDisplayModes.topics as TopicView;
  const [sortBy, setSortBy] = useState<TopicSort>('scoreDesc');
  const [hotQuery, setHotQuery] = useState('');
  const [hotPlatform, setHotPlatform] = useState<HotTopicPlatformFilter>('all');
  const [hotCategory, setHotCategory] = useState('all');
  const [hotSortBy, setHotSortBy] = useState<HotTopicSort>('heatDesc');
  const [editing, setEditing] = useState<Topic | null>(null);
  const [aiDraftingTopic, setAiDraftingTopic] = useState<Topic | null>(null);
  const [scheduling, setScheduling] = useState<TopicScheduleTarget | null>(null);
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const stageParam = searchParams.get('stage') ?? '';
  const currentListPath = `${location.pathname}${location.search}`;
  const navigationState = location.state as { restoreListPosition?: boolean; highlightId?: string } | null;

  useLayoutEffect(() => {
    if (!navigationState?.restoreListPosition) return;
    return restoreContentListNavigation(currentListPath, navigationState.highlightId);
  }, [currentListPath, navigationState?.highlightId, navigationState?.restoreListPosition]);

  useEffect(() => {
    if (TOPIC_STAGES.includes(stageParam as TopicStage)) {
      setStage(stageParam as TopicStage);
    } else {
      setStage('全部');
    }
  }, [stageParam]);

  const rememberListPosition = (highlightId: string) => {
    saveContentListScroll({
      path: currentListPath,
      scrollY: window.scrollY,
      highlightId
    });
  };

  const scoredTopics = useMemo(
    () =>
      data.topics.map((topic) => {
        const content = data.contents.find((item) => item.topicId === topic.id);
        const platformNames = topic.platformIds
          .map((platformId) => data.platforms.find((platform) => platform.id === platformId)?.name ?? '')
          .filter(Boolean);
        return {
          topic,
          content,
          platformNames,
          score: topic.ideaScore,
          total: getRecommendationScore(topic.ideaScore)
        };
      }),
    [data.contents, data.platforms, data.topics]
  );

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return scoredTopics
      .filter(({ topic, platformNames, total }) => {
        const matchKeyword =
          !keyword ||
          topic.title.toLowerCase().includes(keyword) ||
          topic.tags.join(',').toLowerCase().includes(keyword) ||
          topic.source.toLowerCase().includes(keyword) ||
          topic.audiencePainPoint.toLowerCase().includes(keyword) ||
          topic.targetAudience.toLowerCase().includes(keyword) ||
          topic.contentAngle.toLowerCase().includes(keyword) ||
          platformNames.join(',').toLowerCase().includes(keyword);
        const matchStage = stage === '全部' || topic.stage === stage;
        const matchFocus =
          focus === '全部' ||
          (focus === '高分选题' && total >= 12) ||
          (focus === '验证中' && topic.stage === 'validating') ||
          (focus === '已暂缓' && ['paused', 'abandoned'].includes(topic.stage));
        return matchKeyword && matchStage && matchFocus;
      })
      .sort((a, b) => sortTopics(a, b, sortBy));
  }, [focus, query, scoredTopics, sortBy, stage]);

  const hotCategories = useMemo(() => Array.from(new Set(data.hotTopics.map((hotTopic) => hotTopic.category))).filter(Boolean), [data.hotTopics]);
  const stageOptions: FilterChoiceOption<'全部' | TopicStage>[] = [
    { value: '全部', label: '全部阶段' },
    ...TOPIC_STAGES.map((item) => ({ value: item, label: TOPIC_STAGE_LABELS[item] }))
  ];
  const sortOptions: FilterChoiceOption<TopicSort>[] = [
    { value: 'scoreDesc', label: '按选题评分排序' },
    { value: 'plannedAsc', label: '按计划发布时间排序' },
    { value: 'updatedDesc', label: '按最近更新排序' },
    { value: 'priorityDesc', label: '按优先级排序' },
    { value: 'titleAsc', label: '按标题排序' }
  ];

  const filteredHotTopics = useMemo(
    () =>
      getHotTopics(data, {
        platform: hotPlatform,
        keyword: hotQuery,
        category: hotCategory,
        sortBy: hotSortBy
      }),
    [data, hotCategory, hotPlatform, hotQuery, hotSortBy]
  );

  const highScoreCount = scoredTopics.filter((item) => item.total >= 12).length;
  const validationCount = scoredTopics.filter((item) => item.topic.stage === 'validating').length;
  const scheduledCount = scoredTopics.filter((item) => item.topic.stage === 'scheduled').length;
  const pausedCount = scoredTopics.filter((item) => ['paused', 'abandoned'].includes(item.topic.stage)).length;

  const handleCreate = (input: TopicInput) => {
    const topic = addTopic(input);
    setCreating(false);
    feedback.success('选题已创建', `「${topic.title}」已加入选题库。`);
    window.setTimeout(() => highlightNavigationItem(topic.id), 30);
  };

  const handleUpdate = (input: TopicInput) => {
    if (!editing) return;
    updateTopic(editing.id, input);
    setEditing(null);
    feedback.success('选题已保存', `「${input.title}」的信息已更新。`);
    window.setTimeout(() => highlightNavigationItem(editing.id), 30);
  };

  const handleDelete = async (topic: Topic) => {
    const relatedContent = data.contents.find((content) => content.topicId === topic.id);
    const confirmed = await feedback.confirm({
      title: `删除选题「${topic.title}」？`,
      description: relatedContent
        ? '已关联的内容作品会保留，但会解除选题关联。'
        : '删除后该选题将从选题库移除。',
      details: [{ label: '关联内容', value: relatedContent ? 1 : 0 }],
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteTopic(topic.id);
    feedback.success('删除成功', `选题「${topic.title}」已删除。`);
  };

  const handleDeleteRelatedContent = async (content: Content) => {
    const confirmed = await feedback.confirm({
      title: `删除内容作品「${content.title}」？`,
      description: '相关任务、数据、发布任务和复盘会同步删除。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteContent(content.id);
    feedback.success('删除成功', `内容作品「${content.title}」已删除。`);
  };

  const updateIdeaScore = (topic: Topic, key: keyof IdeaScore, value: number) => {
    updateTopic(topic.id, {
      ideaScore: {
        ...topic.ideaScore,
        [key]: value
      }
    });
  };

  const openProduction = (topic: Topic, content?: Content) => {
    rememberListPosition(topic.id);
    const target = content ?? addContent(topicToContentInput(topic, 'todo', topic.plannedPublishAt));
    if (!content && topic.stage === 'idea') {
      updateTopic(topic.id, { stage: 'validated' });
      feedback.success('已生成内容', `「${topic.title}」已进入内容生产。`);
    } else {
      feedback.info('进入内容生产', `正在打开「${target.title}」。`);
    }
    navigate(`/contents/${target.id}`, {
      state: { from: currentListPath, preserveListPosition: true, highlightId: topic.id }
    });
  };

  const createContentFromAiDraft = (topic: Topic, patch: Partial<ContentInput>) => {
    const content = addContent({
      ...topicToContentInput(topic, 'todo', topic.plannedPublishAt),
      ...patch
    });
    if (topic.stage === 'idea') {
      updateTopic(topic.id, { stage: 'validated' });
    }
    setAiDraftingTopic(null);
    feedback.success('已采用 AI 草稿并创建内容', `「${content.title}」已进入内容生产。`);
    navigate(`/contents/${content.id}`, {
      state: { from: currentListPath, preserveListPosition: true, highlightId: topic.id }
    });
  };

  const openSchedule = (topic: Topic, content?: Content) => {
    setScheduling({ topic, content });
  };

  const handleSaveSchedule = (topic: Topic, content: Content | undefined, plannedPublishAt: string) => {
    const nextPlannedPublishAt = plannedPublishAt || defaultScheduleTime();
    const target = content ?? addContent(topicToContentInput(topic, 'scheduled', nextPlannedPublishAt));
    if (content) {
      updateContent(content.id, {
        plannedPublishAt: nextPlannedPublishAt,
        status: content.status === 'todo' ? 'scheduled' : content.status
      });
    }
    updateTopic(topic.id, { stage: 'scheduled', plannedPublishAt: nextPlannedPublishAt });
    setScheduling(null);
    feedback.success('已同步到日历', `「${target.title}」已安排到 ${formatDateTime(nextPlannedPublishAt)}。`);
    window.setTimeout(() => highlightNavigationItem(topic.id), 30);
  };

  const handleGenerateTopic = (hotTopic: HotTopic) => {
    const topic = addTopic(hotTopicToTopicInput(hotTopic, data.platforms, data.accounts));
    setActiveTab('topics');
    setEditing(topic);
    feedback.success('已生成选题', `已根据模拟热点「${hotTopic.name}」创建选题。`);
  };

  const handleToggleFavorite = (hotTopic: HotTopic) => {
    updateHotTopic(hotTopic.id, { isFavorite: !hotTopic.isFavorite });
    feedback.success(hotTopic.isFavorite ? '已取消收藏' : '已收藏热点', `「${hotTopic.name}」为模拟热点数据。`);
  };

  const handleAddHotTopicMaterial = (hotTopic: HotTopic) => {
    addMaterial(hotTopicToMaterialInput(hotTopic));
    feedback.success('已加入资料库', `热点「${hotTopic.name}」已保存为素材。`);
  };

  const handleSaveTopicMaterial = (topic: Topic) => {
    addMaterial(topicToMaterialInput(topic));
    feedback.success('已保存素材', `选题「${topic.title}」已保存到素材资料库。`);
    highlightNavigationItem(topic.id);
  };

  const handleChangeTopicStage = async (topic: Topic, nextStage: TopicStage) => {
    if (nextStage === 'abandoned') {
      const confirmed = await feedback.confirm({
        title: `确认放弃选题「${topic.title}」？`,
        description: '放弃后该选题会保留在选题库中，但不再作为近期制作对象。后续仍可重新编辑或调整阶段。',
        confirmLabel: '确认放弃',
        loadingLabel: '处理中'
      });
      if (!confirmed) return;
    }
    updateTopic(topic.id, { stage: nextStage });
    feedback.success('阶段已更新', `「${topic.title}」已变更为${TOPIC_STAGE_LABELS[nextStage]}。`);
    highlightNavigationItem(topic.id);
  };

  return (
    <>
      <PageHeader
        eyebrow="选题策划"
        title="把想法筛成真正值得做的选题"
        description="围绕目标人群、用户痛点、内容角度和适合平台判断选题价值，再生成内容进入生产流程。"
        actions={
          <button className="primary-button" type="button" onClick={() => setCreating(true)}>
            <FilePlus2 size={16} />
            新增选题
          </button>
        }
      />

      <section className="stats-grid">
        <StatCard label="高分选题" value={highScoreCount} hint="推荐优先制作" icon={Star} />
        <StatCard label="验证中" value={validationCount} hint="需要补充痛点/参考" icon={Target} />
        <StatCard label="已排期" value={scheduledCount} hint="进入发布日历" icon={CalendarPlus} />
        <StatCard label="暂缓/放弃" value={pausedCount} hint="保留但不占用精力" icon={Lightbulb} />
      </section>

      <div className="topic-tabs">
        <button className={activeTab === 'topics' ? 'active' : ''} type="button" onClick={() => setActiveTab('topics')}>
          <Lightbulb size={16} />
          选题库
        </button>
        <button className={activeTab === 'hot' ? 'active' : ''} type="button" onClick={() => setActiveTab('hot')}>
          <TrendingUp size={16} />
          热点发现
        </button>
      </div>

      {activeTab === 'topics' ? (
        <>
      <section className="filter-bar idea-filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、平台、来源、标签、痛点、人群" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="阶段" value={stage} options={stageOptions} mode="chips" onChange={setStage} />
            <FilterChoiceGroup label="排序" value={sortBy} options={sortOptions} mode="chips" onChange={setSortBy} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={stage} onChange={(event) => setStage(event.target.value as '全部' | TopicStage)}>
          <option value="全部">全部阶段</option>
          {TOPIC_STAGES.map((item) => (
            <option key={item} value={item}>
              {TOPIC_STAGE_LABELS[item]}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as TopicSort)}>
          <option value="scoreDesc">按选题评分排序</option>
          <option value="plannedAsc">按计划发布时间排序</option>
          <option value="updatedDesc">按最近更新排序</option>
          <option value="priorityDesc">按优先级排序</option>
          <option value="titleAsc">按标题排序</option>
        </select>
          </>
        ) : null}
        <div className="segmented-control">
          {(['全部', '高分选题', '验证中', '已暂缓'] as FocusFilter[]).map((item) => (
            <button key={item} className={focus === item ? 'active' : ''} type="button" onClick={() => setFocus(item)}>
              {item}
            </button>
          ))}
        </div>
      </section>

      {!filtered.length ? (
        <TopicEmptyState onCreate={() => setCreating(true)} />
      ) : view === 'cards' ? (
        <section className="idea-grid">
          {filtered.map((item) => (
            <TopicCard
              key={item.topic.id}
              item={item}
              accountNames={getAccountNames(item.topic)}
              onScoreChange={updateIdeaScore}
              onOpenProduction={openProduction}
              onOpenAiDraft={setAiDraftingTopic}
              onOpenSchedule={openSchedule}
              onSaveMaterial={handleSaveTopicMaterial}
              onChangeStage={handleChangeTopicStage}
              onEdit={setEditing}
              onDeleteTopic={handleDelete}
              onDeleteContent={handleDeleteRelatedContent}
            />
          ))}
        </section>
      ) : (
        <TopicKanban
          items={filtered}
          getAccountNames={getAccountNames}
          onOpenProduction={openProduction}
          onOpenSchedule={openSchedule}
          onSaveMaterial={handleSaveTopicMaterial}
          onChangeStage={handleChangeTopicStage}
          onEdit={setEditing}
          onDeleteTopic={handleDelete}
          onDeleteContent={handleDeleteRelatedContent}
        />
      )}
        </>
      ) : (
        <HotTopicsDiscovery
          hotTopics={filteredHotTopics}
          categories={hotCategories}
          query={hotQuery}
          platform={hotPlatform}
          category={hotCategory}
          sortBy={hotSortBy}
          filterNavigationMode={filterNavigationMode}
          onQueryChange={setHotQuery}
          onPlatformChange={setHotPlatform}
          onCategoryChange={setHotCategory}
          onSortChange={setHotSortBy}
          onGenerateTopic={handleGenerateTopic}
          onToggleFavorite={handleToggleFavorite}
          onAddMaterial={handleAddHotTopicMaterial}
        />
      )}

      {creating ? (
        <TopicForm accounts={data.accounts} platforms={data.platforms} onCancel={() => setCreating(false)} onSubmit={handleCreate} />
      ) : null}
      {editing ? (
        <TopicForm
          accounts={data.accounts}
          platforms={data.platforms}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={handleUpdate}
        />
      ) : null}
      {scheduling ? (
        <TopicScheduleDialog
          target={scheduling}
          onCancel={() => setScheduling(null)}
          onSubmit={handleSaveSchedule}
        />
      ) : null}
      {aiDraftingTopic ? (
        <AiDraftPanel
          topic={aiDraftingTopic}
          onClose={() => setAiDraftingTopic(null)}
          onCreateContent={(patch) => createContentFromAiDraft(aiDraftingTopic, patch)}
        />
      ) : null}
    </>
  );
}

interface HotTopicsDiscoveryProps {
  hotTopics: HotTopic[];
  categories: string[];
  query: string;
  platform: HotTopicPlatformFilter;
  category: string;
  sortBy: HotTopicSort;
  filterNavigationMode: FilterNavigationMode;
  onQueryChange: (value: string) => void;
  onPlatformChange: (value: HotTopicPlatformFilter) => void;
  onCategoryChange: (value: string) => void;
  onSortChange: (value: HotTopicSort) => void;
  onGenerateTopic: (hotTopic: HotTopic) => void;
  onToggleFavorite: (hotTopic: HotTopic) => void;
  onAddMaterial: (hotTopic: HotTopic) => void;
}

function HotTopicsDiscovery({
  hotTopics,
  categories,
  query,
  platform,
  category,
  sortBy,
  filterNavigationMode,
  onQueryChange,
  onPlatformChange,
  onCategoryChange,
  onSortChange,
  onGenerateTopic,
  onToggleFavorite,
  onAddMaterial
}: HotTopicsDiscoveryProps) {
  const platformOptions: FilterChoiceOption<HotTopicPlatformFilter>[] = [
    { value: 'all', label: '全部平台' },
    ...(Object.keys(HOT_TOPIC_PLATFORM_LABELS) as HotTopicPlatform[]).map((item) => ({
      value: item,
      label: HOT_TOPIC_PLATFORM_LABELS[item]
    }))
  ];
  const categoryOptions: FilterChoiceOption<string>[] = [
    { value: 'all', label: '全部分类' },
    ...categories.map((item) => ({ value: item, label: item }))
  ];
  const hotSortOptions: FilterChoiceOption<HotTopicSort>[] = [
    { value: 'heatDesc', label: '按热度排序' },
    { value: 'growthDesc', label: '按增长率排序' },
    { value: 'capturedDesc', label: '按抓取时间排序' }
  ];

  return (
    <section className="hot-topic-section">
      <div className="panel hot-topic-intro">
        <div>
          <p className="eyebrow">热点发现</p>
          <h2>从平台热榜里捕捉可转化的选题机会</h2>
          <p className="muted">当前为模拟热点数据，接入真实 API 后可自动更新。</p>
        </div>
        <span className="badge badge-blue">前端原型</span>
      </div>

      <section className="filter-bar hot-topic-filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="搜索热点名称、关键词、分类" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="平台" value={platform} options={platformOptions} mode="chips" onChange={onPlatformChange} />
            <FilterChoiceGroup label="分类" value={category} options={categoryOptions} mode="chips" onChange={onCategoryChange} />
            <FilterChoiceGroup label="排序" value={sortBy} options={hotSortOptions} mode="chips" onChange={onSortChange} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={platform} onChange={(event) => onPlatformChange(event.target.value as HotTopicPlatformFilter)}>
          <option value="all">全部平台</option>
          {(Object.keys(HOT_TOPIC_PLATFORM_LABELS) as HotTopicPlatform[]).map((item) => (
            <option key={item} value={item}>
              {HOT_TOPIC_PLATFORM_LABELS[item]}
            </option>
          ))}
        </select>
        <select value={category} onChange={(event) => onCategoryChange(event.target.value)}>
          <option value="all">全部分类</option>
          {categories.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => onSortChange(event.target.value as HotTopicSort)}>
          <option value="heatDesc">按热度排序</option>
          <option value="growthDesc">按增长率排序</option>
          <option value="capturedDesc">按抓取时间排序</option>
        </select>
          </>
        ) : null}
      </section>

      <div className="table-panel hot-topic-table-panel">
        <div className="table-scroll">
          <table className="hot-topic-table">
            <thead>
              <tr>
                <th>平台</th>
                <th>近期热点名称</th>
                <th>热度</th>
                <th>增长率</th>
                <th>相关关键词</th>
                <th>趋势状态</th>
                <th>抓取时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {hotTopics.map((hotTopic) => (
                <tr key={hotTopic.id}>
                  <td>
                    <span className="badge badge-gray">{HOT_TOPIC_PLATFORM_LABELS[hotTopic.platform]}</span>
                  </td>
                  <td>
                    <div className="table-title-cell">
                      <strong>{hotTopic.name}</strong>
                      <small>{hotTopic.category}</small>
                    </div>
                  </td>
                  <td>{formatCompactNumber(hotTopic.heat)}</td>
                  <td className={hotTopic.growthRate >= 0.18 ? 'hot-growth-strong' : ''}>{formatPercent(hotTopic.growthRate)}</td>
                  <td>
                    <div className="tag-list hot-keyword-list">
                      {hotTopic.keywords.map((keyword) => (
                        <span key={keyword}>{keyword}</span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${hotTopicTrendClass(hotTopic.trend)}`}>{HOT_TOPIC_TREND_LABELS[hotTopic.trend]}</span>
                  </td>
                  <td>{formatDateTime(hotTopic.capturedAt)}</td>
                  <td>
                    <div className="row-actions hot-topic-actions">
                      <button className="secondary-button" type="button" onClick={() => onGenerateTopic(hotTopic)}>
                        <FilePlus2 size={15} />
                        生成选题
                      </button>
                      <button className="secondary-button" type="button" onClick={() => onToggleFavorite(hotTopic)}>
                        <Heart size={15} fill={hotTopic.isFavorite ? 'currentColor' : 'none'} />
                        {hotTopic.isFavorite ? '已收藏' : '收藏热点'}
                      </button>
                      <a className="secondary-button" href={hotTopic.sourceUrl || '#'} target="_blank" rel="noreferrer">
                        <ExternalLink size={15} />
                        查看来源
                      </a>
                      <button className="secondary-button" type="button" onClick={() => onAddMaterial(hotTopic)}>
                        <Database size={15} />
                        加入资料库
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!hotTopics.length ? <p className="muted hot-topic-empty">当前筛选条件下没有热点数据。</p> : null}
        </div>
      </div>
    </section>
  );
}

function TopicScheduleDialog({
  target,
  onCancel,
  onSubmit
}: {
  target: TopicScheduleTarget;
  onCancel: () => void;
  onSubmit: (topic: Topic, content: Content | undefined, plannedPublishAt: string) => void;
}) {
  const initialTime = target.topic.plannedPublishAt || target.content?.plannedPublishAt || defaultScheduleTime();
  const [plannedPublishAt, setPlannedPublishAt] = useState(toDateTimeInputValue(initialTime));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const nextPlannedPublishAt = fromDateTimeInput(plannedPublishAt);
    onSubmit(target.topic, target.content, nextPlannedPublishAt);
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form className="modal-panel topic-schedule-dialog" onSubmit={submit} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{target.topic.plannedPublishAt ? '调整排期' : '加入日历'}</p>
            <h2>{target.topic.title}</h2>
            <span className="modal-subtitle">保存后会自动同步到发布日历和关联内容，不会跳转页面。</span>
          </div>
        </div>

        <label className="field field-wide">
          <span>计划发布时间</span>
          <DateTimePicker value={plannedPublishAt} onChange={setPlannedPublishAt} required />
        </label>

        <div className="topic-schedule-preview">
          <span>
            <small>关联内容</small>
            <strong>{target.content?.title ?? '保存后自动生成内容排期'}</strong>
          </span>
          <span>
            <small>同步结果</small>
            <strong>选题阶段变为已排期，内容计划时间同步更新</strong>
          </span>
        </div>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>
            取消
          </button>
          <button className="primary-button" type="submit">
            <CalendarPlus size={16} />
            保存排期
          </button>
        </div>
      </form>
    </div>
  );
}

function TopicEmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="panel empty-state material-empty-state">
      <Lightbulb size={26} />
      <strong>暂无符合条件的选题</strong>
      <p>可以先新增一个想法，再通过评分决定是否进入生产。</p>
      <button className="primary-button" type="button" onClick={onCreate}>
        <FilePlus2 size={16} />
        新增选题
      </button>
    </div>
  );
}

function hotTopicToTopicInput(hotTopic: HotTopic, platforms: Platform[], accounts: Account[]): TopicInput {
  const relatedPlatform = findRelatedPlatform(hotTopic.platform, platforms);
  const platformIds = relatedPlatform ? [relatedPlatform.id] : [];
  const accountIds = relatedPlatform
    ? accounts.filter((account) => account.platformId === relatedPlatform.id && account.status !== 'archived').map((account) => account.id)
    : [];
  return {
    title: `热点选题：${hotTopic.name}`,
    stage: 'idea',
    type: hotTopicContentType(hotTopic.platform),
    accountIds,
    platformIds,
    category: hotTopic.category,
    tags: hotTopic.keywords,
    priority: hotTopic.growthRate >= 0.22 ? PRIORITIES[0] : hotTopic.growthRate >= 0.14 ? PRIORITIES[1] : PRIORITIES[2],
    source: `${HOT_TOPIC_PLATFORM_LABELS[hotTopic.platform]}热点：${hotTopic.name}`,
    targetAudience: '正在关注该热点、希望获得解释、方法或行动建议的用户',
    audiencePainPoint: `用户已经在搜索或讨论「${hotTopic.name}」，但缺少清晰判断、实用步骤或可复用经验。`,
    contentAngle: `结合账号定位拆解「${hotTopic.name}」背后的趋势、痛点和可执行方法。`,
    expectedInteraction: '引导用户评论自己的经历、疑问或想看的延展角度。',
    referenceLink: hotTopic.sourceUrl,
    ideaScore: {
      audiencePain: hotTopic.growthRate >= 0.18 ? 4 : 3,
      productionDifficulty: 2,
      platformFit: relatedPlatform ? 4 : 3,
      seriesPotential: hotTopic.trend === 'rising' ? 4 : 3,
      conversionValue: 3
    },
    plannedPublishAt: defaultScheduleTime(),
    remark: `由模拟热点数据生成，热度 ${hotTopic.heat}，增长率 ${formatPercent(hotTopic.growthRate)}。`
  };
}

function hotTopicToMaterialInput(hotTopic: HotTopic): MaterialInput {
  return {
    name: `热点资料：${hotTopic.name}`,
    type: hotTopic.trend === 'rising' ? 'case' : 'link',
    tags: ['热点', HOT_TOPIC_PLATFORM_LABELS[hotTopic.platform], ...hotTopic.keywords],
    sourceUrl: hotTopic.sourceUrl,
    topicIds: [],
    contentIds: [],
    remark: `来自${HOT_TOPIC_PLATFORM_LABELS[hotTopic.platform]}的模拟热点数据，热度 ${hotTopic.heat}，增长率 ${formatPercent(hotTopic.growthRate)}。`
  };
}

function topicToMaterialInput(topic: Topic): MaterialInput {
  return {
    name: `选题资料：${topic.title}`,
    type: '选题资料',
    tags: ['可做选题', ...topic.tags],
    sourceUrl: topic.referenceLink,
    topicIds: [topic.id],
    contentIds: [],
    remark: [topic.targetAudience, topic.audiencePainPoint, topic.contentAngle].filter(Boolean).join('\n')
  };
}

function topicToContentInput(topic: Topic, status: ContentInput['status'], plannedPublishAt: string): ContentInput {
  return {
    topicId: topic.id,
    title: topic.title,
    status,
    type: topic.type,
    accountIds: topic.accountIds,
    category: topic.category,
    tags: topic.tags,
    priority: topic.priority,
    plannedPublishAt,
    actualPublishAt: '',
    publishUrl: '',
    script: '',
    coverNote: '',
    productionNote: '',
    remark: topic.remark
  };
}

function defaultScheduleTime() {
  const next = new Date();
  next.setHours(20, 0, 0, 0);
  return next.toISOString();
}

function findRelatedPlatform(platform: HotTopicPlatform, platforms: Platform[]) {
  const aliases: Record<HotTopicPlatform, string[]> = {
    baidu: [],
    weibo: [],
    xiaohongshu: ['xiaohongshu', 'xhs'],
    douyin: ['douyin'],
    bilibili: ['bilibili', 'bili']
  };
  return platforms.find((item) => aliases[platform].includes(item.code));
}

function hotTopicContentType(platform: HotTopicPlatform) {
  if (platform === 'douyin' || platform === 'xiaohongshu') return CONTENT_TYPES[1];
  if (platform === 'bilibili') return CONTENT_TYPES[2];
  return CONTENT_TYPES[0];
}

function hotTopicTrendClass(trend: HotTopic['trend']) {
  if (trend === 'rising') return 'badge-green';
  if (trend === 'falling') return 'badge-orange';
  return 'badge-blue';
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat('zh-CN', {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function getRecommendationScore(score: IdeaScore) {
  return score.audiencePain + score.platformFit + score.seriesPotential + score.conversionValue - score.productionDifficulty;
}

function sortTopics(a: TopicCardItem, b: TopicCardItem, sortBy: TopicSort) {
  if (sortBy === 'plannedAsc') return optionalDateTime(a.topic.plannedPublishAt) - optionalDateTime(b.topic.plannedPublishAt);
  if (sortBy === 'updatedDesc') return new Date(b.topic.updatedAt).getTime() - new Date(a.topic.updatedAt).getTime();
  if (sortBy === 'priorityDesc') return topicPriorityWeight(b.topic.priority) - topicPriorityWeight(a.topic.priority);
  if (sortBy === 'titleAsc') return a.topic.title.localeCompare(b.topic.title, 'zh-CN');
  return b.total - a.total;
}

function isTopicView(value: unknown): value is TopicView {
  return value === 'cards' || value === 'board';
}

function optionalDateTime(value: string) {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
}

function topicPriorityWeight(priority: Topic['priority']) {
  if (priority === '高') return 3;
  if (priority === '中') return 2;
  return 1;
}

function highlightNavigationItem(id: string) {
  window.requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`[data-navigation-id="${id}"]`);
    if (!target) return;
    target.classList.add('operation-highlight');
    window.setTimeout(() => target.classList.remove('operation-highlight'), 2000);
  });
}
