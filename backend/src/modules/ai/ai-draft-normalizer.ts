import { HttpError } from '../../shared/errors.js';
import type { AiContentDraft, ShotItem, ShortVideoScript } from './ai-types.js';

export function normalizeAiDraft(value: unknown): AiContentDraft {
  if (!isRecord(value)) {
    throw new HttpError(502, '模型返回格式异常，请重新生成');
  }

  const draft: AiContentDraft = {
    titleOptions: readStringArray(value, 'titleOptions'),
    hookOptions: readStringArray(value, 'hookOptions'),
    mainCopy: readRequiredString(value, 'mainCopy'),
    coverTextOptions: readStringArray(value, 'coverTextOptions'),
    hashtags: readStringArray(value, 'hashtags'),
    platformTips: readStringArray(value, 'platformTips'),
    riskWarnings: readStringArray(value, 'riskWarnings')
  };

  const shortVideoScript = readShortVideoScript(value.shortVideoScript);
  const shotList = readShotList(value.shotList);

  return {
    ...draft,
    ...(shortVideoScript ? { shortVideoScript } : {}),
    ...(shotList ? { shotList } : {})
  };
}

function readRequiredString(input: Record<string, unknown>, field: string): string {
  const value = input[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(502, '模型返回格式异常，请重新生成');
  }
  return value.trim();
}

function readStringArray(input: Record<string, unknown>, field: string): string[] {
  const value = input[field];
  if (!Array.isArray(value)) {
    throw new HttpError(502, '模型返回格式异常，请重新生成');
  }
  const items = value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length === 0) {
    throw new HttpError(502, '模型返回格式异常，请重新生成');
  }
  return items;
}

function readShortVideoScript(value: unknown): ShortVideoScript | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value)) return undefined;
  const opening = typeof value.opening === 'string' ? value.opening.trim() : '';
  const body = typeof value.body === 'string' ? value.body.trim() : '';
  const ending = typeof value.ending === 'string' ? value.ending.trim() : '';
  if (!opening || !body || !ending) return undefined;
  return { opening, body, ending };
}

function readShotList(value: unknown): ShotItem[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter(isRecord)
    .map((item) => ({
      scene: typeof item.scene === 'string' ? item.scene.trim() : '',
      visual: typeof item.visual === 'string' ? item.visual.trim() : '',
      narration: typeof item.narration === 'string' ? item.narration.trim() : '',
      subtitle: typeof item.subtitle === 'string' ? item.subtitle.trim() : ''
    }))
    .filter((item) => item.scene && item.visual && item.narration && item.subtitle);
  return items.length > 0 ? items : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
