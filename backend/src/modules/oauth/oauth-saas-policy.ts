import type { PlatformCapabilities } from '../douyin/douyin-platform-adapter.js';

const SENSITIVE_PUBLIC_KEYS = [
  'clientsecret',
  'client_secret',
  'douyin_client_secret',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'encryptedaccesstoken',
  'encryptedrefreshtoken',
  'cookie',
  'session',
  'password'
];

export function resolveDouyinDiagnosticStatus(capabilities: PlatformCapabilities): string {
  if (capabilities.enterpriseRequired) return '待企业主体开通';
  if (!capabilities.configured) return '平台未配置';
  if (capabilities.assistedOnly || capabilities.missingScopes.length > 0) return '仅辅助发布';
  return '可绑定';
}

export function resolveDouyinDiagnosticMessage(capabilities: PlatformCapabilities): string {
  if (capabilities.enterpriseRequired) {
    return '当前个人主体无法创建网站应用，抖音真实 OAuth/发布暂不可用。企业或个体工商户主体开通后，可启用现有 Douyin Adapter。当前阶段请使用辅助发布。';
  }

  if (!capabilities.configured) {
    return `平台方还没有配置抖音开放平台应用：${capabilities.missingEnv.join('、')}。请平台管理员运行 setup-douyin-env.ps1。`;
  }

  if (capabilities.missingScopes.length > 0) {
    return `平台应用当前缺少权限：${capabilities.missingScopes.join('、')}。缺少上传或发布权限时只能辅助发布。`;
  }

  return '抖音平台应用已配置，普通用户可以点击“绑定抖音账号”跳转到抖音官方授权页。';
}

export function assertNoSensitivePublicFields(payload: unknown): void {
  assertNoSensitiveKeys(payload);
}

function assertNoSensitiveKeys(value: unknown): void {
  if (!value || typeof value !== 'object') return;

  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoSensitiveKeys(item);
    }
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if (SENSITIVE_PUBLIC_KEYS.includes(key.toLowerCase())) {
      throw new Error(`Public OAuth payload leaked sensitive field: ${key}`);
    }
    assertNoSensitiveKeys(child);
  }
}
