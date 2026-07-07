import { Router } from 'express';
import type { BackendEnv } from '../../config/env.js';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import { readBody, readOptionalNonNegativeInteger, readOptionalString, readRequiredString } from '../../shared/validation.js';
import { createDouyinPlatformAdapter } from '../douyin/douyin-platform-adapter.js';
import { exchangeMockCodeForToken } from './mock-oauth-provider.js';
import { consumeOAuthState, createOAuthState } from './oauth-state.store.js';
import { resolveDouyinDiagnosticMessage, resolveDouyinDiagnosticStatus } from './oauth-saas-policy.js';
import { storeEncryptedTokens } from './token-vault.service.js';

const PLATFORM_CODE_ALIASES: Record<string, string> = {
  wechat: 'wechat_official',
  mp: 'wechat_official',
  微信公众号: 'wechat_official',
  微信: 'wechat_official',
  bilibili: 'bilibili',
  b站: 'bilibili',
  B站: 'bilibili',
  douyin: 'douyin',
  抖音: 'douyin',
  channels: 'wechat_channels',
  视频号: 'wechat_channels',
  xiaohongshu: 'xiaohongshu',
  小红书: 'xiaohongshu'
};

export function createOAuthRouter(env: BackendEnv): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'oauth');
  });

  router.get(
    '/:platform/capabilities',
    asyncHandler(async (request, response) => {
      const platform = await findPlatform(request.params.platform);

      if (platform.code === 'douyin') {
        response.json({
          ok: true,
          data: createDouyinPlatformAdapter(env).capabilities()
        });
        return;
      }

      response.json({
        ok: true,
        data: {
          platformCode: platform.code,
          configured: false,
          assistedOnly: true,
          missingEnv: [],
          oauth: false,
          refresh: false,
          revoke: false,
          publish: false,
          requiredScopes: []
        }
      });
    })
  );

  router.get(
    '/:platform/diagnostics',
    asyncHandler(async (request, response) => {
      const platform = await findPlatform(request.params.platform);

      if (platform.code !== 'douyin') {
        response.json({
          ok: true,
          data: {
            platformCode: platform.code,
            configured: false,
            status: '仅辅助发布',
            message: '该平台还没有真实 API 接入，普通用户只能辅助发布。',
            callbackUrl: '',
            missingEnv: [],
            requiredScopes: [],
            configuredScopes: [],
            missingScopes: [],
            canGenerateAuthorizationUrl: false,
            authorizationUrlPreview: ''
          }
        });
        return;
      }

      const adapter = createDouyinPlatformAdapter(env);
      const capabilities = adapter.capabilities();
      const canGenerateAuthorizationUrl = capabilities.configured;

      response.json({
        ok: true,
        data: {
          ...capabilities,
          status: resolveDouyinDiagnosticStatus(capabilities),
          message: resolveDouyinDiagnosticMessage(capabilities),
          canGenerateAuthorizationUrl,
          authorizationUrlPreview: ''
        }
      });
    })
  );

  router.post(
    '/:platform/authorize-url',
    requireUserId,
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const body = readBody(request.body);
      const platform = await findPlatform(request.params.platform);
      const accountId = readRequiredString(body, 'accountId', 120);
      const accountName = readOptionalString(body, 'accountName', 200) ?? `OAuth 样板账号 ${accountId}`;
      const redirectPath = readOptionalString(body, 'redirectPath', 500) ?? '/accounts';

      await prisma.account.upsert({
        where: { id: accountId },
        update: {
          platformId: platform.id,
          name: accountName,
          profileUrl: readOptionalString(body, 'profileUrl', 500) ?? '',
          positioning: readOptionalString(body, 'positioning', 500) ?? '',
          owner: readOptionalString(body, 'owner', 100) ?? '',
          followers: readOptionalNonNegativeInteger(body, 'followers') ?? 0,
          status: 'active'
        },
        create: {
          id: accountId,
          userId,
          platformId: platform.id,
          name: accountName,
          profileUrl: readOptionalString(body, 'profileUrl', 500) ?? '',
          positioning: readOptionalString(body, 'positioning', 500) ?? '',
          owner: readOptionalString(body, 'owner', 100) ?? '',
          followers: readOptionalNonNegativeInteger(body, 'followers') ?? 0,
          status: 'active'
        }
      });

      const stateRecord = createOAuthState({
        userId,
        accountId,
        platformId: platform.id,
        platformCode: platform.code,
        redirectPath
      });
      const douyinAdapter = platform.code === 'douyin' ? createDouyinPlatformAdapter(env) : null;
      const capabilities = douyinAdapter?.capabilities();

      if (capabilities?.enterpriseRequired) {
        throw new HttpError(503, 'Douyin real OAuth requires an enterprise or sole-proprietor website application. Assisted publishing is available for now.');
      }

      if (capabilities && !capabilities.configured) {
        throw new HttpError(503, `Douyin Open Platform is not configured: missing ${capabilities.missingEnv.join(', ')}`);
      }

      const authorizationUrl = douyinAdapter
        ? douyinAdapter.buildAuthorizationUrl(stateRecord.state)
        : buildBackendUrl(
            env,
            `/oauth/${encodeURIComponent(platform.code)}/mock-consent?state=${encodeURIComponent(stateRecord.state)}`
          );

      await writeOperationLog(request, 'oauth.authorize_url.create', 'Account', accountId, {
        platformCode: platform.code,
        mock: !douyinAdapter,
        assistedOnly: capabilities?.assistedOnly ?? true
      });

      response.status(201).json({
        ok: true,
        data: {
          authorizationUrl,
          state: stateRecord.state,
          accountId,
          platform: serializePlatform(platform),
          message: douyinAdapter
            ? '抖音官方 OAuth 授权 URL 已生成，用户只需要去抖音官方页面确认授权，Token 将只写入后端 TokenVault。'
            : '当前为 OAuth 样板流程，授权页由 Mock Provider 提供。'
        }
      });
    })
  );

  router.post('/:platform/start', requireUserId, (_request, response) => {
    response.status(410).json({
      ok: false,
      message: '请使用 POST /oauth/:platform/authorize-url 发起 OAuth 样板授权。'
    });
  });

  router.get(
    '/:platform/mock-consent',
    asyncHandler(async (request, response) => {
      const state = readQueryString(request.query.state);

      if (!state) {
        throw new HttpError(400, 'Missing OAuth state');
      }

      const platform = await findPlatform(request.params.platform);
      const callbackUrl = buildBackendUrl(
        env,
        `/oauth/${encodeURIComponent(platform.code)}/callback?code=mock_authorization_code&state=${encodeURIComponent(state)}`
      );

      response.type('html').send(renderMockConsentPage(platform.name, callbackUrl));
    })
  );

  router.get(
    '/:platform/callback',
    asyncHandler(async (request, response) => {
      const state = readQueryString(request.query.state);
      const code = readQueryString(request.query.code);

      if (!state) {
        throw new HttpError(400, 'Missing OAuth state');
      }

      if (!code) {
        throw new HttpError(400, 'Missing OAuth code');
      }

      const stateRecord = consumeOAuthState(state);

      if (!stateRecord) {
        throw new HttpError(400, 'OAuth state is invalid or expired');
      }

      const platform = await findPlatform(request.params.platform);

      if (platform.id !== stateRecord.platformId) {
        throw new HttpError(400, 'OAuth platform does not match state');
      }

      const douyinAdapter = platform.code === 'douyin' ? createDouyinPlatformAdapter(env) : null;
      const token = douyinAdapter
        ? await douyinAdapter.exchangeCode(code).then((exchangedToken) => ({
            accessToken: exchangedToken.accessToken,
            refreshToken: exchangedToken.refreshToken,
            accessTokenExpiresAt: exchangedToken.accessTokenExpiresAt,
            refreshTokenExpiresAt: exchangedToken.refreshTokenExpiresAt,
            platformAccountId: exchangedToken.openId,
            openId: exchangedToken.openId,
            unionId: '',
            scope: [...exchangedToken.scope]
          }))
        : exchangeMockCodeForToken(platform.code, code);
      const authorization = await prisma.accountAuthorization.upsert({
        where: {
          accountId_platformId: {
            accountId: stateRecord.accountId,
            platformId: platform.id
          }
        },
        update: {
          platformAccountId: token.platformAccountId,
          openId: token.openId,
          unionId: token.unionId,
          scope: JSON.stringify(token.scope),
          status: 'authorized',
          accessTokenExpiresAt: token.accessTokenExpiresAt,
          refreshTokenExpiresAt: token.refreshTokenExpiresAt,
          lastAuthorizedAt: new Date(),
          lastRefreshAt: new Date(),
          lastError: ''
        },
        create: {
          accountId: stateRecord.accountId,
          platformId: platform.id,
          platformAccountId: token.platformAccountId,
          openId: token.openId,
          unionId: token.unionId,
          scope: JSON.stringify(token.scope),
          status: 'authorized',
          accessTokenExpiresAt: token.accessTokenExpiresAt,
          refreshTokenExpiresAt: token.refreshTokenExpiresAt,
          lastAuthorizedAt: new Date(),
          lastRefreshAt: new Date(),
          lastError: ''
        }
      });

      await storeEncryptedTokens(authorization.id, token.accessToken, token.refreshToken, env.tokenEncryptionKey);
      await prisma.operationLog.create({
        data: {
          userId: stateRecord.userId,
          action: 'oauth.callback.authorized',
          resourceType: 'Account',
          resourceId: stateRecord.accountId,
          ip: request.ip,
          userAgent: request.header('user-agent') ?? '',
          metadata: JSON.stringify({ platformCode: platform.code, mock: !douyinAdapter })
        }
      });

      const redirectUrl = buildFrontendRedirectUrl(env, stateRecord.redirectPath, {
        oauthStatus: 'success',
        oauthSample: douyinAdapter ? '0' : '1',
        oauthAccountId: stateRecord.accountId,
        oauthPlatform: platform.name,
        oauthExpiresAt: token.accessTokenExpiresAt.toISOString(),
        oauthRefreshedAt: new Date().toISOString()
      });

      response.redirect(302, redirectUrl);
    })
  );

  router.post('/:platform/refresh', requireUserId, (_request, response) => {
    response.status(410).json({
      ok: false,
      message: '请使用 POST /accounts/:id/refresh-token 刷新授权。'
    });
  });

  router.post('/:platform/revoke', requireUserId, (_request, response) => {
    response.status(410).json({
      ok: false,
      message: '请使用 POST /accounts/:id/revoke-authorization 撤销授权。'
    });
  });

  return router;
}

async function findPlatform(platformParam: string) {
  const normalized = normalizePlatformCode(platformParam);
  const platform = await prisma.platform.findFirst({
    where: {
      OR: [{ code: normalized }, { id: platformParam }]
    }
  });

  if (!platform) {
    throw notFound('Platform');
  }

  return platform;
}

function normalizePlatformCode(value: string): string {
  const decoded = decodeURIComponent(value).trim();
  return PLATFORM_CODE_ALIASES[decoded] ?? PLATFORM_CODE_ALIASES[decoded.toLowerCase()] ?? decoded.toLowerCase();
}

function buildBackendUrl(env: BackendEnv, path: string): string {
  return `${env.apiBaseUrl.replace(/\/+$/, '')}${path}`;
}

function buildFrontendRedirectUrl(env: BackendEnv, path: string, params: Record<string, string>): string {
  const url = new URL(path.startsWith('/') ? path : `/${path}`, env.frontendUrl);

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  return url.toString();
}

function serializePlatform(platform: { id: string; code: string; name: string; homepageUrl: string; status: string }) {
  return {
    id: platform.id,
    code: platform.code,
    name: platform.name,
    homepageUrl: platform.homepageUrl,
    status: platform.status
  };
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function renderMockConsentPage(platformName: string, callbackUrl: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>OAuth 样板授权</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f6f7fb; color: #172033; }
    main { width: min(520px, calc(100vw - 32px)); background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; padding: 28px; box-shadow: 0 18px 45px rgba(15, 23, 42, 0.08); }
    p { line-height: 1.7; color: #5b6475; }
    a { display: inline-flex; align-items: center; justify-content: center; min-height: 42px; padding: 0 18px; border-radius: 10px; background: #2563eb; color: #fff; text-decoration: none; font-weight: 700; }
    .badge { display: inline-flex; padding: 5px 10px; border-radius: 999px; background: #fff7ed; color: #c2410c; font-size: 13px; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <span class="badge">当前为 OAuth 样板流程</span>
    <h1>${escapeHtml(platformName)} 授权确认</h1>
    <p>这是本地 Mock Provider，用于验证真实 OAuth 的后端接口结构、state 校验、Token 加密存储、刷新和撤销流程。当前不会调用真实平台 API。</p>
    <a href="${escapeHtml(callbackUrl)}">确认授权并返回系统</a>
  </main>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
