import type { AppData, Metric, Review } from '../types';
import { makeId } from '../utils/format';

export type MetricPatch = Omit<Metric, 'id' | 'platformId' | 'accountId' | 'contentId'>;
export type ReviewPatch = Omit<
  Review,
  'id' | 'contentId' | 'topicId' | 'accountId' | 'title' | 'knowledgeType' | 'knowledgeTags' | 'createdAt' | 'updatedAt'
> &
  Partial<Pick<Review, 'title' | 'knowledgeType' | 'knowledgeTags'>>;

export function upsertMetricInData(data: AppData, contentId: string, patch: MetricPatch): AppData {
  const existing = data.metrics.find((metric) => metric.contentId === contentId);
  const content = data.contents.find((item) => item.id === contentId);
  const accountId = content?.accountIds[0] ?? '';
  const platformId = data.accounts.find((account) => account.id === accountId)?.platformId ?? '';

  return {
    ...data,
    metrics: existing
      ? data.metrics.map((metric) => (metric.contentId === contentId ? { ...metric, ...patch } : metric))
      : [{ ...patch, id: makeId('metric'), platformId, accountId, contentId }, ...data.metrics]
  };
}

export function upsertReviewInData(data: AppData, contentId: string, patch: ReviewPatch): AppData {
  const now = new Date().toISOString();
  const existing = data.reviews.find((review) => review.contentId === contentId);
  const content = data.contents.find((item) => item.id === contentId);
  const accountId = content?.accountIds[0] ?? '';

  return {
    ...data,
    reviews: existing
      ? data.reviews.map((review) => (review.contentId === contentId ? { ...review, ...patch, updatedAt: now } : review))
      : [
          {
            ...patch,
            id: makeId('review'),
            contentId,
            topicId: content?.topicId ?? '',
            accountId,
            title: patch.title ?? content?.title ?? '未命名复盘',
            knowledgeType: patch.knowledgeType ?? inferKnowledgeType(patch.performanceLevel, patch.makeSeries),
            knowledgeTags: patch.knowledgeTags ?? [],
            createdAt: now,
            updatedAt: now
          },
          ...data.reviews
        ],
    contents: data.contents.map((contentItem) =>
      contentItem.id === contentId && patch.reason.trim() && patch.reusableExperience.trim()
        ? { ...contentItem, status: 'archived' as const, updatedAt: now }
        : contentItem
    )
  };
}

function inferKnowledgeType(level: Review['performanceLevel'], makeSeries: boolean): Review['knowledgeType'] {
  if (makeSeries || level === '好于预期') return 'hit';
  if (level === '低于预期') return 'failure';
  return 'experience';
}
