import type { Account, AccountGroup, AppData, AudienceInsight, Content, HotTopic, Material, Metric, Platform, PublishJob, Review, Task, Topic } from '../types';
import { isoFromOffset } from '../utils/date';

const platformSeeds = [
  ['platform-xhs', '小红书', 'xiaohongshu', 'https://www.xiaohongshu.com', '图文、短视频和搜索流量主阵地。'],
  ['platform-douyin', '抖音', 'douyin', 'https://www.douyin.com', '短视频爆发和直播承接阵地。'],
  ['platform-bili', 'B站', 'bilibili', 'https://www.bilibili.com', '长视频教程与知识沉淀阵地。'],
  ['platform-video', '视频号', 'wechat-video', 'https://channels.weixin.qq.com', '私域承接和熟人社交流量阵地。'],
  ['platform-wechat', '公众号', 'wechat-mp', 'https://mp.weixin.qq.com', '长图文、方法论和私域转化阵地。']
] as const;

const accountSeeds = [
  ['acc-xhs', 'platform-xhs', '小红书', '梨白的效率手帐', '个人成长、效率工具、内容复盘', 28400, '主阵地，图文和短视频都发。', '林夏', 'active'],
  ['acc-douyin', 'platform-douyin', '抖音', '梨白的效率手帐', '一分钟讲清楚效率方法', 53600, '重点测试短视频开头钩子。', '林夏', 'active'],
  ['acc-bili', 'platform-bili', 'B站', '梨白Lab', '深度教程、工具测评、创作者工作流', 12800, '适合长视频沉淀。', '周屿', 'active'],
  ['acc-video', 'platform-video', '视频号', '梨白的运营笔记', '职场效率、私域运营、直播预告', 9100, '承接微信生态用户。', '陈安', 'paused'],
  ['acc-wechat', 'platform-wechat', '公众号', '梨白方法库', '长文教程、模板资料、案例复盘', 17600, '适合沉淀方法论和转化。', '周屿', 'active']
] as const;

const accountGroupSeeds = [
  ['group-core', '核心增长号', '承担主要曝光和涨粉目标。', ['acc-xhs', 'acc-douyin']],
  ['group-knowledge', '知识沉淀号', '负责长内容、教程和方法论资产。', ['acc-bili', 'acc-wechat']],
  ['group-private', '私域承接号', '用于微信生态触达、直播预热和转化承接。', ['acc-video', 'acc-wechat']]
] as const;

const topicTitles = [
  '如何用一张内容闭环表管理一周发布',
  '3 个让视频完播率提升的开头模板',
  '今天就能开始的创作者素材收集法',
  '我如何用 30 分钟完成一条视频脚本',
  '创作者周复盘：哪些内容值得继续做',
  '把评论区变成下周选题库',
  '5 个适合个人创作者的数据指标',
  '小红书标题如何兼顾搜索和点击',
  '短视频口播脚本的三段式结构',
  '公众号长文如何设计资料领取入口',
  '视频号直播前 24 小时预热清单',
  'B站教程类视频的章节设计方法',
  '如何为账号矩阵设计差异化定位',
  '一条内容如何拆成多平台版本',
  '用复盘库反推下个月选题方向',
  '素材资料库应该如何分类才好用',
  '低播放内容是否值得继续优化',
  '数据表现异常时先看哪 5 个指标',
  '系列内容的选题池怎么维护',
  '从爆款评论里提炼产品卖点'
] as const;

const categories = ['运营方法', '短视频脚本', '素材管理', '创作流程', '周复盘', '选题方法', '数据复盘', '账号定位'];
const contentTypes: Content['type'][] = ['图文', '短视频', '长视频', '直播', '音频', '其他'];
const priorities: Topic['priority'][] = ['高', '中', '低'];
const stages: Topic['stage'][] = ['idea', 'validating', 'validated', 'scheduled', 'paused', 'abandoned'];
const statuses: Content['status'][] = ['todo', 'scripting', 'producing', 'reviewing', 'scheduled', 'published', 'tracking', 'to_review', 'archived'];

export function createDemoData(): AppData {
  const now = new Date().toISOString();
  const platforms = platformSeeds.map(([id, name, code, homepageUrl, remark]) => platform(id, name, code, homepageUrl, remark));
  const accountGroups = accountGroupSeeds.map(([id, name, description, accountIds]) => accountGroup(id, name, description, [...accountIds]));
  const accounts = accountSeeds.map(([id, platformId, platformName, name, positioning, followers, remark, owner, status]) =>
    account(
      id,
      platformId,
      platformName,
      name,
      positioning,
      getPlatformUrl(platformId),
      followers,
      remark,
      owner,
      status,
      accountGroups.filter((groupItem) => groupItem.accountIds.includes(id)).map((groupItem) => groupItem.id)
    )
  );
  const topics = topicTitles.map((title, index) => {
    const accountIds = pickAccounts(index);
    return topic(
      `topic-${pad(index + 1)}`,
      title,
      index < 8 ? stages[index % 4] : stages[index % stages.length],
      contentTypes[index % contentTypes.length],
      accountIds,
      categories[index % categories.length],
      buildTags(index),
      priorities[index % priorities.length],
      buildSource(index),
      isoFromOffset(index - 10, 10 + (index % 8)),
      buildRemark(index)
    );
  });
  const contents = Array.from({ length: 30 }, (_, index) => {
    const topicItem = topics[index % topics.length];
    const status = statuses[index % statuses.length];
    const actualPublishAt = ['published', 'tracking', 'to_review', 'archived'].includes(status) ? isoFromOffset(index - 22, 9 + (index % 8)) : '';
    return content(
      `content-${pad(index + 1)}`,
      topicItem.id,
      `${topicItem.title}${index >= topics.length ? `（版本 ${Math.floor(index / topics.length) + 1}）` : ''}`,
      status,
      topicItem.type,
      topicItem.accountIds,
      topicItem.category,
      topicItem.tags,
      topicItem.priority,
      isoFromOffset(index - 12, 9 + (index % 10)),
      actualPublishAt,
      actualPublishAt ? `https://example.com/posts/content-${pad(index + 1)}` : '',
      `围绕“${topicItem.title}”展开：痛点场景、解决步骤、案例证明、行动建议。`,
      `封面突出关键词：${topicItem.tags[0] ?? '运营'}。`,
      `适配 ${topicItem.accountIds.length} 个账号，注意平台表达差异。`,
      buildRemark(index)
    );
  });
  const tasks = contents.slice(0, 18).map((item, index) =>
    task(`task-${pad(index + 1)}`, item.id, buildTaskTitle(item.status), ['脚本', '拍摄', '剪辑', '封面', '发布', '复盘'][index % 6] as Task['type'], index - 3, index % 5 === 0)
  );
  const metrics = Array.from({ length: 30 }, (_, index) => {
    const item = contents[index % contents.length];
    const accountId = item.accountIds[index % item.accountIds.length] ?? item.accountIds[0] ?? 'acc-xhs';
    const platformId = accounts.find((accountItem) => accountItem.id === accountId)?.platformId ?? 'platform-xhs';
    return metric(
      `metric-${pad(index + 1)}`,
      platformId,
      accountId,
      item.id,
      4200 + index * 1730 + (index % 4) * 2600,
      180 + index * 73,
      20 + index * 9,
      240 + index * 96,
      35 + index * 17,
      8 + index * 11,
      2 + index * 3,
      isoFromOffset(index - 26, 9 + (index % 9))
    );
  });
  const reviews = contents.slice(0, 10).map((item, index) =>
    review(
      `review-${pad(index + 1)}`,
      item,
      index % 4 === 0 ? 'hit' : index % 4 === 1 ? 'failure' : index % 4 === 2 ? 'experience' : 'sop',
      index
    )
  );
  const materials = Array.from({ length: 20 }, (_, index) => {
    const topicItem = topics[index % topics.length];
    const contentItem = contents[index % contents.length];
    return material(
      `material-${pad(index + 1)}`,
      `${topicItem.category}素材 ${index + 1}`,
      ['选题资料', '图片素材', '视频素材', '参考账号', '数据案例', '其他'][index % 6] as Material['type'],
      buildTags(index),
      `https://example.com/materials/${pad(index + 1)}`,
      [topicItem.id],
      index % 3 === 0 ? [] : [contentItem.id],
      `用于支撑「${topicItem.title}」的案例、素材或数据。`,
      index % 5 === 0
    );
  });
  const publishJobs = [
    publishJob('publish-job-demo-1', contents[4], accounts.slice(0, 2), 'scheduled', isoFromOffset(2, 20), '定时发布演示记录'),
    publishJob('publish-job-demo-2', contents[7], accounts.slice(1, 3), 'review_pending', contents[7]?.actualPublishAt || isoFromOffset(-2, 11), '辅助发布演示记录')
  ].filter((item): item is PublishJob => Boolean(item));
  const audienceInsights = accounts.map((accountItem, index) => audienceInsight(accountItem, index));
  const hotTopics = createHotTopics();

  return { platforms, accounts, accountGroups, topics, contents, tasks, materials, metrics, reviews, publishJobs, audienceInsights, hotTopics };
}

function platform(id: string, name: string, code: string, homepageUrl: string, remark: string): Platform {
  const now = new Date().toISOString();
  return { id, name, code, homepageUrl, remark, createdAt: now, updatedAt: now };
}

function account(
  id: string,
  platformId: string,
  platformName: string,
  name: string,
  positioning: string,
  profileUrl: string,
  followers: number,
  remark: string,
  owner: string,
  status: Account['status'],
  groupIds: string[]
): Account {
  const now = new Date().toISOString();
  return {
    id,
    platformId,
    platform: platformName,
    name,
    positioning,
    profileUrl,
    followers,
    owner,
    status,
    groupIds,
    credential: null,
    auth: defaultAccountAuth(),
    remark,
    createdAt: now,
    updatedAt: now
  };
}

function defaultAccountAuth(): Account['auth'] {
  return {
    status: 'not_configured',
    accessToken: '',
    refreshToken: '',
    tokenExpiresAt: '',
    lastLoginAt: '',
    lastError: ''
  };
}

function accountGroup(id: string, name: string, description: string, accountIds: string[]): AccountGroup {
  const now = new Date().toISOString();
  return { id, name, description, accountIds, createdAt: now, updatedAt: now };
}

function topic(
  id: string,
  title: string,
  stage: Topic['stage'],
  type: Topic['type'],
  accountIds: string[],
  category: string,
  tags: string[],
  priority: Topic['priority'],
  source: string,
  plannedPublishAt: string,
  remark: string
): Topic {
  const now = new Date().toISOString();
  return {
    id,
    title,
    stage,
    type,
    accountIds,
    platformIds: accountIds.map((accountId) => accountPlatformId(accountId)).filter(Boolean),
    category,
    tags,
    priority,
    source,
    targetAudience: buildAudience(type),
    audiencePainPoint: source,
    contentAngle: `${category}视角：用一个真实场景切入，再给出可执行清单。`,
    expectedInteraction: '引导评论区补充自己的真实卡点或案例',
    referenceLink: `https://example.com/reference/${id}`,
    ideaScore: defaultIdeaScore(priority),
    plannedPublishAt,
    createdAt: now,
    updatedAt: now,
    remark
  };
}

function content(
  id: string,
  topicId: string,
  title: string,
  status: Content['status'],
  type: Content['type'],
  accountIds: string[],
  category: string,
  tags: string[],
  priority: Content['priority'],
  plannedPublishAt: string,
  actualPublishAt: string,
  publishUrl: string,
  script: string,
  coverNote: string,
  productionNote: string,
  remark: string
): Content {
  const now = new Date().toISOString();
  return {
    id,
    topicId,
    title,
    status,
    type,
    accountIds,
    category,
    tags,
    priority,
    plannedPublishAt,
    actualPublishAt,
    publishUrl,
    script,
    coverNote,
    productionNote,
    createdAt: now,
    updatedAt: now,
    remark
  };
}

function task(id: string, contentId: string, title: string, type: Task['type'], dueOffset: number, isDone: boolean): Task {
  const now = new Date().toISOString();
  return {
    id,
    contentId,
    title,
    type,
    dueDate: isoFromOffset(dueOffset, 12),
    isDone,
    createdAt: now,
    updatedAt: now
  };
}

function metric(
  id: string,
  platformId: string,
  accountId: string,
  contentId: string,
  views: number,
  likes: number,
  comments: number,
  favorites: number,
  shares: number,
  followersGained: number,
  conversion: number,
  recordedAt: string
): Metric {
  return { id, platformId, accountId, contentId, views, likes, comments, favorites, shares, followersGained, conversion, recordedAt };
}

function review(id: string, item: Content, knowledgeType: Review['knowledgeType'], index: number): Review {
  const now = new Date().toISOString();
  const level: Review['performanceLevel'] = knowledgeType === 'hit' ? '好于预期' : knowledgeType === 'failure' ? '低于预期' : '符合预期';
  return {
    id,
    contentId: item.id,
    topicId: item.topicId,
    accountId: item.accountIds[0] ?? '',
    title: `${item.title}复盘`,
    knowledgeType,
    performanceLevel: level,
    reason: knowledgeType === 'failure' ? '选题表达不够具体，开头没有快速建立场景。' : '选题击中了明确痛点，标题和封面都足够直接。',
    reusableExperience: knowledgeType === 'sop' ? '把选题验证、素材准备、发布检查固化成一张 SOP 清单。' : '真实案例 + 可执行步骤，比抽象方法更容易被收藏和转发。',
    nextOptimization: '下次提前准备平台差异化版本，并在发布后 24 小时跟进评论区。',
    knowledgeTags: [item.category, item.tags[0] ?? '运营', index % 2 === 0 ? '可复用' : '待优化'],
    makeSeries: knowledgeType === 'hit' || index % 3 === 0,
    createdAt: isoFromOffset(index - 12, 11),
    updatedAt: now
  };
}

function material(
  id: string,
  name: string,
  type: Material['type'],
  tags: string[],
  sourceUrl: string,
  topicIds: string[],
  contentIds: string[],
  remark: string,
  withArchive = false
): Material {
  const now = new Date().toISOString();
  return {
    id,
    name,
    type: withArchive ? 'case' : type,
    tags: withArchive ? Array.from(new Set(['案例快照', ...tags])) : tags,
    sourceUrl,
    archivedTitle: withArchive ? `${name}参考案例` : '',
    archivedContent: withArchive
      ? '已保存案例正文要点：开头用真实场景建立代入感，中段用步骤拆解降低理解成本，结尾用清单引导收藏和评论。'
      : '',
    archivedImageUrl: '',
    archivedAt: withArchive ? now : '',
    topicIds,
    contentIds,
    remark,
    createdAt: now,
    updatedAt: now
  };
}

function publishJob(
  id: string,
  item: Content | undefined,
  targetAccounts: Account[],
  status: PublishJob['status'],
  scheduledAt: string,
  note: string
): PublishJob | null {
  if (!item) return null;
  const now = new Date().toISOString();
  const resultLogs =
    status === 'review_pending'
      ? targetAccounts.map((accountItem, index) => ({
          id: `${id}-log-${index + 1}`,
          accountId: accountItem.id,
          accountName: accountItem.name,
          platform: accountItem.platform,
          status: 'skipped' as const,
          assistedOnly: true,
          message: '已手动发布并填写作品链接，等待数据记录和复盘。',
          publishUrl: item.publishUrl,
          publishedAt: scheduledAt
        }))
      : [];
  return {
    id,
    contentId: item.id,
    accountIds: targetAccounts.map((accountItem) => accountItem.id),
    platforms: Array.from(new Set(targetAccounts.map((accountItem) => accountItem.platform))),
    publishMode: status === 'scheduled' ? 'scheduled' : 'immediate',
    scheduledAt,
    status,
    note,
    resultLogs,
    createdAt: now,
    updatedAt: now
  };
}

function audienceInsight(accountItem: Account, index: number): AudienceInsight {
  const interestPool = [
    ['效率工具', '内容运营', '时间管理', '复盘方法'],
    ['短视频脚本', '爆款拆解', '职场成长', '账号定位'],
    ['深度教程', '创作者工具', '知识管理', '案例复盘'],
    ['私域运营', '直播转化', '用户增长', '社群维护'],
    ['长文写作', '模板资料', '产品方法', '转化路径']
  ];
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
  return {
    accountId: accountItem.id,
    platform: accountItem.platform,
    genderDistribution: {
      女性: female,
      男性: male,
      未知: 100 - female - male
    },
    ageDistribution: {
      '18-24': ageA,
      '25-34': ageB,
      '35-44': ageC,
      '45+': 100 - ageA - ageB - ageC
    },
    regionDistribution: {
      广东: regionA,
      上海: regionB,
      北京: regionC,
      浙江: regionD,
      其他: 100 - regionA - regionB - regionC - regionD
    },
    activeHours: {
      '08:00': hourA,
      '12:00': hourB,
      '18:00': hourC,
      '21:00': 100 - hourA - hourB - hourC
    },
    interests: interestPool[index % interestPool.length]
  };
}

function createHotTopics(): HotTopic[] {
  const seeds: Array<{ platform: HotTopic['platform']; names: string[]; baseHeat: number; sourceBase: string }> = [
    {
      platform: 'baidu',
      baseHeat: 980000,
      sourceBase: 'https://www.baidu.com/s?wd=',
      names: [
        'AI 工具提升办公效率',
        '年轻人副业增长方法',
        '个人 IP 内容运营',
        '城市周末短途游',
        '高效学习时间管理',
        '职场沟通避坑指南',
        '低成本创业案例',
        '健康饮食打卡',
        '家庭收纳改造',
        '数据复盘方法'
      ]
    },
    {
      platform: 'weibo',
      baseHeat: 870000,
      sourceBase: 'https://s.weibo.com/weibo?q=',
      names: [
        '打工人通勤新方式',
        '年度爆款短剧讨论',
        '明星直播带货复盘',
        '情绪价值消费',
        '毕业季租房经验',
        '新茶饮联名出圈',
        '女性成长播客',
        '周末演唱会攻略',
        '热点事件时间线',
        '品牌公关案例'
      ]
    },
    {
      platform: 'xiaohongshu',
      baseHeat: 760000,
      sourceBase: 'https://www.xiaohongshu.com/search_result?keyword=',
      names: [
        '普通人小红书起号',
        '极简书桌改造',
        '新手博主拍摄清单',
        '低预算护肤功课',
        '一人食健康便当',
        '职场女生穿搭模板',
        '旅行攻略避坑',
        '副业接单经验',
        '居家运动计划',
        '笔记标题公式'
      ]
    },
    {
      platform: 'douyin',
      baseHeat: 910000,
      sourceBase: 'https://www.douyin.com/search/',
      names: [
        '三秒开头脚本模板',
        'AI 生成短视频流程',
        '知识博主口播技巧',
        '直播间转化话术',
        '同城探店内容玩法',
        '短视频完播率提升',
        '剪辑节奏卡点',
        '热门 BGM 二创',
        '产品种草视频结构',
        '账号矩阵冷启动'
      ]
    },
    {
      platform: 'bilibili',
      baseHeat: 690000,
      sourceBase: 'https://search.bilibili.com/all?keyword=',
      names: [
        'UP 主年度复盘',
        'AI 编程入门教程',
        '知识区长视频结构',
        '自由职业者工作流',
        '数码产品真实测评',
        '学习区高赞笔记',
        '纪录片式内容剪辑',
        '创作者收益分析',
        '公开课资料整理',
        '长视频选题策划'
      ]
    }
  ];
  const categories = ['趋势洞察', '内容运营', '生活方式', '职场成长', '商业案例'];
  const trends: HotTopic['trend'][] = ['rising', 'stable', 'falling'];
  return seeds.flatMap((seed, platformIndex) =>
    seed.names.map((name, index) => ({
      id: `hot-${seed.platform}-${pad(index + 1)}`,
      platform: seed.platform,
      name,
      heat: seed.baseHeat - index * 42000 + platformIndex * 13000,
      growthRate: Number((0.08 + ((index + platformIndex) % 7) * 0.035).toFixed(3)),
      keywords: buildHotKeywords(name, index),
      category: categories[(index + platformIndex) % categories.length],
      sourceUrl: `${seed.sourceBase}${encodeURIComponent(name)}`,
      capturedAt: isoFromOffset(-Math.floor(index / 4), 8 + (index % 8)),
      trend: trends[(index + platformIndex) % trends.length],
      isFavorite: index % 9 === 0
    }))
  );
}

function buildHotKeywords(name: string, index: number) {
  const keywordPool = ['选题', '脚本', '复盘', '流量', '涨粉', '转化', '案例', '清单', '教程', '工具'];
  return [name.split(' ')[0], keywordPool[index % keywordPool.length], keywordPool[(index + 3) % keywordPool.length]].filter(Boolean);
}

function pickAccounts(index: number) {
  const accountIds = accountSeeds.map(([id]) => id);
  if (index % 5 === 0) return [accountIds[index % accountIds.length], accountIds[(index + 2) % accountIds.length]];
  if (index % 3 === 0) return [accountIds[index % accountIds.length], accountIds[(index + 1) % accountIds.length]];
  return [accountIds[index % accountIds.length]];
}

function accountPlatformId(accountId: string) {
  const item = accountSeeds.find(([id]) => id === accountId);
  return item?.[1] ?? '';
}

function getPlatformUrl(platformId: string) {
  return platformSeeds.find(([id]) => id === platformId)?.[3] ?? '';
}

function buildTags(index: number) {
  const base = ['选题', '脚本', '素材', '数据', '复盘', '账号', '发布', '增长'];
  return [base[index % base.length], base[(index + 3) % base.length]];
}

function buildSource(index: number) {
  const sources = ['评论区高频提问', '上周数据异常', '私信咨询集中', '直播间反复被问', '竞品爆款拆解', '团队复盘发现'];
  return sources[index % sources.length];
}

function buildRemark(index: number) {
  return index % 2 === 0 ? '适合做成系列内容，发布后重点观察收藏和评论。' : '需要准备更多案例，避免只讲概念。';
}

function buildAudience(type: Content['type']) {
  if (type === '短视频') return '希望提升短视频完播和转化的创作者';
  if (type === '长视频') return '需要系统教程和深度案例的进阶创作者';
  if (type === '直播') return '准备做直播转化和私域承接的运营者';
  return '希望稳定输出内容的自媒体创作者';
}

function buildTaskTitle(status: Content['status']) {
  if (status === 'todo') return '补充内容大纲';
  if (status === 'scripting') return '完成脚本初稿';
  if (status === 'producing') return '完成素材拍摄';
  if (status === 'reviewing') return '检查标题封面';
  if (status === 'scheduled') return '发布前确认标签';
  return '整理发布后数据';
}

function defaultIdeaScore(priority: Topic['priority']) {
  if (priority === '高') {
    return { audiencePain: 4, productionDifficulty: 2, platformFit: 4, seriesPotential: 4, conversionValue: 3 };
  }
  if (priority === '低') {
    return { audiencePain: 2, productionDifficulty: 3, platformFit: 2, seriesPotential: 2, conversionValue: 2 };
  }
  return { audiencePain: 3, productionDifficulty: 3, platformFit: 3, seriesPotential: 3, conversionValue: 3 };
}

function pad(value: number) {
  return String(value).padStart(3, '0');
}
