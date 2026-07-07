export const TOPIC_STAGES = ['idea', 'validating', 'validated', 'scheduled', 'paused', 'abandoned'] as const;
export const CONTENT_STATUSES = [
  'todo',
  'scripting',
  'producing',
  'reviewing',
  'scheduled',
  'published',
  'tracking',
  'to_review',
  'archived'
] as const;
export const CONTENT_TYPES = ['图文', '短视频', '长视频', '直播', '音频', '其他'] as const;
export const PRIORITIES = ['高', '中', '低'] as const;
export const TASK_TYPES = ['脚本', '拍摄', '剪辑', '封面', '发布', '复盘', '其他'] as const;
export const PERFORMANCE_LEVELS = ['好于预期', '符合预期', '低于预期'] as const;
export const MATERIAL_TYPES = ['选题资料', '图片素材', '视频素材', '参考账号', '数据案例', '其他'] as const;
export const REVIEW_TYPES = ['hit', 'failure', 'experience', 'sop'] as const;
export const ACCOUNT_STATUSES = ['active', 'paused', 'archived'] as const;
export const PUBLISH_MODES = ['immediate', 'scheduled'] as const;
export const PUBLISH_JOB_STATUSES = [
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
] as const;
export const PUBLISH_RESULT_STATUSES = ['success', 'failed', 'skipped'] as const;
export const PUBLISH_PLATFORM_CODES = ['douyin', 'bilibili', 'xiaohongshu', 'wechatChannels', 'wechatOfficialAccount'] as const;
export const PUBLISH_CONTENT_KINDS = ['video', 'imageText', 'article', 'multiImage'] as const;
export const PLATFORM_PUBLISH_MODES = ['assistedOnly', 'officialApi'] as const;
export const PLATFORM_API_STATUSES = ['futureOfficialApi', 'officialApiAvailable'] as const;
export const SYNC_DIMENSIONS = ['platform', 'account', 'content'] as const;
export const SYNC_JOB_STATUSES = ['pending', 'running', 'success', 'failed', 'cancelled'] as const;
export const HOT_TOPIC_PLATFORMS = ['baidu', 'weibo', 'xiaohongshu', 'douyin', 'bilibili'] as const;
export const HOT_TOPIC_TRENDS = ['rising', 'stable', 'falling'] as const;
export const ACCOUNT_AUTH_STATUSES = ['not_configured', 'credential_saved', 'pending_2fa', 'authorized', 'expired', 'failed'] as const;

export type TopicStage = (typeof TOPIC_STAGES)[number];
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export type ContentType = (typeof CONTENT_TYPES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type TaskType = (typeof TASK_TYPES)[number];
export type PerformanceLevel = (typeof PERFORMANCE_LEVELS)[number];
export type MaterialType = (typeof MATERIAL_TYPES)[number] | 'link' | 'case';
export type ReviewType = (typeof REVIEW_TYPES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type PublishMode = (typeof PUBLISH_MODES)[number];
export type PublishJobStatus = (typeof PUBLISH_JOB_STATUSES)[number];
export type PublishResultStatus = (typeof PUBLISH_RESULT_STATUSES)[number];
export type PublishPlatformCode = (typeof PUBLISH_PLATFORM_CODES)[number];
export type PublishContentKind = (typeof PUBLISH_CONTENT_KINDS)[number];
export type PlatformPublishMode = (typeof PLATFORM_PUBLISH_MODES)[number];
export type PlatformApiStatus = (typeof PLATFORM_API_STATUSES)[number];
export type SyncDimension = (typeof SYNC_DIMENSIONS)[number];
export type SyncJobStatus = (typeof SYNC_JOB_STATUSES)[number];
export type HotTopicPlatform = (typeof HOT_TOPIC_PLATFORMS)[number];
export type HotTopicTrend = (typeof HOT_TOPIC_TRENDS)[number];
export type AccountAuthStatus = (typeof ACCOUNT_AUTH_STATUSES)[number];

export const TOPIC_STAGE_LABELS: Record<TopicStage, string> = {
  idea: '灵感',
  validating: '验证中',
  validated: '已验证',
  scheduled: '已排期',
  paused: '暂缓',
  abandoned: '放弃'
};

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  todo: '待生产',
  scripting: '脚本中',
  producing: '制作中',
  reviewing: '审稿中',
  scheduled: '已排期',
  published: '已发布',
  tracking: '数据跟踪',
  to_review: '待复盘',
  archived: '已归档'
};

export const REVIEW_TYPE_LABELS: Record<ReviewType, string> = {
  hit: '爆款案例',
  failure: '失败案例',
  experience: '可复用经验',
  sop: 'SOP 沉淀'
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: '运营中',
  paused: '暂停',
  archived: '归档'
};

export const PUBLISH_MODE_LABELS: Record<PublishMode, string> = {
  immediate: '立即发布',
  scheduled: '定时发布'
};

export const PUBLISH_JOB_STATUS_LABELS: Record<PublishJobStatus, string> = {
  draft: '草稿',
  pending: '待发布',
  scheduled: '定时发布',
  publishing: '发布中',
  success: '发布成功',
  failed: '发布失败',
  cancelled: '已取消',
  manual_pending: '待人工发布',
  assisting: '辅助发布中',
  manual_published: '已手动发布',
  link_required: '待填写作品链接',
  review_pending: '待复盘'
};

export const PUBLISH_PLATFORM_LABELS: Record<PublishPlatformCode, string> = {
  douyin: '抖音',
  bilibili: 'B站',
  xiaohongshu: '小红书',
  wechatChannels: '视频号',
  wechatOfficialAccount: '微信公众号'
};

export const PUBLISH_CONTENT_KIND_LABELS: Record<PublishContentKind, string> = {
  video: '视频',
  imageText: '图文',
  article: '文章',
  multiImage: '多图'
};

export interface IdeaScore {
  audiencePain: number;
  productionDifficulty: number;
  platformFit: number;
  seriesPotential: number;
  conversionValue: number;
}

export interface Platform {
  id: string;
  name: string;
  code: string;
  homepageUrl: string;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

export interface Account {
  id: string;
  platformId: string;
  platform: string;
  name: string;
  positioning: string;
  profileUrl: string;
  followers: number;
  owner: string;
  status: AccountStatus;
  groupIds: string[];
  credential: AccountCredential | null;
  auth: AccountAuthState;
  remark: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccountCredential {
  platformType: string;
  username: string;
  encryptedSecret: string;
  iv: string;
  algorithm: 'AES-GCM';
  updatedAt: string;
}

export interface AccountAuthState {
  status: AccountAuthStatus;
  accessToken: string;
  refreshToken: string;
  tokenExpiresAt: string;
  lastLoginAt: string;
  lastError: string;
}

export interface AccountGroup {
  id: string;
  name: string;
  description: string;
  accountIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Topic {
  id: string;
  title: string;
  stage: TopicStage;
  type: ContentType;
  accountIds: string[];
  platformIds: string[];
  category: string;
  tags: string[];
  priority: Priority;
  source: string;
  targetAudience: string;
  audiencePainPoint: string;
  contentAngle: string;
  expectedInteraction: string;
  referenceLink: string;
  ideaScore: IdeaScore;
  plannedPublishAt: string;
  createdAt: string;
  updatedAt: string;
  remark: string;
}

export interface Content {
  id: string;
  topicId: string;
  title: string;
  status: ContentStatus;
  type: ContentType;
  accountIds: string[];
  category: string;
  tags: string[];
  priority: Priority;
  plannedPublishAt: string;
  actualPublishAt: string;
  publishUrl: string;
  script: string;
  coverNote: string;
  productionNote: string;
  createdAt: string;
  updatedAt: string;
  remark: string;
}

export interface Task {
  id: string;
  contentId: string;
  title: string;
  type: TaskType;
  dueDate: string;
  isDone: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Material {
  id: string;
  name: string;
  type: MaterialType;
  tags: string[];
  sourceUrl: string;
  archivedTitle?: string;
  archivedContent?: string;
  archivedImageUrl?: string;
  archivedAt?: string;
  topicIds: string[];
  contentIds: string[];
  remark: string;
  createdAt: string;
  updatedAt: string;
}

export interface Metric {
  id: string;
  platformId: string;
  accountId: string;
  contentId: string;
  views: number;
  likes: number;
  comments: number;
  favorites: number;
  shares: number;
  followersGained: number;
  conversion: number;
  recordedAt: string;
}

export interface Review {
  id: string;
  contentId: string;
  topicId: string;
  accountId: string;
  title: string;
  knowledgeType: ReviewType;
  performanceLevel: PerformanceLevel;
  reason: string;
  reusableExperience: string;
  nextOptimization: string;
  knowledgeTags: string[];
  makeSeries: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublishResultLog {
  id: string;
  accountId: string;
  accountName: string;
  platform: string;
  platformCode?: PublishPlatformCode;
  status: PublishResultStatus;
  assistedOnly?: boolean;
  message: string;
  publishUrl?: string;
  publishedAt: string;
}

export interface PublishJob {
  id: string;
  contentId: string;
  accountIds: string[];
  platforms: string[];
  platformCode?: PublishPlatformCode;
  publishMode: PublishMode;
  scheduledAt: string;
  status: PublishJobStatus;
  note: string;
  publishUrl?: string;
  platformPayload?: PlatformPublishPayload;
  resultLogs: PublishResultLog[];
  createdAt: string;
  updatedAt: string;
}

export interface SyncJob {
  id: string;
  platformId: string;
  accountId: string;
  type: SyncDimension;
  status: SyncJobStatus;
  startedAt: string;
  finishedAt: string;
  failureReason: string;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export type Distribution = Record<string, number>;

export interface AudienceInsight {
  accountId: string;
  platform: string;
  genderDistribution: Distribution;
  ageDistribution: Distribution;
  regionDistribution: Distribution;
  activeHours: Distribution;
  interests: string[];
}

export interface HotTopic {
  id: string;
  platform: HotTopicPlatform;
  name: string;
  heat: number;
  growthRate: number;
  keywords: string[];
  category: string;
  sourceUrl: string;
  capturedAt: string;
  trend: HotTopicTrend;
  isFavorite: boolean;
}

export interface AppData {
  platforms: Platform[];
  accounts: Account[];
  accountGroups: AccountGroup[];
  topics: Topic[];
  contents: Content[];
  tasks: Task[];
  materials: Material[];
  metrics: Metric[];
  reviews: Review[];
  publishJobs: PublishJob[];
  audienceInsights: AudienceInsight[];
  hotTopics: HotTopic[];
}

export type PlatformInput = Omit<Platform, 'id' | 'createdAt' | 'updatedAt'>;
export type AccountInput = Omit<Account, 'id' | 'createdAt' | 'updatedAt' | 'credential' | 'auth'> &
  Partial<Pick<Account, 'credential' | 'auth'>>;
export type AccountGroupInput = Omit<AccountGroup, 'id' | 'createdAt' | 'updatedAt'>;
export type TopicInput = Omit<Topic, 'id' | 'createdAt' | 'updatedAt'>;
export type ContentInput = Omit<Content, 'id' | 'createdAt' | 'updatedAt'>;
export type MaterialInput = Omit<Material, 'id' | 'createdAt' | 'updatedAt'>;
export type PublishJobInput = Omit<PublishJob, 'id' | 'status' | 'platforms' | 'resultLogs' | 'createdAt' | 'updatedAt'> & {
  platformCode?: PublishPlatformCode;
  platformPayload?: PlatformPublishPayload;
};

export type PlatformPublishFieldKey =
  | 'title'
  | 'body'
  | 'topics'
  | 'coverUrl'
  | 'materialUrls'
  | 'scheduledAt'
  | 'enableScheduled'
  | 'category'
  | 'tags'
  | 'description'
  | 'collection'
  | 'location'
  | 'product'
  | 'visibility'
  | 'isOriginal'
  | 'author'
  | 'summary';

export type PlatformSpecialFieldValue = string | boolean;

export interface PlatformPublishPayload {
  title: string;
  body: string;
  topics: string[];
  coverUrl: string;
  materialUrls: string[];
  scheduledAt: string;
  enableScheduled: boolean;
  specialFields: Partial<Record<PlatformPublishFieldKey, PlatformSpecialFieldValue>>;
}

export interface PlatformPublishTextLimits {
  title?: number;
  body?: number;
  topics?: number;
  summary?: number;
  description?: number;
}

export interface PlatformPublishConfig {
  code: PublishPlatformCode;
  name: string;
  aliases: string[];
  supportedContentTypes: PublishContentKind[];
  requiredFields: PlatformPublishFieldKey[];
  recommendedFields: PlatformPublishFieldKey[];
  textLimits: PlatformPublishTextLimits;
  mediaRequirements: string[];
  previewComponentType: PublishPlatformCode;
  assistantUrl: string;
  publishMode: 'assistedOnly';
  apiStatus: 'futureOfficialApi';
  adapterKey: string;
  officialApiReady: boolean;
}
