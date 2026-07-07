import type { Account, AccountAuthState } from '../types';
import { apiClientConfig } from './apiClient';

interface ApiResponse<T> {
  ok: boolean;
  data: T;
  message?: string;
}

interface OAuthPlatform {
  id: string;
  code: string;
  name: string;
  homepageUrl: string;
  status: string;
}

interface AuthorizationSummary {
  id: string;
  accountId: string;
  platformId: string;
  platform: OAuthPlatform;
  scope: string[];
  status: string;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  lastAuthorizedAt: string | null;
  lastRefreshAt: string | null;
  lastError: string;
}

interface AuthorizeUrlResult {
  authorizationUrl: string;
  state: string;
  accountId: string;
  platform: OAuthPlatform;
  message: string;
}

export class PlatformAuthorizationUnavailableError extends Error {
  readonly code = 'authorization_not_open';

  constructor(message = '该平台官方授权暂未开放，可先使用辅助发布。') {
    super(message);
    this.name = 'PlatformAuthorizationUnavailableError';
  }
}

export interface OAuthCapabilities {
  platformCode: string;
  configured: boolean;
  assistedOnly: boolean;
  missingEnv: string[];
  oauth: boolean;
  refresh: boolean;
  revoke: boolean;
  publish: boolean;
  upload: boolean;
  requiredScopes: string[];
  enterpriseEnabled?: boolean;
  enterpriseRequired?: boolean;
  configuredScopes?: string[];
  missingScopes?: string[];
  callbackUrl?: string;
}

const BACKEND_SAMPLE_USER_ID = import.meta.env.VITE_BACKEND_SAMPLE_USER_ID?.trim() || 'dev-user';

export async function loadOAuthCapabilities(platformCode: string): Promise<OAuthCapabilities> {
  const response = await requestBackend<ApiResponse<OAuthCapabilities>>(`/oauth/${encodeURIComponent(platformCode)}/capabilities`, {
    method: 'GET'
  });

  return response.data;
}

export async function startAccountOAuth(account: Account): Promise<AuthorizeUrlResult> {
  const platformCode = resolvePlatformCode(account);
  const response = await requestBackend<ApiResponse<AuthorizeUrlResult>>(`/oauth/${platformCode}/authorize-url`, {
    method: 'POST',
    body: {
      accountId: account.id,
      accountName: account.name,
      profileUrl: account.profileUrl,
      positioning: account.positioning,
      owner: account.owner,
      followers: account.followers,
      redirectPath: '/accounts'
    }
  });

  return response.data;
}

export function isPlatformAuthorizationUnavailable(error: unknown): error is PlatformAuthorizationUnavailableError {
  return error instanceof PlatformAuthorizationUnavailableError;
}

export async function refreshAccountOAuth(account: Account): Promise<AccountAuthState> {
  const response = await requestBackend<ApiResponse<AuthorizationSummary>>(`/accounts/${account.id}/refresh-token`, {
    method: 'POST'
  });

  return toLocalAuthState(response.data);
}

export async function revokeAccountOAuth(account: Account): Promise<AccountAuthState> {
  const response = await requestBackend<ApiResponse<AuthorizationSummary>>(`/accounts/${account.id}/revoke-authorization`, {
    method: 'POST'
  });

  return toLocalAuthState(response.data);
}

export function buildOAuthSuccessAuthState(expiresAt: string, refreshedAt: string): AccountAuthState {
  return {
    status: 'authorized',
    accessToken: '',
    refreshToken: '',
    tokenExpiresAt: expiresAt,
    lastLoginAt: refreshedAt,
    lastError: ''
  };
}

async function requestBackend<T>(path: string, options: { method: 'GET' | 'POST'; body?: unknown }): Promise<T> {
  const baseUrl = apiClientConfig.baseUrl.trim();

  if (!baseUrl) {
    throw new PlatformAuthorizationUnavailableError();
  }

  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    method: options.method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'x-user-id': BACKEND_SAMPLE_USER_ID
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });

  if (!response.ok) {
    if (response.status === 404 || response.status === 503) {
      throw new PlatformAuthorizationUnavailableError();
    }
    throw new Error('官方授权请求暂时无法完成，请稍后重试。');
  }

  return (await response.json()) as T;
}

function toLocalAuthState(authorization: AuthorizationSummary): AccountAuthState {
  return {
    status: authorization.status === 'authorized' ? 'authorized' : authorization.status === 'revoked' ? 'not_configured' : 'failed',
    accessToken: '',
    refreshToken: '',
    tokenExpiresAt: authorization.accessTokenExpiresAt ?? '',
    lastLoginAt: authorization.lastRefreshAt ?? authorization.lastAuthorizedAt ?? '',
    lastError: authorization.lastError
  };
}

function resolvePlatformCode(account: Account): string {
  const rawValue = `${account.platformId} ${account.platform}`.toLowerCase();

  if (rawValue.includes('bilibili') || rawValue.includes('b站')) return 'bilibili';
  if (rawValue.includes('douyin') || rawValue.includes('抖音')) return 'douyin';
  if (rawValue.includes('channels') || rawValue.includes('视频号')) return 'wechat_channels';
  if (rawValue.includes('xiaohongshu') || rawValue.includes('小红书')) return 'xiaohongshu';
  if (rawValue.includes('wechat') || rawValue.includes('公众号') || rawValue.includes('微信')) return 'wechat_official';

  return account.platformId || 'wechat_official';
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 300);
  } catch {
    return '无法读取错误响应';
  }
}
