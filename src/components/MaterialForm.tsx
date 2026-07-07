import { Save, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { MATERIAL_TYPES, type Content, type Material, type MaterialInput, type MaterialType, type Topic } from '../types';
import { joinTags, splitTags } from '../utils/format';
import { useFeedback } from '../context/FeedbackContext';

interface MaterialFormProps {
  contents: Content[];
  topics?: Topic[];
  initial?: Material;
  defaultContentId?: string;
  onCancel: () => void;
  onSubmit: (input: MaterialInput) => void;
}

const emptyMaterial: MaterialInput = {
  name: '',
  type: '选题资料',
  tags: [],
  sourceUrl: '',
  archivedTitle: '',
  archivedContent: '',
  archivedImageUrl: '',
  archivedAt: '',
  topicIds: [],
  contentIds: [],
  remark: ''
};

const materialTypeOptions: MaterialType[] = [...MATERIAL_TYPES, 'link', 'case'];

export function MaterialForm({ contents, topics = [], initial, defaultContentId = '', onCancel, onSubmit }: MaterialFormProps) {
  const feedback = useFeedback();
  const base = useMemo<MaterialInput>(() => {
    if (!initial) return { ...emptyMaterial, contentIds: defaultContentId ? [defaultContentId] : [] };
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = initial;
    return normalizeMaterialInput(rest);
  }, [defaultContentId, initial]);
  const [form, setForm] = useState(base);
  const [tagsText, setTagsText] = useState(joinTags(base.tags));
  const baseSnapshot = useMemo(() => buildMaterialSnapshot(base, joinTags(base.tags)), [base]);
  const currentSnapshot = useMemo(() => buildMaterialSnapshot(form, tagsText), [form, tagsText]);
  const isDirty = baseSnapshot !== currentSnapshot;

  const toggleTopic = (id: string) => {
    setForm((current) => ({
      ...current,
      topicIds: current.topicIds.includes(id) ? current.topicIds.filter((topicId) => topicId !== id) : [...current.topicIds, id]
    }));
  };

  const toggleContent = (id: string) => {
    setForm((current) => ({
      ...current,
      contentIds: current.contentIds.includes(id)
        ? current.contentIds.filter((contentId) => contentId !== id)
        : [...current.contentIds, id]
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    const archivedTitle = (form.archivedTitle ?? '').trim();
    const archivedContent = (form.archivedContent ?? '').trim();
    const archivedImageUrl = (form.archivedImageUrl ?? '').trim();
    const hasArchive = Boolean(archivedTitle || archivedContent || archivedImageUrl);
    onSubmit({
      ...form,
      name: form.name.trim(),
      tags: splitTags(tagsText),
      sourceUrl: form.sourceUrl.trim(),
      archivedTitle,
      archivedContent,
      archivedImageUrl,
      archivedAt: hasArchive ? form.archivedAt || new Date().toISOString() : '',
      remark: form.remark.trim()
    });
  };

  const requestClose = async () => {
    if (isDirty) {
      const confirmed = await feedback.confirm({
        title: '关闭素材表单？',
        description: '当前素材有未保存修改，关闭后本次编辑不会保留。',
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
            <p className="eyebrow">{initial ? '编辑素材' : '新增素材'}</p>
            <h2>{initial ? initial.name : '记录一条资料线索'}</h2>
          </div>
          <button className="icon-button" type="button" onClick={() => void requestClose()} aria-label="关闭">
            <X size={18} />
          </button>
        </div>
        <label className="field">
          <span>素材名称 *</span>
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        </label>
        <label className="field">
          <span>素材类型</span>
          <select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as MaterialInput['type'] })}>
            {materialTypeOptions.map((type) => (
              <option key={type} value={type}>
                {formatMaterialType(type)}
              </option>
            ))}
          </select>
        </label>
        <label className="field field-wide">
          <span>标签</span>
          <input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="用空格或逗号分隔" />
        </label>
        <label className="field field-wide">
          <span>来源链接</span>
          <input value={form.sourceUrl} onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })} />
        </label>
        <label className="field">
          <span>快照标题</span>
          <input
            value={form.archivedTitle ?? ''}
            onChange={(event) => setForm({ ...form, archivedTitle: event.target.value })}
            placeholder="外部案例原标题"
          />
        </label>
        <label className="field">
          <span>封面/图片 URL</span>
          <input
            value={form.archivedImageUrl ?? ''}
            onChange={(event) => setForm({ ...form, archivedImageUrl: event.target.value })}
            placeholder="https://..."
          />
        </label>
        <label className="field field-wide">
          <span>案例正文快照</span>
          <textarea
            value={form.archivedContent ?? ''}
            onChange={(event) => setForm({ ...form, archivedContent: event.target.value })}
            rows={5}
            placeholder="粘贴优秀图文案例的正文、结构拆解或关键段落，避免原链接失效后无法回看"
          />
        </label>
        {topics.length ? (
          <label className="field field-wide">
            <span>关联选题</span>
            <div className="checkbox-grid">
              {topics.map((topic) => (
                <label key={topic.id} className="check-card">
                  <input type="checkbox" checked={form.topicIds.includes(topic.id)} onChange={() => toggleTopic(topic.id)} />
                  <span>{topic.title}</span>
                  <small>{topic.category || '未设置分类'}</small>
                </label>
              ))}
            </div>
          </label>
        ) : null}
        <label className="field field-wide">
          <span>关联内容</span>
          <div className="checkbox-grid">
            {contents.map((content) => (
              <label key={content.id} className="check-card">
                <input type="checkbox" checked={form.contentIds.includes(content.id)} onChange={() => toggleContent(content.id)} />
                <span>{content.title}</span>
                <small>{content.category || '未设置分类'}</small>
              </label>
            ))}
          </div>
        </label>
        <label className="field field-wide">
          <span>备注</span>
          <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} rows={3} />
        </label>
        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={() => void requestClose()}>
            取消
          </button>
          <button className="primary-button" type="submit">
            <Save size={16} />
            保存素材
          </button>
        </div>
      </form>
    </div>
  );
}

function normalizeMaterialInput(input: MaterialInput): MaterialInput {
  return {
    ...emptyMaterial,
    ...input,
    archivedTitle: input.archivedTitle ?? '',
    archivedContent: input.archivedContent ?? '',
    archivedImageUrl: input.archivedImageUrl ?? '',
    archivedAt: input.archivedAt ?? ''
  };
}

function buildMaterialSnapshot(input: MaterialInput, tagsText: string) {
  return JSON.stringify({
    ...normalizeMaterialInput(input),
    name: input.name.trim(),
    tags: splitTags(tagsText),
    sourceUrl: input.sourceUrl.trim(),
    archivedTitle: (input.archivedTitle ?? '').trim(),
    archivedContent: (input.archivedContent ?? '').trim(),
    archivedImageUrl: (input.archivedImageUrl ?? '').trim(),
    archivedAt: input.archivedAt ?? '',
    remark: input.remark.trim()
  });
}

function formatMaterialType(type: MaterialType) {
  if (type === 'link') return '外部链接';
  if (type === 'case') return '案例快照';
  return type;
}
