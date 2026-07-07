import { Save, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  CONTENT_TYPES,
  PRIORITIES,
  TOPIC_STAGES,
  TOPIC_STAGE_LABELS,
  type Account,
  type IdeaScore,
  type Platform,
  type Topic,
  type TopicInput
} from '../types';
import { fromDateTimeInput, toDateTimeInputValue } from '../utils/date';
import { joinTags, splitTags } from '../utils/format';
import { useFeedback } from '../context/FeedbackContext';
import { DateTimePicker } from './DateTimePicker';

interface TopicFormProps {
  accounts: Account[];
  platforms?: Platform[];
  initial?: Topic;
  onCancel: () => void;
  onSubmit: (input: TopicInput) => void;
}

const emptyTopic: TopicInput = {
  title: '',
  stage: 'idea',
  type: '图文',
  accountIds: [],
  platformIds: [],
  category: '',
  tags: [],
  priority: '中',
  source: '',
  targetAudience: '',
  audiencePainPoint: '',
  contentAngle: '',
  expectedInteraction: '',
  referenceLink: '',
  ideaScore: {
    audiencePain: 3,
    productionDifficulty: 3,
    platformFit: 3,
    seriesPotential: 3,
    conversionValue: 3
  },
  plannedPublishAt: '',
  remark: ''
};

const scoreFields: Array<{ key: keyof IdeaScore; label: string }> = [
  { key: 'audiencePain', label: '痛点强度' },
  { key: 'productionDifficulty', label: '制作难度' },
  { key: 'platformFit', label: '平台匹配' },
  { key: 'seriesPotential', label: '系列潜力' },
  { key: 'conversionValue', label: '转化价值' }
];

export function TopicForm({ accounts, platforms = [], initial, onCancel, onSubmit }: TopicFormProps) {
  const feedback = useFeedback();
  const base = useMemo<TopicInput>(() => {
    if (!initial) return emptyTopic;
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = initial;
    return rest;
  }, [initial]);

  const [form, setForm] = useState({
    ...base,
    tagsText: joinTags(base.tags),
    plannedPublishAt: toDateTimeInputValue(base.plannedPublishAt)
  });
  const baseSnapshot = useMemo(() => JSON.stringify(buildTopicSnapshot(base)), [base]);
  const currentSnapshot = useMemo(() => JSON.stringify(buildTopicFormSnapshot(form)), [form]);
  const isDirty = baseSnapshot !== currentSnapshot;

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleAccount = (id: string) => {
    setForm((current) => {
      const exists = current.accountIds.includes(id);
      return {
        ...current,
        accountIds: exists ? current.accountIds.filter((accountId) => accountId !== id) : [...current.accountIds, id]
      };
    });
  };

  const togglePlatform = (id: string) => {
    setForm((current) => {
      const exists = current.platformIds.includes(id);
      return {
        ...current,
        platformIds: exists ? current.platformIds.filter((platformId) => platformId !== id) : [...current.platformIds, id]
      };
    });
  };

  const updateScore = (key: keyof IdeaScore, value: number) => {
    setForm((current) => ({
      ...current,
      ideaScore: {
        ...current.ideaScore,
        [key]: value
      }
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) return;

    const { tagsText: _tagsText, plannedPublishAt, ...rest } = form;
    onSubmit({
      ...rest,
      title,
      category: form.category.trim(),
      tags: splitTags(form.tagsText),
      source: form.source.trim(),
      targetAudience: form.targetAudience.trim(),
      audiencePainPoint: form.audiencePainPoint.trim(),
      contentAngle: form.contentAngle.trim(),
      expectedInteraction: form.expectedInteraction.trim(),
      referenceLink: form.referenceLink.trim(),
      plannedPublishAt: fromDateTimeInput(plannedPublishAt),
      remark: form.remark.trim()
    });
  };

  const requestClose = async () => {
    if (isDirty) {
      const confirmed = await feedback.confirm({
        title: '关闭选题表单？',
        description: '当前选题表单有未保存修改，关闭后本次编辑不会保留。',
        confirmLabel: '确认关闭',
        variant: 'danger'
      });
      if (!confirmed) return;
    }
    onCancel();
  };

  return (
    <div className="modal-backdrop" onClick={() => void requestClose()}>
      <form className="modal-panel form-grid" onSubmit={handleSubmit} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{initial ? '编辑选题' : '新增选题'}</p>
            <h2>{initial ? initial.title : '记录一个新的内容方向'}</h2>
          </div>
          <button className="icon-button" type="button" onClick={() => void requestClose()} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <label className="field field-wide">
          <span>选题标题 *</span>
          <input value={form.title} onChange={(event) => update('title', event.target.value)} required />
        </label>

        <label className="field">
          <span>选题阶段</span>
          <select value={form.stage} onChange={(event) => update('stage', event.target.value as TopicInput['stage'])}>
            {TOPIC_STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {TOPIC_STAGE_LABELS[stage]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>内容类型</span>
          <select value={form.type} onChange={(event) => update('type', event.target.value as TopicInput['type'])}>
            {CONTENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>优先级</span>
          <select value={form.priority} onChange={(event) => update('priority', event.target.value as TopicInput['priority'])}>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {priority}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>栏目/方向</span>
          <input value={form.category} onChange={(event) => update('category', event.target.value)} />
        </label>

        <label className="field">
          <span>标签</span>
          <input value={form.tagsText} onChange={(event) => update('tagsText', event.target.value)} placeholder="用空格或逗号分隔" />
        </label>

        <label className="field field-wide">
          <span>适合平台</span>
          <div className="checkbox-grid">
            {platforms.map((platform) => (
              <label key={platform.id} className="check-card">
                <input
                  type="checkbox"
                  checked={form.platformIds.includes(platform.id)}
                  onChange={() => togglePlatform(platform.id)}
                />
                <span>{platform.name}</span>
                <small>{platform.remark || platform.code}</small>
              </label>
            ))}
            {!platforms.length ? <span className="muted">暂无平台数据</span> : null}
          </div>
        </label>

        <label className="field field-wide">
          <span>目标账号</span>
          <div className="checkbox-grid">
            {accounts.map((account) => (
              <label key={account.id} className="check-card">
                <input
                  type="checkbox"
                  checked={form.accountIds.includes(account.id)}
                  onChange={() => toggleAccount(account.id)}
                />
                <span>{account.platform}</span>
                <small>{account.name}</small>
              </label>
            ))}
          </div>
        </label>

        <label className="field field-wide">
          <span>选题来源</span>
          <textarea value={form.source} onChange={(event) => update('source', event.target.value)} rows={2} />
        </label>

        <label className="field">
          <span>目标人群</span>
          <textarea value={form.targetAudience} onChange={(event) => update('targetAudience', event.target.value)} rows={2} />
        </label>

        <label className="field">
          <span>用户痛点</span>
          <textarea value={form.audiencePainPoint} onChange={(event) => update('audiencePainPoint', event.target.value)} rows={2} />
        </label>

        <label className="field">
          <span>内容角度</span>
          <textarea value={form.contentAngle} onChange={(event) => update('contentAngle', event.target.value)} rows={2} />
        </label>

        <label className="field">
          <span>预期互动点</span>
          <textarea value={form.expectedInteraction} onChange={(event) => update('expectedInteraction', event.target.value)} rows={2} />
        </label>

        <label className="field">
          <span>参考案例/链接</span>
          <input value={form.referenceLink} onChange={(event) => update('referenceLink', event.target.value)} placeholder="https://..." />
        </label>

        <label className="field">
          <span>计划发布时间</span>
          <DateTimePicker value={form.plannedPublishAt} onChange={(value) => update('plannedPublishAt', value)} />
        </label>

        <div className="field field-wide score-panel topic-form-score-panel">
          {scoreFields.map((item) => (
            <label key={item.key} className="score-row">
              <span>{item.label}</span>
              <input
                type="range"
                min="1"
                max="5"
                value={form.ideaScore[item.key]}
                onChange={(event) => updateScore(item.key, Number(event.target.value))}
              />
              <strong>{form.ideaScore[item.key]}</strong>
            </label>
          ))}
        </div>

        <label className="field field-wide">
          <span>备注</span>
          <textarea value={form.remark} onChange={(event) => update('remark', event.target.value)} rows={3} />
        </label>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={() => void requestClose()}>
            取消
          </button>
          <button className="primary-button" type="submit">
            <Save size={16} />
            保存选题
          </button>
        </div>
      </form>
    </div>
  );
}

function buildTopicSnapshot(input: TopicInput) {
  return buildTopicFormSnapshot({
    ...input,
    tagsText: joinTags(input.tags),
    plannedPublishAt: toDateTimeInputValue(input.plannedPublishAt)
  });
}

function buildTopicFormSnapshot(input: TopicInput & { tagsText: string; plannedPublishAt: string }) {
  return {
    ...input,
    title: input.title.trim(),
    category: input.category.trim(),
    tags: splitTags(input.tagsText),
    source: input.source.trim(),
    targetAudience: input.targetAudience.trim(),
    audiencePainPoint: input.audiencePainPoint.trim(),
    contentAngle: input.contentAngle.trim(),
    expectedInteraction: input.expectedInteraction.trim(),
    referenceLink: input.referenceLink.trim(),
    remark: input.remark.trim()
  };
}
