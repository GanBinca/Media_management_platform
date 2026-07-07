import { Save, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import {
  CONTENT_STATUSES,
  CONTENT_STATUS_LABELS,
  CONTENT_TYPES,
  type Account,
  type Content,
  type ContentInput,
  PRIORITIES
} from '../types';
import { fromDateTimeInput, toDateTimeInputValue } from '../utils/date';
import { joinTags, splitTags } from '../utils/format';
import { useFeedback } from '../context/FeedbackContext';

interface ContentFormProps {
  accounts: Account[];
  initial?: Content;
  onCancel: () => void;
  onSubmit: (input: ContentInput) => void;
}

const emptyContent: ContentInput = {
  topicId: '',
  title: '',
  status: 'todo',
  type: '图文',
  accountIds: [],
  category: '',
  tags: [],
  priority: '中',
  plannedPublishAt: '',
  actualPublishAt: '',
  publishUrl: '',
  script: '',
  coverNote: '',
  productionNote: '',
  remark: ''
};

export function ContentForm({ accounts, initial, onCancel, onSubmit }: ContentFormProps) {
  const feedback = useFeedback();
  const base = useMemo<ContentInput>(() => {
    if (!initial) return emptyContent;
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = initial;
    return rest;
  }, [initial]);

  const [form, setForm] = useState({
    ...base,
    tagsText: joinTags(base.tags),
    plannedPublishAt: toDateTimeInputValue(base.plannedPublishAt),
    actualPublishAt: toDateTimeInputValue(base.actualPublishAt)
  });
  const baseSnapshot = useMemo(() => JSON.stringify(buildContentSnapshot(base)), [base]);
  const currentSnapshot = useMemo(() => JSON.stringify(buildContentFormSnapshot(form)), [form]);
  const isDirty = baseSnapshot !== currentSnapshot;

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleAccount = (id: string) => {
    setForm((current) => {
      const exists = current.accountIds.includes(id);
      return {
        ...current,
        accountIds: exists
          ? current.accountIds.filter((accountId) => accountId !== id)
          : [...current.accountIds, id]
      };
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const title = form.title.trim();
    if (!title) return;

    onSubmit({
      ...form,
      topicId: form.topicId,
      title,
      status: form.status,
      category: form.category.trim(),
      tags: splitTags(form.tagsText),
      plannedPublishAt: fromDateTimeInput(form.plannedPublishAt),
      actualPublishAt: fromDateTimeInput(form.actualPublishAt),
      publishUrl: form.publishUrl.trim(),
      script: form.script.trim(),
      coverNote: form.coverNote.trim(),
      productionNote: form.productionNote.trim(),
      remark: form.remark.trim()
    });
  };

  const requestClose = async () => {
    if (isDirty) {
      const confirmed = await feedback.confirm({
        title: '关闭内容表单？',
        description: '当前内容表单有未保存修改，关闭后本次编辑不会保留。',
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
            <p className="eyebrow">{initial ? '编辑内容' : '新增内容'}</p>
            <h2>{initial ? initial.title : '记录一个新选题'}</h2>
          </div>
          <button className="icon-button" type="button" onClick={() => void requestClose()} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <label className="field field-wide">
          <span>内容标题 *</span>
          <input value={form.title} onChange={(event) => update('title', event.target.value)} required />
        </label>

        <label className="field">
          <span>内容类型</span>
          <select value={form.type} onChange={(event) => update('type', event.target.value as ContentInput['type'])}>
            {CONTENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>生产状态</span>
          <select value={form.status} onChange={(event) => update('status', event.target.value as ContentInput['status'])}>
            {CONTENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {CONTENT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>优先级</span>
          <select value={form.priority} onChange={(event) => update('priority', event.target.value as ContentInput['priority'])}>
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
          <span>脚本/文案</span>
          <textarea value={form.script} onChange={(event) => update('script', event.target.value)} rows={4} />
        </label>

        <label className="field">
          <span>封面备注</span>
          <textarea value={form.coverNote} onChange={(event) => update('coverNote', event.target.value)} rows={3} />
        </label>

        <label className="field">
          <span>制作备注</span>
          <textarea value={form.productionNote} onChange={(event) => update('productionNote', event.target.value)} rows={3} />
        </label>

        <label className="field field-wide">
          <span>发布链接</span>
          <input value={form.publishUrl} onChange={(event) => update('publishUrl', event.target.value)} />
        </label>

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
            保存内容
          </button>
        </div>
      </form>
    </div>
  );
}

function buildContentSnapshot(input: ContentInput) {
  return {
    ...input,
    tagsText: joinTags(input.tags),
    plannedPublishAt: toDateTimeInputValue(input.plannedPublishAt),
    actualPublishAt: toDateTimeInputValue(input.actualPublishAt)
  };
}

function buildContentFormSnapshot(input: ReturnType<typeof buildContentSnapshot>) {
  return {
    ...input,
    title: input.title.trim(),
    category: input.category.trim(),
    tags: splitTags(input.tagsText),
    publishUrl: input.publishUrl.trim(),
    script: input.script.trim(),
    coverNote: input.coverNote.trim(),
    productionNote: input.productionNote.trim(),
    remark: input.remark.trim()
  };
}

