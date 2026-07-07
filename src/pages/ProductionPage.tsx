import { Edit3, FilePlus2, ListChecks, Search, Trash2, Video } from 'lucide-react';
import { Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AiDraftPanel } from '../components/ai/AiDraftPanel';
import { ContentCard } from '../components/ContentCard';
import { ContentForm } from '../components/ContentForm';
import { PageHeader } from '../components/PageHeader';
import { StatCard } from '../components/StatCard';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, type Content, type ContentInput, type ContentStatus } from '../types';

const productionStatuses: ContentStatus[] = ['todo', 'scripting', 'producing', 'reviewing', 'scheduled', 'published', 'tracking', 'to_review'];

export function ProductionPage() {
  const { data, addContent, updateContent, deleteContent } = useAppData();
  const feedback = useFeedback();
  const { getAccountNames, getTasks, getTopic } = useContentMeta();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'全部' | ContentStatus>('全部');
  const [accountId, setAccountId] = useState('全部');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Content | null>(null);
  const [aiContent, setAiContent] = useState<Content | null>(null);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const statusParam = searchParams.get('status') ?? '';

  useEffect(() => {
    if (CONTENT_STATUSES.includes(statusParam as ContentStatus)) {
      setStatus(statusParam as ContentStatus);
    } else {
      setStatus('全部');
    }
  }, [statusParam]);

  const productionContents = useMemo(
    () =>
      data.contents.filter((content) => {
        if (content.status === 'archived') return false;
        return true;
      }),
    [data.contents]
  );

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return productionContents
      .filter((content) => {
        const matchKeyword =
          !keyword ||
          content.title.toLowerCase().includes(keyword) ||
          content.tags.join(',').toLowerCase().includes(keyword) ||
          content.category.toLowerCase().includes(keyword);
        const matchStatus = status === '全部' || content.status === status;
        const matchAccount = accountId === '全部' || content.accountIds.includes(accountId);
        return matchKeyword && matchStatus && matchAccount;
      })
      .sort((a, b) => new Date(a.plannedPublishAt || a.updatedAt).getTime() - new Date(b.plannedPublishAt || b.updatedAt).getTime());
  }, [accountId, productionContents, query, status]);

  const handleCreate = (input: ContentInput) => {
    const created = addContent({
      ...input,
      status: input.status
    });
    setCreating(false);
    feedback.success('内容已创建', `「${created.title}」已进入内容生产。`);
    navigate(`/contents/${created.id}`);
  };

  const handleDelete = async (content: Content) => {
    const confirmed = await feedback.confirm({
      title: `删除内容「${content.title}」？`,
      description: '相关任务、数据、发布任务和复盘也会同步删除。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteContent(content.id);
    feedback.success('删除成功', `内容「${content.title}」已删除。`);
  };

  return (
    <>
      <PageHeader
        eyebrow="内容生产"
        title="跟进从创作到发布前后的内容"
        description="这里聚焦已进入生产流程的内容，方便查看制作状态、任务完成度、排期和详情。"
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
        <StatCard label="已排期" value={data.contents.filter((content) => content.status === 'scheduled').length} hint="已接近发布" icon={ListChecks} />
      </section>

      <section className="filter-bar idea-filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、栏目、标签" />
        </label>
        <select value={status} onChange={(event) => setStatus(event.target.value as '全部' | ContentStatus)}>
          <option value="全部">全部生产状态</option>
          {productionStatuses.map((item) => (
            <option key={item} value={item}>
              {CONTENT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
        <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="全部">全部账号</option>
          {data.accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.platform}/{account.name}
            </option>
          ))}
        </select>
      </section>

      <section className="card-grid production-grid">
        {filtered.map((content) => (
          <div className="production-card-wrap" key={content.id}>
            <ContentCard content={content} accountNames={getAccountNames(content)} tasks={getTasks(content.id)} />
            <div className="row-actions production-card-actions">
              <button className="secondary-button" type="button" onClick={() => setEditing(content)}>
                <Edit3 size={15} />
                基础信息
              </button>
              <button className="secondary-button" type="button" onClick={() => setAiContent(content)}>
                <Sparkles size={15} />
                AI 生成文案/脚本
              </button>
              <button className="secondary-button danger-text" type="button" onClick={() => void handleDelete(content)}>
                <Trash2 size={15} />
                删除
              </button>
            </div>
          </div>
        ))}
        {!filtered.length ? (
          <div className="panel empty-state material-empty-state">
            <Video size={26} />
            <strong>暂无符合条件的生产内容</strong>
            <p>可以从选题策划确认选题后排期，也可以直接新增一条内容。</p>
          </div>
        ) : null}
      </section>

      {creating ? <ContentForm accounts={data.accounts} onCancel={() => setCreating(false)} onSubmit={handleCreate} /> : null}
      {editing ? (
        <ContentForm
          accounts={data.accounts}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            updateContent(editing.id, input);
            setEditing(null);
            feedback.success('内容已保存', `「${input.title}」已更新。`);
          }}
        />
      ) : null}
      {aiContent ? (
        <AiDraftPanel
          content={aiContent}
          topic={getTopic(aiContent.topicId)}
          onClose={() => setAiContent(null)}
          onApplyToContent={(patch) => updateContent(aiContent.id, patch)}
        />
      ) : null}
    </>
  );
}

