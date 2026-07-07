import type { AccountAuthState } from '../types';
import type { OAuthCapabilities } from './oauthService';

export type DouyinAccountCapabilityLabel = '未授权' | '已授权' | '授权已失效' | '暂未开放授权' | '辅助发布可用' | '检查中';

export function resolveDouyinAccountCapabilityLabel(input: {
  isDouyin: boolean;
  auth: AccountAuthState;
  tokenExpired: boolean;
  capability?: OAuthCapabilities;
}): DouyinAccountCapabilityLabel {
  if (input.tokenExpired) return '授权已失效';
  if (input.auth.status === 'authorized') return '已授权';
  if (!input.isDouyin) return '辅助发布可用';
  if (!input.capability) return '检查中';
  if (!input.capability.configured || input.capability.enterpriseRequired || input.capability.assistedOnly || input.capability.missingScopes?.length) {
    return '辅助发布可用';
  }
  return '未授权';
}

export function douyinCapabilityBadgeClass(label: DouyinAccountCapabilityLabel): string {
  if (label === '已授权' || label === '辅助发布可用') return 'badge-green';
  if (label === '检查中' || label === '未授权') return 'badge-yellow';
  if (label === '暂未开放授权' || label === '授权已失效') return 'badge-orange';
  return 'badge-gray';
}
