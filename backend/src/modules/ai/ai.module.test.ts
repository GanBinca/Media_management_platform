import assert from 'node:assert/strict';
import test from 'node:test';
import type { BackendEnv } from '../../config/env.js';
import { HttpError } from '../../shared/errors.js';
import { buildAiStatus, generateDraft } from './ai.module.js';
import { normalizeAiDraft } from './ai-draft-normalizer.js';
import { parseJsonText } from './gemini-client.js';
import type { AiContentDraftRequest, AiModelClient } from './ai-types.js';

const validRequest: AiContentDraftRequest = {
  topicTitle: '新手如何搭建自媒体内容日历',
  tags: ['运营', '内容规划'],
  platform: 'douyin',
  contentType: 'short_video_script',
  tone: '口语化',
  length: '中'
};

const validDraft = {
  titleOptions: ['标题一', '标题二', '标题三'],
  hookOptions: ['开头一', '开头二', '开头三'],
  mainCopy: '这是一段完整正文。',
  shortVideoScript: {
    opening: '前三秒抓住注意力。',
    body: '展开三个步骤。',
    ending: '引导评论收藏。'
  },
  shotList: [
    {
      scene: '场景一',
      visual: '展示日历界面',
      narration: '先把选题排进日历',
      subtitle: '第一步：排期'
    }
  ],
  coverTextOptions: ['封面一', '封面二', '封面三'],
  hashtags: ['#自媒体', '#内容运营', '#内容日历'],
  platformTips: ['开头要快', '封面字少', '评论区承接'],
  riskWarnings: ['避免承诺确定收益']
};

test('AI status 不返回 API Key 明文或片段', () => {
  const env = createEnv({ aiApiKey: 'secret-tongyi-key', aiFeatureEnabled: true });
  const status = buildAiStatus(env, 3);
  const serialized = JSON.stringify(status);

  assert.equal(status.enabled, true);
  assert.equal(status.remainingToday, 17);
  assert.equal(serialized.includes('secret-tongyi-key'), false);
  assert.equal(serialized.includes('tongyi-key'), false);
});

test('未配置 AI_API_KEY 时返回平台 AI 服务未配置提示', () => {
  const status = buildAiStatus(createEnv({ aiApiKey: '', aiFeatureEnabled: true }), 0);

  assert.equal(status.enabled, false);
  assert.equal(status.configured, false);
  assert.deepEqual(status.missingConfig, ['AI_API_KEY']);
  assert.equal(status.message, '平台 AI 服务未配置，请联系管理员');
});

test('普通用户请求生成时不需要传 API Key，只需内容参数', async () => {
  const client: AiModelClient = {
    async generateJson() {
      return validDraft;
    }
  };

  const draft = await generateDraft(validRequest, client);

  assert.deepEqual(draft.titleOptions, validDraft.titleOptions);
  assert.equal(draft.mainCopy, validDraft.mainCopy);
  assert.equal(draft.shortVideoScript?.opening, validDraft.shortVideoScript.opening);
});

test('模型返回 JSON 字符串时可以解析为结构化草稿', () => {
  const parsed = parseJsonText(`前缀 ${JSON.stringify(validDraft)} 后缀`);
  const draft = normalizeAiDraft(parsed);

  assert.equal(draft.coverTextOptions.length, 3);
  assert.equal(draft.shotList?.[0]?.subtitle, '第一步：排期');
});

test('模型返回格式异常时返回可读错误', () => {
  assert.throws(
    () => parseJsonText('not json'),
    (error: unknown) => error instanceof HttpError && error.message === '模型返回格式异常，请重新生成'
  );
});

test('生成失败时透出明确错误', async () => {
  const client: AiModelClient = {
    async generateJson() {
      throw new HttpError(502, 'Tongyi request failed with status 429');
    }
  };

  await assert.rejects(
    () => generateDraft(validRequest, client),
    (error: unknown) => error instanceof HttpError && error.message.includes('Tongyi request failed')
  );
});

test('每用户每日限额状态会计算剩余次数', () => {
  const status = buildAiStatus(createEnv({ aiApiKey: 'key', aiFeatureEnabled: true }), 20);

  assert.equal(status.dailyLimitPerUser, 20);
  assert.equal(status.remainingToday, 0);
});

function createEnv(patch: Partial<BackendEnv>): BackendEnv {
  return {
    nodeEnv: 'test',
    port: 3000,
    databaseUrl: 'file:./test.db',
    jwtSecret: '',
    tokenEncryptionKey: '',
    frontendUrl: 'http://localhost:5173',
    apiBaseUrl: 'http://localhost:3000',
    douyinClientKey: '',
    douyinClientSecret: '',
    douyinAuthScopes: 'user_info',
    douyinEnterpriseEnabled: false,
    aiProvider: 'tongyi',
    aiApiKey: '',
    aiModel: 'qwen-plus',
    aiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    aiFeatureEnabled: false,
    aiDailyLimitPerUser: 20,
    ...patch,
    aiHttpProxy: patch.aiHttpProxy ?? ''
  };
}
