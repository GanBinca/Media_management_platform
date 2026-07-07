import type { Account, AccountAuthorization, Platform, Prisma } from '@prisma/client';
import { Router } from 'express';
import type { BackendEnv } from '../../config/env.js';
import { asyncHandler, HttpError, notFound } from '../../shared/errors.js';
import { sendModuleStatus } from '../../shared/http.js';
import { writeOperationLog } from '../../shared/operation-log.js';
import { readPagination } from '../../shared/pagination.js';
import { prisma } from '../../shared/prisma.js';
import { getRequestUserId, requireUserId } from '../../shared/request-context.js';
import {
  ensureAllowed,
  parseJsonValue,
  readBody,
  readOptionalNonNegativeInteger,
  readOptionalString,
  readRequiredString
} from '../../shared/validation.js';
import { createDouyinPlatformAdapter } from '../douyin/douyin-platform-adapter.js';
import { refreshMockToken } from '../oauth/mock-oauth-provider.js';
import { readEncryptedTokens, storeEncryptedTokens } from '../oauth/token-vault.service.js';

const ACCOUNT_STATUSES = ['active', 'paused', 'archived'] as const;

type AccountAuthorizationRecord = AccountAuthorization & {
  platform: Platform;
};

type AccountRecord = Account & {
  platform: Platform;
  authorizations: AccountAuthorizationRecord[];
};

export function createAccountsRouter(env: BackendEnv): Router {
  const router = Router();

  router.get('/status', (_request, response) => {
    sendModuleStatus(response, 'accounts');
  });

  router.use(requireUserId);

  router.get(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const { skip, take } = readPagination(request);
      const platformId = readQueryString(request.query.platformId);
      const status = readQueryString(request.query.status);
      const keyword = readQueryString(request.query.keyword);
      const conditions: Prisma.AccountWhereInput[] = [{ userId }];

      if (platformId) {
        conditions.push({ platformId });
      }

      if (status) {
        conditions.push({ status });
      }

      if (keyword) {
        conditions.push({
          OR: [
            { name: { contains: keyword } },
            { positioning: { contains: keyword } },
            { owner: { contains: keyword } }
          ]
        });
      }

      const where: Prisma.AccountWhereInput = { AND: conditions };
      const [items, total] = await Promise.all([
        prisma.account.findMany({
          where,
          skip,
          take,
          orderBy: { updatedAt: 'desc' },
          include: accountInclude
        }),
        prisma.account.count({ where })
      ]);

      response.json({
        ok: true,
        data: {
          items: items.map(serializeAccount),
          total
        }
      });
    })
  );

  router.post(
    '/',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      const body = readBody(request.body);
      const platformId = readRequiredString(body, 'platformId');
      const name = readRequiredString(body, 'name');
      const platform = await prisma.platform.findUnique({ where: { id: platformId } });

      if (!platform) {
        throw notFound('Platform');
      }

      const account = await prisma.account.create({
        data: {
          userId,
          platformId,
          name,
          avatarUrl: readOptionalString(body, 'avatarUrl', 500) ?? '',
          profileUrl: readOptionalString(body, 'profileUrl', 500) ?? '',
          positioning: readOptionalString(body, 'positioning', 500) ?? '',
          owner: readOptionalString(body, 'owner', 100) ?? '',
          followers: readOptionalNonNegativeInteger(body, 'followers') ?? 0,
          status: ensureAllowed(readOptionalString(body, 'status', 30) ?? 'active', 'status', ACCOUNT_STATUSES)
        },
        include: accountInclude
      });

      await writeOperationLog(request, 'account.create', 'Account', account.id);

      response.status(201).json({
        ok: true,
        data: serializeAccount(account)
      });
    })
  );

  router.get(
    '/:accountId',
    asyncHandler(async (request, response) => {
      const account = await findOwnedAccount(getRequestUserId(request), request.params.accountId);

      response.json({
        ok: true,
        data: serializeAccount(account)
      });
    })
  );

  router.get(
    '/:accountId/authorization',
    asyncHandler(async (request, response) => {
      const account = await findOwnedAccount(getRequestUserId(request), request.params.accountId);

      response.json({
        ok: true,
        data: account.authorizations.map(serializeAuthorization)
      });
    })
  );

  router.post(
    '/:accountId/refresh-token',
    asyncHandler(async (request, response) => {
      const account = await findOwnedAccount(getRequestUserId(request), request.params.accountId);
      const authorization = account.authorizations[0];

      if (!authorization || authorization.status === 'revoked') {
        throw new HttpError(400, 'Account authorization is not available');
      }

      const douyinAdapter = account.platform.code === 'douyin' ? createDouyinPlatformAdapter(env) : null;
      const storedTokens = douyinAdapter ? await readEncryptedTokens(authorization.id, env.tokenEncryptionKey) : null;

      if (douyinAdapter && !storedTokens?.refreshToken) {
        throw new HttpError(400, 'Douyin refresh token is not available in TokenVault');
      }

      const token = douyinAdapter
        ? (() => {
            if (!storedTokens?.refreshToken) {
              throw new HttpError(400, 'Douyin refresh token is not available in TokenVault');
            }
            return douyinAdapter.refresh(storedTokens.refreshToken).then((refreshedToken) => ({
              accessToken: refreshedToken.accessToken,
              refreshToken: refreshedToken.refreshToken,
              accessTokenExpiresAt: refreshedToken.accessTokenExpiresAt,
              refreshTokenExpiresAt: refreshedToken.refreshTokenExpiresAt,
              platformAccountId: refreshedToken.openId,
              openId: refreshedToken.openId,
              unionId: '',
              scope: [...refreshedToken.scope]
            }));
          })()
        : Promise.resolve(refreshMockToken(account.platform.code));
      const resolvedToken = await token;
      const refreshed = await prisma.accountAuthorization.update({
        where: { id: authorization.id },
        data: {
          platformAccountId: resolvedToken.platformAccountId,
          openId: resolvedToken.openId,
          unionId: resolvedToken.unionId,
          scope: JSON.stringify(resolvedToken.scope),
          status: 'authorized',
          accessTokenExpiresAt: resolvedToken.accessTokenExpiresAt,
          refreshTokenExpiresAt: resolvedToken.refreshTokenExpiresAt,
          lastRefreshAt: new Date(),
          lastError: ''
        },
        include: {
          platform: true
        }
      });

      await storeEncryptedTokens(refreshed.id, resolvedToken.accessToken, resolvedToken.refreshToken, env.tokenEncryptionKey);
      await writeOperationLog(request, 'account.authorization.refresh', 'Account', account.id, {
        platformCode: account.platform.code,
        mock: !douyinAdapter
      });

      response.json({
        ok: true,
        data: serializeAuthorization(refreshed)
      });
    })
  );

  router.post(
    '/:accountId/revoke-authorization',
    asyncHandler(async (request, response) => {
      const account = await findOwnedAccount(getRequestUserId(request), request.params.accountId);
      const authorization = account.authorizations[0];

      if (!authorization) {
        throw new HttpError(400, 'Account authorization is not available');
      }

      const douyinAdapter = account.platform.code === 'douyin' ? createDouyinPlatformAdapter(env) : null;
      const storedTokens = douyinAdapter ? await readEncryptedTokens(authorization.id, env.tokenEncryptionKey) : null;

      if (douyinAdapter && storedTokens?.accessToken && authorization.openId) {
        await douyinAdapter.revoke(storedTokens.accessToken, authorization.openId);
      }

      const revoked = await prisma.$transaction(async (transaction) => {
        await transaction.tokenVault.deleteMany({
          where: { authorizationId: authorization.id }
        });

        return transaction.accountAuthorization.update({
          where: { id: authorization.id },
          data: {
            status: 'revoked',
            accessTokenExpiresAt: null,
            refreshTokenExpiresAt: null,
            lastError: ''
          },
          include: {
            platform: true
          }
        });
      });

      await writeOperationLog(request, 'account.authorization.revoke', 'Account', account.id, {
        platformCode: account.platform.code,
        mock: !douyinAdapter
      });

      response.json({
        ok: true,
        data: serializeAuthorization(revoked)
      });
    })
  );

  router.patch(
    '/:accountId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedAccount(userId, request.params.accountId);
      const body = readBody(request.body);
      const data: Prisma.AccountUpdateInput = {};
      const platformId = readOptionalString(body, 'platformId');

      if (platformId) {
        const platform = await prisma.platform.findUnique({ where: { id: platformId } });

        if (!platform) {
          throw notFound('Platform');
        }

        data.platform = { connect: { id: platformId } };
      }

      assignString(data, body, 'name', 200);
      assignString(data, body, 'avatarUrl', 500);
      assignString(data, body, 'profileUrl', 500);
      assignString(data, body, 'positioning', 500);
      assignString(data, body, 'owner', 100);

      const followers = readOptionalNonNegativeInteger(body, 'followers');
      if (followers !== undefined) {
        data.followers = followers;
      }

      const status = readOptionalString(body, 'status', 30);
      if (status !== undefined) {
        data.status = ensureAllowed(status, 'status', ACCOUNT_STATUSES);
      }

      const account = await prisma.account.update({
        where: { id: request.params.accountId },
        data,
        include: accountInclude
      });

      await writeOperationLog(request, 'account.update', 'Account', account.id);

      response.json({
        ok: true,
        data: serializeAccount(account)
      });
    })
  );

  router.delete(
    '/:accountId',
    asyncHandler(async (request, response) => {
      const userId = getRequestUserId(request);
      await findOwnedAccount(userId, request.params.accountId);
      const account = await prisma.account.update({
        where: { id: request.params.accountId },
        data: { status: 'archived' },
        include: accountInclude
      });

      await writeOperationLog(request, 'account.archive', 'Account', account.id);

      response.json({
        ok: true,
        data: serializeAccount(account)
      });
    })
  );

  return router;
}

const accountInclude = {
  platform: true,
  authorizations: {
    include: {
      platform: true
    },
    orderBy: {
      updatedAt: 'desc'
    }
  }
} satisfies Prisma.AccountInclude;

function serializeAccount(account: AccountRecord) {
  return {
    id: account.id,
    platformId: account.platformId,
    platform: account.platform,
    name: account.name,
    avatarUrl: account.avatarUrl,
    profileUrl: account.profileUrl,
    positioning: account.positioning,
    owner: account.owner,
    followers: account.followers,
    status: account.status,
    authorizations: account.authorizations.map(serializeAuthorization),
    createdAt: account.createdAt,
    updatedAt: account.updatedAt
  };
}

function serializeAuthorization(authorization: AccountAuthorizationRecord) {
  return {
    id: authorization.id,
    accountId: authorization.accountId,
    platformId: authorization.platformId,
    platform: authorization.platform,
    platformAccountId: authorization.platformAccountId,
    openId: authorization.openId,
    unionId: authorization.unionId,
    scope: parseJsonValue(authorization.scope, []),
    status: authorization.status,
    accessTokenExpiresAt: authorization.accessTokenExpiresAt,
    refreshTokenExpiresAt: authorization.refreshTokenExpiresAt,
    lastAuthorizedAt: authorization.lastAuthorizedAt,
    lastRefreshAt: authorization.lastRefreshAt,
    lastError: authorization.lastError,
    createdAt: authorization.createdAt,
    updatedAt: authorization.updatedAt
  };
}

async function findOwnedAccount(userId: string, accountId: string): Promise<AccountRecord> {
  const account = await prisma.account.findFirst({
    where: { id: accountId, userId },
    include: accountInclude
  });

  if (!account) {
    throw notFound('Account');
  }

  return account;
}

function assignString(data: Prisma.AccountUpdateInput, body: Record<string, unknown>, field: string, maxLength: number): void {
  const value = readOptionalString(body, field, maxLength);

  if (value !== undefined) {
    data[field as keyof Prisma.AccountUpdateInput] = value;
  }
}

function readQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
