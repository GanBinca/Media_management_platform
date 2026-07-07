import { BarChart3, Edit3, ExternalLink, FileText, KeyRound, RefreshCw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ACCOUNT_STATUS_LABELS, type Account, type AccountGroup, type Content } from '../../types';
import { ButtonSpinner } from '../../context/FeedbackContext';
import { isTokenExpired } from '../../services/accountAuthService';
import { douyinCapabilityBadgeClass, resolveDouyinAccountCapabilityLabel } from '../../services/douyinAccountStatus';
import type { OAuthCapabilities } from '../../services/oauthService';
import { daysBetween, formatDateTime } from '../../utils/date';
import { formatNumber } from '../../utils/format';

interface AccountCardProps {
  account: Account;
  relatedContents: Content[];
  totalViews: number;
  weekViews: number;
  weekGrowth: number;
  monthPublished: number;
  lastPublishedAt: string;
  groups?: AccountGroup[];
  selected?: boolean;
  authing?: boolean;
  oauthCapability?: OAuthCapabilities;
  onSelect?: (accountId: string, selected: boolean) => void;
  onLogin?: (account: Account) => void;
  onRefresh?: (account: Account) => void;
  onRevoke?: (account: Account) => void;
  onSync?: (account: Account) => void;
  syncLoading?: boolean;
  detailState?: Record<string, unknown>;
  onOpenDetail?: (account: Account) => void;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
}

export function AccountCard({
  account,
  weekViews,
  weekGrowth,
  lastPublishedAt,
  groups = [],
  selected = false,
  authing = false,
  oauthCapability,
  onSelect,
  onLogin,
  onRefresh,
  onRevoke,
  onSync,
  syncLoading = false,
  detailState,
  onOpenDetail,
  onEdit,
  onDelete
}: AccountCardProps) {
  const accountGroups = groups.filter((group) => account.groupIds.includes(group.id));
  const tokenExpired = account.auth.status === 'authorized' && isTokenExpired(account.auth);
  const noRecentPublish = !lastPublishedAt || daysBetween(lastPublishedAt) >= 14;
  return (
    <article className={`account-card ${selected ? 'account-card-selected' : ''}`} data-account-id={account.id}>
      <div className="account-card-head">
        {onSelect ? (
          <label className="account-select-check" aria-label={`选择${account.name}`}>
            <input type="checkbox" checked={selected} onChange={(event) => onSelect(account.id, event.target.checked)} />
          </label>
        ) : null}
        <div>
          <span>{account.platform}</span>
          <h2>{account.name}</h2>
        </div>
        <div className="row-actions">
          <button className="icon-button" type="button" onClick={() => onEdit(account)} aria-label="编辑账号">
            <Edit3 size={16} />
          </button>
          <button className="icon-button danger" type="button" onClick={() => onDelete(account)} aria-label="删除账号">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="tag-list">
        <span className={`badge ${account.status === 'active' ? 'badge-green' : account.status === 'paused' ? 'badge-yellow' : 'badge-gray'}`}>
          {ACCOUNT_STATUS_LABELS[account.status]}
        </span>
        <span className={`badge ${authBadgeClass(account, tokenExpired)}`}>{authLabel(account, tokenExpired)}</span>
        {account.owner ? <span className="badge badge-blue">负责人：{account.owner}</span> : null}
        {accountGroups.map((group) => (
          <span key={group.id} className="badge badge-gray">
            {group.name}
          </span>
        ))}
        {!accountGroups.length ? <span className="badge badge-yellow">未分组</span> : null}
      </div>
      <p className="account-positioning-line">{account.positioning || '尚未填写账号定位。'}</p>
      <div className="account-compact-metrics">
        <span>
          <small>最近发布</small>
          <strong>{formatDateTime(lastPublishedAt, '暂无记录')}</strong>
        </span>
        <span>
          <small>近 7 日播放/阅读</small>
          <strong>{formatNumber(weekViews)}</strong>
        </span>
        <span>
          <small>近 7 日涨粉</small>
          <strong>+{formatNumber(weekGrowth)}</strong>
        </span>
        <span className={tokenExpired || noRecentPublish ? 'account-ops-warning' : ''}>
          <small>经营状态</small>
          <strong>{tokenExpired ? '授权已失效' : noRecentPublish ? '长期未发布' : '正常运营'}</strong>
        </span>
      </div>
      {(account.auth.tokenExpiresAt || account.auth.lastError) ? (
        <div className="account-auth-summary account-auth-summary-compact">
          {account.auth.tokenExpiresAt ? <span>授权有效至：{formatDateTime(account.auth.tokenExpiresAt)}</span> : null}
          {account.auth.lastError ? <span className="danger-text">{account.auth.lastError}</span> : null}
        </div>
      ) : null}
      <div className="row-actions account-card-actions">
        <span className={`badge ${capabilityBadgeClass(account, oauthCapability)}`}>
          {capabilityLabel(account, oauthCapability)}
        </span>
        <button className="secondary-button" type="button" disabled={authing} onClick={() => onLogin?.(account)}>
          <KeyRound size={15} />
          {authing ? '授权中...' : account.auth.status === 'authorized' ? '重新授权' : `${account.platform}授权`}
        </button>
        {account.auth.status === 'authorized' ? (
          <button className="secondary-button" type="button" disabled={authing} onClick={() => onRefresh?.(account)}>
            <RefreshCw size={15} />
            刷新
          </button>
        ) : null}
        {account.auth.status === 'authorized' ? (
          <button className="secondary-button danger-text" type="button" disabled={authing} onClick={() => onRevoke?.(account)}>
            撤销授权
          </button>
        ) : null}
        {onSync ? (
          <button className="secondary-button" type="button" disabled={syncLoading} onClick={() => onSync(account)}>
            {syncLoading ? <ButtonSpinner /> : <RefreshCw size={15} />}
            同步数据
          </button>
        ) : null}
        <Link className="secondary-button" to={`/accounts/${account.id}`} state={detailState} onClick={() => onOpenDetail?.(account)}>
          <FileText size={15} />
          查看详情
        </Link>
        <Link className="secondary-button" to={`/analytics?accountId=${encodeURIComponent(account.id)}`}>
          <BarChart3 size={15} />
          查看数据
        </Link>
        {account.profileUrl ? (
          <a className="secondary-button" href={account.profileUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={15} />
            主页
          </a>
        ) : null}
      </div>
    </article>
  );
}

function resolveAccountPlatformCode(account: Account) {
  const rawValue = `${account.platformId} ${account.platform}`.toLowerCase();
  if (rawValue.includes('douyin') || rawValue.includes('抖音')) return 'douyin';
  return account.platformId;
}

function capabilityLabel(account: Account, capability: OAuthCapabilities | undefined) {
  return resolveDouyinAccountCapabilityLabel({
    isDouyin: resolveAccountPlatformCode(account) === 'douyin',
    auth: account.auth,
    tokenExpired: isTokenExpired(account.auth),
    capability
  });
}

function capabilityBadgeClass(account: Account, capability: OAuthCapabilities | undefined) {
  return douyinCapabilityBadgeClass(capabilityLabel(account, capability));
}

function authLabel(account: Account, tokenExpired: boolean) {
  if (tokenExpired) return '授权已失效';
  if (account.auth.status === 'authorized') return '已授权';
  if (account.auth.status === 'credential_saved') return '未授权';
  if (account.auth.status === 'pending_2fa') return '等待授权';
  if (account.auth.status === 'failed') return '暂未开放授权';
  return '未授权';
}

function authBadgeClass(account: Account, tokenExpired: boolean) {
  if (tokenExpired) return 'badge-orange';
  if (account.auth.status === 'authorized') return 'badge-green';
  if (account.auth.status === 'credential_saved') return 'badge-blue';
  if (account.auth.status === 'pending_2fa') return 'badge-yellow';
  if (account.auth.status === 'failed') return 'badge-orange';
  return 'badge-gray';
}
