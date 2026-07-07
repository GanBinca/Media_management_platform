import { Ban, CheckCircle2, Copy, ExternalLink, RotateCcw, Rocket } from 'lucide-react';
import { useState } from 'react';
import type { Account, Content, PublishJob } from '../../types';
import { PUBLISH_JOB_STATUS_LABELS, PUBLISH_MODE_LABELS } from '../../types';
import { formatDateTime } from '../../utils/date';
import { isScheduledJobDue } from '../../services/publishService';
import { useFeedback } from '../../context/FeedbackContext';
import { getPlatformPublishConfig, resolvePublishPlatformCode } from '../../services/platformPublishConfig';

interface PublishRecordsProps {
  jobs: PublishJob[];
  accounts: Account[];
  content?: Content;
  materialUrls?: string[];
  notice?: string;
  onExecute: (jobId: string) => void;
  onRetry: (jobId: string) => void;
  onCancel: (jobId: string) => void;
  onManualComplete?: (jobId: string, publishUrl?: string) => void;
  onReadyForReview?: (jobId: string, publishUrl: string) => void;
}

export function PublishRecords({
  jobs,
  accounts,
  content,
  materialUrls = [],
  notice = '',
  onExecute,
  onRetry,
  onCancel,
  onManualComplete,
  onReadyForReview
}: PublishRecordsProps) {
  const feedback = useFeedback();
  const accountMap = new Map(accounts.map((account) => [account.id, account]));
  const [copyMessage, setCopyMessage] = useState('');
  const [publishUrls, setPublishUrls] = useState<Record<string, string>>({});

  const copyPublishText = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(buildPublishText(content));
      setCopyMessage('文案已复制，可以粘贴到对应平台后台。');
      feedback.success('文案已复制', '可以粘贴到对应平台后台完成辅助发布。');
    } catch (error) {
      console.error('Failed to copy publish text', error);
      setCopyMessage('复制失败，请手动选择文案复制。');
      feedback.error('复制失败', error instanceof Error ? error.message : '请手动选择文案复制。');
    }
  };

  const requestExecute = async (jobId: string) => {
    const confirmed = await feedback.confirm({
      title: '进入辅助发布？',
      description: '系统只会把状态标记为辅助发布中，不会自动发到平台。',
      confirmLabel: '进入辅助发布',
      loadingLabel: '处理中'
    });
    if (confirmed) onExecute(jobId);
  };

  const requestRetry = async (jobId: string) => {
    const confirmed = await feedback.confirm({
      title: '重新进入辅助发布？',
      description: '当前未接官方 API，只会重新生成辅助发布步骤。',
      confirmLabel: '重新辅助发布',
      loadingLabel: '处理中'
    });
    if (confirmed) onRetry(jobId);
  };

  const requestCancel = async (jobId: string) => {
    const confirmed = await feedback.confirm({
      title: '取消发布任务？',
      description: '取消后不会自动执行该定时发布任务。',
      confirmLabel: '取消任务',
      loadingLabel: '取消中',
      variant: 'danger'
    });
    if (confirmed) onCancel(jobId);
  };

  const requestManualComplete = async (jobId: string) => {
    if (!onManualComplete) return;
    const confirmed = await feedback.confirm({
      title: '手动标记为已发布？',
      description: '该操作只表示你已经在官方后台手动发布完成，系统不会自动向平台提交内容。',
      confirmLabel: '标记已发布',
      loadingLabel: '标记中'
    });
    if (confirmed) onManualComplete(jobId, publishUrls[jobId]?.trim());
  };

  const requestReadyForReview = async (jobId: string) => {
    if (!onReadyForReview) return;
    const publishUrl = publishUrls[jobId]?.trim() ?? '';
    if (!publishUrl) {
      feedback.warning('请先填写作品链接', '发布后粘贴作品链接，才能进入待复盘。');
      return;
    }
    const confirmed = await feedback.confirm({
      title: '进入待复盘？',
      description: '作品链接会保存到内容发布信息，内容状态会进入待复盘。',
      confirmLabel: '保存并进入复盘',
      loadingLabel: '保存中'
    });
    if (confirmed) onReadyForReview(jobId, publishUrl);
  };

  return (
    <section className="panel publish-record-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">发布记录</p>
          <h2>发布任务与辅助发布</h2>
          <span className="modal-subtitle">未接入官方 API 的平台只生成辅助发布步骤，不会自动发到平台。</span>
        </div>
      </div>
      {notice ? <div className="success-message publish-api-message">{notice}</div> : null}
      {copyMessage ? <p className="muted publish-copy-message">{copyMessage}</p> : null}

      <div className="publish-record-list">
        {jobs.map((job) => {
          const due = isScheduledJobDue(job);
          const hasAuxiliaryItems = isAssistedJob(job);
          const backendUrl = resolveBackendUrl(job, accountMap);
          const materialUrl = materialUrls[0] ?? '';
          const jobPublishUrl = publishUrls[job.id] ?? job.publishUrl ?? job.resultLogs.find((log) => log.publishUrl)?.publishUrl ?? '';
          return (
            <article className={`publish-record-card publish-record-${job.status}`} key={job.id}>
              <div className="publish-record-head">
                <div>
                  <span className={`badge ${job.status === 'success' ? 'badge-green' : job.status === 'failed' ? 'badge-orange' : job.status === 'scheduled' ? 'badge-blue' : 'badge-gray'}`}>
                    {PUBLISH_JOB_STATUS_LABELS[job.status]}
                  </span>
                  <span className="badge badge-gray">{PUBLISH_MODE_LABELS[job.publishMode]}</span>
                </div>
                <small>{formatDateTime(job.scheduledAt || job.createdAt)}</small>
              </div>
              <p>{job.note || '暂无发布备注。'}</p>
              {due ? (
                <div className="publish-due-alert">
                  <strong>该定时发布已到时间</strong>
                  <button className="secondary-button" type="button" onClick={() => void requestExecute(job.id)}>
                    <Rocket size={15} />
                    进入辅助发布
                  </button>
                </div>
              ) : null}
              <div className="publish-log-list">
                {job.resultLogs.length ? (
                  job.resultLogs.map((log) => (
                    <div className="publish-log-row" key={log.id}>
                      <span className="badge badge-blue">
                        辅助发布
                      </span>
                      <strong>{log.platform}/{log.accountName || accountMap.get(log.accountId)?.name || '未知账号'}</strong>
                      <small>{log.message}</small>
                      <small>{formatDateTime(log.publishedAt, '未发布')}</small>
                    </div>
                  ))
                ) : (
                  <p className="muted">尚未产生发布结果。</p>
                )}
              </div>
              {hasAuxiliaryItems ? (
                <div className="publish-assist-panel">
                  <div>
                    <strong>辅助发布</strong>
                    <small>该平台暂未接入官方发布 API。请复制材料，到官方后台手动发布，发布后粘贴作品链接并进入复盘。</small>
                  </div>
                  <div className="row-actions">
                    <button className="secondary-button" type="button" onClick={() => void copyPublishText()} disabled={!content}>
                      <Copy size={15} />
                      复制文案
                    </button>
                    {backendUrl ? (
                      <a className="secondary-button" href={backendUrl} target="_blank" rel="noreferrer">
                        <ExternalLink size={15} />
                        打开后台
                      </a>
                    ) : null}
                    {materialUrl ? (
                      <a className="secondary-button" href={materialUrl} target="_blank" rel="noreferrer">
                        <ExternalLink size={15} />
                        查看素材 URL
                      </a>
                    ) : null}
                    {onManualComplete ? (
                      <button className="primary-button" type="button" onClick={() => void requestManualComplete(job.id)}>
                        <CheckCircle2 size={15} />
                        手动标记已发布
                      </button>
                    ) : null}
                  </div>
                  <div className="publish-link-row">
                    <input
                      value={jobPublishUrl}
                      onChange={(event) => setPublishUrls((current) => ({ ...current, [job.id]: event.target.value }))}
                      placeholder="粘贴作品链接，例如 https://..."
                    />
                    {onReadyForReview ? (
                      <button className="secondary-button" type="button" onClick={() => void requestReadyForReview(job.id)}>
                        进入待复盘
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <div className="row-actions">
                {job.resultLogs.some((log) => log.status === 'failed') ? (
                  <button className="secondary-button" type="button" onClick={() => void requestRetry(job.id)}>
                    <RotateCcw size={15} />
                    重新发布失败项
                  </button>
                ) : null}
                {['scheduled', 'pending', 'draft'].includes(job.status) ? (
                  <button className="secondary-button danger-text" type="button" onClick={() => void requestCancel(job.id)}>
                    <Ban size={15} />
                    取消发布任务
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
        {!jobs.length ? <p className="muted">还没有辅助发布记录。点击“发布”可以生成平台预览和人工发布步骤。</p> : null}
      </div>
    </section>
  );
}

function buildPublishText(content: Content): string {
  return [
    content.title,
    content.script,
    content.coverNote ? `封面文案：${content.coverNote}` : '',
    content.productionNote ? `制作备注：${content.productionNote}` : ''
  ].filter(Boolean).join('\n\n');
}

function resolveBackendUrl(job: PublishJob, accountMap: Map<string, Account>): string {
  if (job.platformCode) return getPlatformPublishConfig(job.platformCode).assistantUrl;
  const account = job.accountIds.map((accountId) => accountMap.get(accountId)).find((item): item is Account => Boolean(item));
  const code = account ? resolvePublishPlatformCode(`${account.platformId} ${account.platform}`) : null;
  return code ? getPlatformPublishConfig(code).assistantUrl : account?.profileUrl || '';
}

function isAssistedJob(job: PublishJob) {
  return ['manual_pending', 'assisting', 'manual_published', 'link_required', 'review_pending'].includes(job.status) || job.resultLogs.some((log) => log.assistedOnly || log.status === 'skipped');
}
