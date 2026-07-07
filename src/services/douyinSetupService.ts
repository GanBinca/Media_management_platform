import { apiClientConfig } from './apiClient';

interface ApiResponse<T> {
  ok: boolean;
  data: T;
  message?: string;
}

export interface DouyinDiagnostics {
  platformCode: string;
  configured: boolean;
  assistedOnly: boolean;
  missingEnv: string[];
  configuredScopes: string[];
  missingScopes: string[];
  callbackUrl: string;
  oauth: boolean;
  refresh: boolean;
  revoke: boolean;
  publish: boolean;
  upload: boolean;
  requiredScopes: string[];
  enterpriseEnabled: boolean;
  enterpriseRequired: boolean;
  status: string;
  message: string;
  canGenerateAuthorizationUrl: boolean;
  authorizationUrlPreview: string;
}

export interface DouyinSetupCheckResult {
  frontendUseMock: boolean;
  frontendApiBaseUrl: string;
  backendHealthOk: boolean;
  backendHealthMessage: string;
  diagnostics: DouyinDiagnostics | null;
  diagnosticsMessage: string;
  callbackUrl: string;
  nextSteps: string[];
}

const DEFAULT_BACKEND_ORIGIN = 'http://localhost:3000';

export async function runDouyinSetupCheck(): Promise<DouyinSetupCheckResult> {
  const frontendApiBaseUrl = apiClientConfig.baseUrl.trim();
  const backendOrigin = resolveBackendOrigin(frontendApiBaseUrl);
  const backendHealth = await checkBackendHealth(backendOrigin);
  const diagnostics = frontendApiBaseUrl ? await loadDouyinDiagnostics(frontendApiBaseUrl) : null;
  const diagnosticsMessage = frontendApiBaseUrl
    ? diagnostics
      ? diagnostics.message
      : '前端能看到后端地址，但读取抖音配置失败。请确认后端已经启动。'
    : '前端还不知道后端地址，请让平台管理员运行 setup-douyin-env.ps1 或检查根目录 .env。';

  const result: DouyinSetupCheckResult = {
    frontendUseMock: apiClientConfig.useMock,
    frontendApiBaseUrl,
    backendHealthOk: backendHealth.ok,
    backendHealthMessage: backendHealth.message,
    diagnostics,
    diagnosticsMessage,
    callbackUrl: diagnostics?.callbackUrl ?? `${backendOrigin}/oauth/douyin/callback`,
    nextSteps: []
  };

  return {
    ...result,
    nextSteps: buildNextSteps(result)
  };
}

export function resolveDouyinHumanStatus(result: DouyinSetupCheckResult): string {
  const diagnostics = result.diagnostics;

  if (diagnostics?.enterpriseRequired) return '待企业主体开通';
  if (!result.frontendApiBaseUrl) return '平台未配置';
  if (!result.backendHealthOk) return '平台未配置';
  if (!diagnostics) return '平台未配置';
  if (!diagnostics.configured) return '平台未配置';
  if (diagnostics.assistedOnly || diagnostics.missingScopes.length > 0) return '仅辅助发布';
  return '可绑定';
}

async function checkBackendHealth(backendOrigin: string): Promise<{ ok: boolean; message: string }> {
  try {
    const response = await fetch(`${backendOrigin.replace(/\/+$/, '')}/health`, {
      headers: {
        Accept: 'application/json'
      }
    });

    if (!response.ok) {
      return { ok: false, message: `后端返回了 ${response.status}，请确认后端服务是否正常。` };
    }

    return { ok: true, message: '后端已经启动。' };
  } catch (error) {
    return {
      ok: false,
      message: `后端没有响应。请先启动后端服务，或检查地址 ${backendOrigin}。`
    };
  }
}

async function loadDouyinDiagnostics(baseUrl: string): Promise<DouyinDiagnostics | null> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/oauth/douyin/diagnostics`, {
      headers: {
        Accept: 'application/json'
      }
    });

    if (!response.ok) return null;
    const payload = (await response.json()) as ApiResponse<DouyinDiagnostics>;
    return payload.data;
  } catch {
    return null;
  }
}

function resolveBackendOrigin(apiBaseUrl: string): string {
  if (!apiBaseUrl) return DEFAULT_BACKEND_ORIGIN;

  try {
    const url = new URL(apiBaseUrl);
    return url.origin;
  } catch {
    return DEFAULT_BACKEND_ORIGIN;
  }
}

function buildNextSteps(result: Omit<DouyinSetupCheckResult, 'nextSteps'>): string[] {
  const steps: string[] = [];
  const diagnostics = result.diagnostics;

  if (diagnostics?.enterpriseRequired) {
    steps.push('当前个人主体无法创建网站应用，抖音真实 OAuth/发布暂不可用。当前阶段请使用辅助发布：复制文案、打开抖音创作者后台、发布后手动标记已发布。');
    return steps;
  }

  if (!result.frontendApiBaseUrl) {
    steps.push('请平台管理员运行 setup-douyin-env.ps1，让前端知道后端地址。');
  }

  if (result.frontendUseMock) {
    steps.push('请平台管理员把根目录 .env 里的 VITE_USE_MOCK 设置为 false。脚本会自动帮忙写。');
  }

  if (!result.backendHealthOk) {
    steps.push('启动后端服务：进入 backend 后运行 npm run dev。');
  }

  if (diagnostics?.missingEnv.includes('DOUYIN_CLIENT_KEY')) {
    steps.push('平台方还没有配置抖音开放平台应用编号，请平台管理员从抖音开放平台应用总览复制。');
  }

  if (diagnostics?.missingEnv.includes('DOUYIN_CLIENT_SECRET')) {
    steps.push('平台方还没有配置抖音开放平台应用密钥，请平台管理员写入服务端 .env，不要发到聊天或 Git。');
  }

  for (const scope of diagnostics?.missingScopes ?? []) {
    steps.push(`平台应用当前缺少 ${scope} 权限，请平台管理员在抖音开放平台申请或确认。`);
  }

  if (diagnostics?.callbackUrl) {
    steps.push('请平台管理员把页面显示的 callback URL 复制到抖音开放平台的授权回调地址。');
  }

  if (!steps.length) {
    steps.push('平台配置看起来已经就绪。普通用户下一步只需要在账号矩阵点击“绑定抖音账号”，去抖音官方页面登录/扫码确认。');
  }

  return steps;
}
