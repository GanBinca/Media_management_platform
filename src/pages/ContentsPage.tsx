import { Edit3, FilePlus2, ListChecks, Rocket, Search, Trash2, Video } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ContentCard } from '../components/ContentCard';
import { ContentForm } from '../components/ContentForm';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { PageHeader } from '../components/PageHeader';
import { PublishDialogV2 } from '../components/publish/PublishDialogV2';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { isMockApiMode } from '../services/apiClient';
import { canUseBackendPublish, createBackendPublishJob } from '../services/publishApiService';
import {
  CONTENT_STATUSES,
  CONTENT_STATUS_LABELS,
  CONTENT_TYPES,
  type Content,
  type ContentInput,
  type ContentStatus,
  type ContentType,
  type PublishJob,
  type PublishJobInput
} from '../types';
import { restoreContentListNavigation, saveContentListScroll } from '../utils/contentListNavigation';
import { formatDateTime } from '../utils/date';

const productionStatuses: ContentStatus[] = ['todo', 'scripting', 'producing', 'reviewing', 'scheduled', 'published', 'tracking', 'to_review'];
type ContentSort = 'plannedAsc' | 'updatedDesc' | 'priorityDesc' | 'titleAsc';
type ContentView = 'cards' | 'table';

export function ContentsPage() {
  const { data, addContent, updateContent, deleteContent, createPublishJob } = useAppData();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.contents;
  const { getAccountNames, getTasks } = useContentMeta();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'全部' | ContentStatus>('全部');
  const [platformId, setPlatformId] = useState('全部');
  const [accountId, setAccountId] = useState('全部');
  const [type, setType] = useState<'全部' | ContentType>('全部');
  const [sortBy, setSortBy] = useState<ContentSort>('plannedAsc');
  const view = preference.contentDisplayModes.contents as ContentView;
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Content | null>(null);
  const [publishing, setPublishing] = useState<Content | null>(null);
  const [publishNotice, setPublishNotice] = useState('');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const statusParam = searchParams.get('status') ?? '';
  const currentListPath = `${location.pathname}${location.search}`;
  const navigationState = location.state as { restoreListPosition?: boolean; highlightId?: string } | null;

  useEffect(() => {
    if (CONTENT_STATUSES.includes(statusParam as ContentStatus)) {
      setStatus(statusParam as ContentStatus);
    } else {
      setStatus('全部');
    }
  }, [statusParam]);

  useLayoutEffect(() => {
    if (!navigationState?.restoreListPosition) return;
    return restoreContentListNavigation(currentListPath, navigationState.highlightId);
  }, [currentListPath, navigationState?.highlightId, navigationState?.restoreListPosition]);

  const visibleAccounts = data.accounts.filter((account) => platformId === '全部' || account.platformId === platformId);
  const productionContents = useMemo(() => data.contents.filter((content) => content.status !== 'archived'), [data.contents]);
  const statusOptions: FilterChoiceOption<'全部' | ContentStatus>[] = [
    { value: '全部', label: '全部生产状态' },
    ...productionStatuses.map((item) => ({ value: item, label: CONTENT_STATUS_LABELS[item] }))
  ];
  const platformOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部平台' },
    ...data.platforms.map((platform) => ({ value: platform.id, label: platform.name }))
  ];
  const accountOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部账号' },
    ...visibleAccounts.map((account) => ({ value: account.id, label: `${account.platform}/${account.name}` }))
  ];
  const typeOptions: FilterChoiceOption<'全部' | ContentType>[] = [
    { value: '全部', label: '全部内容类型' },
    ...CONTENT_TYPES.map((item) => ({ value: item, label: item }))
  ];
  const sortOptions: FilterChoiceOption<ContentSort>[] = [
    { value: 'plannedAsc', label: '按计划时间排序' },
    { value: 'updatedDesc', label: '按最近更新排序' },
    { value: 'priorityDesc', label: '按优先级排序' },
    { value: 'titleAsc', label: '按标题排序' }
  ];

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return productionContents
      .filter((content) => {
        const accounts = content.accountIds.map((id) => data.accounts.find((account) => account.id === id)).filter(Boolean);
        const matchKeyword =
          !keyword ||
          content.title.toLowerCase().includes(keyword) ||
          content.tags.join(',').toLowerCase().includes(keyword) ||
          content.category.toLowerCase().includes(keyword);
        const matchStatus = status === '全部' || content.status === status;
        const matchPlatform = platformId === '全部' || accounts.some((account) => account?.platformId === platformId);
        const matchAccount = accountId === '全部' || content.accountIds.includes(accountId);
        const matchType = type === '全部' || content.type === type;
        return matchKeyword && matchStatus && matchPlatform && matchAccount && matchType;
      })
      .sort((a, b) => sortContents(a, b, sortBy));
  }, [accountId, data.accounts, platformId, productionContents, query, sortBy, status, type]);

  const handleCreate = (input: ContentInput) => {
    const created = addContent(input);
    setCreating(false);
    feedback.success('内容已创建', `「${created.title}」已进入内容生产。`);
    navigate(`/contents/${created.id}`);
  };

  const handleDelete = async (content: Content) => {
    const confirmed = await feedback.confirm({
      title: `删除内容「${content.title}」？`,
      description: '相关任务、数据、发布任务、复盘和素材关联都会同步处理。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteContent(content.id);
    feedback.success('删除成功', `内容「${content.title}」已删除。`);
  };

  const handlePublish = async (input: PublishJobInput): Promise<PublishJob> => {
    setPublishNotice('');
    if (canUseBackendPublish()) {
      try {
        const job = await createBackendPublishJob(input);
        applyPublishJobToLocalContent(job, input);
        setPublishNotice('发布任务已提交。暂未开放官方发布的平台会生成辅助发布项。');
        feedback.success('辅助发布记录已创建', '暂未开放官方发布的平台不会自动发布。');
        highlightContent(input.contentId);
        setPublishing(null);
        return job;
      } catch (error) {
        const message = error instanceof Error ? error.message : '发布任务创建失败。';
        if (!isMockApiMode()) {
          setPublishNotice(`发布任务创建失败：${message}`);
          feedback.error('发布任务创建失败', message);
          throw error;
        }
        const job = createPublishJob(input);
        setPublishNotice(`已保留为本地辅助发布记录：${message}`);
        feedback.warning('已创建本地辅助发布记录', message);
        highlightContent(input.contentId);
        setPublishing(null);
        return job;
      }
    }

    if (!isMockApiMode()) {
      const message = '当前暂不能创建本地辅助发布记录，请稍后重试。';
      setPublishNotice(message);
      feedback.error('发布任务创建失败', message);
      throw new Error(message);
    }

    const job = createPublishJob(input);
    setPublishNotice('当前未配置后端 API，已创建本地辅助发布记录。');
    feedback.success('辅助发布记录已创建', '当前不会自动发到平台，请复制材料后手动发布。');
    highlightContent(input.contentId);
    setPublishing(null);
    return job;
  };

  const applyPublishJobToLocalContent = (job: PublishJob, input: PublishJobInput) => {
    if (job.status === 'success') {
      updateContent(input.contentId, {
        accountIds: input.accountIds,
        actualPublishAt: new Date().toISOString(),
        status: 'tracking'
      });
      return;
    }
    if (job.status === 'scheduled') {
      updateContent(input.contentId, {
        accountIds: input.accountIds,
        plannedPublishAt: input.scheduledAt,
        status: 'scheduled'
      });
      return;
    }
    updateContent(input.contentId, {
      accountIds: input.accountIds
    });
  };

  const rememberListPosition = (contentId: string) => {
    saveContentListScroll({
      path: currentListPath,
      scrollY: window.scrollY,
      highlightId: contentId
    });
  };

  const detailLinkState = (contentId: string) => ({
    from: currentListPath,
    preserveListPosition: true,
    highlightId: contentId
  });

  return (
    <>
      <PageHeader
        eyebrow="内容生产"
        title="管理从脚本到发布后的内容作品"
        description="这里只处理已经进入生产的内容作品，按状态、平台、账号和类型筛选后继续编辑详情。"
        actions={
          <button className="primary-button" type="button" onClick={() => setCreating(true)}>
            <FilePlus2 size={16} />
            新增内容
          </button>
        }
      />

      <section className="stats-grid">
        <StatCard label="生产中内容" value={productionContents.length} hint="不含已归档内容" icon={Video} />
        <StatCard label="待生产" value={data.contents.filter((content) => content.status === 'todo').length} hint="需要开始制作" icon={ListChecks} />
        <StatCard label="制作中" value={data.contents.filter((content) => content.status === 'producing').length} hint="正在推进" icon={Video} />
        <StatCard label="已排期" value={data.contents.filter((content) => content.status === 'scheduled').length} hint="已进入发布计划" icon={ListChecks} />
      </section>

      {publishNotice ? <div className="success-message publish-api-message">{publishNotice}</div> : null}

      <section className="filter-bar idea-filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、栏目、标签" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="状态" value={status} options={statusOptions} mode="chips" onChange={setStatus} />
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
            <FilterChoiceGroup label="类型" value={type} options={typeOptions} mode="chips" onChange={setType} />
            <FilterChoiceGroup label="排序" value={sortBy} options={sortOptions} mode="chips" onChange={setSortBy} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={status} onChange={(event) => setStatus(event.target.value as '全部' | ContentStatus)}>
          <option value="全部">全部生产状态</option>
          {productionStatuses.map((item) => (
            <option key={item} value={item}>
              {CONTENT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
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
        <select value={type} onChange={(event) => setType(event.target.value as '全部' | ContentType)}>
          <option value="全部">全部内容类型</option>
          {CONTENT_TYPES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as ContentSort)}>
          <option value="plannedAsc">按计划时间排序</option>
          <option value="updatedDesc">按最近更新排序</option>
          <option value="priorityDesc">按优先级排序</option>
          <option value="titleAsc">按标题排序</option>
        </select>
          </>
        ) : null}
      </section>

      {filtered.length && view === 'table' ? (
        <section className="table-panel contents-compact-table">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>内容</th>
                  <th>状态</th>
                  <th>平台/账号</th>
                  <th>类型</th>
                  <th>计划发布时间</th>
                  <th>发布状态</th>
                  <th>任务进度</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((content) => {
                  const tasks = getTasks(content.id);
                  const doneTasks = tasks.filter((task) => task.isDone).length;
                  return (
                    <tr key={content.id} data-navigation-id={content.id}>
                      <td>
                        <div className="table-title-cell">
                          <Link to={`/contents/${content.id}`} state={detailLinkState(content.id)} onClick={() => rememberListPosition(content.id)}>
                            {content.title}
                          </Link>
                          <small>{content.category || content.tags.join(' / ') || '未设置栏目'}</small>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={content.status} />
                      </td>
                      <td>{getAccountNames(content)}</td>
                      <td>
                        <span className="badge badge-gray">{content.type}</span>
                      </td>
                      <td>{formatDateTime(content.plannedPublishAt)}</td>
                      <td>{content.actualPublishAt ? <span className="badge badge-green">已发布</span> : <span className="badge badge-yellow">未发布</span>}</td>
                      <td>
                        <span className="badge badge-blue">{doneTasks}/{tasks.length || 0}</span>
                      </td>
                      <td>
                        <div className="row-actions contents-row-actions">
                          <button className="primary-button" type="button" onClick={() => setPublishing(content)}>
                            <Rocket size={15} />
                            发布
                          </button>
                          <button className="secondary-button" type="button" onClick={() => setEditing(content)}>
                            <Edit3 size={15} />
                            编辑
                          </button>
                          <button className="secondary-button danger-text" type="button" onClick={() => handleDelete(content)}>
                            <Trash2 size={15} />
                            删除
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {filtered.length && view === 'cards' ? (
        <section className="card-grid production-grid">
          {filtered.map((content) => (
            <div className="production-card-wrap" key={content.id} data-navigation-id={content.id}>
              <ContentCard
                content={content}
                accountNames={getAccountNames(content)}
                tasks={getTasks(content.id)}
                detailState={detailLinkState(content.id)}
                onOpenDetail={(target) => rememberListPosition(target.id)}
              />
              <div className="row-actions production-card-actions">
                <button className="primary-button" type="button" onClick={() => setPublishing(content)}>
                  <Rocket size={15} />
                  发布
                </button>
                <button className="secondary-button" type="button" onClick={() => setEditing(content)}>
                  <Edit3 size={15} />
                  基础信息
                </button>
                <button className="secondary-button danger-text" type="button" onClick={() => handleDelete(content)}>
                  <Trash2 size={15} />
                  删除
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {!filtered.length ? (
          <div className="panel empty-state material-empty-state">
            <Video size={26} />
            <strong>暂无符合条件的生产内容</strong>
            <p>可以从选题策划生成内容，也可以直接新增一条内容作品。</p>
            <button className="primary-button" type="button" onClick={() => setCreating(true)}>
              <FilePlus2 size={16} />
              新增内容
            </button>
          </div>
      ) : null}

      {creating ? <ContentForm accounts={data.accounts} onCancel={() => setCreating(false)} onSubmit={handleCreate} /> : null}
      {editing ? (
        <ContentForm
          accounts={data.accounts}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            updateContent(editing.id, input);
            setEditing(null);
            feedback.success('内容已保存', `「${input.title}」的信息已更新。`);
            window.setTimeout(() => highlightContent(editing.id), 30);
          }}
        />
      ) : null}
      {publishing ? (
        <PublishDialogV2
          content={publishing}
          accounts={data.accounts}
          materials={data.materials.filter((material) => material.contentIds.includes(publishing.id))}
          onCancel={() => setPublishing(null)}
          onSubmit={handlePublish}
        />
      ) : null}
    </>
  );
}

function sortContents(a: Content, b: Content, sortBy: ContentSort) {
  if (sortBy === 'updatedDesc') return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  if (sortBy === 'priorityDesc') return priorityWeight(b.priority) - priorityWeight(a.priority);
  if (sortBy === 'titleAsc') return a.title.localeCompare(b.title, 'zh-CN');
  return new Date(a.plannedPublishAt || a.updatedAt).getTime() - new Date(b.plannedPublishAt || b.updatedAt).getTime();
}

function isContentView(value: unknown): value is ContentView {
  return value === 'cards' || value === 'table';
}

function priorityWeight(priority: Content['priority']) {
  if (priority === '高') return 3;
  if (priority === '中') return 2;
  return 1;
}

function highlightContent(contentId: string) {
  window.requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`[data-navigation-id="${contentId}"]`);
    if (!target) return;
    target.classList.add('operation-highlight');
    window.setTimeout(() => target.classList.remove('operation-highlight'), 2000);
  });
}
