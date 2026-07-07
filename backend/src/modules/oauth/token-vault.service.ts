import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { prisma } from '../../shared/prisma.js';

export interface EncryptedToken {
  readonly encryptedValue: string;
  readonly iv: string;
  readonly authTag: string;
  readonly algorithm: 'AES-256-GCM';
  readonly keyVersion: string;
}

const ALGORITHM = 'aes-256-gcm';
const KEY_VERSION = 'v1';

export function encryptToken(plainText: string, secret: string): EncryptedToken {
  const key = deriveKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedValue: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    algorithm: 'AES-256-GCM',
    keyVersion: KEY_VERSION
  };
}

export function decryptToken(encrypted: EncryptedToken, secret: string): string {
  const key = deriveKey(secret);
  const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(encrypted.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(encrypted.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encrypted.encryptedValue, 'base64')),
    decipher.final()
  ]);

  return decrypted.toString('utf8');
}

export async function storeEncryptedTokens(
  authorizationId: string,
  accessToken: string,
  refreshToken: string,
  encryptionKey: string
): Promise<void> {
  const encryptedAccessToken = encryptToken(accessToken, encryptionKey);
  const encryptedRefreshToken = encryptToken(refreshToken, encryptionKey);

  await prisma.tokenVault.upsert({
    where: { authorizationId },
    update: {
      encryptedAccessToken: encryptedAccessToken.encryptedValue,
      encryptedRefreshToken: encryptedRefreshToken.encryptedValue,
      algorithm: encryptedAccessToken.algorithm,
      keyVersion: encryptedAccessToken.keyVersion,
      accessTokenIv: encryptedAccessToken.iv,
      accessTokenAuthTag: encryptedAccessToken.authTag,
      refreshTokenIv: encryptedRefreshToken.iv,
      refreshTokenAuthTag: encryptedRefreshToken.authTag,
      rotatedAt: new Date()
    },
    create: {
      authorizationId,
      encryptedAccessToken: encryptedAccessToken.encryptedValue,
      encryptedRefreshToken: encryptedRefreshToken.encryptedValue,
      algorithm: encryptedAccessToken.algorithm,
      keyVersion: encryptedAccessToken.keyVersion,
      accessTokenIv: encryptedAccessToken.iv,
      accessTokenAuthTag: encryptedAccessToken.authTag,
      refreshTokenIv: encryptedRefreshToken.iv,
      refreshTokenAuthTag: encryptedRefreshToken.authTag,
      rotatedAt: new Date()
    }
  });
}

export async function readEncryptedTokens(
  authorizationId: string,
  encryptionKey: string
): Promise<{ accessToken: string; refreshToken: string } | null> {
  const tokenVault = await prisma.tokenVault.findUnique({
    where: { authorizationId }
  });

  if (!tokenVault) {
    return null;
  }

  return {
    accessToken: decryptToken(
      {
        encryptedValue: tokenVault.encryptedAccessToken,
        iv: tokenVault.accessTokenIv,
        authTag: tokenVault.accessTokenAuthTag,
        algorithm: 'AES-256-GCM',
        keyVersion: tokenVault.keyVersion
      },
      encryptionKey
    ),
    refreshToken: decryptToken(
      {
        encryptedValue: tokenVault.encryptedRefreshToken,
        iv: tokenVault.refreshTokenIv,
        authTag: tokenVault.refreshTokenAuthTag,
        algorithm: 'AES-256-GCM',
        keyVersion: tokenVault.keyVersion
      },
      encryptionKey
    )
  };
}

function deriveKey(secret: string): Buffer {
  if (!secret.trim()) {
    throw new Error('TOKEN_ENCRYPTION_KEY is required for token encryption');
  }

  return createHash('sha256').update(secret).digest();
}
