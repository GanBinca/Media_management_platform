import type { Account, AccountAuthState, AccountCredential } from '../types';

export interface CredentialInput {
  platformType: string;
  username: string;
  secret: string;
}

export interface LoginChallenge {
  challengeId: string;
  accountId: string;
  method: 'sms' | 'totp';
  message: string;
}

export type AccountLoginResult =
  | { status: 'authorized'; auth: AccountAuthState }
  | { status: 'requires_2fa'; challenge: LoginChallenge; auth: AccountAuthState }
  | { status: 'failed'; auth: AccountAuthState; message: string };

export async function buildEncryptedCredential(input: CredentialInput): Promise<AccountCredential | null> {
  const secret = input.secret.trim();
  const username = input.username.trim();
  if (!username && !secret) return null;
  throw new Error('平台账号不支持保存密码、验证码、Cookie 或 Session。请使用官方 OAuth 授权。');
}

export function emptyAuthState(status: AccountAuthState['status'] = 'not_configured'): AccountAuthState {
  return {
    status,
    accessToken: '',
    refreshToken: '',
    tokenExpiresAt: '',
    lastLoginAt: '',
    lastError: ''
  };
}

export function isAuthorized(account: Account) {
  return account.auth.status === 'authorized' && !isTokenExpired(account.auth);
}

export function isTokenExpired(auth: AccountAuthState, now = new Date()) {
  if (!auth.tokenExpiresAt) return true;
  const expiresAt = new Date(auth.tokenExpiresAt).getTime();
  return Number.isNaN(expiresAt) || expiresAt <= now.getTime();
}

export async function loginAccount(account: Account, verificationCode?: string): Promise<AccountLoginResult> {
  return {
    status: 'failed',
    auth: failedAuth('平台账号必须通过官方 OAuth 授权，不能输入密码、验证码、Cookie 或 Session。'),
    message: '请在账号矩阵点击“绑定抖音账号”或对应平台的官方授权按钮。'
  };
}

export async function refreshAccountToken(account: Account): Promise<AccountAuthState> {
  return failedAuth('前端不保存 RefreshToken。请通过后端 TokenVault 刷新授权，或重新授权。');
}

export async function ensurePublishToken(account: Account): Promise<AccountAuthState> {
  if (isAuthorized(account)) return account.auth;
  return failedAuth('账号未授权，无法发布。请通过官方 OAuth 绑定账号。');
}

function failedAuth(message: string): AccountAuthState {
  return {
    ...emptyAuthState('failed'),
    lastError: message
  };
}
