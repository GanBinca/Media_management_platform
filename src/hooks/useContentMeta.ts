import type { Account, Content, Metric, Review, Task, Topic } from '../types';
import { useAppData } from '../context/AppDataContext';

export function useContentMeta() {
  const { data } = useAppData();
  const accountById = new Map(data.accounts.map((account) => [account.id, account]));
  const topicById = new Map(data.topics.map((topic) => [topic.id, topic]));
  const tasksByContentId = groupByContentId(data.tasks);
  const metricByContentId = new Map(data.metrics.map((metric) => [metric.contentId, metric]));
  const reviewByContentId = new Map(data.reviews.map((review) => [review.contentId, review]));

  const getAccounts = (item: Content | Topic): Account[] =>
    item.accountIds.map((id) => accountById.get(id)).filter(Boolean) as Account[];

  const getAccountNames = (item: Content | Topic) => {
    const accounts = getAccounts(item);
    return accounts.length ? accounts.map((account) => `${account.platform}/${account.name}`).join('，') : '未关联账号';
  };

  const getTasks = (contentId: string) => tasksByContentId.get(contentId) ?? [];
  const getMetric = (contentId: string): Metric | undefined => metricByContentId.get(contentId);
  const getReview = (contentId: string): Review | undefined => reviewByContentId.get(contentId);
  const getTopic = (topicId: string): Topic | undefined => topicById.get(topicId);
  const hasReview = (contentId: string) => {
    const review = reviewByContentId.get(contentId);
    return Boolean(review?.reason.trim() && review.reusableExperience.trim());
  };

  return { accountById, topicById, getAccounts, getAccountNames, getTasks, getMetric, getReview, getTopic, hasReview };
}

function groupByContentId(tasks: Task[]) {
  const map = new Map<string, Task[]>();
  tasks.forEach((task) => {
    const list = map.get(task.contentId) ?? [];
    list.push(task);
    map.set(task.contentId, list);
  });
  return map;
}
