import type { AppData, Content, ContentInput, ContentStatus, PublishJob, PublishJobInput, Task } from '../types';
import { makeId } from '../utils/format';
import { createPublishJobDraft, retryFailedPublishItems, simulatePublishJob } from './publishService';

export interface ContentMutationResult {
  data: AppData;
  content: Content;
}

export interface TaskMutationResult {
  data: AppData;
  task: Task;
}

export interface PublishJobMutationResult {
  data: AppData;
  publishJob: PublishJob;
}

export function addContentToData(data: AppData, input: ContentInput): ContentMutationResult {
  const now = new Date().toISOString();
  const content: Content = {
    ...input,
    id: makeId('content'),
    createdAt: now,
    updatedAt: now
  };

  return {
    content,
    data: {
      ...data,
      contents: [content, ...data.contents]
    }
  };
}

export function updateContentInData(data: AppData, id: string, patch: Partial<ContentInput>): AppData {
  const now = new Date().toISOString();
  return {
    ...data,
    contents: data.contents.map((content) => (content.id === id ? { ...content, ...patch, updatedAt: now } : content))
  };
}

export function deleteContentFromData(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  return {
    ...data,
    contents: data.contents.filter((content) => content.id !== id),
    tasks: data.tasks.filter((task) => task.contentId !== id),
    metrics: data.metrics.filter((metric) => metric.contentId !== id),
    reviews: data.reviews.filter((review) => review.contentId !== id),
    publishJobs: data.publishJobs.filter((job) => job.contentId !== id),
    materials: data.materials.map((material) =>
      material.contentIds.includes(id)
        ? { ...material, contentIds: material.contentIds.filter((contentId) => contentId !== id), updatedAt: now }
        : material
    )
  };
}

export function updateContentStatusInData(data: AppData, id: string, status: ContentStatus): AppData {
  const now = new Date().toISOString();
  return {
    ...data,
    contents: data.contents.map((content) => (content.id === id ? { ...content, status, updatedAt: now } : content))
  };
}

export function addTaskToData(data: AppData, input: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>): TaskMutationResult {
  const now = new Date().toISOString();
  const task: Task = {
    ...input,
    id: makeId('task'),
    createdAt: now,
    updatedAt: now
  };

  return {
    task,
    data: {
      ...data,
      tasks: [task, ...data.tasks]
    }
  };
}

export function updateTaskInData(
  data: AppData,
  id: string,
  patch: Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>>
): AppData {
  const now = new Date().toISOString();
  return {
    ...data,
    tasks: data.tasks.map((task) => (task.id === id ? { ...task, ...patch, updatedAt: now } : task))
  };
}

export function deleteTaskFromData(data: AppData, id: string): AppData {
  return {
    ...data,
    tasks: data.tasks.filter((task) => task.id !== id)
  };
}

export function createPublishJobInData(data: AppData, input: PublishJobInput): PublishJobMutationResult {
  const content = data.contents.find((item) => item.id === input.contentId);
  if (!content) {
    throw new Error(`Cannot create publish job: content ${input.contentId} not found`);
  }

  const jobDraft = createPublishJobDraft({ content, accounts: data.accounts, input });
  const now = new Date().toISOString();
  const finalJob = jobDraft;

  return {
    publishJob: finalJob,
    data: {
      ...data,
      publishJobs: [finalJob, ...data.publishJobs],
      contents: data.contents.map((item) => {
        if (item.id !== input.contentId) return item;
        if (input.publishMode === 'scheduled') {
          return { ...item, accountIds: input.accountIds, plannedPublishAt: input.scheduledAt, status: 'scheduled' as const, updatedAt: now };
        }
        return { ...item, accountIds: input.accountIds, updatedAt: now };
      })
    }
  };
}

export function executePublishJobInData(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  const job = data.publishJobs.find((item) => item.id === id);
  if (!job || !['scheduled', 'pending', 'failed', 'manual_pending'].includes(job.status)) return data;
  const executed = simulatePublishJob({ ...job, status: 'publishing' as const }, data.accounts);

  return {
    ...data,
    publishJobs: data.publishJobs.map((item) => (item.id === id ? executed : item)),
    contents: data.contents.map((content) => (content.id === job.contentId ? { ...content, accountIds: job.accountIds, updatedAt: now } : content))
  };
}

export function retryPublishJobFailuresInData(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  const job = data.publishJobs.find((item) => item.id === id);
  if (!job) return data;
  const retried = retryFailedPublishItems({ job, accounts: data.accounts });

  return {
    ...data,
    publishJobs: data.publishJobs.map((item) => (item.id === id ? retried : item)),
    contents: data.contents.map((content) => (content.id === job.contentId ? { ...content, accountIds: job.accountIds, updatedAt: now } : content))
  };
}

export function cancelPublishJobInData(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  return {
    ...data,
    publishJobs: data.publishJobs.map((job) =>
      job.id === id && ['scheduled', 'pending', 'draft', 'manual_pending', 'assisting'].includes(job.status)
        ? { ...job, status: 'cancelled' as const, updatedAt: now }
        : job
    )
  };
}

export function markPublishJobManuallyPublishedInData(data: AppData, id: string): AppData {
  const now = new Date().toISOString();
  const job = data.publishJobs.find((item) => item.id === id);
  if (!job) return data;
  return {
    ...data,
    publishJobs: data.publishJobs.map((item) =>
      item.id === id
        ? {
            ...item,
            status: 'manual_published' as const,
            resultLogs: item.resultLogs.map((log) => ({
              ...log,
              assistedOnly: true,
              message: '已手动标记为发布完成，等待填写作品链接。',
              publishedAt: now
            })),
            updatedAt: now
          }
        : item
    ),
    contents: data.contents.map((content) =>
      content.id === job.contentId ? { ...content, accountIds: job.accountIds, actualPublishAt: now, status: 'published' as const, updatedAt: now } : content
    )
  };
}

export function markPublishJobReadyForReviewInData(data: AppData, id: string, publishUrl: string): AppData {
  const now = new Date().toISOString();
  const job = data.publishJobs.find((item) => item.id === id);
  if (!job) return data;
  return {
    ...data,
    publishJobs: data.publishJobs.map((item) =>
      item.id === id
        ? {
            ...item,
            status: 'review_pending' as const,
            publishUrl,
            resultLogs: item.resultLogs.map((log) => ({
              ...log,
              assistedOnly: true,
              message: '作品链接已填写，等待数据记录和复盘。',
              publishUrl,
              publishedAt: log.publishedAt || now
            })),
            updatedAt: now
          }
        : item
    ),
    contents: data.contents.map((content) =>
      content.id === job.contentId
        ? { ...content, accountIds: job.accountIds, actualPublishAt: content.actualPublishAt || now, publishUrl, status: 'to_review' as const, updatedAt: now }
        : content
    )
  };
}

export function importContentsToData(data: AppData, contents: ContentInput[]): AppData {
  const now = new Date().toISOString();
  const next = contents.map<Content>((content) => ({
    ...content,
    id: makeId('content'),
    createdAt: now,
    updatedAt: now
  }));

  return {
    ...data,
    contents: [...next, ...data.contents]
  };
}
