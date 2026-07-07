import type { BackendEnv } from '../../config/env.js';

export interface DouyinAdapterConfig {
  readonly clientKey: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
  readonly scopes: readonly string[];
  readonly enterpriseEnabled?: boolean;
  readonly oauthBaseUrl?: string;
  readonly apiBaseUrl?: string;
  readonly fetch?: typeof fetch;
}

export interface PlatformCapabilities {
  readonly platformCode: 'douyin';
  readonly configured: boolean;
  readonly assistedOnly: boolean;
  readonly missingEnv: readonly string[];
  readonly configuredScopes: readonly string[];
  readonly missingScopes: readonly string[];
  readonly callbackUrl: string;
  readonly oauth: boolean;
  readonly refresh: boolean;
  readonly revoke: boolean;
  readonly publish: boolean;
  readonly upload: boolean;
  readonly requiredScopes: readonly string[];
  readonly enterpriseEnabled: boolean;
  readonly enterpriseRequired: boolean;
}

export interface DouyinTokenSet {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly accessTokenExpiresAt: Date;
  readonly refreshTokenExpiresAt: Date;
  readonly openId: string;
  readonly scope: readonly string[];
}

export interface DouyinPublishInput {
  readonly accountId: string;
  readonly platformId: string;
  readonly openId: string;
  readonly accessToken: string;
  readonly authorizationScopes: readonly string[];
  readonly text: string;
  readonly videoId: string;
}

export interface DouyinVideoUploadInput {
  readonly accountId: string;
  readonly platformId: string;
  readonly openId: string;
  readonly accessToken: string;
  readonly authorizationScopes: readonly string[];
  readonly filename: string;
  readonly contentType: string;
  readonly data: Uint8Array;
}

export interface DouyinUploadAndPublishInput {
  readonly accountId: string;
  readonly platformId: string;
  readonly openId: string;
  readonly accessToken: string;
  readonly authorizationScopes: readonly string[];
  readonly text: string;
  readonly video: {
    readonly filename: string;
    readonly contentType: string;
    readonly data: Uint8Array;
  };
}

export interface DouyinVideoUploadResult {
  readonly accountId: string;
  readonly platformId: string;
  readonly status: 'success' | 'failed' | 'skipped';
  readonly assistedOnly: boolean;
  readonly videoId: string;
  readonly message: string;
  readonly errorCode: string;
  readonly errorMessage: string;
}

export interface DouyinPublishResult {
  readonly accountId: string;
  readonly platformId: string;
  readonly status: 'success' | 'failed' | 'skipped';
  readonly assistedOnly: boolean;
  readonly message: string;
  readonly platformPostId: string;
  readonly publishUrl: string;
  readonly errorCode: string;
  readonly errorMessage: string;
  readonly publishedAt: Date | null;
}

interface DouyinTokenData {
  readonly access_token?: string;
  readonly refresh_token?: string;
  readonly expires_in?: number;
  readonly refresh_expires_in?: number;
  readonly open_id?: string;
  readonly scope?: string;
  readonly error_code?: number;
  readonly description?: string;
  readonly desc?: string;
}

interface DouyinCreateVideoData {
  readonly item_id?: string;
  readonly error_code?: number;
  readonly description?: string;
  readonly desc?: string;
}

interface DouyinUploadVideoData {
  readonly video?: {
    readonly video_id?: string;
  };
  readonly video_id?: string;
  readonly error_code?: number;
  readonly description?: string;
  readonly desc?: string;
}

interface DouyinVideoData {
  readonly list?: Array<{
    readonly item_id?: string;
    readonly status?: string;
  }>;
  readonly error_code?: number;
  readonly description?: string;
  readonly desc?: string;
}

interface DouyinApiResponse<T extends object> {
  readonly data?: T;
  readonly error_code?: number;
  readonly description?: string;
  readonly message?: string;
}

const DOUYIN_OAUTH_BASE_URL = 'https://open.douyin.com';
const DOUYIN_API_BASE_URL = 'https://open.douyin.com';
const REQUIRED_PUBLISH_SCOPES = ['video.create'] as const;
const REQUIRED_UPLOAD_SCOPES = ['video.upload'] as const;
const ALLOWED_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/x-msvideo']);

export class DouyinPlatformAdapter {
  private readonly clientKey: string;
  private readonly clientSecret: string;
  private readonly redirectUri: string;
  private readonly scopes: readonly string[];
  private readonly enterpriseEnabled: boolean;
  private readonly oauthBaseUrl: string;
  private readonly apiBaseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: DouyinAdapterConfig) {
    this.clientKey = config.clientKey.trim();
    this.clientSecret = config.clientSecret.trim();
    this.redirectUri = config.redirectUri.trim();
    this.scopes = normalizeScopes(config.scopes);
    this.enterpriseEnabled = config.enterpriseEnabled === true;
    this.oauthBaseUrl = (config.oauthBaseUrl ?? DOUYIN_OAUTH_BASE_URL).replace(/\/+$/, '');
    this.apiBaseUrl = (config.apiBaseUrl ?? DOUYIN_API_BASE_URL).replace(/\/+$/, '');
    this.fetchImpl = config.fetch ?? fetch;
  }

  capabilities(): PlatformCapabilities {
    const missingEnv = [
      ...(this.clientKey ? [] : ['DOUYIN_CLIENT_KEY']),
      ...(this.clientSecret ? [] : ['DOUYIN_CLIENT_SECRET'])
    ];
    const configured = missingEnv.length === 0;
    const hasPublishScope = REQUIRED_PUBLISH_SCOPES.every((scope) => this.scopes.includes(scope));
    const hasUploadScope = REQUIRED_UPLOAD_SCOPES.every((scope) => this.scopes.includes(scope));
    const requiredScopes = ['user_info', ...REQUIRED_PUBLISH_SCOPES, ...REQUIRED_UPLOAD_SCOPES];
    const missingScopes = requiredScopes.filter((scope) => !this.scopes.includes(scope));
    const enabled = this.enterpriseEnabled && configured;

    return {
      platformCode: 'douyin',
      configured: enabled,
      assistedOnly: !enabled || missingScopes.length > 0,
      missingEnv,
      configuredScopes: this.scopes,
      missingScopes,
      callbackUrl: this.redirectUri,
      oauth: enabled,
      refresh: enabled,
      revoke: enabled,
      publish: enabled && hasPublishScope,
      upload: enabled && hasUploadScope,
      requiredScopes,
      enterpriseEnabled: this.enterpriseEnabled,
      enterpriseRequired: !this.enterpriseEnabled
    };
  }

  buildAuthorizationUrl(state: string): string {
    this.assertConfigured('build authorization URL');

    const url = new URL('/platform/oauth/connect', this.oauthBaseUrl);
    url.searchParams.set('client_key', this.clientKey);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', this.scopes.join(','));
    url.searchParams.set('redirect_uri', this.redirectUri);
    url.searchParams.set('state', state);
    return url.toString();
  }

  async exchangeCode(code: string): Promise<DouyinTokenSet> {
    this.assertConfigured('exchange authorization code');
    const data = await this.postForm<DouyinTokenData>('/oauth/access_token/', {
      client_key: this.clientKey,
      client_secret: this.clientSecret,
      code,
      grant_type: 'authorization_code'
    });

    return toTokenSet(data, 'Douyin OAuth code exchange failed');
  }

  async refresh(refreshToken: string): Promise<DouyinTokenSet> {
    this.assertConfigured('refresh token');
    const data = await this.postForm<DouyinTokenData>('/oauth/refresh_token/', {
      client_key: this.clientKey,
      grant_type: 'refresh_token',
      refresh_token: refreshToken
    });

    return toTokenSet(data, 'Douyin OAuth refresh failed');
  }

  async revoke(accessToken: string, openId: string): Promise<void> {
    this.assertConfigured('revoke token');
    await this.postForm<DouyinTokenData>('/oauth/revoke/', {
      client_key: this.clientKey,
      access_token: accessToken,
      open_id: openId
    });
  }

  async publish(input: DouyinPublishInput): Promise<DouyinPublishResult> {
    const capabilities = this.capabilities();

    if (!capabilities.enterpriseEnabled) {
      return skipped(input, 'DOUYIN_ENTERPRISE_REQUIRED', '抖音真实 OAuth/发布需要企业或个体工商户主体开通网站应用，当前已转为辅助发布。');
    }

    if (!capabilities.configured) {
      return skipped(input, 'DOUYIN_NOT_CONFIGURED', '抖音开放平台密钥未配置，已转为辅助发布。');
    }

    if (!hasRequiredScopes(input.authorizationScopes)) {
      return skipped(input, 'DOUYIN_SCOPE_REQUIRED', '抖音授权缺少 video.create 权限，已转为辅助发布。');
    }

    if (!input.videoId.trim()) {
      return skipped(input, 'DOUYIN_VIDEO_ASSET_REQUIRED', '缺少抖音开放平台 video_id，已转为辅助发布。');
    }

    try {
      const data = await this.postJson<DouyinCreateVideoData>(
        '/video/create/',
        {
          open_id: input.openId,
          video_id: input.videoId.trim(),
          text: input.text.slice(0, 2200)
        },
        input.accessToken
      );
      const platformPostId = data.item_id ?? '';

      if (!platformPostId) {
        throw new Error('Douyin publish response missing item_id');
      }

      return {
        accountId: input.accountId,
        platformId: input.platformId,
        status: 'success',
        assistedOnly: false,
        message: '抖音发布接口调用成功。',
        platformPostId,
        publishUrl: `https://www.douyin.com/video/${encodeURIComponent(platformPostId)}`,
        errorCode: '',
        errorMessage: '',
        publishedAt: new Date()
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown Douyin publish error';
      return {
        accountId: input.accountId,
        platformId: input.platformId,
        status: 'failed',
        assistedOnly: false,
        message,
        platformPostId: '',
        publishUrl: '',
        errorCode: 'DOUYIN_PUBLISH_FAILED',
        errorMessage: message,
        publishedAt: null
      };
    }
  }

  async uploadVideo(input: DouyinVideoUploadInput): Promise<DouyinVideoUploadResult> {
    const capabilities = this.capabilities();

    if (!capabilities.enterpriseEnabled) {
      return skippedUpload(input, 'DOUYIN_ENTERPRISE_REQUIRED', '抖音真实上传需要企业或个体工商户主体开通网站应用，当前已转为辅助发布。');
    }

    if (!capabilities.configured) {
      return skippedUpload(input, 'DOUYIN_NOT_CONFIGURED', '抖音开放平台密钥未配置，已转为辅助发布。');
    }

    if (!hasRequiredUploadScopes(input.authorizationScopes)) {
      return skippedUpload(input, 'DOUYIN_UPLOAD_SCOPE_REQUIRED', '抖音授权缺少 video.upload 权限，已转为辅助发布。');
    }

    const validationError = validateVideoFile(input);
    if (validationError) {
      return skippedUpload(input, validationError.errorCode, validationError.message);
    }

    try {
      const formData = new FormData();
      formData.set('open_id', input.openId);
      formData.set('video', new Blob([input.data], { type: input.contentType }), input.filename);

      const data = await this.postFormData<DouyinUploadVideoData>('/video/upload/', formData, input.accessToken);
      const videoId = data.video?.video_id ?? data.video_id ?? '';

      if (!videoId) {
        throw new Error('Douyin upload response missing video_id');
      }

      return {
        accountId: input.accountId,
        platformId: input.platformId,
        status: 'success',
        assistedOnly: false,
        videoId,
        message: '抖音视频上传成功。',
        errorCode: '',
        errorMessage: ''
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown Douyin upload error';
      return {
        accountId: input.accountId,
        platformId: input.platformId,
        status: 'failed',
        assistedOnly: false,
        videoId: '',
        message,
        errorCode: 'DOUYIN_UPLOAD_FAILED',
        errorMessage: message
      };
    }
  }

  async uploadAndPublish(input: DouyinUploadAndPublishInput): Promise<DouyinPublishResult> {
    const uploadResult = await this.uploadVideo({
      accountId: input.accountId,
      platformId: input.platformId,
      openId: input.openId,
      accessToken: input.accessToken,
      authorizationScopes: input.authorizationScopes,
      filename: input.video.filename,
      contentType: input.video.contentType,
      data: input.video.data
    });

    if (uploadResult.status !== 'success') {
      return {
        accountId: input.accountId,
        platformId: input.platformId,
        status: uploadResult.status,
        assistedOnly: uploadResult.assistedOnly,
        message: uploadResult.message,
        platformPostId: '',
        publishUrl: '',
        errorCode: uploadResult.errorCode,
        errorMessage: uploadResult.errorMessage,
        publishedAt: null
      };
    }

    const publishResult = await this.publish({
      accountId: input.accountId,
      platformId: input.platformId,
      openId: input.openId,
      accessToken: input.accessToken,
      authorizationScopes: input.authorizationScopes,
      text: input.text,
      videoId: uploadResult.videoId
    });

    if (publishResult.status === 'success') {
      await this.queryPublishResult(input.openId, input.accessToken, publishResult.platformPostId);
    }

    return publishResult;
  }

  private async postForm<T extends object>(path: string, body: Record<string, string>): Promise<T> {
    const response = await this.fetchImpl(`${this.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams(body)
    });

    return readDouyinResponse<T>(response, path);
  }

  private async postJson<T extends object>(path: string, body: object, accessToken: string): Promise<T> {
    const response = await this.fetchImpl(`${this.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'access-token': accessToken
      },
      body: JSON.stringify(body)
    });

    return readDouyinResponse<T>(response, path);
  }

  private async postFormData<T extends object>(path: string, body: FormData, accessToken: string): Promise<T> {
    const response = await this.fetchImpl(`${this.apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'access-token': accessToken
      },
      body
    });

    return readDouyinResponse<T>(response, path);
  }

  private async queryPublishResult(openId: string, accessToken: string, itemId: string): Promise<DouyinVideoData> {
    return this.postJson<DouyinVideoData>(
      '/video/data/',
      {
        open_id: openId,
        item_ids: [itemId]
      },
      accessToken
    );
  }

  private assertConfigured(action: string): void {
    const capabilities = this.capabilities();
    if (!capabilities.enterpriseEnabled) {
      throw new Error(`Douyin adapter cannot ${action}: enterprise website application is required`);
    }
    if (!capabilities.configured) {
      throw new Error(`Douyin adapter cannot ${action}: missing ${capabilities.missingEnv.join(', ')}`);
    }
  }
}

export function createDouyinPlatformAdapter(env: BackendEnv): DouyinPlatformAdapter {
  return new DouyinPlatformAdapter({
    clientKey: env.douyinClientKey,
    clientSecret: env.douyinClientSecret,
    redirectUri: `${env.apiBaseUrl.replace(/\/+$/, '')}/oauth/douyin/callback`,
    scopes: parseDouyinScopes(env.douyinAuthScopes),
    enterpriseEnabled: env.douyinEnterpriseEnabled
  });
}

export function parseDouyinScopes(value: string): string[] {
  return normalizeScopes(value.split(','));
}

function normalizeScopes(scopes: readonly string[]): string[] {
  return Array.from(new Set(scopes.map((scope) => scope.trim()).filter(Boolean)));
}

function hasRequiredScopes(scopes: readonly string[]): boolean {
  return REQUIRED_PUBLISH_SCOPES.every((scope) => scopes.includes(scope));
}

function hasRequiredUploadScopes(scopes: readonly string[]): boolean {
  return REQUIRED_UPLOAD_SCOPES.every((scope) => scopes.includes(scope));
}

function validateVideoFile(input: DouyinVideoUploadInput): { errorCode: string; message: string } | null {
  if (input.data.byteLength === 0) {
    return { errorCode: 'DOUYIN_VIDEO_FILE_REQUIRED', message: '缺少可上传的视频文件，已转为辅助发布。' };
  }

  if (!ALLOWED_VIDEO_MIME_TYPES.has(input.contentType)) {
    return { errorCode: 'DOUYIN_VIDEO_FORMAT_UNSUPPORTED', message: '视频格式不符合抖音上传要求，已转为辅助发布。' };
  }

  return null;
}

async function readDouyinResponse<T extends object>(response: Response, path: string): Promise<T> {
  const text = await response.text();
  let parsed: DouyinApiResponse<T>;

  try {
    parsed = JSON.parse(text) as DouyinApiResponse<T>;
  } catch (error) {
    throw new Error(`Douyin API response is not valid JSON. Path: ${path}. Detail: ${String(error)}`);
  }

  if (!response.ok) {
    throw new Error(`Douyin API request failed. Path: ${path}. Status: ${response.status}. Detail: ${text.slice(0, 500)}`);
  }

  const data = parsed.data;
  const dataError = data && 'error_code' in data && typeof data.error_code === 'number' ? data.error_code : 0;
  const rootError = typeof parsed.error_code === 'number' ? parsed.error_code : 0;
  const errorCode = dataError || rootError;

  if (errorCode) {
    const dataMessage = data && 'description' in data && typeof data.description === 'string' ? data.description : '';
    const dataDesc = data && 'desc' in data && typeof data.desc === 'string' ? data.desc : '';
    const message = dataMessage || dataDesc || parsed.description || parsed.message || 'Unknown Douyin API error';
    throw new Error(`Douyin API returned error. Path: ${path}. Code: ${errorCode}. Message: ${message}`);
  }

  if (!data) {
    throw new Error(`Douyin API response missing data. Path: ${path}`);
  }

  return data;
}

function toTokenSet(data: DouyinTokenData, context: string): DouyinTokenSet {
  if (!data.access_token || !data.refresh_token || !data.open_id) {
    throw new Error(`${context}: response missing access_token, refresh_token or open_id`);
  }

  const now = Date.now();
  const accessExpiresIn = typeof data.expires_in === 'number' && data.expires_in > 0 ? data.expires_in : 0;
  const refreshExpiresIn = typeof data.refresh_expires_in === 'number' && data.refresh_expires_in > 0 ? data.refresh_expires_in : 0;

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    accessTokenExpiresAt: new Date(now + accessExpiresIn * 1000),
    refreshTokenExpiresAt: new Date(now + refreshExpiresIn * 1000),
    openId: data.open_id,
    scope: parseDouyinScopes(data.scope ?? '')
  };
}

function skipped(input: DouyinPublishInput, errorCode: string, message: string): DouyinPublishResult {
  return {
    accountId: input.accountId,
    platformId: input.platformId,
    status: 'skipped',
    assistedOnly: true,
    message,
    platformPostId: '',
    publishUrl: '',
    errorCode,
    errorMessage: message,
    publishedAt: null
  };
}

function skippedUpload(input: DouyinVideoUploadInput, errorCode: string, message: string): DouyinVideoUploadResult {
  return {
    accountId: input.accountId,
    platformId: input.platformId,
    status: 'skipped',
    assistedOnly: true,
    videoId: '',
    message,
    errorCode,
    errorMessage: message
  };
}
