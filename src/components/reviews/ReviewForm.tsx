import { Save } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { PERFORMANCE_LEVELS, REVIEW_TYPES, REVIEW_TYPE_LABELS, type Review } from '../../types';
import { joinTags, splitTags } from '../../utils/format';

export type ReviewFormPatch = Pick<Review, 'performanceLevel' | 'reason' | 'reusableExperience' | 'nextOptimization' | 'makeSeries'> &
  Partial<Pick<Review, 'title' | 'knowledgeType' | 'knowledgeTags'>>;

interface ReviewFormProps {
  review?: Review;
  onSubmit: (patch: ReviewFormPatch) => void;
}

export function ReviewForm({ review, onSubmit }: ReviewFormProps) {
  const [form, setForm] = useState({
    performanceLevel: review?.performanceLevel ?? '符合预期',
    knowledgeType: review?.knowledgeType ?? 'experience',
    knowledgeTagsText: joinTags(review?.knowledgeTags ?? []),
    reason: review?.reason ?? '',
    reusableExperience: review?.reusableExperience ?? '',
    nextOptimization: review?.nextOptimization ?? '',
    makeSeries: review?.makeSeries ?? false
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      performanceLevel: form.performanceLevel,
      knowledgeType: form.knowledgeType,
      knowledgeTags: splitTags(form.knowledgeTagsText),
      reason: form.reason.trim(),
      reusableExperience: form.reusableExperience.trim(),
      nextOptimization: form.nextOptimization.trim(),
      makeSeries: form.makeSeries
    });
  };

  return (
    <form className="panel form-grid" onSubmit={submit}>
      <div className="panel-header field-wide">
        <div>
          <p className="eyebrow">发布复盘</p>
          <h2>记下经验和下次改进</h2>
        </div>
      </div>
      <label className="field field-wide">
        <span>表现判断</span>
        <select
          value={form.performanceLevel}
          onChange={(event) => setForm({ ...form, performanceLevel: event.target.value as Review['performanceLevel'] })}
        >
          {PERFORMANCE_LEVELS.map((level) => (
            <option key={level} value={level}>
              {level}
            </option>
          ))}
        </select>
      </label>
      <label className="field field-wide">
        <span>知识类型</span>
        <select
          value={form.knowledgeType}
          onChange={(event) => setForm({ ...form, knowledgeType: event.target.value as Review['knowledgeType'] })}
        >
          {REVIEW_TYPES.map((item) => (
            <option key={item} value={item}>
              {REVIEW_TYPE_LABELS[item]}
            </option>
          ))}
        </select>
      </label>
      <label className="field field-wide">
        <span>知识标签</span>
        <input
          value={form.knowledgeTagsText}
          onChange={(event) => setForm({ ...form, knowledgeTagsText: event.target.value })}
          placeholder="用空格或逗号分隔"
        />
      </label>
      <label className="field field-wide">
        <span>表现原因</span>
        <textarea value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} rows={3} />
      </label>
      <label className="field field-wide">
        <span>可复用经验</span>
        <textarea value={form.reusableExperience} onChange={(event) => setForm({ ...form, reusableExperience: event.target.value })} rows={3} />
      </label>
      <label className="field field-wide">
        <span>下次优化点</span>
        <textarea value={form.nextOptimization} onChange={(event) => setForm({ ...form, nextOptimization: event.target.value })} rows={3} />
      </label>
      <label className="toggle-row field-wide">
        <input type="checkbox" checked={form.makeSeries} onChange={(event) => setForm({ ...form, makeSeries: event.target.checked })} />
        <span>适合继续做系列内容</span>
      </label>
      <div className="modal-actions field-wide">
        <button className="primary-button" type="submit">
          <Save size={16} />
          保存复盘
        </button>
      </div>
    </form>
  );
}
