import { Link } from 'react-router-dom';
import { REVIEW_TYPE_LABELS, type Content, type Review } from '../../types';
import { formatDateTime } from '../../utils/date';
import { StatusBadge } from '../StatusBadge';

interface ReviewCardProps {
  content: Content;
  review: Review;
  accountNames?: string;
  contentLinkState?: Record<string, unknown>;
  onOpen?: (review: Review) => void;
}

export function ReviewCard({ content, review, accountNames = '未关联账号', contentLinkState, onOpen }: ReviewCardProps) {
  const conclusion = review.reusableExperience || review.reason || '已沉淀为复盘记录，可打开二级抽屉查看完整正文。';

  return (
    <article className={`review-note review-note-${review.knowledgeType}`} data-review-content-id={content.id}>
      <div className="review-note-head">
        <StatusBadge status={content.status} />
        <span className="badge badge-purple">{REVIEW_TYPE_LABELS[review.knowledgeType]}</span>
        <strong>{review.title || content.title}</strong>
      </div>
      <p className="review-note-content-title">对应内容：{content.title}</p>
      <p className="review-note-account">{accountNames} · {formatDateTime(review.updatedAt || review.createdAt)}</p>
      <p className="review-note-summary">结论：{conclusion}</p>
      <div className="tag-list">
        {review.knowledgeTags.map((tag) => (
          <span key={tag} className="badge badge-gray">
            {tag}
          </span>
        ))}
        {review.makeSeries ? <span className="badge badge-green">适合系列化</span> : null}
      </div>
      <div className="row-actions">
        <button className="secondary-button" type="button" onClick={() => onOpen?.(review)}>
          查看复盘
        </button>
        <Link className="text-link" to={`/analytics?q=${encodeURIComponent(content.title)}`} state={contentLinkState}>
          查看数据
        </Link>
      </div>
    </article>
  );
}
