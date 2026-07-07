import type { Metric, SyncDimension, SyncJob, SyncJobStatus } from '../types';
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

interface BackendMetric {
  id: string;
  platformId: string;
  accountId: string;
  contentId: string | null;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  shares: number;
  followersGained: number;
  conversions: number;
  recordedAt: string;
}

interface BackendSyncJob {
  id: string;
  platformId: string;
  accountId: string | null;
  type: string;
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  failureReason: string;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSyncJobInput {
  dimension: SyncDimension;
  platformId?: string;
  accountId?: string;
  contentId?: string;
}

const BACKEND_SAMPLE_USER_ID = import.meta.env.VITE_BACKEND_SAMPLE_USER_ID?.trim() || 'dev-user';

export async function loadBackendMetrics(): Promise<Metric[]> {
  const response = await requestBackend<ApiListResponse<BackendMetric>>('/metrics?pageSize=200');
  return response.data.items.map(toMetric);
}

export async function loadSyncJobs(): Promise<SyncJob[]> {
  const response = await requestBackend<ApiListResponse<BackendSyncJob>>('/sync/jobs?pageSize=20');
  return response.data.items.map(toSyncJob);
}

export async function createSyncJob(input: CreateSyncJobInput): Promise<SyncJob> {
  const response = await requestBackend<ApiItemResponse<BackendSyncJob>>('/sync/jobs', {
    method: 'POST',
    body: input
  });
  return toSyncJob(response.data);
}

export async function retrySyncJob(jobId: string): Promise<SyncJob> {
  const response = await requestBackend<ApiItemResponse<BackendSyncJob>>(`/sync/jobs/${jobId}/retry`, {
    method: 'POST'
  });
  return toSyncJob(response.data);
}

export function canUseBackendSync(): boolean {
  return Boolean(apiClientConfig.baseUrl.trim());
}

async function requestBackend<T>(path: string, options: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<T> {
  const baseUrl = apiClientConfig.baseUrl.trim();

  if (!baseUrl) {
    throw new Error('未配置 VITE_API_BASE_URL，无法访问后端同步接口。');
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
    throw new Error(`同步接口请求失败：${response.status} ${detail}`);
  }

  return (await response.json()) as T;
}

function toMetric(metric: BackendMetric): Metric {
  return {
    id: metric.id,
    platformId: metric.platformId,
    accountId: metric.accountId,
    contentId: metric.contentId ?? '',
    views: metric.views,
    likes: metric.likes,
    comments: metric.comments,
    favorites: metric.favorites,
    shares: metric.shares,
    followersGained: metric.followersGained,
    conversion: metric.conversions,
    recordedAt: metric.recordedAt
  };
}

function toSyncJob(job: BackendSyncJob): SyncJob {
  return {
    id: job.id,
    platformId: job.platformId,
    accountId: job.accountId ?? '',
    type: toSyncDimension(job.type),
    status: toSyncStatus(job.status),
    startedAt: job.startedAt ?? '',
    finishedAt: job.finishedAt ?? '',
    failureReason: job.failureReason,
    retryCount: job.retryCount,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt
  };
}

function toSyncDimension(value: string): SyncDimension {
  if (value === 'account' || value === 'content') return value;
  return 'platform';
}

function toSyncStatus(value: string): SyncJobStatus {
  if (value === 'running' || value === 'success' || value === 'failed' || value === 'cancelled') return value;
  return 'pending';
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 300);
  } catch {
    return '无法读取错误响应';
  }
}
