import { Clock, Rocket, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import type { Account, Content, Material, PublishJob, PublishJobInput, PublishMode } from '../../types';
import { PUBLISH_MODE_LABELS } from '../../types';
import { ButtonSpinner, useFeedback } from '../../context/FeedbackContext';
import { isTokenExpired } from '../../services/accountAuthService';
import { fromDateTimeInput, toDateTimeInputValue } from '../../utils/date';
import { DateTimePicker } from '../DateTimePicker';

interface PublishDialogProps {
  content: Content;
  accounts: Account[];
  materials?: Material[];
  onCancel: () => void;
  onSubmit: (input: PublishJobInput) => Promise<PublishJob | void> | PublishJob | void;
}

interface PublishProgressItem {
  accountId: string;
  accountName: string;
  platform: string;
  status: 'pending' | 'success' | 'failed' | 'skipped';
  message: string;
}

export function PublishDialog({ content, accounts, materials = [], onCancel, onSubmit }: PublishDialogProps) {
  const feedback = useFeedback();
  const authorizedAccounts = useMemo(
    () => accounts.filter((account) => account.auth.status === 'authorized' || Boolean(account.auth.refreshToken)),
    [accounts]
  );
  const defaultAccountIds = content.accountIds.filter((accountId) => authorizedAccounts.some((account) => account.id === accountId));
  const defaultPublishMode: PublishMode = content.plannedPublishAt ? 'scheduled' : 'immediate';
  const [accountIds, setAccountIds] = useState(defaultAccountIds);
  const [publishMode, setPublishMode] = useState<PublishMode>(defaultPublishMode);
  const [scheduledAt, setScheduledAt] = useState(toDateTimeInputValue(defaultScheduledAt(content)));
  const [note, setNote] = useState('');
  const [douyinVideoId, setDouyinVideoId] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [progress, setProgress] = useState<PublishProgressItem[]>([]);
  const groupedAccounts = useMemo(() => groupAccountsByPlatform(authorizedAccounts), [authorizedAccounts]);
  const selectedAccounts = useMemo(() => authorizedAccounts.filter((account) => accountIds.includes(account.id)), [accountIds, authorizedAccounts]);
  const hasDouyinAccount = selectedAccounts.some((account) => resolveAccountPlatformCode(account) === 'douyin');
  const videoMaterials = useMemo(
    () => materials.filter((material) => isVideoMaterial(material) && material.sourceUrl.trim()),
    [materials]
  );
  const baseSnapshot = useMemo(
    () => JSON.stringify({ accountIds: defaultAccountIds, publishMode: defaultPublishMode, scheduledAt: toDateTimeInputValue(defaultScheduledAt(content)), note: '', douyinVideoId: '' }),
    [content, defaultAccountIds, defaultPublishMode]
  );
  const currentSnapshot = useMemo(() => JSON.stringify({ accountIds, publishMode, scheduledAt, note, douyinVideoId }), [accountIds, douyinVideoId, note, publishMode, scheduledAt]);
  const isDirty = baseSnapshot !== currentSnapshot;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!accountIds.length) {
      feedback.warning('请选择发布账号', '没有已勾选账号时无法创建辅助发布记录。');
      return;
    }
    if (publishing || submitted) return;
    setPublishing(true);
    const targetAccounts = authorizedAccounts.filter((account) => accountIds.includes(account.id));
    setProgress(
      targetAccounts.map((account) => ({
        accountId: account.id,
        accountName: account.name,
        platform: account.platform,
        status: 'pending',
        message: publishMode === 'scheduled' ? '准备创建定时发布提醒' : '准备辅助发布'
      }))
    );

    try {
      const job = await onSubmit({
        contentId: content.id,
        accountIds,
        publishMode,
        scheduledAt: publishMode === 'scheduled' ? fromDateTimeInput(scheduledAt) : new Date().toISOString(),
        note: note.trim(),
        platformPayload: hasDouyinAccount && douyinVideoId.trim()
          ? {
              title: content.title,
              body: content.script,
              topics: content.tags,
              coverUrl: content.coverNote,
              materialUrls: videoMaterials.map((material) => material.sourceUrl).filter(Boolean),
              scheduledAt: publishMode === 'scheduled' ? fromDateTimeInput(scheduledAt) : '',
              enableScheduled: publishMode === 'scheduled',
              specialFields: { description: douyinVideoId.trim() }
            }
          : undefined
      });
      applyJobProgress(job, targetAccounts, publishMode, updateProgress);
      setSubmitted(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建辅助发布记录失败。';
      targetAccounts.forEach((account) => {
        updateProgress(account.id, {
          status: 'failed',
          message
        });
      });
    } finally {
      setPublishing(false);
    }
  };

  const updateProgress = (accountId: string, patch: Pick<PublishProgressItem, 'status' | 'message'>) => {
    setProgress((current) => current.map((item) => (item.accountId === accountId ? { ...item, ...patch } : item)));
  };

  const toggleAccount = (accountId: string) => {
    setAccountIds((current) =>
      current.includes(accountId) ? current.filter((id) => id !== accountId) : [...current, accountId]
    );
  };

  const requestClose = async () => {
    if (!submitted && isDirty) {
      const confirmed = await feedback.confirm({
        title: '关闭发布设置？',
        description: '当前发布设置有未保存修改，关闭后本次选择不会保留。',
        confirmLabel: '确认关闭',
        variant: 'danger'
      });
      if (!confirmed) return;
    }
    onCancel();
  };

  return (
    <div className="modal-backdrop" onClick={() => void requestClose()}>
      <form className="modal-panel publish-dialog" onSubmit={submit} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">发布操作中心</p>
            <h2>{content.title}</h2>
            <span className="modal-subtitle">当前可生成辅助发布项。正式授权开放后，系统会引导你前往平台官方页面完成授权。</span>
          </div>
          <button className="icon-button" type="button" onClick={() => void requestClose()} aria-label="关闭">
            <X size={18} />
          </button>
        </div>
        <div className="publish-mock-banner">
          <span className="badge badge-blue">辅助发布</span>
          <p>当前为辅助发布，不会自动发到平台；你可以复制文案、打开创作者后台并手动记录发布结果。</p>
        </div>

        <section className="publish-preview">
          <article>
            <strong>脚本/文案</strong>
            <p>{content.script || '还没有填写脚本或文案。'}</p>
          </article>
          <article>
            <strong>封面文案</strong>
            <p>{content.coverNote || '暂无封面文案。'}</p>
          </article>
          <article>
            <strong>制作备注</strong>
            <p>{content.productionNote || content.remark || '暂无备注。'}</p>
          </article>
        </section>

        <section className="publish-account-section">
          <div className="panel-header">
            <div>
              <p className="eyebrow">发布账号</p>
              <h2>选择发布账号</h2>
            </div>
            <span className="badge badge-blue">已选 {accountIds.length} 个</span>
          </div>
          <div className="publish-account-groups">
            {groupedAccounts.map((group) => (
              <div className="publish-platform-group" key={group.platform}>
                <strong>{group.platform}</strong>
                <div className="checkbox-grid">
                  {group.accounts.map((account) => (
                    <label className="check-card" key={account.id}>
                      <input type="checkbox" checked={accountIds.includes(account.id)} onChange={() => toggleAccount(account.id)} />
                      <strong>{account.name}</strong>
                      <small>
                        {isTokenExpired(account.auth)
                          ? '授权已失效，可先使用辅助发布'
                          : `授权有效至 ${toDateTimeInputValue(account.auth.tokenExpiresAt).replace('T', ' ')}`}
                      </small>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {!authorizedAccounts.length ? <p className="muted">暂无已授权账号。你仍然可以在账号矩阵保存账号资料，并使用辅助发布。</p> : null}
          </div>
        </section>

        {hasDouyinAccount ? (
          <section className="publish-preview">
            <article>
              <strong>抖音发布预览</strong>
              <p>{content.script || content.title}</p>
            </article>
            <article>
              <strong>自动上传素材</strong>
              <p>
                {douyinVideoId.trim()
                  ? `使用手动 video_id：${douyinVideoId.trim()}`
                  : videoMaterials[0]
                    ? `${videoMaterials[0].name}：${videoMaterials[0].sourceUrl}`
                    : '未关联视频素材时，后端会生成辅助发布结果，不会调用真实发布接口。'}
              </p>
            </article>
          </section>
        ) : null}

        <section className="publish-options">
          <div className="segmented-control">
            {(['immediate', 'scheduled'] as PublishMode[]).map((mode) => (
              <button key={mode} className={publishMode === mode ? 'active' : ''} type="button" onClick={() => setPublishMode(mode)}>
                {mode === 'immediate' ? <Rocket size={15} /> : <Clock size={15} />}
                {PUBLISH_MODE_LABELS[mode]}
              </button>
            ))}
          </div>
          {publishMode === 'scheduled' ? (
            <label className="field">
              <span>定时发布时间</span>
              <DateTimePicker value={scheduledAt} onChange={setScheduledAt} required />
            </label>
          ) : null}
          <label className="field field-wide">
            <span>发布备注</span>
            <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="例如：该平台暂未接入真实发布 API 时，生成辅助发布操作。" />
          </label>
          {hasDouyinAccount ? (
            <label className="field field-wide">
              <span>抖音 video_id</span>
              <input
                value={douyinVideoId}
                onChange={(event) => setDouyinVideoId(event.target.value)}
                placeholder="由抖音素材/视频上传流程返回；未填写则走辅助发布"
              />
            </label>
          ) : null}
        </section>

        {progress.length ? (
          <section className="publish-result-preview">
            <strong>发布结果</strong>
            <div className="publish-log-list">
              {progress.map((item) => (
                <div key={item.accountId} className={`publish-log-row publish-progress-${item.status}`}>
                  <span className={`badge ${item.status === 'success' ? 'badge-green' : item.status === 'failed' ? 'badge-orange' : 'badge-blue'}`}>
                    {item.status === 'success' ? '成功' : item.status === 'failed' ? '失败' : item.status === 'skipped' ? '辅助发布' : '处理中'}
                  </span>
                  <strong>
                    {item.platform}/{item.accountName}
                  </strong>
                  <small>{item.message}</small>
                  <small>{publishMode === 'scheduled' ? '定时任务' : '立即发布'}</small>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={() => void requestClose()}>
            {submitted ? '完成' : '取消'}
          </button>
          <button className="primary-button" type="submit" disabled={!accountIds.length || publishing || submitted}>
            {publishing ? <ButtonSpinner /> : <Rocket size={16} />}
            {publishing ? '生成中' : '创建辅助发布'}
          </button>
        </div>
      </form>
    </div>
  );
}

function applyJobProgress(
  job: PublishJob | void,
  targetAccounts: Account[],
  publishMode: PublishMode,
  updateProgress: (accountId: string, patch: Pick<PublishProgressItem, 'status' | 'message'>) => void
) {
  if (job?.resultLogs.length) {
    targetAccounts.forEach((account) => {
      const log = job.resultLogs.find((item) => item.accountId === account.id);
      updateProgress(account.id, {
        status: log?.status ?? 'skipped',
        message: log?.message ?? '该账号未产生发布结果，请检查发布任务记录。'
      });
    });
    return;
  }

  targetAccounts.forEach((account) => {
    updateProgress(account.id, {
      status: 'success',
      message: publishMode === 'scheduled' ? '定时发布提醒已创建，并已同步到发布日历。' : '辅助发布记录已创建。'
    });
  });
}

function resolveAccountPlatformCode(account: Account) {
  const rawValue = `${account.platformId} ${account.platform}`.toLowerCase();
  if (rawValue.includes('douyin') || rawValue.includes('抖音')) return 'douyin';
  return account.platformId;
}

function isVideoMaterial(material: Material) {
  const rawValue = `${material.type} ${material.sourceUrl}`.toLowerCase();
  return rawValue.includes('视频') || rawValue.includes('video') || /\.(mp4|mov|avi)(\?|#|$)/i.test(material.sourceUrl);
}

function groupAccountsByPlatform(accounts: Account[]) {
  const map = new Map<string, Account[]>();
  accounts.forEach((account) => {
    const list = map.get(account.platform) ?? [];
    list.push(account);
    map.set(account.platform, list);
  });
  return Array.from(map.entries()).map(([platform, list]) => ({ platform, accounts: list }));
}

function defaultScheduledAt(content: Content) {
  if (content.plannedPublishAt) return content.plannedPublishAt;
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(20, 0, 0, 0);
  return next.toISOString();
}
