import { Clock, ExternalLink, Plus, Save, Trash2, X } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CONTENT_STATUSES,
  CONTENT_STATUS_LABELS,
  CONTENT_TYPES,
  type Account,
  type Content,
  type ContentInput,
  type ContentStatus
} from '../types';
import { fromDateTimeInput, toDateTimeInputValue } from '../utils/date';
import { useFeedback } from '../context/FeedbackContext';
import { DateTimePicker } from './DateTimePicker';
import { StatusBadge } from './StatusBadge';

interface DayScheduleEditorProps {
  date: Date;
  contents: Content[];
  scheduleContent?: Content;
  accounts: Account[];
  getAccountNames: (content: Content) => string;
  onClose: () => void;
  onAddContent: (input: ContentInput) => Content;
  onUpdateContent: (id: string, patch: Partial<ContentInput>) => void;
  onDeleteContent?: (id: string) => void;
}

export function DayScheduleEditor({
  date,
  contents,
  scheduleContent,
  accounts,
  getAccountNames,
  onClose,
  onAddContent,
  onUpdateContent,
  onDeleteContent
}: DayScheduleEditorProps) {
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState(() => localDateTimeInput(date, 10, 0));
  const [newType, setNewType] = useState<ContentInput['type']>('图文');
  const [newStatus, setNewStatus] = useState<ContentStatus>('todo');
  const [newAccountId, setNewAccountId] = useState(accounts[0]?.id ?? '');

  const title = new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  }).format(date);

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    if (!newTitle.trim()) return;

    onAddContent({
      title: newTitle.trim(),
      topicId: '',
      status: newStatus,
      type: newType,
      accountIds: newAccountId ? [newAccountId] : [],
      category: '',
      tags: [],
      priority: '中',
      plannedPublishAt: fromDateTimeInput(newTime),
      actualPublishAt: '',
      publishUrl: '',
      script: '',
      coverNote: '',
      productionNote: '',
      remark: ''
    });

    setNewTitle('');
    setNewTime(localDateTimeInput(date, 10, 0));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel calendar-editor" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">当天安排</p>
            <h2>{title}要做什么</h2>
            <span className="modal-subtitle">可以直接新增、调整发布时间、修改状态和备注，日历会同步更新。</span>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <form className="calendar-quick-add" onSubmit={handleAdd}>
          <label className="field calendar-title-field">
            <span>新增内容</span>
            <input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} placeholder="输入当天要发布或制作的内容" />
          </label>
          <label className="field">
            <span>时间</span>
            <DateTimePicker value={newTime} onChange={setNewTime} />
          </label>
          <label className="field">
            <span>状态</span>
            <select value={newStatus} onChange={(event) => setNewStatus(event.target.value as ContentStatus)}>
              {CONTENT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {CONTENT_STATUS_LABELS[item]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>类型</span>
            <select value={newType} onChange={(event) => setNewType(event.target.value as ContentInput['type'])}>
              {CONTENT_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>账号</span>
            <select value={newAccountId} onChange={(event) => setNewAccountId(event.target.value)}>
              <option value="">不关联账号</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.platform}/{account.name}
                </option>
              ))}
            </select>
          </label>
          <button className="primary-button calendar-add-button" type="submit">
            <Plus size={16} />
            添加
          </button>
        </form>

        <div className="calendar-editor-list">
          <div className="calendar-list-header">
            <div>
              <p className="eyebrow">当天内容</p>
              <strong>{contents.length + (scheduleContent && !contents.some((content) => content.id === scheduleContent.id) ? 1 : 0)} 条安排</strong>
            </div>
          </div>
          {scheduleContent && !contents.some((content) => content.id === scheduleContent.id) ? (
            <div className="calendar-schedule-target">
              <div>
                <p className="eyebrow">待安排选题</p>
                <h3>选择这条内容的发布时间</h3>
              </div>
              <CalendarInlineEditor
                content={scheduleContent}
                accountNames={getAccountNames(scheduleContent)}
                accounts={accounts}
                initialDate={date}
                isScheduling
                onUpdate={(patch) => onUpdateContent(scheduleContent.id, patch)}
                onDelete={onDeleteContent ? () => onDeleteContent(scheduleContent.id) : undefined}
              />
            </div>
          ) : null}
          {contents.length ? (
            contents.map((content) => (
              <CalendarInlineEditor
                key={content.id}
                content={content}
                accountNames={getAccountNames(content)}
                accounts={accounts}
                onUpdate={(patch) => onUpdateContent(content.id, patch)}
                onDelete={onDeleteContent ? () => onDeleteContent(content.id) : undefined}
              />
            ))
          ) : (
            <div className="empty-state calendar-empty-state">
              <Plus size={24} />
              <strong>这一天还没有安排内容</strong>
              <p>在上方输入标题，就能添加一条发布或创作计划。</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CalendarInlineEditor({
  content,
  accountNames,
  accounts,
  initialDate,
  isScheduling = false,
  onUpdate,
  onDelete
}: {
  content: Content;
  accountNames: string;
  accounts: Account[];
  initialDate?: Date;
  isScheduling?: boolean;
  onUpdate: (patch: Partial<ContentInput>) => void;
  onDelete?: () => void;
}) {
  const feedback = useFeedback();
  const [title, setTitle] = useState(content.title);
  const [status, setStatus] = useState<ContentStatus>(content.status);
  const [accountId, setAccountId] = useState(content.accountIds[0] ?? '');
  const [plannedPublishAt, setPlannedPublishAt] = useState(
    content.plannedPublishAt
      ? toDateTimeInputValue(content.plannedPublishAt)
      : localDateTimeInput(initialDate ?? new Date(), 10, 0)
  );
  const [remark, setRemark] = useState(content.remark);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    onUpdate({
      title: title.trim(),
      status,
      accountIds: accountId ? [accountId] : [],
      plannedPublishAt: fromDateTimeInput(plannedPublishAt),
      remark: remark.trim(),
      ...(isScheduling ? { status: 'scheduled' as const } : {})
    });
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    const confirmed = await feedback.confirm({
      title: `删除内容「${content.title}」？`,
      description: '相关任务、数据、发布任务和复盘也会同步删除。',
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (confirmed) onDelete();
  };

  return (
    <form className="calendar-inline-editor" onSubmit={handleSubmit}>
      <div className="calendar-inline-head">
        <div className="calendar-inline-meta">
          <StatusBadge status={content.status} />
          <span>{accountNames}</span>
        </div>
        <span className="calendar-inline-time">
          <Clock size={13} />
          {plannedPublishAt ? plannedPublishAt.replace('T', ' ') : '未设置时间'}
        </span>
        <Link className="calendar-detail-link" to={`/contents/${content.id}`}>
          详情 <ExternalLink size={12} />
        </Link>
      </div>
      <label className="field calendar-title-field">
        <span>内容标题</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="field">
        <span>状态</span>
        <select value={status} onChange={(event) => setStatus(event.target.value as ContentStatus)}>
          {CONTENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {CONTENT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>计划发布时间</span>
        <DateTimePicker value={plannedPublishAt} onChange={setPlannedPublishAt} />
      </label>
      <label className="field">
        <span>账号</span>
        <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
          <option value="">不关联账号</option>
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.platform}/{account.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field field-wide">
        <span>备注</span>
        <textarea value={remark} onChange={(event) => setRemark(event.target.value)} rows={2} />
      </label>
      <div className="modal-actions field-wide">
        {onDelete ? (
          <button className="secondary-button danger-text" type="button" onClick={() => void handleDelete()}>
            <Trash2 size={16} />
            删除内容
          </button>
        ) : null}
        <button className="primary-button" type="submit">
          <Save size={16} />
          {isScheduling ? '加入日历' : '保存修改'}
        </button>
      </div>
    </form>
  );
}

function localDateTimeInput(date: Date, hour: number, minute: number) {
  const next = new Date(date);
  next.setHours(hour, minute, 0, 0);
  return toDateTimeInputValue(next.toISOString());
}

