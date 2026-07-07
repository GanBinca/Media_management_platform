import type { Account, Content, PublishJob, PublishJobInput, PublishPlatformCode, PublishResultLog } from '../types';
import { PUBLISH_PLATFORM_LABELS } from '../types';
import { makeId } from '../utils/format';
import { getPlatformPublishConfig } from './platformPublishConfig';

interface CreatePublishJobOptions {
  content: Content;
  accounts: Account[];
  input: PublishJobInput;
}

interface RetryPublishJobOptions {
  job: PublishJob;
  accounts: Account[];
}

export function createPublishJobDraft({ accounts, input }: CreatePublishJobOptions): PublishJob {
  const now = new Date().toISOString();
  const targetAccounts = accounts.filter((account) => input.accountIds.includes(account.id));
  const platformCode = input.platformCode ?? inferPlatformCode(targetAccounts);
  const platformName = platformCode ? PUBLISH_PLATFORM_LABELS[platformCode] : targetAccounts[0]?.platform ?? '辅助发布平台';
  const resultLogs = buildAssistedResultLogs({ accounts: targetAccounts, platformCode, platformName });
  return {
    ...input,
    id: makeId('publish-job'),
    platformCode,
    platforms: uniqueStrings([platformName, ...targetAccounts.map((account) => account.platform)]),
    status: 'manual_pending',
    publishUrl: '',
    resultLogs,
    createdAt: now,
    updatedAt: now
  };
}

export function simulatePublishJob(job: PublishJob, accounts: Account[]): PublishJob {
  const now = new Date().toISOString();
  const targetAccounts = accounts.filter((account) => job.accountIds.includes(account.id));

  return {
    ...job,
    status: 'assisting',
    resultLogs: buildAssistedResultLogs({
      accounts: targetAccounts,
      platformCode: job.platformCode,
      platformName: job.platforms[0] ?? '辅助发布平台'
    }),
    updatedAt: now
  };
}

export function retryFailedPublishItems({ job, accounts }: RetryPublishJobOptions): PublishJob {
  const targetAccounts = accounts.filter((account) => job.accountIds.includes(account.id));
  const now = new Date().toISOString();
  return {
    ...job,
    status: 'assisting',
    resultLogs: buildAssistedResultLogs({
      accounts: targetAccounts,
      platformCode: job.platformCode,
      platformName: job.platforms[0] ?? '辅助发布平台'
    }),
    updatedAt: now
  };
}

export function isScheduledJobDue(job: PublishJob, now = new Date()) {
  if (!['scheduled', 'manual_pending'].includes(job.status) || !job.scheduledAt) return false;
  const scheduledTime = new Date(job.scheduledAt).getTime();
  return !Number.isNaN(scheduledTime) && scheduledTime <= now.getTime();
}

function buildAssistedResultLogs({
  accounts,
  platformCode,
  platformName
}: {
  accounts: Account[];
  platformCode?: PublishPlatformCode;
  platformName: string;
}): PublishResultLog[] {
  if (!accounts.length) {
    return [
      {
        id: makeId('publish-result'),
        accountId: platformCode ? `assisted-${platformCode}` : 'assisted-platform',
        accountName: platformCode ? `${PUBLISH_PLATFORM_LABELS[platformCode]}辅助发布` : '辅助发布',
        platform: platformName,
        platformCode,
        status: 'skipped',
        assistedOnly: true,
        message: '当前为辅助发布，不会自动发到平台。请复制材料并打开官方后台手动发布。',
        publishedAt: ''
      }
    ];
  }

  return accounts.map((account) => ({
      id: makeId('publish-result'),
      accountId: account.id,
      accountName: account.name,
      platform: platformName || account.platform,
      platformCode,
      status: 'skipped',
      assistedOnly: true,
      message: '当前为辅助发布，不会自动发到平台。请复制材料并打开官方后台手动发布。',
      publishedAt: ''
    }));
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function inferPlatformCode(accounts: Account[]): PublishPlatformCode | undefined {
  const account = accounts[0];
  if (!account) return undefined;
  const rawValue = `${account.platformId} ${account.platform}`.toLowerCase();
  return (['douyin', 'bilibili', 'xiaohongshu', 'wechatChannels', 'wechatOfficialAccount'] as PublishPlatformCode[]).find((code) => {
    const config = getPlatformPublishConfig(code);
    return config.aliases.some((alias) => rawValue.includes(alias.toLowerCase()));
  });
}
