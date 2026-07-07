import { randomBytes } from 'node:crypto';

export interface MockTokenResponse {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly accessTokenExpiresAt: Date;
  readonly refreshTokenExpiresAt: Date;
  readonly platformAccountId: string;
  readonly openId: string;
  readonly unionId: string;
  readonly scope: string[];
}

export function exchangeMockCodeForToken(platformCode: string, code: string): MockTokenResponse {
  if (!code.trim()) {
    throw new Error('OAuth authorization code is required');
  }

  return buildMockTokenResponse(platformCode);
}

export function refreshMockToken(platformCode: string): MockTokenResponse {
  return buildMockTokenResponse(platformCode);
}

function buildMockTokenResponse(platformCode: string): MockTokenResponse {
  const now = Date.now();
  const suffix = randomBytes(12).toString('hex');

  return {
    accessToken: `mock_access_${platformCode}_${suffix}`,
    refreshToken: `mock_refresh_${platformCode}_${suffix}`,
    accessTokenExpiresAt: new Date(now + 2 * 60 * 60 * 1000),
    refreshTokenExpiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000),
    platformAccountId: `mock_${platformCode}_${suffix.slice(0, 8)}`,
    openId: `openid_${suffix.slice(0, 12)}`,
    unionId: `unionid_${suffix.slice(12, 24)}`,
    scope: ['account.profile', 'content.metrics', 'publish.mock']
  };
}
