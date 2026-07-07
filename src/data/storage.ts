import type {
  Account,
  AccountAuthState,
  AccountCredential,
  AccountGroup,
  AppData,
  AudienceInsight,
  Content,
  Distribution,
  HotTopic,
  Material,
  Metric,
  Platform,
  PlatformPublishPayload,
  PublishJob,
  Review,
  Task,
  Topic
} from '../types';
import { DEMO_USER_ID } from '../auth/authStorage';
import { createDemoData } from './demoData';

const LEGACY_STORAGE_KEY = 'media-ops-workbench-data-v1';
const USER_STORAGE_PREFIX = 'media-ops-workbench-data-v2';
const COLLECTION_KEYS: Array<keyof AppData> = [
  'platforms',
  'accounts',
  'accountGroups',
  'topics',
  'contents',
  'tasks',
  'materials',
  'metrics',
  'reviews',
  'publishJobs',
  'audienceInsights',
  'hotTopics'
];

export function loadAppData(userId: string): AppData {
  if (typeof window === 'undefined') return createDemoData();

  const storageKey = getUserStorageKey(userId);
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) {
    const legacyData = userId === DEMO_USER_ID ? readLegacyData() : null;
    if (legacyData) {
      saveAppData(userId, legacyData);
      return legacyData;
    }
    return seedDemoData(userId);
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isObjectRecord(parsed)) return seedDemoData(userId);
    const normalized = normalizeAppData(parsed);
    if (isEmptyAppData(normalized)) return seedDemoData(userId);
    return normalized;
  } catch (error) {
    console.error(`Failed to parse app data for user ${userId}.`, error);
    return seedDemoData(userId);
  }
}

export function saveAppData(userId: string, data: AppData) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(getUserStorageKey(userId), JSON.stringify(normalizeAppData(data)));
}

export function resetAppData(userId: string) {
  const demo = createDemoData();
  saveAppData(userId, demo);
  return demo;
}

function seedDemoData(userId: string) {
  const demo = createDemoData();
  saveAppData(userId, demo);
  return demo;
}

function readLegacyData() {
  const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isObjectRecord(parsed)) return null;
    const normalized = normalizeAppData(parsed);
    return isEmptyAppData(normalized) ? null : normalized;
  } catch (error) {
    console.error('Failed to migrate legacy app data.', error);
    return null;
  }
}

function getUserStorageKey(userId: string) {
  return `${USER_STORAGE_PREFIX}:${userId}`;
}

function normalizeAppData(value: unknown): AppData {
  const fallback = createDemoData();
  const source = isObjectRecord(value) ? value : {};
  const partial = source as Partial<Record<keyof AppData, unknown>>;
  const platforms = readCollection(partial.platforms, fallback.platforms).map(normalizePlatform);
  const accountGroups = readCollection(partial.accountGroups, []).map(normalizeAccountGroup);
  const accounts = readCollection(partial.accounts, fallback.accounts).map((item) => normalizeAccount(item, platforms, accountGroups));
  const topics = readCollection(partial.topics, []).map((item) => normalizeTopic(item, accounts));
  const contents = readCollection(partial.contents, []).map((item) => normalizeContent(item));
  const tasks = readCollection(partial.tasks, []).map(normalizeTask);
  const materials = readCollection(partial.materials, []).map(normalizeMaterial);
  const metrics = readCollection(partial.metrics, []).map((item) => normalizeMetric(item, contents, accounts));
  const reviews = readCollection(partial.reviews, []).map((item) => normalizeReview(item, contents));
  const publishJobs = readCollection(partial.publishJobs, []).map((item) => normalizePublishJob(item, contents, accounts));
  const audienceSource = readCollection(partial.audienceInsights, fallback.audienceInsights);
  const audienceInsights = ensureAudienceInsights(audienceSource.map((item) => normalizeAudienceInsight(item, accounts)), accounts);
  const hotTopics = readCollection(partial.hotTopics, fallback.hotTopics).map(normalizeHotTopic);
  const syncedGroups = accountGroups.map((group) => ({
    ...group,
    accountIds: uniqueStrings(group.accountIds.filter((accountId) => accounts.some((account) => account.id === accountId)))
  }));
  return { platforms, accounts, accountGroups: syncedGroups, topics, contents, tasks, materials, metrics, reviews, publishJobs, audienceInsights, hotTopics };
}

function readCollection<T>(value: unknown, fallback: T[]): unknown[] {
  return Array.isArray(value) ? value : fallback;
}

function normalizePlatform(value: unknown): Platform {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const name = readString(item.name, '未命名平台');
  return {
    id: readString(item.id, `platform-${slug(name)}`),
    name,
    code: readString(item.code, slug(name)),
    homepageUrl: readString(item.homepageUrl, ''),
    remark: readString(item.remark, ''),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizeAccount(value: unknown, platforms: Platform[], accountGroups: AccountGroup[]): Account {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const platformName = readString(item.platform, platforms[0]?.name ?? '未设置平台');
  const platformId = readString(item.platformId, platforms.find((platform) => platform.name === platformName)?.id ?? platforms[0]?.id ?? '');
  const id = readString(item.id, `account-${Date.now()}`);
  return {
    id,
    platformId,
    platform: platformName,
    name: readString(item.name, '未命名账号'),
    positioning: readString(item.positioning, ''),
    profileUrl: readString(item.profileUrl, ''),
    followers: readNumber(item.followers, 0),
    owner: readString(item.owner, ''),
    status: readAccountStatus(item.status),
    groupIds: uniqueStrings(readStringArray(item.groupIds, inferAccountGroupIds(id, accountGroups))),
    credential: normalizeAccountCredential(item.credential),
    auth: normalizeAccountAuthState(item.auth, normalizeAccountCredential(item.credential)),
    remark: readString(item.remark, ''),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizeAccountCredential(value: unknown): AccountCredential | null {
  const item = toRecord(value);
  const username = readString(item.username, '');
  const encryptedSecret = readString(item.encryptedSecret, '');
  const iv = readString(item.iv, '');
  if (!username || !encryptedSecret || !iv) return null;
  return {
    platformType: readString(item.platformType, ''),
    username,
    encryptedSecret,
    iv,
    algorithm: 'AES-GCM',
    updatedAt: readString(item.updatedAt, new Date().toISOString())
  };
}

function normalizeAccountAuthState(value: unknown, credential: AccountCredential | null): AccountAuthState {
  const item = toRecord(value);
  return {
    status: readAccountAuthStatus(item.status, credential ? 'credential_saved' : 'not_configured'),
    accessToken: readString(item.accessToken, ''),
    refreshToken: readString(item.refreshToken, ''),
    tokenExpiresAt: readString(item.tokenExpiresAt, ''),
    lastLoginAt: readString(item.lastLoginAt, ''),
    lastError: readString(item.lastError, '')
  };
}

function normalizeAccountGroup(value: unknown): AccountGroup {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const name = readString(item.name, '未命名分组');
  return {
    id: readString(item.id, `account-group-${slug(name)}-${Date.now()}`),
    name,
    description: readString(item.description, ''),
    accountIds: uniqueStrings(readStringArray(item.accountIds, [])),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizeTopic(value: unknown, accounts: Account[]): Topic {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const accountIds = readStringArray(item.accountIds, readStringArray(item.platformAccountIds, []));
  return {
    id: readString(item.id, `topic-${Date.now()}`),
    title: readString(item.title, '未命名选题'),
    stage: readTopicStage(item.stage),
    type: readContentType(item.type),
    accountIds,
    platformIds: readStringArray(item.platformIds, inferPlatformIds(accountIds, accounts)),
    category: readString(item.category, ''),
    tags: readStringArray(item.tags, []),
    priority: readPriority(item.priority),
    source: readString(item.source, ''),
    targetAudience: readString(item.targetAudience, ''),
    audiencePainPoint: readString(item.audiencePainPoint, ''),
    contentAngle: readString(item.contentAngle, readString(item.category, '')),
    expectedInteraction: readString(item.expectedInteraction, ''),
    referenceLink: readString(item.referenceLink, ''),
    ideaScore: readIdeaScore(item.ideaScore),
    plannedPublishAt: readString(item.plannedPublishAt, ''),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now),
    remark: readString(item.remark, '')
  };
}

function normalizeContent(value: unknown): Content {
  const item = toRecord(value);
  const now = new Date().toISOString();
  return {
    id: readString(item.id, `content-${Date.now()}`),
    topicId: readString(item.topicId, ''),
    title: readString(item.title, '未命名内容'),
    status: readContentStatus(item.status),
    type: readContentType(item.type),
    accountIds: readStringArray(item.accountIds, readStringArray(item.platformAccountIds, [])),
    category: readString(item.category, ''),
    tags: readStringArray(item.tags, []),
    priority: readPriority(item.priority),
    plannedPublishAt: readString(item.plannedPublishAt, ''),
    actualPublishAt: readString(item.actualPublishAt, ''),
    publishUrl: readString(item.publishUrl, ''),
    script: readString(item.script, ''),
    coverNote: readString(item.coverNote, ''),
    productionNote: readString(item.productionNote, ''),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now),
    remark: readString(item.remark, '')
  };
}

function normalizeTask(value: unknown): Task {
  const item = toRecord(value);
  const now = new Date().toISOString();
  return {
    id: readString(item.id, `task-${Date.now()}`),
    contentId: readString(item.contentId, ''),
    title: readString(item.title, '未命名任务'),
    type: readTaskType(item.type),
    dueDate: readString(item.dueDate, now),
    isDone: readBoolean(item.isDone, false),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizeMaterial(value: unknown): Material {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const legacyContentId = readString(item.contentId, '');
  return {
    id: readString(item.id, `material-${Date.now()}`),
    name: readString(item.name, '未命名素材'),
    type: readMaterialType(item.type),
    tags: readStringArray(item.tags, []),
    sourceUrl: readString(item.sourceUrl, ''),
    archivedTitle: readString(item.archivedTitle, ''),
    archivedContent: readString(item.archivedContent, ''),
    archivedImageUrl: readString(item.archivedImageUrl, ''),
    archivedAt: readString(item.archivedAt, ''),
    topicIds: readStringArray(item.topicIds, []),
    contentIds: readStringArray(item.contentIds, legacyContentId ? [legacyContentId] : []),
    remark: readString(item.remark, ''),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizeMetric(value: unknown, contents: Content[], accounts: Account[]): Metric {
  const item = toRecord(value);
  const contentId = readString(item.contentId, '');
  const content = contents.find((contentItem) => contentItem.id === contentId);
  const accountId = readString(item.accountId, content?.accountIds[0] ?? '');
  const platformId = readString(item.platformId, accounts.find((account) => account.id === accountId)?.platformId ?? '');
  return {
    id: readString(item.id, `metric-${Date.now()}`),
    platformId,
    accountId,
    contentId,
    views: readNumber(item.views, 0),
    likes: readNumber(item.likes, 0),
    comments: readNumber(item.comments, 0),
    favorites: readNumber(item.favorites, 0),
    shares: readNumber(item.shares, 0),
    followersGained: readNumber(item.followersGained, 0),
    conversion: readNumber(item.conversion, 0),
    recordedAt: readString(item.recordedAt, new Date().toISOString())
  };
}

function normalizeReview(value: unknown, contents: Content[]): Review {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const contentId = readString(item.contentId, '');
  const content = contents.find((contentItem) => contentItem.id === contentId);
  const performanceLevel = readPerformanceLevel(item.performanceLevel);
  const makeSeries = readBoolean(item.makeSeries, false);
  return {
    id: readString(item.id, `review-${Date.now()}`),
    contentId,
    topicId: readString(item.topicId, content?.topicId ?? ''),
    accountId: readString(item.accountId, content?.accountIds[0] ?? ''),
    title: readString(item.title, content?.title ?? '未命名复盘'),
    knowledgeType: readReviewType(item.knowledgeType, inferReviewType(performanceLevel, makeSeries)),
    performanceLevel,
    reason: readString(item.reason, ''),
    reusableExperience: readString(item.reusableExperience, ''),
    nextOptimization: readString(item.nextOptimization, ''),
    knowledgeTags: readStringArray(item.knowledgeTags, []),
    makeSeries,
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizePublishJob(value: unknown, contents: Content[], accounts: Account[]): PublishJob {
  const item = toRecord(value);
  const now = new Date().toISOString();
  const contentId = readString(item.contentId, contents[0]?.id ?? '');
  const accountIds = readStringArray(item.accountIds, []);
  return {
    id: readString(item.id, `publish-job-${Date.now()}`),
    contentId,
    accountIds,
    platforms: readStringArray(item.platforms, inferPublishPlatforms(accountIds, accounts)),
    platformCode: readPublishPlatformCode(item.platformCode),
    publishMode: readPublishMode(item.publishMode),
    scheduledAt: readString(item.scheduledAt, ''),
    status: readPublishJobStatus(item.status),
    note: readString(item.note, ''),
    publishUrl: readString(item.publishUrl, ''),
    platformPayload: normalizePlatformPublishPayload(item.platformPayload),
    resultLogs: readCollection(item.resultLogs, []).map((log) => normalizePublishResultLog(log)),
    createdAt: readString(item.createdAt, now),
    updatedAt: readString(item.updatedAt, now)
  };
}

function normalizePublishResultLog(value: unknown): PublishJob['resultLogs'][number] {
  const item = toRecord(value);
  return {
    id: readString(item.id, `publish-result-${Date.now()}`),
    accountId: readString(item.accountId, ''),
    accountName: readString(item.accountName, ''),
    platform: readString(item.platform, ''),
    platformCode: readPublishPlatformCode(item.platformCode),
    status: readPublishResultStatus(item.status),
    assistedOnly: readBoolean(item.assistedOnly, false),
    message: readString(item.message, ''),
    publishUrl: readString(item.publishUrl, ''),
    publishedAt: readString(item.publishedAt, '')
  };
}

function normalizePlatformPublishPayload(value: unknown): PublishJob['platformPayload'] {
  const item = toRecord(value);
  if (!Object.keys(item).length) return undefined;
  return {
    title: readString(item.title, ''),
    body: readString(item.body, ''),
    topics: readStringArray(item.topics, []),
    coverUrl: readString(item.coverUrl, ''),
    materialUrls: readStringArray(item.materialUrls, []),
    scheduledAt: readString(item.scheduledAt, ''),
    enableScheduled: readBoolean(item.enableScheduled, false),
    specialFields: normalizePlatformSpecialFields(item.specialFields)
  };
}

function normalizePlatformSpecialFields(value: unknown): PlatformPublishPayload['specialFields'] {
  const item = toRecord(value);
  return Object.fromEntries(
    Object.entries(item).filter((entry): entry is [string, string | boolean] => typeof entry[1] === 'string' || typeof entry[1] === 'boolean')
  ) as PlatformPublishPayload['specialFields'];
}

function normalizeAudienceInsight(value: unknown, accounts: Account[]): AudienceInsight {
  const item = toRecord(value);
  const accountId = readString(item.accountId, accounts[0]?.id ?? '');
  const account = accounts.find((accountItem) => accountItem.id === accountId);
  const index = Math.max(
    0,
    accounts.findIndex((accountItem) => accountItem.id === accountId)
  );
  const fallback = account ? fallbackAudienceInsight(account, index) : null;
  return {
    accountId,
    platform: readString(item.platform, account?.platform ?? fallback?.platform ?? ''),
    genderDistribution: readDistribution(item.genderDistribution, fallback?.genderDistribution ?? { 女性: 50, 男性: 40, 未知: 10 }),
    ageDistribution: readDistribution(item.ageDistribution, fallback?.ageDistribution ?? { '18-24': 20, '25-34': 42, '35-44': 26, '45+': 12 }),
    regionDistribution: readDistribution(item.regionDistribution, fallback?.regionDistribution ?? { 广东: 18, 上海: 15, 北京: 14, 浙江: 12, 其他: 41 }),
    activeHours: readDistribution(item.activeHours, fallback?.activeHours ?? { '08:00': 18, '12:00': 24, '18:00': 26, '21:00': 32 }),
    interests: readStringArray(item.interests, fallback?.interests ?? ['内容运营', '效率工具', '账号增长'])
  };
}

function ensureAudienceInsights(insights: AudienceInsight[], accounts: Account[]) {
  const insightMap = new Map(insights.filter((insight) => insight.accountId).map((insight) => [insight.accountId, insight]));
  return accounts.map((account, index) => insightMap.get(account.id) ?? fallbackAudienceInsight(account, index));
}

function normalizeHotTopic(value: unknown): HotTopic {
  const item = toRecord(value);
  const name = readString(item.name, '未命名热点');
  return {
    id: readString(item.id, `hot-topic-${slug(name)}-${Date.now()}`),
    platform: readHotTopicPlatform(item.platform),
    name,
    heat: readNumber(item.heat, 0),
    growthRate: readNumber(item.growthRate, 0),
    keywords: readStringArray(item.keywords, []),
    category: readString(item.category, '未分类'),
    sourceUrl: readString(item.sourceUrl, ''),
    capturedAt: readString(item.capturedAt, new Date().toISOString()),
    trend: readHotTopicTrend(item.trend),
    isFavorite: readBoolean(item.isFavorite, false)
  };
}

function fallbackAudienceInsight(account: Account, index: number): AudienceInsight {
  const female = 48 + (index % 3) * 4;
  const male = 42 - (index % 2) * 3;
  const ageA = 18 + index * 2;
  const ageB = 42 - index;
  const ageC = 26 + (index % 2) * 2;
  const regionA = 18 + index;
  const regionB = 15 + (index % 2) * 2;
  const regionC = 14 + (index % 3);
  const regionD = 12 + index;
  const hourA = 18 + index;
  const hourB = 24 - (index % 2) * 2;
  const hourC = 26 + (index % 3);
  const interestPool = [
    ['效率工具', '内容运营', '时间管理', '复盘方法'],
    ['短视频脚本', '爆款拆解', '职场成长', '账号定位'],
    ['深度教程', '创作者工具', '知识管理', '案例复盘'],
    ['私域运营', '直播转化', '用户增长', '社群维护'],
    ['长文写作', '模板资料', '产品方法', '转化路径']
  ];
  return {
    accountId: account.id,
    platform: account.platform,
    genderDistribution: { 女性: female, 男性: male, 未知: 100 - female - male },
    ageDistribution: { '18-24': ageA, '25-34': ageB, '35-44': ageC, '45+': 100 - ageA - ageB - ageC },
    regionDistribution: { 广东: regionA, 上海: regionB, 北京: regionC, 浙江: regionD, 其他: 100 - regionA - regionB - regionC - regionD },
    activeHours: { '08:00': hourA, '12:00': hourB, '18:00': hourC, '21:00': 100 - hourA - hourB - hourC },
    interests: interestPool[index % interestPool.length]
  };
}

function isEmptyAppData(data: AppData) {
  return COLLECTION_KEYS.every((key) => data[key].length === 0);
}

function inferPlatformIds(accountIds: string[], accounts: Account[]) {
  return accountIds
    .map((accountId) => accounts.find((account) => account.id === accountId)?.platformId ?? '')
    .filter((platformId) => platformId);
}

function inferReviewType(performanceLevel: Review['performanceLevel'], makeSeries: boolean): Review['knowledgeType'] {
  if (makeSeries || performanceLevel === '好于预期') return 'hit';
  if (performanceLevel === '低于预期') return 'failure';
  return 'experience';
}

function toRecord(value: unknown): Record<string, unknown> {
  return isObjectRecord(value) ? value : {};
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown, fallback: string) {
  return typeof value === 'string' ? value : fallback;
}

function readNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readBoolean(value: unknown, fallback: boolean) {
  return typeof value === 'boolean' ? value : fallback;
}

function readStringArray(value: unknown, fallback: string[]) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : fallback;
}

function readDistribution(value: unknown, fallback: Distribution): Distribution {
  const item = toRecord(value);
  const entries = Object.entries(item)
    .map(([key, entryValue]) => [key, readNumber(entryValue, Number.NaN)] as const)
    .filter(([, entryValue]) => Number.isFinite(entryValue) && entryValue >= 0);
  return entries.length ? Object.fromEntries(entries) : fallback;
}

function readTopicStage(value: unknown): Topic['stage'] {
  return ['idea', 'validating', 'validated', 'scheduled', 'paused', 'abandoned'].includes(String(value))
    ? (value as Topic['stage'])
    : 'idea';
}

function readContentStatus(value: unknown): Content['status'] {
  const statusMap: Record<string, Content['status']> = {
    灵感: 'todo',
    待创作: 'todo',
    制作中: 'producing',
    待发布: 'scheduled',
    已发布: 'tracking',
    待复盘: 'to_review',
    已复盘: 'archived'
  };
  const text = String(value);
  if (['todo', 'scripting', 'producing', 'reviewing', 'scheduled', 'published', 'tracking', 'to_review', 'archived'].includes(text)) {
    return text as Content['status'];
  }
  return statusMap[text] ?? 'todo';
}

function readContentType(value: unknown): Content['type'] {
  return ['图文', '短视频', '长视频', '直播', '音频', '其他'].includes(String(value)) ? (value as Content['type']) : '图文';
}

function readPriority(value: unknown): Content['priority'] {
  return ['高', '中', '低'].includes(String(value)) ? (value as Content['priority']) : '中';
}

function readTaskType(value: unknown): Task['type'] {
  return ['脚本', '拍摄', '剪辑', '封面', '发布', '复盘', '其他'].includes(String(value)) ? (value as Task['type']) : '其他';
}

function readMaterialType(value: unknown): Material['type'] {
  return ['选题资料', '图片素材', '视频素材', '参考账号', '数据案例', '其他', 'link', 'case'].includes(String(value))
    ? (value as Material['type'])
    : '其他';
}

function readPerformanceLevel(value: unknown): Review['performanceLevel'] {
  return ['好于预期', '符合预期', '低于预期'].includes(String(value)) ? (value as Review['performanceLevel']) : '符合预期';
}

function readReviewType(value: unknown, fallback: Review['knowledgeType']): Review['knowledgeType'] {
  return ['hit', 'failure', 'experience', 'sop'].includes(String(value)) ? (value as Review['knowledgeType']) : fallback;
}

function readPublishMode(value: unknown): PublishJob['publishMode'] {
  return ['immediate', 'scheduled'].includes(String(value)) ? (value as PublishJob['publishMode']) : 'immediate';
}

function readPublishJobStatus(value: unknown): PublishJob['status'] {
  return [
    'draft',
    'pending',
    'scheduled',
    'publishing',
    'success',
    'failed',
    'cancelled',
    'manual_pending',
    'assisting',
    'manual_published',
    'link_required',
    'review_pending'
  ].includes(String(value))
    ? (value as PublishJob['status'])
    : 'draft';
}

function readPublishResultStatus(value: unknown): PublishJob['resultLogs'][number]['status'] {
  return ['success', 'failed', 'skipped'].includes(String(value)) ? (value as PublishJob['resultLogs'][number]['status']) : 'skipped';
}

function readAccountStatus(value: unknown): Account['status'] {
  return ['active', 'paused', 'archived'].includes(String(value)) ? (value as Account['status']) : 'active';
}

function readAccountAuthStatus(value: unknown, fallback: AccountAuthState['status']): AccountAuthState['status'] {
  return ['not_configured', 'credential_saved', 'pending_2fa', 'authorized', 'expired', 'failed'].includes(String(value))
    ? (value as AccountAuthState['status'])
    : fallback;
}

function readHotTopicPlatform(value: unknown): HotTopic['platform'] {
  return ['baidu', 'weibo', 'xiaohongshu', 'douyin', 'bilibili'].includes(String(value)) ? (value as HotTopic['platform']) : 'baidu';
}

function readPublishPlatformCode(value: unknown): PublishJob['platformCode'] {
  return ['douyin', 'bilibili', 'xiaohongshu', 'wechatChannels', 'wechatOfficialAccount'].includes(String(value))
    ? (value as PublishJob['platformCode'])
    : undefined;
}

function readHotTopicTrend(value: unknown): HotTopic['trend'] {
  return ['rising', 'stable', 'falling'].includes(String(value)) ? (value as HotTopic['trend']) : 'stable';
}

function readIdeaScore(value: unknown): Topic['ideaScore'] {
  const item = toRecord(value);
  return {
    audiencePain: readNumber(item.audiencePain, 3),
    productionDifficulty: readNumber(item.productionDifficulty, 3),
    platformFit: readNumber(item.platformFit, 3),
    seriesPotential: readNumber(item.seriesPotential, 3),
    conversionValue: readNumber(item.conversionValue, 3)
  };
}

function slug(value: string) {
  return value.toLowerCase().replace(/\s+/g, '-');
}

function inferAccountGroupIds(accountId: string, accountGroups: AccountGroup[]) {
  return accountGroups.filter((group) => group.accountIds.includes(accountId)).map((group) => group.id);
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function inferPublishPlatforms(accountIds: string[], accounts: Account[]) {
  return uniqueStrings(accountIds.map((accountId) => accounts.find((account) => account.id === accountId)?.platform ?? ''));
}
