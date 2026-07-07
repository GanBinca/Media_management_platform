import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNoSensitivePublicFields,
  resolveDouyinDiagnosticMessage,
  resolveDouyinDiagnosticStatus
} from './oauth-saas-policy.js';
import type { PlatformCapabilities } from '../douyin/douyin-platform-adapter.js';

test('抖音平台未配置时显示平台未配置', () => {
  const capabilities = capabilitiesFixture({
    configured: false,
    assistedOnly: true,
    missingEnv: ['DOUYIN_CLIENT_KEY', 'DOUYIN_CLIENT_SECRET'],
    oauth: false,
    refresh: false,
    revoke: false,
    publish: false,
    upload: false
  });

  assert.equal(resolveDouyinDiagnosticStatus(capabilities), '平台未配置');
  assert.match(resolveDouyinDiagnosticMessage(capabilities), /平台方还没有配置抖音开放平台应用/);
});

test('个人主体未开通网站应用时显示待企业主体开通', () => {
  const capabilities = capabilitiesFixture({
    configured: false,
    assistedOnly: true,
    oauth: false,
    refresh: false,
    revoke: false,
    publish: false,
    upload: false,
    enterpriseEnabled: false,
    enterpriseRequired: true
  });

  assert.equal(resolveDouyinDiagnosticStatus(capabilities), '待企业主体开通');
  assert.match(resolveDouyinDiagnosticMessage(capabilities), /个人主体无法创建网站应用/);
});

test('抖音平台配置齐全时普通用户只需要绑定账号', () => {
  const capabilities = capabilitiesFixture();

  assert.equal(resolveDouyinDiagnosticStatus(capabilities), '可绑定');
  assert.match(resolveDouyinDiagnosticMessage(capabilities), /绑定抖音账号/);
});

test('抖音平台缺少上传或发布权限时只能辅助发布', () => {
  const capabilities = capabilitiesFixture({
    assistedOnly: true,
    configuredScopes: ['user_info', 'video.create'],
    missingScopes: ['video.upload'],
    upload: false
  });

  assert.equal(resolveDouyinDiagnosticStatus(capabilities), '仅辅助发布');
  assert.match(resolveDouyinDiagnosticMessage(capabilities), /video\.upload/);
});

test('多个用户绑定不同抖音账号时公开授权记录互相独立且不泄漏密钥', () => {
  const authorizations = [
    publicAuthorizationFixture({ id: 'auth-user-a', accountId: 'account-user-a', platformAccountId: 'open-user-a', openId: 'open-user-a' }),
    publicAuthorizationFixture({ id: 'auth-user-b', accountId: 'account-user-b', platformAccountId: 'open-user-b', openId: 'open-user-b' })
  ];

  assert.notEqual(authorizations[0].accountId, authorizations[1].accountId);
  assert.notEqual(authorizations[0].openId, authorizations[1].openId);
  assert.doesNotThrow(() => assertNoSensitivePublicFields(authorizations));
});

test('授权过期和重新授权公开响应不包含 token 或 Client Secret', () => {
  const expired = publicAuthorizationFixture({
    id: 'auth-account-a',
    accountId: 'account-a',
    status: 'authorized',
    accessTokenExpiresAt: '2026-06-01T00:00:00.000Z'
  });
  const reauthorized = publicAuthorizationFixture({
    id: 'auth-account-a',
    accountId: 'account-a',
    status: 'authorized',
    accessTokenExpiresAt: '2026-07-01T00:00:00.000Z',
    lastAuthorizedAt: '2026-06-30T00:00:00.000Z'
  });

  assert.equal(expired.id, reauthorized.id);
  assert.equal(expired.accountId, reauthorized.accountId);
  assert.doesNotThrow(() => assertNoSensitivePublicFields({ expired, reauthorized }));
});

test('普通用户公开响应一旦包含敏感字段就失败', () => {
  assert.throws(
    () =>
      assertNoSensitivePublicFields({
        accountId: 'account-a',
        clientSecret: 'must-not-leak'
      }),
    /clientSecret/
  );
});

function capabilitiesFixture(overrides: Partial<PlatformCapabilities> = {}): PlatformCapabilities {
  return {
    platformCode: 'douyin',
    configured: true,
    assistedOnly: false,
    missingEnv: [],
    configuredScopes: ['user_info', 'video.upload', 'video.create'],
    missingScopes: [],
    callbackUrl: 'http://localhost:3000/oauth/douyin/callback',
    oauth: true,
    refresh: true,
    revoke: true,
    publish: true,
    upload: true,
    requiredScopes: ['user_info', 'video.upload', 'video.create'],
    enterpriseEnabled: true,
    enterpriseRequired: false,
    ...overrides
  };
}

function publicAuthorizationFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: 'authorization-id',
    accountId: 'account-id',
    platformId: 'platform-id',
    platformAccountId: 'platform-account-id',
    openId: 'open-id',
    unionId: '',
    scope: ['user_info', 'video.upload', 'video.create'],
    status: 'authorized',
    accessTokenExpiresAt: '2026-06-30T01:00:00.000Z',
    refreshTokenExpiresAt: '2026-07-30T01:00:00.000Z',
    lastAuthorizedAt: '2026-06-30T00:00:00.000Z',
    lastRefreshAt: '2026-06-30T00:00:00.000Z',
    lastError: '',
    ...overrides
  };
}
