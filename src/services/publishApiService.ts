import type { PublishJob, PublishJobInput, PublishJobStatus, PublishMode, PublishResultStatus } from '../types';
import { PUBLISH_JOB_STATUSES, PUBLISH_MODES, PUBLISH_RESULT_STATUSES } from '../types';
import { apiClientConfig } from './apiClient';

interface ApiListResponse<T> {
  ok: boolean;
  data: {
    items: T[];
    total: number;
  };
}

interface ApiItemResponse<T> {
  ok: boolean;
  data: T;
}

interface BackendPublishResultLog {
  id: string;
  accountId: string;
  accountName: string;
  platform: string;
  status: string;
  assistedOnly?: boolean;
  message: string;
  publishUrl?: string;
  publishedAt: string;
}

interface BackendPublishJob {
  id: string;
  contentId: string;
  accountIds: string[];
  platforms: string[];
  publishMode: string;
  scheduledAt: string;
  status: string;
  note: string;
  resultLogs: BackendPublishResultLog[];
  createdAt: string;
  updatedAt: string;
}

type BackendMethod = 'GET' | 'POST';

const BACKEND_SAMPLE_USER_ID = import.meta.env.VITE_BACKEND_SAMPLE_USER_ID?.trim() || 'dev-user';

export async function loadBackendPublishJobs(contentId?: string): Promise<PublishJob[]> {
  const query = contentId ? `?contentId=${encodeURIComponent(contentId)}&pageSize=200` : '?pageSize=200';
  const response = await requestBackend<ApiListResponse<BackendPublishJob>>(`/publish/jobs${query}`);
  return response.data.items.map(toPublishJob);
}

export async function createBackendPublishJob(input: PublishJobInput): Promise<PublishJob> {
  const response = await requestBackend<ApiItemResponse<BackendPublishJob>>('/publish/jobs', {
    method: 'POST',
    body: input
  });
  return toPublishJob(response.data);
}

export async function executeBackendPublishJob(jobId: string): Promise<PublishJob> {
  const response = await requestBackend<ApiItemResponse<BackendPublishJob>>(`/publish/jobs/${encodeURIComponent(jobId)}/execute`, {
    method: 'POST'
  });
  return toPublishJob(response.data);
}

export async function retryBackendPublishJob(jobId: string): Promise<PublishJob> {
  const response = await requestBackend<ApiItemResponse<BackendPublishJob>>(`/publish/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: 'POST'
  });
  return toPublishJob(response.data);
}

export async function cancelBackendPublishJob(jobId: string): Promise<PublishJob> {
  const response = await requestBackend<ApiItemResponse<BackendPublishJob>>(`/publish/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST'
  });
  return toPublishJob(response.data);
}

export async function manualCompleteBackendPublishJob(jobId: string): Promise<PublishJob> {
  const response = await requestBackend<ApiItemResponse<BackendPublishJob>>(`/publish/jobs/${encodeURIComponent(jobId)}/manual-complete`, {
    method: 'POST'
  });
  return toPublishJob(response.data);
}

export function canUseBackendPublish(): boolean {
  return Boolean(apiClientConfig.baseUrl.trim());
}

async function requestBackend<T>(
  path: string,
  options: { method?: BackendMethod; body?: unknown } = {}
): Promise<T> {
  const baseUrl = apiClientConfig.baseUrl.trim();

  if (!baseUrl) {
    throw new Error('未配置 VITE_API_BASE_URL，无法访问后端发布任务接口。');
  }

  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-user-id': BACKEND_SAMPLE_USER_ID
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });

  if (!response.ok) {
    const detail = await safeReadText(response);
    throw new Error(`发布任务接口请求失败：${response.status} ${detail}`);
  }

  return (await response.json()) as T;
}

function toPublishJob(job: BackendPublishJob): PublishJob {
  return {
    id: job.id,
    contentId: job.contentId,
    accountIds: Array.isArray(job.accountIds) ? job.accountIds : [],
    platforms: Array.isArray(job.platforms) ? job.platforms : [],
    publishMode: toPublishMode(job.publishMode),
    scheduledAt: job.scheduledAt || '',
    status: toPublishStatus(job.status),
    note: job.note || '',
    resultLogs: Array.isArray(job.resultLogs)
      ? job.resultLogs.map((log) => ({
          id: log.id,
          accountId: log.accountId,
          accountName: log.accountName,
          platform: log.platform,
          status: toResultStatus(log.status),
          assistedOnly: log.assistedOnly === true,
          message: log.message,
          publishUrl: log.publishUrl || '',
          publishedAt: log.publishedAt || ''
        }))
      : [],
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
  };
}

function toPublishMode(value: string): PublishMode {
  return PUBLISH_MODES.includes(value as PublishMode) ? (value as PublishMode) : 'immediate';
}

function toPublishStatus(value: string): PublishJobStatus {
  return PUBLISH_JOB_STATUSES.includes(value as PublishJobStatus) ? (value as PublishJobStatus) : 'pending';
}

function toResultStatus(value: string): PublishResultStatus {
  return PUBLISH_RESULT_STATUSES.includes(value as PublishResultStatus) ? (value as PublishResultStatus) : 'skipped';
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 300);
  } catch {
    return '无法读取错误响应';
  }
}
