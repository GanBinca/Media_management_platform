import type { Account, Content, Platform } from '@prisma/client';

export interface MockSyncMetric {
  readonly platformId: string;
  readonly accountId: string;
  readonly contentId: string | null;
  readonly followers: number;
  readonly views: number;
  readonly likes: number;
  readonly comments: number;
  readonly favorites: number;
  readonly shares: number;
  readonly followersGained: number;
  readonly conversions: number;
  readonly recordedAt: Date;
}

export interface MockSyncTarget {
  readonly platform: Platform;
  readonly account: Account;
  readonly content: Content | null;
}

export class MockPlatformAdapter {
  async syncMetrics(targets: readonly MockSyncTarget[]): Promise<MockSyncMetric[]> {
    return targets.map((target) => buildMetric(target));
  }
}

function buildMetric(target: MockSyncTarget): MockSyncMetric {
  const seed = stableNumber(`${target.platform.code}:${target.account.id}:${target.content?.id ?? 'account'}`);
  const views = 800 + (seed % 5800);
  const likes = Math.round(views * (0.035 + (seed % 18) / 1000));
  const comments = Math.round(views * (0.006 + (seed % 9) / 1000));
  const favorites = Math.round(views * (0.012 + (seed % 11) / 1000));
  const shares = Math.round(views * (0.004 + (seed % 7) / 1000));
  const followersGained = Math.max(1, Math.round(views * (0.003 + (seed % 8) / 1000)));

  return {
    platformId: target.platform.id,
    accountId: target.account.id,
    contentId: target.content?.id ?? null,
    followers: target.account.followers + followersGained,
    views,
    likes,
    comments,
    favorites,
    shares,
    followersGained,
    conversions: Math.max(0, Math.round(views * ((seed % 6) / 1000))),
    recordedAt: new Date()
  };
}

function stableNumber(value: string): number {
  return value.split('').reduce((sum, char) => sum + char.charCodeAt(0) * 17, 0);
}
