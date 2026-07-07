import type { PlatformPublishConfig, PublishPlatformCode } from '../types';

export const PLATFORM_PUBLISH_CONFIGS: Record<PublishPlatformCode, PlatformPublishConfig> = {
  douyin: {
    code: 'douyin',
    name: '抖音',
    aliases: ['抖音', 'douyin', 'platform-douyin'],
    supportedContentTypes: ['video', 'imageText'],
    requiredFields: ['title', 'body', 'topics', 'materialUrls'],
    recommendedFields: ['coverUrl', 'scheduledAt'],
    textLimits: { title: 55, body: 1000, topics: 10 },
    mediaRequirements: ['建议 9:16 竖屏视频或竖图封面', '视频建议准备清晰封面和前 3 秒钩子', '图文内容建议准备 3-9 张图片'],
    previewComponentType: 'douyin',
    assistantUrl: 'https://creator.douyin.com/creator-micro/content/upload',
    publishMode: 'assistedOnly',
    apiStatus: 'futureOfficialApi',
    adapterKey: 'douyinOfficialAdapter',
    officialApiReady: false
  },
  bilibili: {
    code: 'bilibili',
    name: 'B站',
    aliases: ['B站', '哔哩哔哩', 'bilibili', 'platform-bili'],
    supportedContentTypes: ['video'],
    requiredFields: ['title', 'description', 'category', 'tags', 'materialUrls'],
    recommendedFields: ['coverUrl', 'collection', 'scheduledAt'],
    textLimits: { title: 80, description: 2000, topics: 12 },
    mediaRequirements: ['建议 16:9 横屏封面', '视频标题、分区、标签会显著影响推荐和搜索', '合集和定时发布仅作为人工发布前检查项'],
    previewComponentType: 'bilibili',
    assistantUrl: 'https://member.bilibili.com/platform/upload/video/frame',
    publishMode: 'assistedOnly',
    apiStatus: 'futureOfficialApi',
    adapterKey: 'bilibiliOfficialAdapter',
    officialApiReady: false
  },
  xiaohongshu: {
    code: 'xiaohongshu',
    name: '小红书',
    aliases: ['小红书', 'xiaohongshu', 'xhs', 'platform-xhs'],
    supportedContentTypes: ['imageText', 'video', 'multiImage'],
    requiredFields: ['title', 'body', 'topics', 'materialUrls'],
    recommendedFields: ['coverUrl', 'location', 'product', 'collection'],
    textLimits: { title: 20, body: 1000, topics: 10 },
    mediaRequirements: ['建议首图具备明确标题或结果画面', '多图笔记建议 3-9 张图片', '正文保留搜索关键词和真实经验细节'],
    previewComponentType: 'xiaohongshu',
    assistantUrl: 'https://creator.xiaohongshu.com/publish/publish',
    publishMode: 'assistedOnly',
    apiStatus: 'futureOfficialApi',
    adapterKey: 'xiaohongshuOfficialAdapter',
    officialApiReady: false
  },
  wechatChannels: {
    code: 'wechatChannels',
    name: '视频号',
    aliases: ['视频号', '微信视频号', 'wechat-video', 'wechatChannels', 'platform-video'],
    supportedContentTypes: ['video', 'imageText'],
    requiredFields: ['body', 'materialUrls'],
    recommendedFields: ['coverUrl', 'location', 'visibility', 'isOriginal'],
    textLimits: { title: 40, body: 1000 },
    mediaRequirements: ['建议 9:16 竖屏视频', '描述应适合微信生态转发语境', '原创、位置、可见范围需要人工确认'],
    previewComponentType: 'wechatChannels',
    assistantUrl: 'https://channels.weixin.qq.com/platform/post/list',
    publishMode: 'assistedOnly',
    apiStatus: 'futureOfficialApi',
    adapterKey: 'wechatChannelsOfficialAdapter',
    officialApiReady: false
  },
  wechatOfficialAccount: {
    code: 'wechatOfficialAccount',
    name: '微信公众号',
    aliases: ['公众号', '微信公众号', 'wechat-mp', 'wechatOfficialAccount', 'platform-wechat'],
    supportedContentTypes: ['article', 'imageText'],
    requiredFields: ['title', 'body', 'coverUrl'],
    recommendedFields: ['author', 'summary', 'scheduledAt'],
    textLimits: { title: 64, summary: 120, body: 20000 },
    mediaRequirements: ['建议准备 2.35:1 或适配公众号卡片的封面', '正文需要检查移动端段落、图片和小标题层级', '群发前请在官方后台预览到手机'],
    previewComponentType: 'wechatOfficialAccount',
    assistantUrl: 'https://mp.weixin.qq.com/',
    publishMode: 'assistedOnly',
    apiStatus: 'futureOfficialApi',
    adapterKey: 'wechatOfficialAccountAdapter',
    officialApiReady: false
  }
};

export const PLATFORM_PUBLISH_CONFIG_LIST = Object.values(PLATFORM_PUBLISH_CONFIGS);

export function getPlatformPublishConfig(code: PublishPlatformCode): PlatformPublishConfig {
  return PLATFORM_PUBLISH_CONFIGS[code];
}

export function resolvePublishPlatformCode(value: string): PublishPlatformCode | null {
  const normalized = value.trim().toLowerCase();
  const matched = PLATFORM_PUBLISH_CONFIG_LIST.find((config) =>
    config.aliases.some((alias) => normalized.includes(alias.toLowerCase()))
  );
  return matched?.code ?? null;
}
