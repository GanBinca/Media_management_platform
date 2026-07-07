import {
  BarChart3,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FolderPlus,
  KeyRound,
  Layers3,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload
} from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AccountForm } from '../components/AccountForm';
import { AccountCard } from '../components/accounts/AccountCard';
import { AccountGroupManager } from '../components/accounts/AccountGroupManager';
import { AccountImportDialog, type AccountImportRow } from '../components/accounts/AccountImportDialog';
import { AccountStatsPanel } from '../components/accounts/AccountStatsPanel';
import { FilterChoiceGroup, type FilterChoiceOption } from '../components/FilterChoiceGroup';
import { PageHeader } from '../components/PageHeader';
import { useAppData } from '../context/AppDataContext';
import { ButtonSpinner, useFeedback } from '../context/FeedbackContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import { emptyAuthState, isTokenExpired } from '../services/accountAuthService';
import { douyinCapabilityBadgeClass, resolveDouyinAccountCapabilityLabel } from '../services/douyinAccountStatus';
import {
  buildOAuthSuccessAuthState,
  isPlatformAuthorizationUnavailable,
  loadOAuthCapabilities,
  refreshAccountOAuth,
  revokeAccountOAuth,
  startAccountOAuth,
  type OAuthCapabilities
} from '../services/oauthService';
import { canUseBackendSync, createSyncJob, loadBackendMetrics, loadSyncJobs } from '../services/syncService';
import {
  ACCOUNT_STATUSES,
  ACCOUNT_STATUS_LABELS,
  type Account,
  type AccountGroup,
  type AccountInput,
  type AccountStatus,
  type Content,
  type Material,
  type Metric,
  type PublishJob,
  type SyncJob
} from '../types';
import { loadAccountListSnapshot, restoreAccountListPosition, saveAccountListSnapshot, type AccountListFilters } from '../utils/accountListNavigation';
import { daysBetween, formatDateTime } from '../utils/date';
import { formatNumber } from '../utils/format';

type AccountSort = 'followersDesc' | 'viewsDesc' | 'growthDesc' | 'monthPublishedDesc' | 'nameAsc';
type GroupFilter = '全部' | '未分组' | string;
type AccountViewMode = 'list' | 'card';

interface AccountListItem {
  account: Account;
  relatedContents: Content[];
  totalViews: number;
  weekViews: number;
  weekGrowth: number;
  monthPublished: number;
  lastPublishedAt: string;
  groupNames: string[];
}

export function AccountsPage() {
  const location = useLocation();
  const feedback = useFeedback();
  const { preference } = useUserPreference();
  const filterNavigationMode = preference.filterNavigationModes.accounts;
  const currentListPath = `${location.pathname}${location.search}`;
  const navigationState = location.state as { restoreAccountList?: boolean; highlightId?: string } | null;
  const savedSnapshot = navigationState?.restoreAccountList ? loadAccountListSnapshot() : null;
  const savedFilters = savedSnapshot?.path === currentListPath ? savedSnapshot.filters : null;
  const {
    data,
    addAccount,
    addAccounts,
    updateAccount,
    deleteAccount,
    deleteAccounts,
    addAccountGroup,
    updateAccountGroup,
    deleteAccountGroup,
    addAccountsToGroup
  } = useAppData();
  const [query, setQuery] = useState(savedFilters?.query ?? '');
  const [platformId, setPlatformId] = useState(savedFilters?.platformId ?? '全部');
  const [groupId, setGroupId] = useState<GroupFilter>(savedFilters?.groupId ?? '全部');
  const [status, setStatus] = useState<'全部' | AccountStatus>((savedFilters?.status as '全部' | AccountStatus | undefined) ?? '全部');
  const [sortBy, setSortBy] = useState<AccountSort>((savedFilters?.sortBy as AccountSort | undefined) ?? 'followersDesc');
  const viewMode = preference.contentDisplayModes.accounts as AccountViewMode;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkGroupId, setBulkGroupId] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [importing, setImporting] = useState(false);
  const [managingGroups, setManagingGroups] = useState(false);
  const [authingId, setAuthingId] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [handledOAuthSearch, setHandledOAuthSearch] = useState('');
  const [backendMetrics, setBackendMetrics] = useState<Metric[]>([]);
  const [syncJobs, setSyncJobs] = useState<SyncJob[]>([]);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [oauthCapabilities, setOAuthCapabilities] = useState<Record<string, OAuthCapabilities>>({});
  const accountMetrics = backendMetrics.length ? backendMetrics : data.metrics;
  const latestSyncJob = syncJobs[0] ?? null;

  const accountRows = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return data.accounts
      .map<AccountListItem>((account) => {
        const relatedContents = data.contents.filter((content) => content.accountIds.includes(account.id));
        const metrics = accountMetrics.filter((metric) => metric.accountId === account.id);
        const totalViews = metrics.reduce((sum, metric) => sum + metric.views, 0);
        const weekViews = metrics
          .filter((metric) => isLastDays(metric.recordedAt, 7))
          .reduce((sum, metric) => sum + metric.views, 0);
        const weekGrowth = metrics
          .filter((metric) => isLastDays(metric.recordedAt, 7))
          .reduce((sum, metric) => sum + metric.followersGained, 0);
        const monthPublished = relatedContents.filter((content) => isThisMonth(content.actualPublishAt || content.plannedPublishAt)).length;
        const lastPublishedAt = relatedContents
          .map((content) => content.actualPublishAt || content.plannedPublishAt)
          .filter(Boolean)
          .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] ?? '';
        const groupNames = getAccountGroups(account, data.accountGroups).map((group) => group.name);
        return { account, relatedContents, totalViews, weekViews, weekGrowth, monthPublished, lastPublishedAt, groupNames };
      })
      .filter(({ account, relatedContents, groupNames }) => {
        const matchPlatform = platformId === '全部' || account.platformId === platformId;
        const matchGroup =
          groupId === '全部' ||
          (groupId === '未分组' ? account.groupIds.length === 0 : account.groupIds.includes(groupId));
        const matchStatus = status === '全部' || account.status === status;
        const matchKeyword =
          !keyword ||
          account.name.toLowerCase().includes(keyword) ||
          account.platform.toLowerCase().includes(keyword) ||
          account.positioning.toLowerCase().includes(keyword) ||
          account.owner.toLowerCase().includes(keyword) ||
          account.remark.toLowerCase().includes(keyword) ||
          groupNames.join(',').toLowerCase().includes(keyword) ||
          relatedContents.some((content) => content.title.toLowerCase().includes(keyword));
        return matchPlatform && matchGroup && matchStatus && matchKeyword;
      })
      .sort((a, b) => sortAccountRows(a, b, sortBy));
  }, [accountMetrics, data.accountGroups, data.accounts, data.contents, groupId, platformId, query, sortBy, status]);

  const visibleAccountIds = new Set(accountRows.map(({ account }) => account.id));
  const visibleMetrics = accountMetrics.filter((metric) => visibleAccountIds.has(metric.accountId));
  const selectedSet = new Set(selectedIds);
  const allVisibleSelected = accountRows.length > 0 && accountRows.every(({ account }) => selectedSet.has(account.id));
  const accountListFilters: AccountListFilters = {
    query,
    platformId,
    groupId,
    status,
    sortBy,
    page: savedFilters?.page ?? 1
  };
  const platformOptions: FilterChoiceOption<string>[] = [
    { value: '全部', label: '全部平台' },
    ...data.platforms.map((platform) => ({ value: platform.id, label: platform.name }))
  ];
  const groupOptions: FilterChoiceOption<GroupFilter>[] = [
    { value: '全部', label: '全部分组' },
    { value: '未分组', label: '未分组' },
    ...data.accountGroups.map((group) => ({ value: group.id, label: group.name }))
  ];
  const statusOptions: FilterChoiceOption<'全部' | AccountStatus>[] = [
    { value: '全部', label: '全部状态' },
    ...ACCOUNT_STATUSES.map((item) => ({ value: item, label: ACCOUNT_STATUS_LABELS[item] }))
  ];
  const sortOptions: FilterChoiceOption<AccountSort>[] = [
    { value: 'followersDesc', label: '按粉丝数排序' },
    { value: 'viewsDesc', label: '按播放/阅读排序' },
    { value: 'growthDesc', label: '按本周涨粉排序' },
    { value: 'monthPublishedDesc', label: '按本月发布排序' },
    { value: 'nameAsc', label: '按账号名称排序' }
  ];

  useLayoutEffect(() => {
    if (!navigationState?.restoreAccountList) return;
    return restoreAccountListPosition(currentListPath, navigationState.highlightId);
  }, [accountRows.length, currentListPath, navigationState?.highlightId, navigationState?.restoreAccountList]);

  const rememberAccountListPosition = (accountId: string) => {
    saveAccountListSnapshot({
      path: currentListPath,
      scrollY: window.scrollY,
      highlightId: accountId,
      filters: accountListFilters
    });
  };

  const accountDetailState = (accountId: string) => ({
    from: currentListPath,
    restoreAccountList: true,
    highlightId: accountId
  });

  useEffect(() => {
    if (!location.search || handledOAuthSearch === location.search) return;

    const params = new URLSearchParams(location.search);
    const accountId = params.get('oauthAccountId') ?? '';
    const statusValue = params.get('oauthStatus') ?? '';
    const expiresAt = params.get('oauthExpiresAt') ?? '';
    const refreshedAt = params.get('oauthRefreshedAt') ?? new Date().toISOString();
    const platformName = params.get('oauthPlatform') ?? '目标平台';

    if (!accountId) return;

    if (statusValue === 'success') {
      updateAccount(accountId, {
        auth: buildOAuthSuccessAuthState(expiresAt, refreshedAt)
      });
      setAuthMessage(`${platformName} 授权成功。你现在可以在内容生产中选择该账号。`);
      feedback.success('授权成功', `${platformName} 账号已完成授权。`);
      window.setTimeout(() => highlightAccount(accountId), 30);
    } else {
      updateAccount(accountId, {
        auth: {
          status: 'failed',
          accessToken: '',
          refreshToken: '',
          tokenExpiresAt: '',
          lastLoginAt: '',
          lastError: 'OAuth 授权失败，请重新授权。'
        }
      });
      setAuthMessage('授权未完成，请稍后重新发起授权。');
      feedback.error('授权未完成', '请稍后重新发起授权。');
    }

    setHandledOAuthSearch(location.search);
  }, [feedback, handledOAuthSearch, location.search, updateAccount]);

  useEffect(() => {
    void refreshAccountSyncState(false);
  }, []);

  useEffect(() => {
    if (!data.accounts.some((account) => resolveAccountPlatformCode(account) === 'douyin')) return;

    let cancelled = false;
    loadOAuthCapabilities('douyin')
      .then((capabilities) => {
        if (!cancelled) {
          setOAuthCapabilities((current) => ({ ...current, douyin: capabilities }));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setOAuthCapabilities((current) => ({
            ...current,
            douyin: {
              platformCode: 'douyin',
              configured: false,
              assistedOnly: true,
              missingEnv: [],
              oauth: false,
              refresh: false,
              revoke: false,
              publish: false,
              upload: false,
              requiredScopes: [],
              enterpriseEnabled: false,
              enterpriseRequired: true
            }
          }));
          setAuthMessage('官方授权暂未开放，请先使用辅助发布。');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [data.accounts]);

  const refreshAccountSyncState = async (showMessage: boolean) => {
    if (!canUseBackendSync()) {
      if (showMessage) setSyncMessage('当前账号指标来自本地演示数据。');
      return;
    }

    setSyncLoading(true);
    try {
      const [metrics, jobs] = await Promise.all([loadBackendMetrics(), loadSyncJobs()]);
      setBackendMetrics(metrics);
      setSyncJobs(jobs);
      if (showMessage) {
        setSyncMessage(metrics.length ? `已读取服务端同步指标 ${metrics.length} 条。` : '暂未产生新的同步指标。');
      }
    } catch (error) {
      setSyncMessage(error instanceof Error ? error.message : '读取同步状态失败。');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleRunAccountSync = async (targetAccountId = '') => {
    if (!canUseBackendSync()) {
      setSyncMessage('当前使用本地演示数据，暂不能自动同步平台指标。');
      feedback.warning('暂不能自动同步', '你仍然可以手动记录发布结果和复盘数据。');
      return;
    }

    const targetAccountIds = targetAccountId ? [targetAccountId] : selectedIds.length ? selectedIds : [];
    const targetPlatformId = platformId !== '全部' ? platformId : '';

    if (!targetAccountIds.length && !targetPlatformId) {
      setSyncMessage('请选择账号，或先筛选一个平台后再同步。');
      feedback.warning('请选择同步对象', '可以勾选账号，或先筛选一个平台后再同步。');
      return;
    }

    setSyncLoading(true);
    setSyncMessage('');
    try {
      if (targetAccountIds.length) {
        await Promise.all(targetAccountIds.map((id) => createSyncJob({ dimension: 'account', accountId: id })));
      } else {
        await createSyncJob({ dimension: 'platform', platformId: targetPlatformId });
      }
      const [metrics, jobs] = await Promise.all([loadBackendMetrics(), loadSyncJobs()]);
      setBackendMetrics(metrics);
      setSyncJobs(jobs);
      setSyncMessage('同步任务已完成，账号矩阵已读取最新指标。');
      feedback.success('同步完成', '账号矩阵已读取最新指标。');
      targetAccountIds.forEach(highlightAccount);
    } catch (error) {
      const message = error instanceof Error ? error.message : '创建同步任务失败。';
      setSyncMessage(message);
      feedback.error('同步失败', message);
    } finally {
      setSyncLoading(false);
    }
  };

  const setAccountSelected = (accountId: string, selected: boolean) => {
    setSelectedIds((current) => (selected ? uniqueStrings([...current, accountId]) : current.filter((id) => id !== accountId)));
  };

  const toggleSelectAll = () => {
    setSelectedIds(allVisibleSelected ? [] : accountRows.map(({ account }) => account.id));
  };

  const handleDelete = async (account: Account) => {
    const impact = getAccountDeleteImpact([account.id], data.contents, data.publishJobs, data.materials);
    const confirmed = await feedback.confirm({
      title: `删除账号「${account.platform}/${account.name}」？`,
      description: impact.contentCount
        ? '该账号存在关联内容。删除后这些内容会变为未绑定账号，发布和复盘记录会保留。'
        : '该账号暂无关联内容，删除后仍可通过重新新增恢复基本信息。',
      details: [
        { label: '关联内容数', value: impact.contentCount },
        { label: '发布任务数', value: impact.publishJobCount },
        { label: '素材关联数', value: impact.materialCount }
      ],
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteAccount(account.id);
    setSelectedIds((current) => current.filter((id) => id !== account.id));
    feedback.success('删除成功', `账号「${account.name}」已删除，关联内容已转为未绑定账号。`);
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    const impact = getAccountDeleteImpact(selectedIds, data.contents, data.publishJobs, data.materials);
    const confirmed = await feedback.confirm({
      title: `批量删除 ${selectedIds.length} 个账号？`,
      description: impact.contentCount
        ? '所选账号存在关联内容。删除后这些内容将变为未绑定账号或后续可手动归档。'
        : '所选账号暂无关联内容。',
      details: [
        { label: '关联内容数', value: impact.contentCount },
        { label: '发布任务数', value: impact.publishJobCount },
        { label: '素材关联数', value: impact.materialCount }
      ],
      confirmLabel: '批量删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    deleteAccounts(selectedIds);
    setSelectedIds([]);
    feedback.success('批量删除成功', `已删除 ${selectedIds.length} 个账号。`);
  };

  const handleBulkAddToGroup = () => {
    if (!selectedIds.length || !bulkGroupId) return;
    addAccountsToGroup(selectedIds, bulkGroupId);
    selectedIds.forEach(highlightAccount);
    feedback.success('已加入分组', `${selectedIds.length} 个账号已加入所选分组。`);
    setSelectedIds([]);
    setBulkGroupId('');
  };

  const handleImport = (rows: AccountImportRow[]) => {
    const groupMap = new Map(data.accountGroups.map((group) => [group.name.trim().toLowerCase(), group]));
    const createdGroups: AccountGroup[] = [];
    const inputs = rows.map<AccountInput>((row) => {
      const groupIds = row.groupNames.map((name) => {
        const key = name.trim().toLowerCase();
        const existing = groupMap.get(key);
        if (existing) return existing.id;
        const created = addAccountGroup({ name: name.trim(), description: '由批量导入自动创建', accountIds: [] });
        groupMap.set(key, created);
        createdGroups.push(created);
        return created.id;
      });
      return {
        platform: row.platform,
        platformId: createPlatformId(row.platform),
        name: row.name,
        positioning: row.positioning,
        profileUrl: '',
        followers: row.followers,
        owner: row.owner,
        status: 'active',
        groupIds,
        credential: null,
        auth: emptyAuthState(),
        remark: createdGroups.length ? '由批量导入创建' : ''
      };
    });
    addAccounts(inputs);
    setImporting(false);
    feedback.success('导入完成', `已导入 ${inputs.length} 个账号，重复账号已在预览阶段跳过。`);
  };

  const exportCsv = () => {
    const csv = buildAccountsCsv(accountRows, data.accountGroups);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `账号矩阵-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    feedback.success('导出成功', '当前账号列表已导出为 CSV。');
  };

  const handleOAuthAuthorize = async (account: Account) => {
    setAuthingId(account.id);
    setAuthMessage('');
    try {
      const result = await startAccountOAuth(account);
      setAuthMessage(result.message);
      feedback.info('即将前往官方授权页面', '请在对应平台的官方页面完成登录、扫码和确认授权。');
      window.location.href = result.authorizationUrl;
    } catch (error) {
      if (isPlatformAuthorizationUnavailable(error)) {
        const message =
          resolveAccountPlatformCode(account) === 'douyin'
            ? '抖音官方授权暂未开放，请先保存账号资料。你仍然可以使用发布预览、复制文案、打开抖音创作者后台和手动记录发布结果。'
            : `${account.platform} 官方授权暂未开放，请先保存账号资料。你仍然可以使用发布预览、复制文案、打开创作者后台和手动记录发布结果。`;
        setAuthMessage(message);
        feedback.info('官方授权暂未开放', message);
        return;
      }
      const message = error instanceof Error ? error.message : '授权失败，请重试。';
      updateAccount(account.id, {
        auth: {
          status: 'not_configured',
          accessToken: '',
          refreshToken: '',
          tokenExpiresAt: '',
          lastLoginAt: '',
          lastError: message
        }
      });
      setAuthMessage(message);
      feedback.error('授权失败', message);
    } finally {
      setAuthingId('');
    }
  };

  const handleRefreshAuth = async (account: Account) => {
    setAuthingId(account.id);
    setAuthMessage('');
    try {
      const auth = await refreshAccountOAuth(account);
      updateAccount(account.id, { auth });
      setAuthMessage(auth.status === 'authorized' ? '授权状态已刷新。' : auth.lastError);
      if (auth.status === 'authorized') {
        feedback.success('授权已刷新', '账号授权状态已更新。');
        highlightAccount(account.id);
      } else {
        feedback.warning('刷新未完成', auth.lastError || '请重新授权。');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '刷新授权失败。';
      setAuthMessage(message);
      feedback.error('刷新授权失败', message);
    } finally {
      setAuthingId('');
    }
  };

  const handleRevokeAuth = async (account: Account) => {
    const confirmed = await feedback.confirm({
      title: `撤销「${account.platform}/${account.name}」授权？`,
      description: '撤销后，该账号将不能继续使用官方授权能力。账号资料、内容记录和发布记录会保留。',
      confirmLabel: '撤销授权',
      loadingLabel: '撤销中',
      variant: 'danger'
    });
    if (!confirmed) return;

    setAuthingId(account.id);
    setAuthMessage('');
    try {
      const auth = await revokeAccountOAuth(account);
      updateAccount(account.id, { auth });
      setAuthMessage('授权已撤销。你仍然可以继续使用辅助发布。');
      feedback.success('授权已撤销', '你仍然可以继续使用辅助发布。');
      highlightAccount(account.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : '撤销授权失败。';
      setAuthMessage(message);
      feedback.error('撤销授权失败', message);
    } finally {
      setAuthingId('');
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="账号矩阵"
        title="管理所有运营账号"
        description="按平台、分组、状态和负责人管理账号，批量导入、导出和分组操作都在这里完成。"
        actions={
          <>
            <button className="primary-button" type="button" onClick={() => setCreating(true)}>
              <Plus size={16} />
              添加平台账号
            </button>
            <button className="secondary-button" type="button" onClick={() => setImporting(true)}>
              <Upload size={16} />
              批量导入
            </button>
            <button className="secondary-button" type="button" onClick={exportCsv}>
              <Download size={16} />
              导出
            </button>
            <button className="secondary-button" type="button" onClick={() => setManagingGroups(true)}>
              <Layers3 size={16} />
              分组管理
            </button>
          </>
        }
      />

      <AccountStatsPanel accounts={accountRows.map(({ account }) => account)} metrics={visibleMetrics} />

      <section className="filter-bar account-filter-bar">
        <label className="search-field">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索账号、平台、定位、负责人、分组" />
        </label>
        {filterNavigationMode === 'chips' ? (
          <>
            <FilterChoiceGroup label="平台" value={platformId} options={platformOptions} mode="chips" onChange={setPlatformId} />
            <FilterChoiceGroup label="分组" value={groupId} options={groupOptions} mode="chips" onChange={setGroupId} />
            <FilterChoiceGroup label="状态" value={status} options={statusOptions} mode="chips" onChange={setStatus} />
            <FilterChoiceGroup label="排序" value={sortBy} options={sortOptions} mode="chips" onChange={setSortBy} />
          </>
        ) : null}
        {filterNavigationMode === 'select' ? (
          <>
        <select value={platformId} onChange={(event) => setPlatformId(event.target.value)}>
          <option value="全部">全部平台</option>
          {data.platforms.map((platform) => (
            <option key={platform.id} value={platform.id}>
              {platform.name}
            </option>
          ))}
        </select>
        <select value={groupId} onChange={(event) => setGroupId(event.target.value)}>
          <option value="全部">全部分组</option>
          <option value="未分组">未分组</option>
          {data.accountGroups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value as '全部' | AccountStatus)}>
          <option value="全部">全部状态</option>
          {ACCOUNT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {ACCOUNT_STATUS_LABELS[item]}
            </option>
          ))}
        </select>
        <select value={sortBy} onChange={(event) => setSortBy(event.target.value as AccountSort)}>
          <option value="followersDesc">按粉丝数排序</option>
          <option value="viewsDesc">按播放/阅读排序</option>
          <option value="growthDesc">按本周涨粉排序</option>
          <option value="monthPublishedDesc">按本月发布排序</option>
          <option value="nameAsc">按账号名称排序</option>
        </select>
          </>
        ) : null}
      </section>

      <section className="bulk-action-bar">
        <label className="inline-check">
          <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} />
          全选当前列表
        </label>
        <span>已选择 {selectedIds.length} 个账号</span>
        <select value={bulkGroupId} onChange={(event) => setBulkGroupId(event.target.value)} disabled={!selectedIds.length}>
          <option value="">批量加入分组</option>
          {data.accountGroups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name}
            </option>
          ))}
        </select>
        <button className="secondary-button" type="button" disabled={!selectedIds.length || !bulkGroupId} onClick={handleBulkAddToGroup}>
          <FolderPlus size={16} />
          加入分组
        </button>
        <button className="secondary-button danger-text" type="button" disabled={!selectedIds.length} onClick={handleBulkDelete}>
          <Trash2 size={16} />
          批量删除
        </button>
      </section>

      {authMessage ? <div className="success-message account-auth-message">{authMessage}</div> : null}
      <section className="panel account-sync-panel">
        <div>
          <p className="eyebrow">账号数据记录</p>
          <h2>{backendMetrics.length ? '当前使用服务端同步指标' : '当前使用本地演示指标'}</h2>
          <p>
            {latestSyncJob
              ? `最近同步：${syncStatusLabel(latestSyncJob.status)} · ${formatSyncTime(latestSyncJob.finishedAt || latestSyncJob.startedAt || latestSyncJob.createdAt)}`
              : '你可以在发布后手动记录作品链接和表现数据，后续进入复盘。'}
          </p>
          {latestSyncJob?.failureReason ? <p className="danger-text">失败原因：{latestSyncJob.failureReason}</p> : null}
          {syncMessage ? <p className="muted">{syncMessage}</p> : null}
        </div>
        <div className="row-actions">
          <button className="secondary-button" type="button" disabled={syncLoading} onClick={() => void refreshAccountSyncState(true)}>
            <RefreshCw size={16} />
            读取同步数据
          </button>
          <button className="primary-button" type="button" disabled={syncLoading} onClick={() => void handleRunAccountSync()}>
            {syncLoading ? <ButtonSpinner /> : <RefreshCw size={16} />}
            {syncLoading ? '同步中...' : selectedIds.length ? '同步所选账号' : '同步当前平台'}
          </button>
        </div>
      </section>

      {viewMode === 'list' ? (
        <section className="panel account-list-panel">
          <div className="table-scroll">
            <table className="account-list-table">
              <thead>
                <tr>
                  <th>选择</th>
                  <th>账号</th>
                  <th>状态</th>
                  <th>最近发布</th>
                  <th>近 7 日播放/阅读</th>
                  <th>近 7 日涨粉</th>
                  <th>分组/负责人</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {accountRows.map((row) => {
                  const { account, weekViews, weekGrowth, lastPublishedAt, groupNames } = row;
                  const tokenExpired = account.auth.status === 'authorized' && isTokenExpired(account.auth);
                  const noRecentPublish = !lastPublishedAt || daysBetween(lastPublishedAt) >= 14;
                  const capability = oauthCapabilities[resolveAccountPlatformCode(account)];
                  return (
                    <tr key={account.id} data-account-id={account.id}>
                      <td>
                        <label className="account-list-check" aria-label={`选择${account.name}`}>
                          <input
                            type="checkbox"
                            checked={selectedSet.has(account.id)}
                            onChange={(event) => setAccountSelected(account.id, event.target.checked)}
                          />
                        </label>
                      </td>
                      <td>
                        <div className="table-title-cell account-list-title">
                          <Link to={`/accounts/${account.id}`} state={accountDetailState(account.id)} onClick={() => rememberAccountListPosition(account.id)}>
                            {account.platform}/{account.name}
                          </Link>
                          <small>{account.positioning || '尚未填写账号定位'}</small>
                        </div>
                      </td>
                      <td>
                        <div className="tag-list account-list-badges">
                          <span className={`badge ${account.status === 'active' ? 'badge-green' : account.status === 'paused' ? 'badge-yellow' : 'badge-gray'}`}>
                            {ACCOUNT_STATUS_LABELS[account.status]}
                          </span>
                          <span className={`badge ${authBadgeClass(account, tokenExpired)}`}>{authLabel(account, tokenExpired)}</span>
                          {noRecentPublish ? <span className="badge badge-orange">长期未发布</span> : null}
                        </div>
                      </td>
                      <td>{formatDateTime(lastPublishedAt, '暂无记录')}</td>
                      <td>{formatNumber(weekViews)}</td>
                      <td>+{formatNumber(weekGrowth)}</td>
                      <td>
                        <div className="account-list-owner">
                          <strong>{account.owner || '未填写负责人'}</strong>
                          <small>{groupNames.length ? groupNames.join(' / ') : '未分组'}</small>
                        </div>
                      </td>
                      <td>
                        <div className="row-actions account-list-actions">
                          <span className={`badge ${capabilityBadgeClass(account, capability)}`}>
                            {capabilityLabel(account, capability)}
                          </span>
                          <button className="secondary-button" type="button" disabled={authingId === account.id} onClick={() => void handleOAuthAuthorize(account)}>
                            <KeyRound size={14} />
                            {authingId === account.id ? '授权中' : account.auth.status === 'authorized' ? '重新授权' : `${account.platform}授权`}
                          </button>
                          {account.auth.status === 'authorized' ? (
                            <button className="secondary-button" type="button" disabled={authingId === account.id} onClick={() => void handleRefreshAuth(account)}>
                              <RefreshCw size={14} />
                              刷新
                            </button>
                          ) : null}
                          <button className="secondary-button" type="button" disabled={syncLoading} onClick={() => void handleRunAccountSync(account.id)}>
                            {syncLoading ? <ButtonSpinner /> : <RefreshCw size={14} />}
                            同步数据
                          </button>
                          <Link className="secondary-button" to={`/accounts/${account.id}`} state={accountDetailState(account.id)} onClick={() => rememberAccountListPosition(account.id)}>
                            <FileText size={14} />
                            详情
                          </Link>
                          <Link className="secondary-button" to={`/analytics?accountId=${encodeURIComponent(account.id)}`}>
                            <BarChart3 size={14} />
                            数据
                          </Link>
                          {account.profileUrl ? (
                            <a className="secondary-button" href={account.profileUrl} target="_blank" rel="noreferrer">
                              <ExternalLink size={14} />
                              主页
                            </a>
                          ) : null}
                          <button className="icon-button" type="button" onClick={() => setEditing(account)} aria-label="编辑账号">
                            <Edit3 size={15} />
                          </button>
                          <button className="icon-button danger" type="button" onClick={() => handleDelete(account)} aria-label="删除账号">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!accountRows.length ? (
                  <tr>
                    <td colSpan={8}>
                      <AccountEmptyState onCreate={() => setCreating(true)} />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="card-grid account-card-grid">
          {accountRows.map(({ account, relatedContents, totalViews, weekViews, weekGrowth, monthPublished, lastPublishedAt }) => (
            <AccountCard
              key={account.id}
              account={account}
              relatedContents={relatedContents}
              totalViews={totalViews}
              weekViews={weekViews}
              weekGrowth={weekGrowth}
              monthPublished={monthPublished}
              lastPublishedAt={lastPublishedAt}
              groups={data.accountGroups}
              selected={selectedSet.has(account.id)}
              authing={authingId === account.id}
              oauthCapability={oauthCapabilities[resolveAccountPlatformCode(account)]}
              onSelect={setAccountSelected}
              onLogin={handleOAuthAuthorize}
              onRefresh={handleRefreshAuth}
              onRevoke={handleRevokeAuth}
              onSync={(account) => void handleRunAccountSync(account.id)}
              syncLoading={syncLoading}
              detailState={accountDetailState(account.id)}
              onOpenDetail={(targetAccount) => rememberAccountListPosition(targetAccount.id)}
              onEdit={setEditing}
              onDelete={handleDelete}
            />
          ))}
          {!accountRows.length ? <AccountEmptyState onCreate={() => setCreating(true)} /> : null}
        </section>
      )}

      {creating ? (
        <AccountForm
          groups={data.accountGroups}
          onCancel={() => setCreating(false)}
          onSubmit={(input) => {
            const account = addAccount(input);
            setCreating(false);
            feedback.success('账号已新增', `「${account.platform}/${account.name}」已加入账号矩阵。`);
            window.setTimeout(() => highlightAccount(account.id), 30);
          }}
        />
      ) : null}
      {editing ? (
        <AccountForm
          groups={data.accountGroups}
          initial={editing}
          onCancel={() => setEditing(null)}
          onSubmit={(input) => {
            updateAccount(editing.id, input);
            setEditing(null);
            feedback.success('账号已保存', `「${input.platform}/${input.name}」的信息已更新。`);
            window.setTimeout(() => highlightAccount(editing.id), 30);
          }}
        />
      ) : null}
      {importing ? <AccountImportDialog accounts={data.accounts} onCancel={() => setImporting(false)} onImport={handleImport} /> : null}
      {managingGroups ? (
        <AccountGroupManager
          groups={data.accountGroups}
          accounts={data.accounts}
          onCancel={() => setManagingGroups(false)}
          onAdd={addAccountGroup}
          onUpdate={updateAccountGroup}
          onDelete={deleteAccountGroup}
        />
      ) : null}
    </>
  );
}

function getAccountGroups(account: Account, groups: AccountGroup[]) {
  return groups.filter((group) => account.groupIds.includes(group.id));
}

function AccountEmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="empty-state material-empty-state">
      <Search size={26} />
      <strong>暂无符合条件的账号</strong>
      <p>可以调整搜索或筛选条件，也可以新增或批量导入账号。</p>
      <button className="primary-button" type="button" onClick={onCreate}>
        <Plus size={16} />
        新增账号
      </button>
    </div>
  );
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

function isLastDays(value: string, days: number) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const start = new Date();
  start.setDate(start.getDate() - days);
  start.setHours(0, 0, 0, 0);
  return date.getTime() >= start.getTime();
}

function isThisMonth(value: string) {
  if (!value) return false;
  const date = new Date(value);
  const now = new Date();
  return !Number.isNaN(date.getTime()) && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function sortAccountRows(a: AccountListItem, b: AccountListItem, sortBy: AccountSort) {
  if (sortBy === 'viewsDesc') return b.totalViews - a.totalViews;
  if (sortBy === 'growthDesc') return b.weekGrowth - a.weekGrowth;
  if (sortBy === 'monthPublishedDesc') return b.monthPublished - a.monthPublished;
  if (sortBy === 'nameAsc') return a.account.name.localeCompare(b.account.name, 'zh-CN');
  return b.account.followers - a.account.followers;
}

function createPlatformId(platform: string) {
  const normalized = platform.trim().toLowerCase().replace(/\s+/g, '-');
  return normalized ? `platform-${normalized}` : '';
}

function resolveAccountPlatformCode(account: Account) {
  const rawValue = `${account.platformId} ${account.platform}`.toLowerCase();
  if (rawValue.includes('douyin') || rawValue.includes('抖音')) return 'douyin';
  if (rawValue.includes('bilibili') || rawValue.includes('b站')) return 'bilibili';
  if (rawValue.includes('xiaohongshu') || rawValue.includes('小红书')) return 'xiaohongshu';
  if (rawValue.includes('wechat') || rawValue.includes('微信')) return 'wechat_official';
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

function buildAccountsCsv(rows: AccountListItem[], groups: AccountGroup[]) {
  const header = ['平台', '账号名称', '账号定位', '粉丝数', '负责人', '分组', '状态'];
  const body = rows.map(({ account }) => {
    const groupNames = getAccountGroups(account, groups).map((group) => group.name).join('；');
    return [
      account.platform,
      account.name,
      account.positioning,
      String(account.followers),
      account.owner,
      groupNames,
      ACCOUNT_STATUS_LABELS[account.status]
    ];
  });
  return [header, ...body].map((row) => row.map(csvCell).join(',')).join('\n');
}

function getAccountDeleteImpact(accountIds: string[], contents: Content[], publishJobs: PublishJob[], materials: Material[]) {
  const accountIdSet = new Set(accountIds);
  const relatedContentIds = new Set(
    contents
      .filter((content) => content.accountIds.some((accountId) => accountIdSet.has(accountId)))
      .map((content) => content.id)
  );
  return {
    contentCount: relatedContentIds.size,
    publishJobCount: publishJobs.filter((job) => job.accountIds.some((accountId) => accountIdSet.has(accountId))).length,
    materialCount: materials.filter((material) => material.contentIds.some((contentId) => relatedContentIds.has(contentId))).length
  };
}

function highlightAccount(accountId: string) {
  window.requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`[data-account-id="${accountId}"]`);
    if (!target) return;
    target.classList.add('operation-highlight');
    window.setTimeout(() => target.classList.remove('operation-highlight'), 2000);
  });
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}

function syncStatusLabel(status: SyncJob['status']) {
  if (status === 'success') return '同步成功';
  if (status === 'running') return '同步中';
  if (status === 'failed') return '同步失败';
  if (status === 'cancelled') return '已取消';
  return '等待同步';
}

function formatSyncTime(value: string) {
  if (!value) return '暂无时间';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '暂无时间';
  return date.toLocaleString('zh-CN', { hour12: false });
}
