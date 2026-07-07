export const AI_PLATFORMS = ['douyin', 'xiaohongshu', 'bilibili', 'wechat_channels', 'wechat_official_account'] as const;
export const AI_CONTENT_TYPES = ['short_video_script', 'image_text_note', 'article', 'talking_script', 'shot_script'] as const;
export const AI_TONES = ['口语化', '专业', '种草', '知识科普', '犀利点评', '剧情化'] as const;
export const AI_LENGTHS = ['短', '中', '长'] as const;

export type AiPlatform = (typeof AI_PLATFORMS)[number];
export type AiContentType = (typeof AI_CONTENT_TYPES)[number];
export type AiTone = (typeof AI_TONES)[number];
export type AiLength = (typeof AI_LENGTHS)[number];
export type AiProvider = 'gemini' | 'tongyi';

export interface AiStatus {
  readonly enabled: boolean;
  readonly configured: boolean;
  readonly provider: AiProvider;
  readonly model: string;
  readonly missingConfig: string[];
  readonly dailyLimitPerUser: number;
  readonly usedToday: number;
  readonly remainingToday: number;
  readonly message: string;
}

export interface AiContentDraftRequest {
  readonly topicId?: string;
  readonly contentId?: string;
  readonly topicTitle: string;
  readonly tags?: string[];
  readonly targetAudience?: string;
  readonly painPoint?: string;
  readonly contentAngle?: string;
  readonly platform: AiPlatform;
  readonly contentType: AiContentType;
  readonly tone?: AiTone;
  readonly length?: AiLength;
  readonly extraRequirements?: string;
}

export interface ShortVideoScript {
  readonly opening: string;
  readonly body: string;
  readonly ending: string;
}

export interface ShotItem {
  readonly scene: string;
  readonly visual: string;
  readonly narration: string;
  readonly subtitle: string;
}

export interface AiContentDraft {
  readonly titleOptions: string[];
  readonly hookOptions: string[];
  readonly mainCopy: string;
  readonly shortVideoScript?: ShortVideoScript;
  readonly shotList?: ShotItem[];
  readonly coverTextOptions: string[];
  readonly hashtags: string[];
  readonly platformTips: string[];
  readonly riskWarnings: string[];
}

export interface AiGenerateContentDraftResponse extends AiContentDraft {
  readonly generationId: string;
  readonly remainingToday: number;
}

export interface AiModelClient {
  generateJson(prompt: string): Promise<unknown>;
}
