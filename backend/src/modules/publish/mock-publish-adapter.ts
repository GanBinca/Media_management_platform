import type { Account, AccountAuthorization, Content, Platform, PlatformIntegration } from '@prisma/client';

const DIRECT_PUBLISH_SAMPLE_PLATFORMS = new Set<string>();

export interface PublishTarget {
  readonly content: Content;
  readonly account: Account;
  readonly platform: Platform;
  readonly authorization: AccountAuthorization | null;
  readonly integration: PlatformIntegration | null;
}

export interface PublishAttemptResult {
  readonly accountId: string;
  readonly platformId: string;
  readonly status: 'success' | 'failed' | 'skipped';
  readonly message: string;
  readonly platformPostId: string;
  readonly publishUrl: string;
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly assistedOnly: boolean;
  readonly publishedAt: Date | null;
}

export class MockPublishAdapter {
  async publish(targets: readonly PublishTarget[]): Promise<PublishAttemptResult[]> {
    return targets.map((target) => publishOne(target));
  }
}

function publishOne(target: PublishTarget): PublishAttemptResult {
  const canUseDirectApi = canUseDirectPublishApi(target.platform, target.integration);

  if (!canUseDirectApi) {
    return {
      accountId: target.account.id,
      platformId: target.platform.id,
      status: 'skipped',
      message: '该平台尚未接入真实发布 API，已生成辅助发布项。',
      platformPostId: '',
      publishUrl: '',
      errorCode: 'PLATFORM_API_NOT_CONNECTED',
      errorMessage: '请复制文案、打开平台后台并手动标记已发布。',
      assistedOnly: true,
      publishedAt: null
    };
  }

  if (!target.authorization || target.authorization.status !== 'authorized') {
    return {
      accountId: target.account.id,
      platformId: target.platform.id,
      status: 'failed',
      message: '账号尚未完成后端授权，无法调用平台发布接口。',
      platformPostId: '',
      publishUrl: '',
      errorCode: 'AUTHORIZATION_REQUIRED',
      errorMessage: '请先完成 OAuth 授权或刷新授权。',
      assistedOnly: false,
      publishedAt: null
    };
  }

  if (isExpired(target.authorization.accessTokenExpiresAt)) {
    return {
      accountId: target.account.id,
      platformId: target.platform.id,
      status: 'failed',
      message: '账号授权已过期，需要先刷新 Token。',
      platformPostId: '',
      publishUrl: '',
      errorCode: 'TOKEN_EXPIRED',
      errorMessage: '请刷新授权后重试发布。',
      assistedOnly: false,
      publishedAt: null
    };
  }

  const seed = stableNumber(`${target.platform.code}:${target.account.id}:${target.content.id}`);
  const failed = seed % 13 === 0;

  if (failed) {
    return {
      accountId: target.account.id,
      platformId: target.platform.id,
      status: 'failed',
      message: 'Mock 发布适配器返回失败样例。',
      platformPostId: '',
      publishUrl: '',
      errorCode: 'MOCK_PROVIDER_FAILED',
      errorMessage: '真实接入后这里会记录平台 API 返回的失败原因。',
      assistedOnly: false,
      publishedAt: null
    };
  }

  const platformPostId = `mock-post-${target.platform.code}-${seed}`;
  return {
    accountId: target.account.id,
    platformId: target.platform.id,
    status: 'success',
    message: 'Mock 发布适配器执行成功；真实接入时将替换为平台 API 调用。',
    platformPostId,
    publishUrl: `${target.platform.homepageUrl.replace(/\/+$/, '')}/mock/${platformPostId}`,
    errorCode: '',
    errorMessage: '',
    assistedOnly: false,
    publishedAt: new Date()
  };
}

function canUseDirectPublishApi(platform: Platform, integration: PlatformIntegration | null): boolean {
  return DIRECT_PUBLISH_SAMPLE_PLATFORMS.has(platform.code) && integration?.enabled === true;
}

function isExpired(value: Date | null): boolean {
  if (!value) return true;
  return value.getTime() <= Date.now();
}

function stableNumber(value: string): number {
  return value.split('').reduce((sum, char) => sum + char.charCodeAt(0) * 19, 0);
}
