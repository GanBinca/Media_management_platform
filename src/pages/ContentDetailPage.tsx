import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FolderOpen,
  Link as LinkIcon,
  ListPlus,
  Rocket,
  Save,
  Sparkles,
  Trash2
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { MaterialForm } from '../components/MaterialForm';
import { AiDraftPanel } from '../components/ai/AiDraftPanel';
import { DateTimePicker } from '../components/DateTimePicker';
import { PageHeader } from '../components/PageHeader';
import { PublishDialogV2 } from '../components/publish/PublishDialogV2';
import { PublishRecords } from '../components/publish/PublishRecords';
import { ReviewForm } from '../components/reviews/ReviewForm';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';
import { useAppData } from '../context/AppDataContext';
import { useFeedback } from '../context/FeedbackContext';
import { useContentMeta } from '../hooks/useContentMeta';
import { isMockApiMode } from '../services/apiClient';
import {
  canUseBackendPublish,
  cancelBackendPublishJob,
  createBackendPublishJob,
  executeBackendPublishJob,
  loadBackendPublishJobs,
  manualCompleteBackendPublishJob,
  retryBackendPublishJob
} from '../services/publishApiService';
import {
  CONTENT_STATUSES,
  CONTENT_STATUS_LABELS,
  CONTENT_TYPES,
  PRIORITIES,
  PUBLISH_JOB_STATUS_LABELS,
  TASK_TYPES,
  TOPIC_STAGE_LABELS,
  type Account,
  type Content,
  type ContentInput,
  type ContentStatus,
  type Material,
  type Metric,
  type PublishJob,
  type PublishJobInput,
  type Task,
  type TaskType,
  type Topic
} from '../types';
import { dateKey, formatDateTime, fromDateTimeInput, toDateTimeInputValue } from '../utils/date';
import { clearContentDetailResume, saveContentDetailResume } from '../utils/contentDetailResume';
import { formatNumber, joinTags, parseNumber, splitTags } from '../utils/format';

export function ContentDetailPage() {
  const { contentId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const feedback = useFeedback();
  const {
    data,
    updateContent,
    deleteContent,
    addTask,
    updateTask,
    deleteTask,
    upsertMetric,
    upsertReview,
    addMaterial,
    updateMaterial,
    deleteMaterial,
    createPublishJob,
    executePublishJob,
    retryPublishJobFailures,
    cancelPublishJob,
    markPublishJobManuallyPublished,
    markPublishJobReadyForReview
  } = useAppData();
  const { getAccountNames, getTasks, getMetric, getReview, getTopic } = useContentMeta();
  const [publishing, setPublishing] = useState(false);
  const [aiDraftOpen, setAiDraftOpen] = useState(false);
  const [backendPublishJobs, setBackendPublishJobs] = useState<PublishJob[]>([]);
  const [publishNotice, setPublishNotice] = useState('');
  const navigationState = location.state as {
    from?: string;
    preserveListPosition?: boolean;
    highlightId?: string;
    restoreDetailPosition?: boolean;
    calendarDateKey?: string;
  } | null;
  const canReturnToSource =
    navigationState?.from?.startsWith('/contents') ||
    navigationState?.from?.startsWith('/topics') ||
    navigationState?.from?.startsWith('/dashboard') ||
    navigationState?.from?.startsWith('/reviews') ||
    navigationState?.from?.startsWith('/calendar');
  const returnPath = canReturnToSource && navigationState?.from ? navigationState.from : '/contents';
  const currentPath = `${location.pathname}${location.search}${location.hash}`;

  const handleBack = () => {
    if (returnPath.startsWith('/calendar')) {
      navigate(returnPath, {
        replace: true,
        state: {
          restoreCalendarPosition: true,
          highlightDate: navigationState?.calendarDateKey,
          highlightId: contentId
        }
      });
      return;
    }

    if (returnPath.startsWith('/contents')) {
      clearContentDetailResume();
    }

    navigate(returnPath, {
      replace: true,
      state: { restoreListPosition: true, highlightId: navigationState?.highlightId ?? contentId }
    });
  };

  const content = data.contents.find((item) => item.id === contentId);
  const tasks = content ? getTasks(content.id) : [];
  const metric = content ? getMetric(content.id) : undefined;
  const review = content ? getReview(content.id) : undefined;
  const topic = content ? getTopic(content.topicId) : undefined;
  const materials = content ? data.materials.filter((material) => material.contentIds.includes(content.id)) : [];
  const localPublishJobs = content
    ? data.publishJobs
        .filter((job) => job.contentId === content.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];
  const publishJobs = mergePublishJobs(backendPublishJobs, localPublishJobs);

  useEffect(() => {
    if (!contentId) return undefined;
    return restoreContentDetailPosition(contentId);
  }, [contentId]);

  useEffect(() => {
    let active = true;
    if (!contentId || !canUseBackendPublish()) {
      setBackendPublishJobs([]);
      return;
    }

    loadBackendPublishJobs(contentId)
      .then((jobs) => {
        if (active) setBackendPublishJobs(jobs);
      })
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : '读取后端发布记录失败。';
        setPublishNotice(message);
      });

    return () => {
      active = false;
    };
  }, [contentId]);

  if (!content) {
    return (
      <>
        <PageHeader eyebrow="内容不存在" title="没有找到这条内容" description="它可能已经被删除，或者链接地址不正确。" />
        <button className="secondary-button fit-button" type="button" onClick={handleBack}>
          <ArrowLeft size={16} />
          返回内容列表
        </button>
      </>
    );
  }

  const handleDelete = async () => {
    const ok = await feedback.confirm({
      title: `删除内容「${content.title}」？`,
      description: '相关任务、数据、发布任务、复盘和素材关联都会同步处理。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!ok) return;
    deleteContent(content.id);
    feedback.success('删除成功', `内容「${content.title}」已删除。`);
    navigate('/contents');
  };
  const scheduleDate = content.plannedPublishAt ? new Date(content.plannedPublishAt) : new Date();
  const scheduleDateKey = dateKey(scheduleDate);
  const scheduleUrl = `/calendar?highlightDate=${scheduleDateKey}&focusContent=${encodeURIComponent(content.id)}`;
  const rememberDetailPosition = () => {
    saveContentDetailPosition({
      contentId: content.id,
      scrollY: window.scrollY
    });
  };
  const rememberCalendarAdjustmentContext = () => {
    rememberDetailPosition();
    saveContentDetailResume({
      contentId: content.id,
      from: navigationState?.from?.startsWith('/contents') ? navigationState.from : '/contents',
      highlightId: navigationState?.highlightId ?? content.id
    });
  };
  const handlePublish = async (input: PublishJobInput): Promise<PublishJob> => {
    setPublishNotice('');
    if (canUseBackendPublish()) {
      try {
        const job = await createBackendPublishJob(input);
        setBackendPublishJobs((current) => mergePublishJobs([job], current));
        applyPublishJobToLocalContent(job, input);
        setPublishNotice('发布任务已提交。暂未开放官方发布的平台会生成辅助发布项。');
        feedback.success('辅助发布记录已创建', '暂未开放官方发布的平台不会自动发布。');
        setPublishing(false);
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
        setPublishing(false);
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
    setPublishNotice('已创建本地辅助发布记录。');
    feedback.success('辅助发布记录已创建', '当前不会自动发到平台，请复制材料后手动发布。');
    setPublishing(false);
    return job;
  };

  const applyPublishJobToLocalContent = (job: PublishJob, input: Pick<PublishJobInput, 'accountIds' | 'scheduledAt'>) => {
    if (!content) return;
    if (job.status === 'success') {
      updateContent(content.id, {
        accountIds: input.accountIds,
        actualPublishAt: new Date().toISOString(),
        status: 'tracking'
      });
      return;
    }
    if (job.status === 'scheduled') {
      updateContent(content.id, {
        accountIds: input.accountIds,
        plannedPublishAt: input.scheduledAt,
        status: 'scheduled'
      });
      return;
    }
    updateContent(content.id, {
      accountIds: input.accountIds
    });
  };

  const handleExecutePublish = async (jobId: string) => {
    if (!backendPublishJobs.some((job) => job.id === jobId)) {
      executePublishJob(jobId);
      feedback.success('辅助发布中', '当前不会自动发到平台，请到官方后台手动发布。');
      return;
    }
    try {
      const job = await executeBackendPublishJob(jobId);
      setBackendPublishJobs((current) => mergePublishJobs([job], current));
      applyPublishJobToLocalContent(job, { accountIds: job.accountIds, scheduledAt: job.scheduledAt });
      setPublishNotice('后端发布任务已执行。未接入真实 API 的平台会保留辅助发布项。');
      feedback.success('发布任务已执行', '未接入真实 API 的平台会保留辅助发布项。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '执行后端发布任务失败。';
      setPublishNotice(message);
      feedback.error('执行发布失败', message);
    }
  };

  const handleRetryPublish = async (jobId: string) => {
    if (!backendPublishJobs.some((job) => job.id === jobId)) {
      retryPublishJobFailures(jobId);
      feedback.success('辅助发布中', '已重新进入辅助发布流程。');
      return;
    }
    try {
      const job = await retryBackendPublishJob(jobId);
      setBackendPublishJobs((current) => mergePublishJobs([job], current));
      applyPublishJobToLocalContent(job, { accountIds: job.accountIds, scheduledAt: job.scheduledAt });
      setPublishNotice('失败发布项已提交后端重试。');
      feedback.success('已提交重试', '失败发布项已提交后端重试。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '重试后端发布任务失败。';
      setPublishNotice(message);
      feedback.error('重试发布失败', message);
    }
  };

  const handleCancelPublish = async (jobId: string) => {
    if (!backendPublishJobs.some((job) => job.id === jobId)) {
      cancelPublishJob(jobId);
      feedback.success('辅助发布已取消', '本地辅助发布记录已取消。');
      return;
    }
    try {
      const job = await cancelBackendPublishJob(jobId);
      setBackendPublishJobs((current) => mergePublishJobs([job], current));
      setPublishNotice('定时发布任务已取消。');
      feedback.success('定时发布已取消', '后端发布任务状态已更新。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '取消后端发布任务失败。';
      setPublishNotice(message);
      feedback.error('取消发布失败', message);
    }
  };

  const handleManualCompletePublish = async (jobId: string) => {
    const localJob = localPublishJobs.find((job) => job.id === jobId);
    if (localJob) {
      markPublishJobManuallyPublished(jobId);
      setPublishNotice('已手动标记为发布完成，请继续粘贴作品链接。');
      feedback.success('已手动标记发布', '请继续补充作品链接，随后进入复盘。');
      return;
    }
    if (!backendPublishJobs.some((job) => job.id === jobId)) return;
    try {
      const job = await manualCompleteBackendPublishJob(jobId);
      setBackendPublishJobs((current) => mergePublishJobs([job], current));
      applyPublishJobToLocalContent(job, { accountIds: job.accountIds, scheduledAt: job.scheduledAt });
      setPublishNotice('已手动标记为发布完成，并写入后端 OperationLog。');
      feedback.success('已手动标记发布', '内容状态和发布记录已更新。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '手动标记发布完成失败。';
      setPublishNotice(message);
      feedback.error('手动标记失败', message);
    }
  };

  const handleReadyForReview = (jobId: string, publishUrl: string) => {
    const localJob = localPublishJobs.find((job) => job.id === jobId);
    if (!localJob) return;
    markPublishJobReadyForReview(jobId, publishUrl);
    setPublishNotice('作品链接已保存，内容已进入待复盘。');
    feedback.success('已进入待复盘', '可以继续记录数据并补充复盘。');
  };

  return (
    <>
      <button className="detail-back-button" type="button" onClick={handleBack}>
        <ArrowLeft size={16} />
        返回上一页
      </button>
      <PageHeader
        eyebrow="内容详情"
        title={content.title}
        description="在这里完善文案、任务、参考资料和发布结果；需要调整时间时前往发布日历。"
        actions={
          <div className="row-actions">
            <button className="secondary-button danger-text" type="button" onClick={handleDelete}>
              <Trash2 size={16} />
              删除
            </button>
          </div>
        }
      />

      <section className="detail-hero panel">
        <div className="detail-main">
          <div className="content-card-top">
            <StatusBadge status={content.status} />
            <PriorityBadge priority={content.priority} />
            <span className="badge badge-gray">{content.type}</span>
          </div>
          <p>{content.remark || '暂无额外备注。'}</p>
          <div className="detail-meta-grid">
            <span>目标账号：{getAccountNames(content)}</span>
            <span>栏目：{content.category || '未设置'}</span>
            <span>关联选题：{topic ? `${topic.title} / ${TOPIC_STAGE_LABELS[topic.stage]}` : '未关联'}</span>
            <span>实际发布时间：{formatDateTime(content.actualPublishAt, '尚未发布')}</span>
          </div>
        </div>
        <div className="schedule-summary">
          <CalendarClock size={18} />
          <div>
            <span>当前排期</span>
            <strong>{formatDateTime(content.plannedPublishAt, '尚未排期')}</strong>
          </div>
          <Link
            className="secondary-button"
            to={scheduleUrl}
            state={{
              from: currentPath,
              returnToContentDetail: true,
              contentId: content.id,
              highlightDate: scheduleDateKey
            }}
            onClick={rememberCalendarAdjustmentContext}
          >
            在日历中调整
          </Link>
        </div>
      </section>

      <section className="content-flow-strip panel">
        {buildContentFlowSteps(Boolean(topic), content, tasks, Boolean(metric), Boolean(review?.reason && review?.reusableExperience)).map((step, index) => (
          <div key={step.label} className={`content-flow-step ${step.done ? 'content-flow-step-done' : ''}`}>
            <span>{index + 1}</span>
            <strong>{step.label}</strong>
            <small>{step.hint}</small>
          </div>
        ))}
      </section>

      <section className="content-workflow-stack" aria-label="内容生产工作流">
        <WorkflowStepHeader
          index={1}
          title="基础信息"
          description="先确认标题、账号、状态、内容类型、排期和标签。"
        />
        <BasicInfoPanel
          content={content}
          accounts={data.accounts}
          onSave={(patch) => updateContent(content.id, patch)}
        />

        <WorkflowStepHeader
          index={2}
          title="创作准备"
          description="补齐脚本、封面、制作说明和选题依据。"
        />
        <CreativePrepPanel
          content={content}
          topic={topic}
          onOpenAi={() => setAiDraftOpen(true)}
          onSave={(patch) => updateContent(content.id, patch)}
        />

        <WorkflowStepHeader
          index={3}
          title="制作任务"
          description="把脚本、拍摄、剪辑、封面等下一步动作拆成可执行任务。"
        />
        <TaskPanel contentId={content.id} tasks={tasks} addTask={addTask} updateTask={updateTask} deleteTask={deleteTask} />

        <WorkflowStepHeader
          index={4}
          title="素材资料"
          description="集中管理这条内容用到的资料、案例和素材链接。"
        />
        <MaterialPanel
          contentId={content.id}
          contents={data.contents}
          topics={data.topics}
          materials={materials}
          addMaterial={addMaterial}
          updateMaterial={updateMaterial}
          deleteMaterial={deleteMaterial}
        />

        <WorkflowStepHeader
          index={5}
          title="发布信息"
          description="先记录发布时间和发布链接；需要排期可到日历调整。"
        />
        <PublishPanel
          content={content}
          onSave={(patch) => updateContent(content.id, patch)}
        />

        <WorkflowStepHeader
          index={6}
          title="发布执行"
          description="选择平台后生成发布预览和辅助发布材料，不会自动发到平台。"
        />
        <PublishActionPanel
          content={content}
          accountNames={getAccountNames(content)}
          publishJobs={publishJobs}
          onPublish={() => setPublishing(true)}
        />

        <WorkflowStepHeader
          index={7}
          title="发布记录"
          description="查看辅助发布记录、粘贴作品链接，并进入数据记录和复盘。"
        />
        <PublishRecords
          jobs={publishJobs}
          accounts={data.accounts}
          content={content}
          materialUrls={materials.map((material) => material.archivedImageUrl || material.sourceUrl).filter((value): value is string => Boolean(value))}
          notice={publishNotice}
          onExecute={(jobId) => void handleExecutePublish(jobId)}
          onRetry={(jobId) => void handleRetryPublish(jobId)}
          onCancel={(jobId) => void handleCancelPublish(jobId)}
          onManualComplete={(jobId) => void handleManualCompletePublish(jobId)}
          onReadyForReview={(jobId, publishUrl) => handleReadyForReview(jobId, publishUrl)}
        />

        <WorkflowStepHeader
          index={8}
          title="数据记录"
          description="发布后记录播放、互动、收藏、转发和转化数据。"
        />
        <MetricPanel contentId={content.id} metric={metric} onSave={(patch) => upsertMetric(content.id, patch)} />

        <WorkflowStepHeader
          index={9}
          title="复盘沉淀"
          description="把表现原因、可复用经验和下次优化建议沉淀为知识库。"
        />
        <ReviewForm
          review={review}
          onSubmit={(patch) => {
            upsertReview(content.id, patch);
            feedback.success('复盘已保存', '这条内容的复盘已沉淀到复盘知识库。');
          }}
        />

        <WorkflowStepHeader
          index={10}
          title="完成检查"
          description="确认这条内容从选题到复盘还缺哪些关键步骤。"
        />
        <section className="panel closure-progress-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">完成情况</p>
              <h2>这条内容还差哪些步骤</h2>
            </div>
            <CheckCircle2 size={18} />
          </div>
          <div className="progress-list">
            <ProgressItem done={Boolean(content.title)} label="选题已创建" />
            <ProgressItem done={Boolean(content.script || content.productionNote)} label="文案或制作说明已填写" />
            <ProgressItem done={tasks.some((task) => task.isDone)} label="至少完成了一项任务" />
            <ProgressItem done={Boolean(content.actualPublishAt || content.publishUrl)} label="发布信息已记录" />
            <ProgressItem done={Boolean(metric)} label="数据表现已录入" />
            <ProgressItem done={Boolean(review?.reason && review?.reusableExperience)} label="复盘结论已形成" />
          </div>
          {metric ? (
            <div className="metric-summary">
              <strong>{formatNumber(metric.views)}</strong>
              <span>播放/阅读</span>
            </div>
          ) : null}
        </section>
      </section>

      {publishing ? (
        <PublishDialogV2
          content={content}
          accounts={data.accounts}
          materials={materials}
          onCancel={() => setPublishing(false)}
          onSubmit={handlePublish}
        />
      ) : null}
      {aiDraftOpen ? (
        <AiDraftPanel
          content={content}
          topic={topic}
          onClose={() => setAiDraftOpen(false)}
          onApplyToContent={(patch) => updateContent(content.id, patch)}
        />
      ) : null}
    </>
  );
}

function WorkflowStepHeader({ index, title, description }: { index: number; title: string; description: string }) {
  return (
    <div className="content-workflow-step-header">
      <span>{String(index).padStart(2, '0')}</span>
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
    </div>
  );
}

function BasicInfoPanel({
  content,
  accounts,
  onSave
}: {
  content: Content;
  accounts: Account[];
  onSave: (patch: Partial<ContentInput>) => void;
}) {
  const feedback = useFeedback();
  const [form, setForm] = useState(() => buildBasicInfoForm(content));

  useEffect(() => {
    setForm(buildBasicInfoForm(content));
  }, [content.id, content.updatedAt]);

  const toggleAccount = (accountId: string) => {
    setForm((current) => ({
      ...current,
      accountIds: current.accountIds.includes(accountId)
        ? current.accountIds.filter((id) => id !== accountId)
        : [...current.accountIds, accountId]
    }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) {
      feedback.warning('标题不能为空', '请先填写内容标题。');
      return;
    }

    onSave({
      title,
      status: form.status,
      type: form.type,
      accountIds: form.accountIds,
      category: form.category.trim(),
      tags: splitTags(form.tagsText),
      priority: form.priority,
      plannedPublishAt: fromDateTimeInput(form.plannedPublishAt),
      remark: form.remark.trim()
    });
    feedback.success('基础信息已保存', '标题、账号、状态和排期已同步更新。');
  };

  return (
    <form className="panel form-grid content-workflow-form" onSubmit={submit}>
      <div className="panel-header field-wide">
        <div>
          <p className="eyebrow">基础信息</p>
          <h2>确认内容对象和发布方向</h2>
        </div>
      </div>
      <label className="field field-wide">
        <span>内容标题 *</span>
        <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required />
      </label>
      <label className="field">
        <span>生产状态</span>
        <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as ContentStatus })}>
          {CONTENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {CONTENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>内容类型</span>
        <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as ContentInput['type'] })}>
          {CONTENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>优先级</span>
        <select value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value as ContentInput['priority'] })}>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {priority}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>栏目/方向</span>
        <input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
      </label>
      <label className="field">
        <span>计划发布时间</span>
        <DateTimePicker value={form.plannedPublishAt} onChange={(value) => setForm({ ...form, plannedPublishAt: value })} />
      </label>
      <label className="field field-wide">
        <span>标签</span>
        <input value={form.tagsText} onChange={(event) => setForm({ ...form, tagsText: event.target.value })} placeholder="用空格或逗号分隔" />
      </label>
      <div className="field field-wide">
        <span>目标账号</span>
        <div className="checkbox-grid">
          {accounts.map((account) => (
            <label key={account.id} className="check-card">
              <input type="checkbox" checked={form.accountIds.includes(account.id)} onChange={() => toggleAccount(account.id)} />
              <span>{account.platform}</span>
              <small>{account.name}</small>
            </label>
          ))}
          {!accounts.length ? <span className="muted">暂无账号，请先到账号矩阵添加。</span> : null}
        </div>
      </div>
      <label className="field field-wide">
        <span>备注</span>
        <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} rows={3} />
      </label>
      <div className="modal-actions field-wide">
        <button className="primary-button" type="submit">
          <Save size={16} />
          保存基础信息
        </button>
      </div>
    </form>
  );
}

function CreativePrepPanel({
  content,
  topic,
  onOpenAi,
  onSave
}: {
  content: Content;
  topic?: Topic;
  onOpenAi: () => void;
  onSave: (patch: Partial<ContentInput>) => void;
}) {
  const feedback = useFeedback();
  const [form, setForm] = useState(() => ({
    script: content.script,
    coverNote: content.coverNote,
    productionNote: content.productionNote
  }));

  useEffect(() => {
    setForm({
      script: content.script,
      coverNote: content.coverNote,
      productionNote: content.productionNote
    });
  }, [content.id, content.updatedAt, content.script, content.coverNote, content.productionNote]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({
      script: form.script.trim(),
      coverNote: form.coverNote.trim(),
      productionNote: form.productionNote.trim()
    });
    feedback.success('创作准备已保存', '脚本、封面和制作说明已更新。');
  };

  return (
    <form className="panel form-grid content-workflow-form" onSubmit={submit}>
      <div className="panel-header field-wide">
        <div>
          <p className="eyebrow">创作准备</p>
          <h2>补齐文案与制作说明</h2>
        </div>
        <button className="secondary-button" type="button" onClick={onOpenAi}>
          <Sparkles size={16} />
          AI 生成文案/脚本
        </button>
      </div>
      <div className="workflow-context-card field-wide">
        <strong>选题依据</strong>
        <p>{topic?.source || topic?.audiencePainPoint || '暂无选题依据，可以回到选题策划补充。'}</p>
      </div>
      <label className="field field-wide">
        <span>脚本/文案</span>
        <textarea value={form.script} onChange={(event) => setForm({ ...form, script: event.target.value })} rows={6} />
      </label>
      <label className="field">
        <span>封面备注</span>
        <textarea value={form.coverNote} onChange={(event) => setForm({ ...form, coverNote: event.target.value })} rows={4} />
      </label>
      <label className="field">
        <span>制作备注</span>
        <textarea value={form.productionNote} onChange={(event) => setForm({ ...form, productionNote: event.target.value })} rows={4} />
      </label>
      <div className="modal-actions field-wide">
        <button className="primary-button" type="submit">
          <Save size={16} />
          保存创作准备
        </button>
      </div>
    </form>
  );
}

function PublishActionPanel({
  content,
  accountNames,
  publishJobs,
  onPublish
}: {
  content: Content;
  accountNames: string;
  publishJobs: PublishJob[];
  onPublish: () => void;
}) {
  const hasAccounts = content.accountIds.length > 0;
  const latestJob = publishJobs[0];

  return (
    <section className="panel publish-workflow-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">发布执行</p>
          <h2>创建辅助发布</h2>
          <span className="modal-subtitle">当前为辅助发布；接入官方 API 前不会自动发到平台。</span>
        </div>
        <span className="badge badge-blue">辅助发布</span>
      </div>
      <div className="publish-workflow-summary">
        <span>
          <small>目标账号</small>
          <strong>{hasAccounts ? accountNames : '尚未选择账号'}</strong>
        </span>
        <span>
          <small>计划时间</small>
          <strong>{formatDateTime(content.plannedPublishAt, '未设置排期')}</strong>
        </span>
        <span>
          <small>最近发布任务</small>
          <strong>{latestJob ? `${PUBLISH_JOB_STATUS_LABELS[latestJob.status]} · ${formatDateTime(latestJob.updatedAt)}` : '暂无任务'}</strong>
        </span>
      </div>
      {!hasAccounts ? <p className="muted">未选择目标账号也可以按平台创建辅助发布预览；建议在“基础信息”中补充账号，便于后续复盘归因。</p> : null}
      <div className="modal-actions">
        <button className="primary-button" type="button" onClick={onPublish}>
          <Rocket size={16} />
          创建辅助发布
        </button>
      </div>
    </section>
  );
}

function buildBasicInfoForm(content: Content) {
  return {
    title: content.title,
    status: content.status,
    type: content.type,
    accountIds: content.accountIds,
    category: content.category,
    tagsText: joinTags(content.tags),
    priority: content.priority,
    plannedPublishAt: toDateTimeInputValue(content.plannedPublishAt),
    remark: content.remark
  };
}

function MaterialPanel({
  contentId,
  contents,
  topics,
  materials,
  addMaterial,
  updateMaterial,
  deleteMaterial
}: {
  contentId: string;
  contents: ReturnType<typeof useAppData>['data']['contents'];
  topics: ReturnType<typeof useAppData>['data']['topics'];
  materials: Material[];
  addMaterial: ReturnType<typeof useAppData>['addMaterial'];
  updateMaterial: ReturnType<typeof useAppData>['updateMaterial'];
  deleteMaterial: ReturnType<typeof useAppData>['deleteMaterial'];
}) {
  const feedback = useFeedback();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);

  const handleDeleteMaterial = async (material: Material) => {
    const confirmed = await feedback.confirm({
      title: `删除资料「${material.name}」？`,
      description: '删除后该资料会从素材库中移除，已关联的内容不再显示它。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteMaterial(material.id);
    feedback.success('资料已删除', `「${material.name}」已从素材库移除。`);
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">参考资料</p>
          <h2>这条内容用到的资料</h2>
        </div>
      </div>

      <div className="linked-material-list">
        {materials.map((material) => (
          <article key={material.id}>
            <span className="linked-material-icon">
              <FolderOpen size={16} />
            </span>
            <div>
              <strong>{material.name}</strong>
              <small>{material.type}</small>
              {material.sourceUrl ? (
                <a href={material.sourceUrl} target="_blank" rel="noreferrer">
                  打开来源 <ExternalLink size={12} />
                </a>
              ) : null}
            </div>
            <button className="icon-button" type="button" onClick={() => setEditing(material)} aria-label="编辑关联资料">
              <Edit3 size={15} />
            </button>
            <button
              className="icon-button danger"
              type="button"
              onClick={() => handleDeleteMaterial(material)}
              aria-label="删除关联资料"
            >
              <Trash2 size={15} />
            </button>
          </article>
        ))}
        {!materials.length ? (
          <button className="empty-state compact-empty-state material-empty-action" type="button" onClick={() => setCreating(true)}>
            <FolderOpen size={23} />
            <strong>还没有添加参考资料</strong>
            <p>点击这里添加素材、资料链接或案例快照。</p>
          </button>
        ) : null}
      </div>

      {creating ? (
        <MaterialForm
          contents={contents}
          topics={topics}
          defaultContentId={contentId}
          onCancel={() => setCreating(false)}
          onSubmit={(input) => {
            addMaterial(input);
            setCreating(false);
            feedback.success('资料已添加', `「${input.name}」已关联到当前内容。`);
          }}
        />
      ) : null}
      {editing ? (
        <MaterialForm
          contents={contents}
          topics={topics}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            updateMaterial(editing.id, input);
            setEditing(null);
            feedback.success('资料已保存', `「${input.name}」已更新。`);
          }}
        />
      ) : null}
    </div>
  );
}

function mergePublishJobs(primary: PublishJob[], secondary: PublishJob[]): PublishJob[] {
  const map = new Map<string, PublishJob>();
  [...secondary, ...primary].forEach((job) => {
    map.set(job.id, job);
  });
  return Array.from(map.values()).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function TaskPanel({
  contentId,
  tasks,
  addTask,
  updateTask,
  deleteTask
}: {
  contentId: string;
  tasks: Task[];
  addTask: ReturnType<typeof useAppData>['addTask'];
  updateTask: ReturnType<typeof useAppData>['updateTask'];
  deleteTask: ReturnType<typeof useAppData>['deleteTask'];
}) {
  const feedback = useFeedback();
  const [title, setTitle] = useState('');
  const [type, setType] = useState<TaskType>('脚本');
  const [dueDate, setDueDate] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    const task = addTask({
      contentId,
      title: title.trim(),
      type,
      dueDate: fromDateTimeInput(dueDate) || new Date().toISOString(),
      isDone: false
    });
    setTitle('');
    setDueDate('');
    feedback.success('任务已添加', `「${task.title}」已加入当前内容。`);
  };

  const handleDeleteTask = async (task: Task) => {
    const confirmed = await feedback.confirm({
      title: `删除任务「${task.title}」？`,
      description: '删除后任务进度会同步更新。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteTask(task.id);
    feedback.success('任务已删除', `「${task.title}」已删除。`);
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">制作任务</p>
          <h2>需要完成的下一步</h2>
        </div>
      </div>
      <form className="inline-form" onSubmit={submit}>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="新增任务，例如剪辑前三秒" />
        <select value={type} onChange={(event) => setType(event.target.value as TaskType)}>
          {TASK_TYPES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <DateTimePicker value={dueDate} onChange={setDueDate} />
        <button className="primary-button" type="submit">
          <ListPlus size={16} />
          添加
        </button>
      </form>
      <div className="task-list">
        {tasks.map((task) => (
          <article key={task.id} className="task-row">
            <label className="task-check">
              <input type="checkbox" checked={task.isDone} onChange={() => updateTask(task.id, { isDone: !task.isDone })} />
              <span>{task.title}</span>
            </label>
            <div>
              <small>
                {task.type} · <span className="task-date-label">{formatDateTime(task.dueDate)}</span>
              </small>
              <button className="text-danger-button" type="button" onClick={() => handleDeleteTask(task)}>
                删除
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function PublishPanel({
  content,
  onSave
}: {
  content: { actualPublishAt: string; publishUrl: string; status: ContentStatus };
  onSave: (patch: { actualPublishAt: string; publishUrl: string; status?: ContentStatus }) => void;
}) {
  const feedback = useFeedback();
  const [actualPublishAt, setActualPublishAt] = useState(toDateTimeInputValue(content.actualPublishAt));
  const [publishUrl, setPublishUrl] = useState(content.publishUrl);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const nextActual = fromDateTimeInput(actualPublishAt);
    onSave({
      actualPublishAt: nextActual,
      publishUrl: publishUrl.trim(),
      status: nextActual && content.status === 'scheduled' ? 'to_review' : content.status
    });
    feedback.success('发布信息已保存', nextActual ? '内容状态已同步更新。' : '发布链接和时间已保存。');
  };

  return (
    <form className="panel form-grid" onSubmit={submit}>
      <div className="panel-header field-wide">
        <div>
          <p className="eyebrow">发布结果</p>
          <h2>记录发布时间和链接</h2>
        </div>
      </div>
      <label className="field">
        <span>实际发布时间</span>
        <DateTimePicker value={actualPublishAt} onChange={setActualPublishAt} />
      </label>
      <label className="field">
        <span>发布链接</span>
        <input value={publishUrl} onChange={(event) => setPublishUrl(event.target.value)} placeholder="https://..." />
      </label>
      <div className="modal-actions field-wide">
        {publishUrl ? (
          <a className="secondary-button" href={publishUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={16} />
            打开链接
          </a>
        ) : (
          <span className="muted inline-help">
            <LinkIcon size={15} />
            发布后粘贴链接，方便回看。
          </span>
        )}
        <button className="primary-button" type="submit">
          <Save size={16} />
          保存发布信息
        </button>
      </div>
    </form>
  );
}

function MetricPanel({
  contentId,
  metric,
  onSave
}: {
  contentId: string;
  metric?: Metric;
  onSave: (patch: Omit<Metric, 'id' | 'platformId' | 'accountId' | 'contentId'>) => void;
}) {
  const feedback = useFeedback();
  const [form, setForm] = useState({
    views: metric?.views ?? 0,
    likes: metric?.likes ?? 0,
    comments: metric?.comments ?? 0,
    favorites: metric?.favorites ?? 0,
    shares: metric?.shares ?? 0,
    followersGained: metric?.followersGained ?? 0,
    conversion: metric?.conversion ?? 0,
    recordedAt: toDateTimeInputValue(metric?.recordedAt ?? new Date().toISOString())
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({
      ...form,
      views: parseNumber(form.views),
      likes: parseNumber(form.likes),
      comments: parseNumber(form.comments),
      favorites: parseNumber(form.favorites),
      shares: parseNumber(form.shares),
      followersGained: parseNumber(form.followersGained),
      conversion: parseNumber(form.conversion),
      recordedAt: fromDateTimeInput(form.recordedAt) || new Date().toISOString()
    });
    feedback.success('数据已保存', '这条内容的数据表现已更新，可继续进入复盘。');
  };

  return (
    <form className="panel form-grid" onSubmit={submit}>
      <div className="panel-header field-wide">
        <div>
          <p className="eyebrow">发布数据</p>
          <h2>记录这条内容的效果</h2>
        </div>
      </div>
      {[
        ['views', '播放/阅读'],
        ['likes', '点赞'],
        ['comments', '评论'],
        ['favorites', '收藏'],
        ['shares', '转发'],
        ['followersGained', '涨粉'],
        ['conversion', '转化']
      ].map(([key, label]) => (
        <label key={key} className="field">
          <span>{label}</span>
          <input
            type="number"
            min="0"
            value={form[key as keyof typeof form]}
            onChange={(event) => setForm({ ...form, [key]: parseNumber(event.target.value) })}
          />
        </label>
      ))}
      <label className="field">
        <span>记录时间</span>
        <DateTimePicker value={form.recordedAt} onChange={(value) => setForm({ ...form, recordedAt: value })} />
      </label>
      <div className="modal-actions field-wide">
        <button className="primary-button" type="submit">
          <Save size={16} />
          保存数据
        </button>
      </div>
      <input type="hidden" value={contentId} readOnly />
    </form>
  );
}

function ProgressItem({ done, label }: { done: boolean; label: string }) {
  return (
    <div className={`progress-item ${done ? 'progress-done' : ''}`}>
      <CheckCircle2 size={16} />
      <span>{label}</span>
    </div>
  );
}

function buildContentFlowSteps(hasTopic: boolean, content: { script: string; productionNote: string; plannedPublishAt: string; actualPublishAt: string; publishUrl: string }, tasks: Task[], hasMetric: boolean, hasReview: boolean) {
  return [
    { label: '选题', done: hasTopic, hint: hasTopic ? '已关联' : '未关联' },
    { label: '脚本', done: Boolean(content.script), hint: content.script ? '已填写' : '待补充' },
    { label: '制作', done: Boolean(content.productionNote || tasks.some((task) => task.isDone)), hint: '任务推进' },
    { label: '排期', done: Boolean(content.plannedPublishAt), hint: content.plannedPublishAt ? '已安排' : '未排期' },
    { label: '发布', done: Boolean(content.actualPublishAt || content.publishUrl), hint: content.actualPublishAt ? '已发布' : '待发布' },
    { label: '数据', done: hasMetric, hint: hasMetric ? '已录入' : '待记录' },
    { label: '复盘', done: hasReview, hint: hasReview ? '已沉淀' : '待复盘' }
  ];
}

interface ContentDetailPositionSnapshot {
  contentId: string;
  scrollY: number;
}

const contentDetailPositionKey = 'media-ops-content-detail-position';

function saveContentDetailPosition(snapshot: ContentDetailPositionSnapshot) {
  try {
    window.sessionStorage.setItem(contentDetailPositionKey, JSON.stringify(snapshot));
  } catch (error) {
    console.error('Failed to save content detail position', error);
  }
}

function restoreContentDetailPosition(contentId: string) {
  const frame = window.requestAnimationFrame(() => {
    try {
      const raw = window.sessionStorage.getItem(contentDetailPositionKey);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!isContentDetailPositionSnapshot(parsed) || parsed.contentId !== contentId) return;
      window.scrollTo({ top: parsed.scrollY, behavior: 'auto' });
      window.sessionStorage.removeItem(contentDetailPositionKey);
    } catch (error) {
      console.error('Failed to restore content detail position', error);
    }
  });

  return () => window.cancelAnimationFrame(frame);
}

function isContentDetailPositionSnapshot(value: unknown): value is ContentDetailPositionSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.contentId === 'string' && typeof candidate.scrollY === 'number' && Number.isFinite(candidate.scrollY);
}
