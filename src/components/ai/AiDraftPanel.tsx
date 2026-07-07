import { Check, Copy, FilePlus2, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../context/FeedbackContext';
import type { Content, ContentInput, Topic } from '../../types';
import {
  AI_CONTENT_TYPES,
  AI_LENGTHS,
  AI_PLATFORMS,
  AI_TONES,
  canUseAiBackend,
  generateAiDraft,
  loadAiStatus,
  markAiDraftAdopted,
  type AiContentType,
  type AiDraft,
  type AiLength,
  type AiPlatform,
  type AiStatus,
  type AiTone
} from '../../services/aiContentService';

const PLATFORM_LABELS: Record<AiPlatform, string> = {
  douyin: '抖音',
  xiaohongshu: '小红书',
  bilibili: 'B站',
  wechat_channels: '视频号',
  wechat_official_account: '微信公众号'
};

const CONTENT_TYPE_LABELS: Record<AiContentType, string> = {
  short_video_script: '短视频脚本',
  image_text_note: '图文笔记',
  article: '文章',
  talking_script: '口播稿',
  shot_script: '分镜脚本'
};

const AI_DRAFT_MEMORY_KEY_PREFIX = 'media-ops-ai-draft';

export interface AiDraftPanelProps {
  topic?: Topic;
  content?: Content;
  onClose: () => void;
  onApplyToContent?: (patch: Partial<ContentInput>) => void;
  onCreateContent?: (patch: Partial<ContentInput>) => void;
}

export function AiDraftPanel({ topic, content, onClose, onApplyToContent, onCreateContent }: AiDraftPanelProps) {
  const { user } = useAuth();
  const feedback = useFeedback();
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [draft, setDraft] = useState<AiDraft | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [rememberDraft, setRememberDraft] = useState(true);
  const [form, setForm] = useState(() => ({
    platform: inferPlatform(topic) as AiPlatform,
    contentType: inferContentType(content ?? topic) as AiContentType,
    tone: '口语化' as AiTone,
    length: '中' as AiLength,
    extraRequirements: ''
  }));

  const sourceTitle = content?.title || topic?.title || '';
  const draftMemoryKey = useMemo(() => buildDraftMemoryKey(topic, content, sourceTitle), [content?.id, sourceTitle, topic?.id]);
  const draftPatch = useMemo(() => (draft ? buildContentPatch(draft) : null), [draft]);
  const canGenerate = Boolean(user && status?.enabled && status.remainingToday > 0 && sourceTitle.trim());

  useEffect(() => {
    const cachedDraft = readRememberedDraft(draftMemoryKey);
    if (cachedDraft) {
      setDraft(cachedDraft);
      setRememberDraft(true);
      return;
    }
    setDraft(null);
  }, [draftMemoryKey]);

  useEffect(() => {
    if (!rememberDraft) {
      forgetDraft(draftMemoryKey);
      return;
    }
    if (draft) {
      rememberGeneratedDraft(draftMemoryKey, draft);
    }
  }, [draft, draftMemoryKey, rememberDraft]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setStatusError('请先登录后再使用 AI 生成功能。');
      return;
    }
    if (!canUseAiBackend()) {
      setStatusError('AI 服务暂未开启，请联系平台管理员。');
      return;
    }
    loadAiStatus(user)
      .then((nextStatus) => {
        if (!active) return;
        setStatus(nextStatus);
        setStatusError(nextStatus.enabled ? '' : nextStatus.message);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatusError(error instanceof Error ? error.message : 'AI 服务暂未开启，请联系平台管理员。');
      });
    return () => {
      active = false;
    };
  }, [user]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !canGenerate) return;
    setIsGenerating(true);
    try {
      const nextDraft = await generateAiDraft(user, {
        topicId: topic?.id || content?.topicId || undefined,
        contentId: content?.id,
        topicTitle: sourceTitle,
        tags: content?.tags ?? topic?.tags,
        targetAudience: topic?.targetAudience,
        painPoint: topic?.audiencePainPoint,
        contentAngle: topic?.contentAngle,
        platform: form.platform,
        contentType: form.contentType,
        tone: form.tone,
        length: form.length,
        extraRequirements: form.extraRequirements
      });
      setDraft(nextDraft);
      setStatus((current) => (current ? { ...current, remainingToday: nextDraft.remainingToday } : current));
      feedback.success('AI 草稿已生成', 'AI 生成内容不会自动覆盖，点击采用后才会写入。');
    } catch (error) {
      feedback.error('生成失败，请稍后重试。', error instanceof Error ? error.message : '生成失败，请稍后重试。');
    } finally {
      setIsGenerating(false);
    }
  };

  const markAdopted = async () => {
    if (!user || !draft) return;
    try {
      await markAiDraftAdopted(user, draft.generationId);
    } catch (error) {
      console.error('Failed to mark AI draft adopted.', error);
    }
  };

  const applyPatch = async (patch: Partial<ContentInput>, label: string) => {
    onApplyToContent?.(patch);
    await markAdopted();
    feedback.success(label, '已写入当前内容。');
  };

  const createContent = async () => {
    if (!draftPatch) return;
    onCreateContent?.(draftPatch);
    await markAdopted();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal-panel ai-draft-panel" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">AI 生成文案/脚本</p>
            <h2>{sourceTitle || '未选择选题'}</h2>
            <span className="modal-subtitle">AI 生成内容不会自动覆盖，点击采用后才会写入。</span>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭 AI 生成面板" title="关闭">
            <X size={17} />
          </button>
        </div>

        <div className="ai-status-strip">
          <span className={`badge ${status?.enabled ? 'badge-green' : 'badge-orange'}`}>{status?.enabled ? 'AI 可用' : 'AI 暂不可用'}</span>
          <strong>今日剩余生成次数：{status?.remainingToday ?? 0}</strong>
          {statusError ? <small>{statusError}</small> : <small>当前模型：{status?.model ?? '未配置'}</small>}
        </div>

        <form className="form-grid ai-draft-form" onSubmit={submit}>
          <label className="field">
            <span>平台选择</span>
            <select value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value as AiPlatform })}>
              {AI_PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {PLATFORM_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>内容类型</span>
            <select value={form.contentType} onChange={(event) => setForm({ ...form, contentType: event.target.value as AiContentType })}>
              {AI_CONTENT_TYPES.map((item) => (
                <option key={item} value={item}>
                  {CONTENT_TYPE_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>语气</span>
            <select value={form.tone} onChange={(event) => setForm({ ...form, tone: event.target.value as AiTone })}>
              {AI_TONES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>长度</span>
            <select value={form.length} onChange={(event) => setForm({ ...form, length: event.target.value as AiLength })}>
              {AI_LENGTHS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field field-wide">
            <span>补充要求</span>
            <textarea
              value={form.extraRequirements}
              onChange={(event) => setForm({ ...form, extraRequirements: event.target.value })}
              placeholder="例如：更适合新手、增加互动提问、避免太夸张"
              rows={3}
            />
          </label>
          <div className="modal-actions field-wide">
            <label className="checkbox-field">
              <input type="checkbox" checked={rememberDraft} onChange={(event) => setRememberDraft(event.target.checked)} />
              <span>保留本次结果，下次打开继续查看</span>
            </label>
            <button className="primary-button" type="submit" disabled={!canGenerate || isGenerating}>
              <Sparkles size={16} />
              {isGenerating ? '生成中' : 'AI 生成文案/脚本'}
            </button>
          </div>
        </form>

        {draft ? (
          <div className="ai-draft-result">
            <AiTextList title="标题候选" items={draft.titleOptions} onAdopt={(value) => applyPatch({ title: value }, '标题已采用')} />
            <AiTextList title="开头钩子候选" items={draft.hookOptions} />
            <AiTextBlock title="正文文案" value={draft.mainCopy} onAdopt={() => applyPatch({ script: draft.mainCopy }, '正文已采用')} />
            {draft.shortVideoScript ? (
              <AiTextBlock title="脚本" value={formatScript(draft.shortVideoScript)} onAdopt={() => applyPatch({ script: formatScript(draft.shortVideoScript) }, '脚本已采用')} />
            ) : null}
            {draft.shotList?.length ? <AiTextBlock title="分镜" value={formatShotList(draft.shotList)} onAdopt={() => applyPatch({ productionNote: formatShotList(draft.shotList) }, '分镜已采用')} /> : null}
            <AiTextList title="封面文案" items={draft.coverTextOptions} onAdopt={(value) => applyPatch({ coverNote: value }, '封面文案已采用')} />
            <AiTextList title="话题标签" items={draft.hashtags} onAdopt={() => applyPatch({ tags: normalizeTags(draft.hashtags) }, '话题标签已采用')} />
            <AiTextList title="平台建议" items={draft.platformTips} copyable={false} />
            <AiTextList title="风险提醒" items={draft.riskWarnings} copyable={false} />
            <div className="modal-actions ai-adopt-actions">
              {onApplyToContent && draftPatch ? (
                <button className="primary-button" type="button" onClick={() => applyPatch(draftPatch, 'AI 草稿已全部采用')}>
                  <Check size={16} />
                  一键全部采用
                </button>
              ) : null}
              {onCreateContent && draftPatch ? (
                <button className="primary-button" type="button" onClick={() => void createContent()}>
                  <FilePlus2 size={16} />
                  采用并创建内容
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function AiTextList({
  title,
  items,
  onAdopt,
  copyable = true
}: {
  title: string;
  items: string[];
  onAdopt?: (value: string) => void;
  copyable?: boolean;
}) {
  return (
    <section className="ai-result-section">
      <h3>{title}</h3>
      <div className="ai-option-list">
        {items.map((item) => (
          <div key={item} className="ai-option-row">
            <span>{item}</span>
            {copyable || onAdopt ? (
              <div className="row-actions">
                {copyable ? <CopyButton value={item} /> : null}
                {onAdopt ? (
                  <button className="secondary-button" type="button" onClick={() => void onAdopt(item)}>
                    <Check size={15} />
                    采用
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function AiTextBlock({ title, value, onAdopt }: { title: string; value: string; onAdopt?: () => void }) {
  return (
    <section className="ai-result-section">
      <h3>{title}</h3>
      <p className="ai-copy-block">{value}</p>
      <div className="row-actions">
        <CopyButton value={value} />
        {onAdopt ? (
          <button className="secondary-button" type="button" onClick={() => void onAdopt()}>
            <Check size={15} />
            采用
          </button>
        ) : null}
      </div>
    </section>
  );
}

function CopyButton({ value }: { value: string }) {
  const feedback = useFeedback();
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    feedback.success('已复制', '内容已复制到剪贴板。');
  };
  return (
    <button className="secondary-button" type="button" onClick={() => void copy()}>
      <Copy size={15} />
      复制
    </button>
  );
}

function buildDraftMemoryKey(topic: Topic | undefined, content: Content | undefined, sourceTitle: string): string {
  if (content?.id) return `${AI_DRAFT_MEMORY_KEY_PREFIX}:content:${content.id}`;
  if (topic?.id) return `${AI_DRAFT_MEMORY_KEY_PREFIX}:topic:${topic.id}`;
  return `${AI_DRAFT_MEMORY_KEY_PREFIX}:title:${sourceTitle.trim() || 'default'}`;
}

function readRememberedDraft(key: string): AiDraft | null {
  try {
    const rawValue = window.localStorage.getItem(key);
    if (!rawValue) return null;
    const parsedValue = JSON.parse(rawValue) as unknown;
    return isAiDraft(parsedValue) ? parsedValue : null;
  } catch {
    return null;
  }
}

function rememberGeneratedDraft(key: string, draft: AiDraft): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    return;
  }
}

function forgetDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    return;
  }
}

function isAiDraft(value: unknown): value is AiDraft {
  if (!isRecord(value)) return false;
  return (
    typeof value.generationId === 'string' &&
    typeof value.remainingToday === 'number' &&
    isStringArray(value.titleOptions) &&
    isStringArray(value.hookOptions) &&
    typeof value.mainCopy === 'string' &&
    isStringArray(value.coverTextOptions) &&
    isStringArray(value.hashtags) &&
    isStringArray(value.platformTips) &&
    isStringArray(value.riskWarnings)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function buildContentPatch(draft: AiDraft): Partial<ContentInput> {
  return {
    title: draft.titleOptions[0] ?? '',
    script: draft.shortVideoScript ? formatScript(draft.shortVideoScript) : draft.mainCopy,
    coverNote: draft.coverTextOptions[0] ?? '',
    productionNote: draft.shotList?.length ? formatShotList(draft.shotList) : '',
    tags: normalizeTags(draft.hashtags)
  };
}

function normalizeTags(items: string[]): string[] {
  return items.map((item) => item.replace(/^#/, '').trim()).filter(Boolean);
}

function formatScript(script: AiDraft['shortVideoScript']): string {
  if (!script) return '';
  return [`开场：${script.opening}`, `主体：${script.body}`, `结尾：${script.ending}`].join('\n\n');
}

function formatShotList(items: AiDraft['shotList']): string {
  if (!items?.length) return '';
  return items.map((item, index) => `${index + 1}. ${item.scene}\n画面：${item.visual}\n旁白：${item.narration}\n字幕：${item.subtitle}`).join('\n\n');
}

function inferPlatform(topic?: Topic): AiPlatform {
  const raw = topic?.platformIds.join(' ').toLowerCase() ?? '';
  if (raw.includes('xiaohongshu')) return 'xiaohongshu';
  if (raw.includes('bilibili')) return 'bilibili';
  if (raw.includes('wechat_channels')) return 'wechat_channels';
  if (raw.includes('wechat_official')) return 'wechat_official_account';
  return 'douyin';
}

function inferContentType(source?: Content | Topic): AiContentType {
  const raw = source?.type ?? '';
  if (raw.includes('图文')) return 'image_text_note';
  if (raw.includes('文章')) return 'article';
  if (raw.includes('口播')) return 'talking_script';
  if (raw.includes('分镜')) return 'shot_script';
  return 'short_video_script';
}
