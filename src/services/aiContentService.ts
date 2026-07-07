import type { AuthUser } from '../auth/authStorage';
import { apiClientConfig } from './apiClient';

export const AI_PLATFORMS = ['douyin', 'xiaohongshu', 'bilibili', 'wechat_channels', 'wechat_official_account'] as const;
export const AI_CONTENT_TYPES = ['short_video_script', 'image_text_note', 'article', 'talking_script', 'shot_script'] as const;
export const AI_TONES = ['口语化', '专业', '种草', '知识科普', '犀利点评', '剧情化'] as const;
export const AI_LENGTHS = ['短', '中', '长'] as const;

export type AiPlatform = (typeof AI_PLATFORMS)[number];
export type AiContentType = (typeof AI_CONTENT_TYPES)[number];
export type AiTone = (typeof AI_TONES)[number];
export type AiLength = (typeof AI_LENGTHS)[number];

export interface AiStatus {
  enabled: boolean;
  configured: boolean;
  provider: 'gemini' | 'tongyi';
  model: string;
  missingConfig: string[];
  dailyLimitPerUser: number;
  usedToday: number;
  remainingToday: number;
  message: string;
}

export interface AiDraftRequest {
  topicId?: string;
  contentId?: string;
  topicTitle: string;
  tags?: string[];
  targetAudience?: string;
  painPoint?: string;
  contentAngle?: string;
  platform: AiPlatform;
  contentType: AiContentType;
  tone?: AiTone;
  length?: AiLength;
  extraRequirements?: string;
}

export interface AiShortVideoScript {
  opening: string;
  body: string;
  ending: string;
}

export interface AiShotItem {
  scene: string;
  visual: string;
  narration: string;
  subtitle: string;
}

export interface AiDraft {
  generationId: string;
  remainingToday: number;
  titleOptions: string[];
  hookOptions: string[];
  mainCopy: string;
  shortVideoScript?: AiShortVideoScript;
  shotList?: AiShotItem[];
  coverTextOptions: string[];
  hashtags: string[];
  platformTips: string[];
  riskWarnings: string[];
}

interface ApiDataResponse<TData> {
  ok: boolean;
  data: TData;
  message?: string;
}

const BACKEND_SAMPLE_USER_ID = import.meta.env.VITE_BACKEND_SAMPLE_USER_ID?.trim() || 'dev-user';

export function canUseAiBackend(): boolean {
  return Boolean(apiClientConfig.baseUrl.trim());
}

export async function loadAiStatus(user: AuthUser): Promise<AiStatus> {
  const response = await requestAi<ApiDataResponse<AiStatus>>('/api/ai/status', user, { method: 'GET' });
  return response.data;
}

export async function generateAiDraft(user: AuthUser, input: AiDraftRequest): Promise<AiDraft> {
  const response = await requestAi<ApiDataResponse<AiDraft>>('/api/ai/generate-content-draft', user, {
    method: 'POST',
    body: input
  });
  return response.data;
}

export async function markAiDraftAdopted(user: AuthUser, generationId: string): Promise<void> {
  await requestAi<ApiDataResponse<{ adopted: boolean }>>(`/api/ai/generations/${encodeURIComponent(generationId)}/adopt`, user, {
    method: 'POST'
  });
}

async function requestAi<TResponse>(
  path: string,
  user: AuthUser,
  options: { method: 'GET' | 'POST'; body?: unknown }
): Promise<TResponse> {
  const baseUrl = apiClientConfig.baseUrl.trim();
  if (!baseUrl) {
    throw new Error('AI 服务暂未开启，请联系平台管理员。');
  }

  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    method: options.method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-user-id': BACKEND_SAMPLE_USER_ID || user.id
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });

  if (!response.ok) {
    const message = await readErrorMessage(response);
    throw new Error(message);
  }

  return (await response.json()) as TResponse;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { message?: unknown };
    return typeof payload.message === 'string' && payload.message.trim() ? payload.message : '生成失败，请稍后重试。';
  } catch {
    return '生成失败，请稍后重试。';
  }
}
