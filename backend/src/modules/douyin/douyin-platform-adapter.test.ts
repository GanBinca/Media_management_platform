import assert from 'node:assert/strict';
import test from 'node:test';
import { DouyinPlatformAdapter } from './douyin-platform-adapter.js';

test('抖音 Adapter 在缺少密钥时标记 assistedOnly 且未配置', () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: '',
    clientSecret: '',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create']
  });

  const capabilities = adapter.capabilities();

  assert.equal(capabilities.configured, false);
  assert.equal(capabilities.assistedOnly, true);
  assert.deepEqual(capabilities.missingEnv, ['DOUYIN_CLIENT_KEY', 'DOUYIN_CLIENT_SECRET']);
});

test('抖音 Adapter 默认等待企业主体开通且不启用真实能力', () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    scopes: ['user_info', 'video.create', 'video.upload']
  });

  const capabilities = adapter.capabilities();

  assert.equal(capabilities.enterpriseRequired, true);
  assert.equal(capabilities.configured, false);
  assert.equal(capabilities.oauth, false);
  assert.equal(capabilities.publish, false);
  assert.equal(capabilities.upload, false);
});

test('抖音 Adapter 生成真实 OAuth 授权 URL', () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create']
  });

  const authorizationUrl = adapter.buildAuthorizationUrl('state-value');
  const url = new URL(authorizationUrl);

  assert.equal(url.origin, 'https://open.douyin.com');
  assert.equal(url.pathname, '/platform/oauth/connect');
  assert.equal(url.searchParams.get('client_key'), 'client-key');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('state'), 'state-value');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:3000/oauth/douyin/callback');
  assert.equal(url.searchParams.get('scope'), 'user_info,video.create');
});

test('抖音 Adapter 在缺少发布权限或视频素材时进入 assistedOnly', async () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info']
  });

  const result = await adapter.publish({
    accountId: 'account-id',
    platformId: 'platform-id',
    openId: 'open-id',
    accessToken: 'access-token',
    authorizationScopes: ['user_info'],
    text: '发布文案',
    videoId: ''
  });

  assert.equal(result.status, 'skipped');
  assert.equal(result.assistedOnly, true);
  assert.equal(result.errorCode, 'DOUYIN_SCOPE_REQUIRED');
});

test('抖音 Adapter 在缺少上传权限时不上传并进入 assistedOnly', async () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create']
  });

  const result = await adapter.uploadVideo({
    accountId: 'account-id',
    platformId: 'platform-id',
    openId: 'open-id',
    accessToken: 'access-token',
    authorizationScopes: ['user_info', 'video.create'],
    filename: 'demo.mp4',
    contentType: 'video/mp4',
    data: new Uint8Array([1, 2, 3])
  });

  assert.equal(result.status, 'skipped');
  assert.equal(result.assistedOnly, true);
  assert.equal(result.errorCode, 'DOUYIN_UPLOAD_SCOPE_REQUIRED');
});

test('抖音 Adapter 在缺少视频文件时进入 assistedOnly', async () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create', 'video.upload']
  });

  const result = await adapter.uploadVideo({
    accountId: 'account-id',
    platformId: 'platform-id',
    openId: 'open-id',
    accessToken: 'access-token',
    authorizationScopes: ['user_info', 'video.create', 'video.upload'],
    filename: 'demo.mp4',
    contentType: 'video/mp4',
    data: new Uint8Array()
  });

  assert.equal(result.status, 'skipped');
  assert.equal(result.assistedOnly, true);
  assert.equal(result.errorCode, 'DOUYIN_VIDEO_FILE_REQUIRED');
});

test('抖音 Adapter 上传成功后返回 video_id', async () => {
  const requests: string[] = [];
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create', 'video.upload'],
    fetch: async (url) => {
      requests.push(String(url));
      return jsonResponse({ data: { error_code: 0, video: { video_id: 'video-id-1' } } });
    }
  });

  const result = await adapter.uploadVideo({
    accountId: 'account-id',
    platformId: 'platform-id',
    openId: 'open-id',
    accessToken: 'access-token',
    authorizationScopes: ['user_info', 'video.create', 'video.upload'],
    filename: 'demo.mp4',
    contentType: 'video/mp4',
    data: new Uint8Array([1, 2, 3])
  });

  assert.equal(result.status, 'success');
  assert.equal(result.videoId, 'video-id-1');
  assert.deepEqual(requests, ['https://open.douyin.com/video/upload/']);
});

test('抖音 Adapter 上传失败时返回 failed', async () => {
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create', 'video.upload'],
    fetch: async () => jsonResponse({ data: { error_code: 2100004, description: 'upload rejected' } })
  });

  const result = await adapter.uploadVideo({
    accountId: 'account-id',
    platformId: 'platform-id',
    openId: 'open-id',
    accessToken: 'access-token',
    authorizationScopes: ['user_info', 'video.create', 'video.upload'],
    filename: 'demo.mp4',
    contentType: 'video/mp4',
    data: new Uint8Array([1, 2, 3])
  });

  assert.equal(result.status, 'failed');
  assert.equal(result.assistedOnly, false);
  assert.equal(result.errorCode, 'DOUYIN_UPLOAD_FAILED');
});

test('抖音 Adapter 上传后发布成功并查询结果', async () => {
  const requests: string[] = [];
  const adapter = new DouyinPlatformAdapter({
    clientKey: 'client-key',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost:3000/oauth/douyin/callback',
    enterpriseEnabled: true,
    scopes: ['user_info', 'video.create', 'video.upload'],
    fetch: async (url) => {
      requests.push(String(url));
      if (String(url).endsWith('/video/upload/')) {
        return jsonResponse({ data: { error_code: 0, video: { video_id: 'video-id-1' } } });
      }
      if (String(url).endsWith('/video/create/')) {
        return jsonResponse({ data: { error_code: 0, item_id: 'item-id-1' } });
      }
      return jsonResponse({ data: { error_code: 0, list: [{ item_id: 'item-id-1', status: 'published' }] } });
    }
  });

  const result = await adapter.uploadAndPublish({
    accountId: 'account-id',
    platformId: 'platform-id',
    openId: 'open-id',
    accessToken: 'access-token',
    authorizationScopes: ['user_info', 'video.create', 'video.upload'],
    text: '发布文案',
    video: {
      filename: 'demo.mp4',
      contentType: 'video/mp4',
      data: new Uint8Array([1, 2, 3])
    }
  });

  assert.equal(result.status, 'success');
  assert.equal(result.platformPostId, 'item-id-1');
  assert.deepEqual(requests, [
    'https://open.douyin.com/video/upload/',
    'https://open.douyin.com/video/create/',
    'https://open.douyin.com/video/data/'
  ]);
});

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: {
      'content-type': 'application/json'
    }
  });
}
