import type { AiContentDraftRequest } from './ai-types.js';

const PLATFORM_GUIDES: Record<AiContentDraftRequest['platform'], string> = {
  douyin: '抖音：强开头、短视频节奏、口播脚本、封面字、话题标签。',
  xiaohongshu: '小红书：种草标题、笔记正文、场景痛点、多图说明、话题标签。',
  bilibili: 'B站：标题、简介、分区/标签建议、长视频结构、开头留存设计。',
  wechat_channels: '视频号：口播稿、短描述、私域传播感、简洁可信表达。',
  wechat_official_account: '微信公众号：文章标题、摘要、正文大纲、完整段落、适合图文阅读的结构。'
};

const CONTENT_TYPE_GUIDES: Record<AiContentDraftRequest['contentType'], string> = {
  short_video_script: '输出适合短视频执行的脚本，节奏清晰。',
  image_text_note: '输出适合图文笔记阅读和分图表达的内容。',
  article: '输出适合文章阅读的标题、摘要、正文和小标题结构。',
  talking_script: '输出自然口播稿，避免书面腔。',
  shot_script: '输出可拍摄的分镜列表，画面和旁白要对应。'
};

export function buildContentDraftPrompt(input: AiContentDraftRequest): string {
  return [
    '你是自媒体运营团队的资深内容策划，请基于用户给出的选题生成可编辑草稿。',
    '必须只返回 JSON，不要返回 Markdown，不要解释，不要包裹代码块。',
    'JSON 结构必须严格包含：titleOptions、hookOptions、mainCopy、coverTextOptions、hashtags、platformTips、riskWarnings。',
    '如果适合视频脚本，补充 shortVideoScript: { opening, body, ending }。',
    '如果适合分镜，补充 shotList: [{ scene, visual, narration, subtitle }]。',
    '所有数组字段至少给 3 项，riskWarnings 可给 1 到 3 项。',
    PLATFORM_GUIDES[input.platform],
    CONTENT_TYPE_GUIDES[input.contentType],
    `选题标题：${input.topicTitle}`,
    `标签：${(input.tags ?? []).join('、') || '未提供'}`,
    `目标人群：${input.targetAudience || '未提供'}`,
    `用户痛点：${input.painPoint || '未提供'}`,
    `内容角度：${input.contentAngle || '未提供'}`,
    `平台：${input.platform}`,
    `内容类型：${input.contentType}`,
    `语气：${input.tone || '口语化'}`,
    `长度：${input.length || '中'}`,
    `补充要求：${input.extraRequirements || '无'}`,
    '注意：不要编造医疗、法律、金融等高风险确定性承诺；如内容存在风险，请在 riskWarnings 中提醒。'
  ].join('\n');
}
