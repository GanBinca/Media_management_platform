import { CalendarClock, CheckCircle2, Copy, ExternalLink, Rocket, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import type {
  Account,
  Content,
  Material,
  PlatformPublishFieldKey,
  PlatformPublishPayload,
  PublishJob,
  PublishJobInput,
  PublishPlatformCode
} from '../../types';
import { PUBLISH_CONTENT_KIND_LABELS } from '../../types';
import { ButtonSpinner, useFeedback } from '../../context/FeedbackContext';
import { fromDateTimeInput, toDateTimeInputValue } from '../../utils/date';
import { joinTags, splitTags } from '../../utils/format';
import { DateTimePicker } from '../DateTimePicker';
import { PLATFORM_PUBLISH_CONFIG_LIST, getPlatformPublishConfig, resolvePublishPlatformCode } from '../../services/platformPublishConfig';
import {
  BilibiliPublishPreview,
  DouyinPublishPreview,
  WechatChannelsPublishPreview,
  WechatOfficialAccountPublishPreview,
  XiaohongshuPublishPreview
} from './PlatformPublishPreviews';

interface PublishDialogProps {
  content: Content;
  accounts: Account[];
  materials?: Material[];
  onCancel: () => void;
  onSubmit: (input: PublishJobInput) => Promise<PublishJob | void> | PublishJob | void;
}

type ValidationResult = {
  valid: boolean;
  messages: string[];
};

const commonFieldKeys: PlatformPublishFieldKey[] = ['title', 'body', 'description', 'topics', 'tags', 'coverUrl', 'materialUrls', 'scheduledAt', 'enableScheduled'];

export function PublishDialogV2({ content, accounts, materials = [], onCancel, onSubmit }: PublishDialogProps) {
  const feedback = useFeedback();
  const initialPlatformCode = inferInitialPlatformCode(content, accounts);
  const [platformCode, setPlatformCode] = useState<PublishPlatformCode>(initialPlatformCode);
  const [title, setTitle] = useState(content.title);
  const [body, setBody] = useState(content.script || content.remark);
  const [topicsText, setTopicsText] = useState(joinTags(content.tags));
  const [coverUrl, setCoverUrl] = useState(findCoverUrl(materials));
  const [selectedMaterialUrls, setSelectedMaterialUrls] = useState(() => materials.map(getMaterialUrl).filter(Boolean));
  const [enableScheduled, setEnableScheduled] = useState(Boolean(content.plannedPublishAt));
  const [scheduledAt, setScheduledAt] = useState(toDateTimeInputValue(defaultScheduledAt(content)));
  const [note, setNote] = useState('');
  const [specialFields, setSpecialFields] = useState<PlatformPublishPayload['specialFields']>(() => ({
    category: content.category,
    description: content.script,
    tags: joinTags(content.tags),
    collection: '',
    location: '',
    product: '',
    visibility: '公开可见',
    isOriginal: false,
    author: '',
    summary: content.remark || content.productionNote
  }));
  const [submitting, setSubmitting] = useState(false);
  const [submittedJob, setSubmittedJob] = useState<PublishJob | null>(null);

  const config = getPlatformPublishConfig(platformCode);
  const platformAccounts = useMemo(
    () => accounts.filter((account) => resolvePublishPlatformCode(`${account.platformId} ${account.platform}`) === platformCode),
    [accounts, platformCode]
  );
  const targetAccountIds = useMemo(() => {
    const preferred = content.accountIds.filter((accountId) => platformAccounts.some((account) => account.id === accountId));
    return preferred.length ? preferred : platformAccounts.map((account) => account.id);
  }, [content.accountIds, platformAccounts]);
  const accountName = platformAccounts[0]?.name || `${config.name}辅助发布`;
  const payload = buildPayload({ title, body, topicsText, coverUrl, selectedMaterialUrls, enableScheduled, scheduledAt, specialFields });
  const validation = validatePayload(config.requiredFields, payload, config.textLimits);
  const specialFieldKeys = uniqueFieldKeys([...config.requiredFields, ...config.recommendedFields]).filter((key) => !commonFieldKeys.includes(key));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const latestValidation = validatePayload(config.requiredFields, payload, config.textLimits);
    if (!latestValidation.valid) {
      feedback.warning('发布前检查未通过', latestValidation.messages.join('；'));
      return;
    }
    setSubmitting(true);
    try {
      const job = await onSubmit({
        contentId: content.id,
        accountIds: targetAccountIds,
        platformCode,
        publishMode: enableScheduled ? 'scheduled' : 'immediate',
        scheduledAt: enableScheduled ? fromDateTimeInput(scheduledAt) : new Date().toISOString(),
        note: note.trim() || '当前为辅助发布，不会自动发到平台。',
        platformPayload: payload
      });
      setSubmittedJob(job ?? null);
      feedback.success('辅助发布记录已创建', '请复制材料并到官方后台手动发布，系统不会自动发到平台。');
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建辅助发布记录失败。';
      feedback.error('创建失败', message);
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = async (label: string, value: string) => {
    if (!value.trim()) {
      feedback.warning(`${label}为空`, '请先填写内容再复制。');
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      feedback.success(`${label}已复制`, '可以粘贴到对应平台发布后台。');
    } catch (error) {
      console.error(`Failed to copy ${label}`, error);
      feedback.error('复制失败', error instanceof Error ? error.message : '请手动选择内容复制。');
    }
  };

  const toggleMaterial = (url: string) => {
    setSelectedMaterialUrls((current) => (current.includes(url) ? current.filter((item) => item !== url) : [...current, url]));
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <form className="modal-panel publish-dialog platform-publish-dialog" onSubmit={submit} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">多平台发布预览</p>
            <h2>{content.title}</h2>
            <span className="modal-subtitle">当前为辅助发布流程，不会自动发到平台，也不会要求输入平台账号密码或验证码。</span>
          </div>
          <button className="icon-button" type="button" onClick={onCancel} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="publish-mock-banner">
          <span className="badge badge-blue">辅助发布</span>
          <p>发布模式：{config.publishMode}；未来扩展点：{config.adapterKey}。接入官方 API 前，只提供预览、复制、打开后台和人工标记。</p>
        </div>

        <section className="platform-selector" aria-label="选择发布平台">
          {PLATFORM_PUBLISH_CONFIG_LIST.map((item) => (
            <button
              key={item.code}
              className={item.code === platformCode ? 'active' : ''}
              type="button"
              onClick={() => setPlatformCode(item.code)}
            >
              <strong>{item.name}</strong>
              <small>{item.supportedContentTypes.map((kind) => PUBLISH_CONTENT_KIND_LABELS[kind]).join(' / ')}</small>
            </button>
          ))}
        </section>

        <section className="platform-publish-grid">
          <div className="platform-form-stack">
            <div className="platform-field-card">
              <div className="panel-header compact-panel-header">
                <div>
                  <p className="eyebrow">发布字段</p>
                  <h2>{config.name}字段</h2>
                </div>
                <span className="badge badge-gray">{config.apiStatus}</span>
              </div>

              {config.requiredFields.includes('title') || config.recommendedFields.includes('title') ? (
                <label className="field">
                  <span>标题{config.requiredFields.includes('title') ? ' *' : ''}</span>
                  <input value={title} maxLength={config.textLimits.title} onChange={(event) => setTitle(event.target.value)} />
                  <small>{countText(title, config.textLimits.title)}</small>
                </label>
              ) : null}

              {config.requiredFields.includes('body') || config.recommendedFields.includes('body') || config.requiredFields.includes('description') ? (
                <label className="field">
                  <span>{platformCode === 'bilibili' ? '简介' : platformCode === 'wechatChannels' ? '描述' : '正文/文案'} *</span>
                  <textarea value={body} maxLength={config.textLimits.body ?? config.textLimits.description} onChange={(event) => setBody(event.target.value)} rows={5} />
                  <small>{countText(body, config.textLimits.body ?? config.textLimits.description)}</small>
                </label>
              ) : null}

              {config.requiredFields.includes('topics') || config.recommendedFields.includes('topics') || config.requiredFields.includes('tags') ? (
                <label className="field">
                  <span>{platformCode === 'bilibili' ? '标签' : '话题/标签'} *</span>
                  <input value={topicsText} onChange={(event) => setTopicsText(event.target.value)} placeholder="用空格或逗号分隔" />
                  <small>{splitTags(topicsText).length}/{config.textLimits.topics ?? 20}</small>
                </label>
              ) : null}

              {config.requiredFields.includes('coverUrl') || config.recommendedFields.includes('coverUrl') ? (
                <label className="field">
                  <span>封面{config.requiredFields.includes('coverUrl') ? ' *' : ''}</span>
                  <input value={coverUrl} onChange={(event) => setCoverUrl(event.target.value)} placeholder="粘贴封面素材链接或填写封面说明" />
                </label>
              ) : null}

              {specialFieldKeys.map((key) => (
                <SpecialField key={key} fieldKey={key} value={specialFields[key]} onChange={(value) => setSpecialFields((current) => ({ ...current, [key]: value }))} />
              ))}

              <div className="platform-schedule-row">
                <label className="toggle-line">
                  <input type="checkbox" checked={enableScheduled} onChange={(event) => setEnableScheduled(event.target.checked)} />
                  <span>定时发布提示</span>
                </label>
                {enableScheduled ? (
                  <label className="field">
                    <span>发布时间</span>
                    <DateTimePicker value={scheduledAt} onChange={setScheduledAt} required />
                  </label>
                ) : null}
              </div>

              <label className="field">
                <span>辅助发布备注</span>
                <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} placeholder="例如：发布后先补作品链接，再进入数据记录。" />
              </label>
            </div>

            <div className="platform-field-card">
              <div className="panel-header compact-panel-header">
                <div>
                  <p className="eyebrow">素材</p>
                  <h2>选择视频/图片素材</h2>
                </div>
                <span className="badge badge-blue">{selectedMaterialUrls.length} 个</span>
              </div>
              <div className="material-select-list">
                {materials.map((material) => {
                  const url = getMaterialUrl(material);
                  if (!url) return null;
                  return (
                    <label className="check-card" key={material.id}>
                      <input type="checkbox" checked={selectedMaterialUrls.includes(url)} onChange={() => toggleMaterial(url)} />
                      <strong>{material.name}</strong>
                      <small>{material.type} · {url}</small>
                    </label>
                  );
                })}
                {!materials.length ? <p className="muted">当前内容还没有关联素材。若平台要求素材，请先到内容详情添加素材链接。</p> : null}
              </div>
              <ul className="platform-requirement-list">
                {config.mediaRequirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="platform-preview-stack">
            <RenderPlatformPreview configCode={platformCode} payload={payload} accountName={accountName} />
            <div className="platform-assist-actions">
              <button className="secondary-button" type="button" onClick={() => void copyText('标题', title)}>
                <Copy size={15} />
                复制标题
              </button>
              <button className="secondary-button" type="button" onClick={() => void copyText('正文', body)}>
                <Copy size={15} />
                复制正文
              </button>
              <button className="secondary-button" type="button" onClick={() => void copyText('话题/标签', splitTags(topicsText).join(' '))}>
                <Copy size={15} />
                复制话题/标签
              </button>
              <a className="secondary-button" href={config.assistantUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={15} />
                打开官方后台
              </a>
            </div>
            <div className={validation.valid ? 'success-message' : 'error-message'}>
              <CheckCircle2 size={16} />
              <span>{validation.valid ? '发布前检查通过。当前仍为辅助发布，不会自动发到平台。' : validation.messages.join('；')}</span>
            </div>
            {submittedJob ? (
              <div className="success-message">
                <CalendarClock size={16} />
                <span>已创建辅助发布记录：{submittedJob.id}。发布后请在记录区粘贴作品链接并进入复盘。</span>
              </div>
            ) : null}
          </div>
        </section>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>
            完成/关闭
          </button>
          <button className="primary-button" type="submit" disabled={submitting}>
            {submitting ? <ButtonSpinner /> : <Rocket size={16} />}
            确认辅助发布
          </button>
        </div>
      </form>
    </div>
  );
}

function RenderPlatformPreview({ configCode, payload, accountName }: { configCode: PublishPlatformCode; payload: PlatformPublishPayload; accountName: string }) {
  const config = getPlatformPublishConfig(configCode);
  if (configCode === 'douyin') return <DouyinPublishPreview config={config} payload={payload} accountName={accountName} />;
  if (configCode === 'bilibili') return <BilibiliPublishPreview config={config} payload={payload} accountName={accountName} />;
  if (configCode === 'xiaohongshu') return <XiaohongshuPublishPreview config={config} payload={payload} accountName={accountName} />;
  if (configCode === 'wechatChannels') return <WechatChannelsPublishPreview config={config} payload={payload} accountName={accountName} />;
  return <WechatOfficialAccountPublishPreview config={config} payload={payload} accountName={accountName} />;
}

function SpecialField({
  fieldKey,
  value,
  onChange
}: {
  fieldKey: PlatformPublishFieldKey;
  value: string | boolean | undefined;
  onChange: (value: string | boolean) => void;
}) {
  if (fieldKey === 'isOriginal') {
    return (
      <label className="toggle-line">
        <input type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} />
        <span>原创声明</span>
      </label>
    );
  }
  return (
    <label className="field">
      <span>{fieldLabel(fieldKey)}</span>
      <input value={typeof value === 'string' ? value : ''} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function buildPayload(input: {
  title: string;
  body: string;
  topicsText: string;
  coverUrl: string;
  selectedMaterialUrls: string[];
  enableScheduled: boolean;
  scheduledAt: string;
  specialFields: PlatformPublishPayload['specialFields'];
}): PlatformPublishPayload {
  return {
    title: input.title.trim(),
    body: input.body.trim(),
    topics: splitTags(input.topicsText),
    coverUrl: input.coverUrl.trim(),
    materialUrls: input.selectedMaterialUrls,
    scheduledAt: input.enableScheduled ? fromDateTimeInput(input.scheduledAt) : '',
    enableScheduled: input.enableScheduled,
    specialFields: input.specialFields
  };
}

function validatePayload(
  requiredFields: PlatformPublishFieldKey[],
  payload: PlatformPublishPayload,
  textLimits: { title?: number; body?: number; topics?: number; summary?: number; description?: number }
): ValidationResult {
  const messages: string[] = [];
  requiredFields.forEach((field) => {
    if (field === 'title' && !payload.title) messages.push('标题必填');
    if ((field === 'body' || field === 'description') && !payload.body) messages.push('正文/简介必填');
    if ((field === 'topics' || field === 'tags') && !payload.topics.length) messages.push('话题/标签必填');
    if (field === 'coverUrl' && !payload.coverUrl) messages.push('封面必填');
    if (field === 'materialUrls' && !payload.materialUrls.length) messages.push('请至少选择一个视频或图片素材');
    if (!commonFieldKeys.includes(field) && !payload.specialFields[field]) messages.push(`${fieldLabel(field)}必填`);
  });
  if (textLimits.title && payload.title.length > textLimits.title) messages.push(`标题超过 ${textLimits.title} 字`);
  if (textLimits.body && payload.body.length > textLimits.body) messages.push(`正文超过 ${textLimits.body} 字`);
  if (textLimits.description && payload.body.length > textLimits.description) messages.push(`简介超过 ${textLimits.description} 字`);
  if (textLimits.summary) {
    const summary = payload.specialFields.summary;
    if (typeof summary === 'string' && summary.length > textLimits.summary) messages.push(`摘要超过 ${textLimits.summary} 字`);
  }
  if (textLimits.topics && payload.topics.length > textLimits.topics) messages.push(`话题/标签超过 ${textLimits.topics} 个`);
  return { valid: messages.length === 0, messages };
}

function fieldLabel(fieldKey: PlatformPublishFieldKey) {
  const labels: Record<PlatformPublishFieldKey, string> = {
    title: '标题',
    body: '正文',
    topics: '话题',
    coverUrl: '封面',
    materialUrls: '素材',
    scheduledAt: '发布时间',
    enableScheduled: '定时发布',
    category: '分区',
    tags: '标签',
    description: '简介',
    collection: '合集',
    location: '地点',
    product: '商品',
    visibility: '可见范围',
    isOriginal: '原创声明',
    author: '作者',
    summary: '摘要'
  };
  return labels[fieldKey];
}

function inferInitialPlatformCode(content: Content, accounts: Account[]): PublishPlatformCode {
  const selectedAccount = content.accountIds.map((accountId) => accounts.find((account) => account.id === accountId)).find(Boolean);
  const code = selectedAccount ? resolvePublishPlatformCode(`${selectedAccount.platformId} ${selectedAccount.platform}`) : null;
  if (code) return code;
  if (content.type === '长视频') return 'bilibili';
  if (content.type === '图文') return 'xiaohongshu';
  return 'douyin';
}

function defaultScheduledAt(content: Content) {
  if (content.plannedPublishAt) return content.plannedPublishAt;
  const next = new Date();
  next.setDate(next.getDate() + 1);
  next.setHours(20, 0, 0, 0);
  return next.toISOString();
}

function getMaterialUrl(material: Material) {
  return material.archivedImageUrl || material.sourceUrl || '';
}

function findCoverUrl(materials: Material[]) {
  return materials.find((material) => `${material.type} ${material.sourceUrl}`.includes('图片'))?.sourceUrl ?? '';
}

function uniqueFieldKeys(values: PlatformPublishFieldKey[]) {
  return Array.from(new Set(values));
}

function countText(value: string, limit?: number) {
  return limit ? `${value.length}/${limit}` : `${value.length} 字`;
}
