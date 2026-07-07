import {
  Database,
  Download,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Upload,
  UserRoundCog,
  X
} from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useTheme } from '../context/ThemeContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import {
  CONTENT_DISPLAY_MODE_OPTIONS,
  CONTENT_DISPLAY_PAGE_IDS,
  FILTER_NAVIGATION_PAGE_IDS,
  type ContentDisplayMode,
  type ContentDisplayPageId,
  type FilterNavigationMode,
  type FilterNavigationPageId
} from '../preferences/userPreferenceStorage';
import { THEME_ACCENTS, type ThemeAccent } from '../theme/themeStorage';
import { CONTENT_STATUSES, CONTENT_STATUS_LABELS, CONTENT_TYPES, PRIORITIES, type ContentInput } from '../types';
import { exportContents, exportReviews } from '../utils/csv';
import { splitTags } from '../utils/format';
import { runDouyinSetupCheck, resolveDouyinHumanStatus, type DouyinSetupCheckResult } from '../services/douyinSetupService';

type SettingsTab = 'profile' | 'appearance' | 'habits' | 'data' | 'douyin';

const importTemplate = `标题,状态,类型,栏目,标签,优先级,计划发布时间,备注
示例：下周内容复盘,todo,图文,周复盘,复盘|数据,中,2026-06-10T10:00,固定栏目内容`;

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const tabParam = searchParams.get('tab');
  const activeTab: SettingsTab = isSettingsTab(tabParam) ? tabParam : 'profile';

  const setActiveTab = (tab: SettingsTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        eyebrow="设置"
        title="管理个人偏好与本地数据"
        description="这里管理演示用户资料、主题外观、本地数据导入导出。运营平台账号仍在账号矩阵中维护。"
        actions={
          <button className="secondary-button" type="button" onClick={() => setFeedbackOpen(true)}>
            <MessageSquare size={16} />
            问题反馈
          </button>
        }
      />

      <div className="settings-tabs" role="tablist" aria-label="设置分类">
        <button
          className={activeTab === 'profile' ? 'active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'profile'}
          onClick={() => setActiveTab('profile')}
        >
          <UserRoundCog size={17} />
          当前账户
        </button>
        <button
          className={activeTab === 'appearance' ? 'active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'appearance'}
          onClick={() => setActiveTab('appearance')}
        >
          <Palette size={17} />
          外观设置
        </button>
        <button
          className={activeTab === 'habits' ? 'active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'habits'}
          onClick={() => setActiveTab('habits')}
        >
          <SlidersHorizontal size={17} />
          用户习惯偏好
        </button>
        <button
          className={activeTab === 'douyin' ? 'active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'douyin'}
          onClick={() => setActiveTab('douyin')}
        >
          <KeyRound size={17} />
          抖音接入
        </button>
        <button
          className={activeTab === 'data' ? 'active' : ''}
          type="button"
          role="tab"
          aria-selected={activeTab === 'data'}
          onClick={() => setActiveTab('data')}
        >
          <Database size={17} />
          数据管理
        </button>
      </div>

      {activeTab === 'profile' ? <ProfileSettings /> : null}
      {activeTab === 'appearance' ? <AppearanceSettings /> : null}
      {activeTab === 'habits' ? <UserHabitSettings /> : null}
      {activeTab === 'douyin' ? <DouyinSetupSettings /> : null}
      {activeTab === 'data' ? <DataSettings /> : null}
      {feedbackOpen ? <FeedbackPlaceholder onClose={() => setFeedbackOpen(false)} /> : null}
    </>
  );
}

function DataSettings() {
  const { data, importContents, resetDemoData } = useAppData();
  const feedback = useFeedback();
  const [text, setText] = useState(importTemplate);
  const [message, setMessage] = useState('');

  const handleImport = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const rows = text
      .split(/\r?\n/)
      .map((row) => row.trim())
      .filter(Boolean)
      .slice(1);

    const contents: ContentInput[] = rows
      .map((row) => row.split(',').map((cell) => cell.trim()))
      .filter((cells) => cells[0])
      .map(([title, status, type, category, tags, priority, plannedPublishAt, remark]) => ({
        topicId: '',
        title,
        status: normalizeImportedStatus(status),
        type: CONTENT_TYPES.includes(type as ContentInput['type']) ? (type as ContentInput['type']) : '图文',
        accountIds: [],
        category: category || '',
        tags: tags ? splitTags(tags.replace(/\|/g, ' ')) : [],
        priority: PRIORITIES.includes(priority as ContentInput['priority']) ? (priority as ContentInput['priority']) : '中',
        plannedPublishAt: parseImportedDate(plannedPublishAt),
        actualPublishAt: '',
        publishUrl: '',
        script: '',
        coverNote: '',
        productionNote: '',
        remark: remark || ''
      }));

    if (!contents.length) {
      setMessage('没有识别到可导入的内容，请按固定模板填写。');
      feedback.warning('导入失败', '没有识别到可导入的内容，请按固定模板填写。');
      return;
    }

    importContents(contents);
    setMessage(`已导入 ${contents.length} 条内容。`);
    feedback.success('导入成功', `已导入 ${contents.length} 条内容。`);
  };

  const handleReset = async () => {
    const confirmed = await feedback.confirm({
      title: '恢复演示数据？',
      description: '当前本地修改会被演示数据覆盖，请确认已经导出需要保留的数据。',
      confirmLabel: '恢复演示数据',
      loadingLabel: '恢复中',
      variant: 'danger'
    });
    if (!confirmed) return;
    resetDemoData();
    setMessage('已恢复演示数据。');
    feedback.success('已恢复演示数据', '本地数据已重置为最新演示数据。');
  };

  return (
    <section className="settings-section">
      <div className="settings-section-header">
        <div>
          <h2>数据管理</h2>
          <p>备份内容与复盘记录，或批量导入已有的内容计划。</p>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Export</p>
              <h2>导出数据</h2>
            </div>
          </div>
          <div className="button-stack">
            <button className="secondary-button" type="button" onClick={() => exportContents(data.contents)}>
              <Download size={16} />
              导出内容列表
            </button>
            <button className="secondary-button" type="button" onClick={() => exportReviews(data.contents, data.reviews)}>
              <Download size={16} />
              导出复盘数据
            </button>
            <button className="secondary-button danger-text" type="button" onClick={() => void handleReset()}>
              <RotateCcw size={16} />
              恢复演示数据
            </button>
          </div>
        </div>

        <form className="panel panel-large form-grid" onSubmit={handleImport}>
          <div className="panel-header field-wide">
            <div>
              <p className="eyebrow">Import</p>
              <h2>导入内容基础信息</h2>
            </div>
          </div>
          <label className="field field-wide">
            <span>固定模板 CSV</span>
            <textarea value={text} onChange={(event) => setText(event.target.value)} rows={10} />
          </label>
          <div className="modal-actions field-wide">
            <button className="primary-button" type="submit">
              <Upload size={16} />
              导入内容
            </button>
          </div>
          {message ? <p className="success-message field-wide">{message}</p> : null}
        </form>
      </div>
    </section>
  );
}

function ProfileSettings() {
  const { user, updateProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(user?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!user) return null;

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      await updateProfile({ name, avatarUrl });
      setMessage('账户资料已更新。');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '账户资料保存失败。');
    }
  };

  return (
    <section className="settings-section">
      <div className="settings-section-header">
        <div>
          <h2>当前账户</h2>
          <p>演示版账户与数据仅保存在当前浏览器。这里管理的是登录用户，不是账号矩阵里的平台账号。</p>
        </div>
      </div>
      <form className="profile-settings-card panel" onSubmit={(event) => void handleSave(event)}>
        {avatarUrl.trim() ? (
          <img className="profile-settings-avatar profile-settings-avatar-image" src={avatarUrl.trim()} alt={`${name || user.name}头像`} />
        ) : (
          <span className="profile-settings-avatar">{(name || user.name).slice(0, 1).toUpperCase()}</span>
        )}
        <div className="profile-settings-fields">
          <label className="field">
            <span>昵称</span>
            <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={30} required />
          </label>
          <label className="field">
            <span>头像 URL</span>
            <input value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://..." />
          </label>
          <small>{user.email}</small>
          {message ? <p className="success-message">{message}</p> : null}
          {error ? <p className="danger-text">{error}</p> : null}
        </div>
        <div className="button-stack profile-settings-actions">
          <button className="primary-button" type="submit">
            保存资料
          </button>
          <button className="secondary-button danger-text" type="button" onClick={handleLogout}>
            <LogOut size={16} />
            退出登录
          </button>
        </div>
      </form>
    </section>
  );
}

function isSettingsTab(value: string | null): value is SettingsTab {
  return value === 'profile' || value === 'appearance' || value === 'habits' || value === 'data' || value === 'douyin';
}

function UserHabitSettings() {
  const { preference, setFilterNavigationMode, setAllFilterNavigationModes, setContentDisplayMode, resetUserPreference } = useUserPreference();
  const filterPageLabels: Record<FilterNavigationPageId, string> = {
    accounts: '账号矩阵',
    topics: '选题策划',
    contents: '内容生产',
    calendar: '发布日历',
    materials: '素材资料库',
    analytics: '数据分析',
    reviews: '复盘知识库'
  };
  const displayPageLabels: Record<ContentDisplayPageId, string> = {
    accounts: '账号矩阵',
    topics: '选题策划',
    contents: '内容生产',
    materials: '素材资料库',
    reviews: '复盘知识库'
  };
  const displayModeLabels: Record<ContentDisplayMode, string> = {
    list: '列表',
    card: '卡片',
    cards: '卡片',
    table: '紧凑列表',
    board: '看板'
  };

  const applyModeToAll = (mode: FilterNavigationMode) => {
    setAllFilterNavigationModes(mode);
  };

  return (
    <section className="settings-section">
      <div className="settings-section-header">
        <div>
          <h2>用户习惯偏好</h2>
          <p>统一管理各业务页面的筛选导航样式和内容展示方式。这些偏好只影响页面呈现，不改变账号分组、素材分类、内容状态等业务数据。</p>
        </div>
      </div>

      <div className="habit-settings-grid">
        <div className="panel habit-settings-panel">
          <div className="habit-module-heading">
            <div>
              <p className="eyebrow">筛选导航样式</p>
              <h2>管理各页面筛选区的呈现方式</h2>
            </div>
          </div>
          <div className="habit-settings-actions">
            <button className="secondary-button" type="button" onClick={() => applyModeToAll('select')}>
              全部使用下拉筛选
            </button>
            <button className="primary-button" type="button" onClick={() => applyModeToAll('chips')}>
              全部使用标签筛选
            </button>
            <button className="secondary-button" type="button" onClick={resetUserPreference}>
              恢复全部默认
            </button>
          </div>

          <div className="habit-page-list">
            {FILTER_NAVIGATION_PAGE_IDS.map((pageId) => (
              <article className="habit-page-row" key={pageId}>
                <div>
                  <strong>{filterPageLabels[pageId]}</strong>
                  <span>{preference.filterNavigationModes[pageId] === 'chips' ? '当前使用横排标签点选' : '当前使用下拉筛选'}</span>
                </div>
                <div className="segmented-control">
                  <button
                    className={preference.filterNavigationModes[pageId] === 'select' ? 'active' : ''}
                    type="button"
                    onClick={() => setFilterNavigationMode(pageId, 'select')}
                  >
                    下拉筛选
                  </button>
                  <button
                    className={preference.filterNavigationModes[pageId] === 'chips' ? 'active' : ''}
                    type="button"
                    onClick={() => setFilterNavigationMode(pageId, 'chips')}
                  >
                    标签筛选
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="panel habit-settings-panel">
          <div className="habit-module-heading">
            <div>
              <p className="eyebrow">内容展示方式</p>
              <h2>管理卡片、列表和看板的统一展示</h2>
            </div>
          </div>

          <div className="habit-page-list">
            {CONTENT_DISPLAY_PAGE_IDS.map((pageId) => (
              <article className="habit-page-row" key={pageId}>
                <div>
                  <strong>{displayPageLabels[pageId]}</strong>
                  <span>当前使用{displayModeLabels[preference.contentDisplayModes[pageId]]}</span>
                </div>
                <div className="segmented-control">
                  {CONTENT_DISPLAY_MODE_OPTIONS[pageId].map((mode) => (
                    <button
                      className={preference.contentDisplayModes[pageId] === mode ? 'active' : ''}
                      key={mode}
                      type="button"
                      onClick={() => setContentDisplayMode(pageId, mode)}
                    >
                      {displayModeLabels[mode]}
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function DouyinSetupSettings() {
  const feedback = useFeedback();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<DouyinSetupCheckResult | null>(null);

  const runCheck = async () => {
    setChecking(true);
    try {
      const next = await runDouyinSetupCheck();
      setResult(next);
    } catch (error) {
      feedback.error('检查失败', error instanceof Error ? error.message : '抖音接入检查失败。');
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void runCheck();
  }, []);

  const copyCallbackUrl = async () => {
    if (!result?.callbackUrl) return;
    await navigator.clipboard.writeText(result.callbackUrl);
    feedback.success('已复制 callback URL', '请把它粘贴到抖音开放平台应用的授权回调地址里。');
  };

  const status = result ? resolveDouyinHumanStatus(result) : '检查中';
  const diagnostics = result?.diagnostics;
  const enterpriseRequired = diagnostics?.enterpriseRequired === true;

  return (
    <section className="settings-section">
      <div className="settings-section-header">
        <div>
          <h2>抖音平台接入设置 / 检查</h2>
          <p>这是平台管理员/开发者用的统一配置检查。普通用户不需要也不应该填写平台应用密钥、抖音账号密码、验证码、Cookie 或 Session。</p>
        </div>
        <button className="primary-button" type="button" onClick={() => void runCheck()} disabled={checking}>
          <RefreshIcon />
          {checking ? '检查中' : '重新检查'}
        </button>
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">当前状态</p>
              <h2>{status}</h2>
            </div>
            <span className={`badge ${status === '可绑定' ? 'badge-green' : status === '仅辅助发布' ? 'badge-yellow' : 'badge-orange'}`}>
              {status}
            </span>
          </div>
          {enterpriseRequired ? (
            <p className="auth-error">
              当前个人主体无法创建网站应用，抖音真实 OAuth/发布暂不可用。企业或个体工商户主体开通后，可启用现有 Douyin Adapter。
            </p>
          ) : null}
          <div className="button-stack">
            <StatusLine label="前端是否已连接后端" ok={Boolean(result?.frontendApiBaseUrl)} detail={result?.frontendApiBaseUrl || '前端还不知道后端地址，请让平台管理员运行 setup-douyin-env.ps1 或检查根目录 .env。'} />
            <StatusLine label="后端是否启动" ok={result?.backendHealthOk === true} detail={result?.backendHealthMessage ?? '正在检查后端。'} />
            <StatusLine label="VITE_USE_MOCK 是否关闭" ok={result?.frontendUseMock === false} detail={result?.frontendUseMock ? '当前仍在使用 mock，请让平台管理员运行 setup-douyin-env.ps1 或把 VITE_USE_MOCK 改成 false。' : '已关闭 mock。'} />
            <StatusLine label="VITE_API_BASE_URL 是否配置" ok={Boolean(result?.frontendApiBaseUrl)} detail={result?.frontendApiBaseUrl || '未配置'} />
            <StatusLine label="抖音真实 OAuth/发布是否可用" ok={!enterpriseRequired && diagnostics?.canGenerateAuthorizationUrl === true} detail={enterpriseRequired ? '当前个人主体无法创建网站应用，暂不可用。' : diagnostics?.canGenerateAuthorizationUrl ? '企业主体配置后可以生成授权 URL。' : result?.diagnosticsMessage ?? '正在检查'} />
            <StatusLine label="当前是否可以绑定抖音账号" ok={!enterpriseRequired && status === '可绑定'} detail={enterpriseRequired ? '暂不能走官方 OAuth 绑定，请先使用辅助发布。' : status === '可绑定' ? '普通用户可以回到账号矩阵点击“绑定抖音账号”。' : result?.diagnosticsMessage ?? '正在检查'} />
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">权限和回调地址</p>
              <h2>平台方发布能力</h2>
            </div>
          </div>
          <div className="button-stack">
            {['user_info', 'video.upload', 'video.create'].map((scope) => (
              <StatusLine
                key={scope}
                label={`权限 ${scope}`}
                ok={diagnostics && !enterpriseRequired ? !diagnostics.missingScopes.includes(scope) : false}
                detail={enterpriseRequired ? '企业主体开通网站应用后再申请该权限。' : diagnostics?.missingScopes.includes(scope) ? `当前缺少 ${scope} 权限。` : diagnostics ? '已包含' : '正在检查'}
              />
            ))}
            <div className="account-auth-summary">
              <span>callback URL</span>
              <strong>{result?.callbackUrl || '正在检查'}</strong>
              <small>{enterpriseRequired ? '当前个人主体无法配置网站应用回调地址；企业主体开通后再填写。' : '平台管理员需要把这个地址填到抖音开放平台应用的授权回调地址里。'}</small>
              <button className="secondary-button" type="button" onClick={() => void copyCallbackUrl()} disabled={!result?.callbackUrl}>
                复制 callback URL
              </button>
            </div>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">下一步</p>
            <h2>平台管理员下一步</h2>
          </div>
        </div>
        <ol className="setup-step-list">
          {(result?.nextSteps ?? ['正在检查，请稍等。']).map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="muted">
          普通用户只需要点击“绑定抖音账号”并在抖音官方页面授权。平台密钥只由平台管理员配置在服务端环境变量里，不按账号保存。
        </p>
      </section>
    </section>
  );
}

function StatusLine({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="publish-log-row">
      <span className={`badge ${ok ? 'badge-green' : 'badge-orange'}`}>{ok ? '正常' : '需要处理'}</span>
      <strong>{label}</strong>
      <small>{detail}</small>
    </div>
  );
}

function RefreshIcon() {
  return <RotateCcw size={16} />;
}

function AppearanceSettings() {
  const { preference, setMode, setAccent } = useTheme();

  return (
    <section className="settings-section">
      <div className="settings-section-header">
        <div>
          <h2>外观设置</h2>
          <p>主题偏好仅保存在当前浏览器。主色仅影响白天模式；切换深色模式后，界面会自动回到默认黑白灰风格。</p>
        </div>
      </div>
      <div className="panel appearance-settings-panel">
        <div className="appearance-setting-block">
          <div>
            <p className="eyebrow">模式</p>
            <h2>选择明暗主题</h2>
          </div>
          <div className="theme-mode-grid">
            <button
              className={preference.mode === 'light' ? 'theme-choice active' : 'theme-choice'}
              type="button"
              onClick={() => setMode('light')}
            >
              <Sun size={18} />
              <span>白天模式</span>
            </button>
            <button
              className={preference.mode === 'dark' ? 'theme-choice active' : 'theme-choice'}
              type="button"
              onClick={() => setMode('dark')}
            >
              <Moon size={18} />
              <span>深色模式</span>
            </button>
          </div>
        </div>

        <div className="appearance-setting-block">
          <div>
            <p className="eyebrow">主色</p>
            <h2>选择白天模式主色调</h2>
          </div>
          <div className="theme-accent-grid">
            {THEME_ACCENTS.map((accent) => (
              <button
                key={accent}
                className={preference.accent === accent ? `accent-choice accent-${accent} active` : `accent-choice accent-${accent}`}
                type="button"
                onClick={() => setAccent(accent)}
              >
                <span />
                {accentLabel(accent)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function FeedbackPlaceholder({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal-panel feedback-placeholder-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">问题反馈</p>
            <h2>反馈入口占位</h2>
            <span className="modal-subtitle">当前本地原型暂不提交真实反馈，后续接入后端后可保存问题、截图和联系方式。</span>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="关闭反馈窗口">
            <X size={18} />
          </button>
        </div>
        <div className="feedback-placeholder-body">
          <MessageSquare size={22} />
          <strong>这里会承载问题反馈、改进建议和使用日志附件。</strong>
          <p>目前可先把问题记录在本地文档中，后续真实后端上线后再接入反馈工单。</p>
        </div>
        <div className="modal-actions">
          <button className="primary-button" type="button" onClick={onClose}>
            我知道了
          </button>
        </div>
      </section>
    </div>
  );
}

function accentLabel(accent: ThemeAccent) {
  const labels: Record<ThemeAccent, string> = {
    gray: '默认灰白',
    blue: '浅蓝',
    green: '浅绿',
    pink: '浅粉',
    orange: '浅橙'
  };
  return labels[accent];
}

function parseImportedDate(value: string | undefined) {
  if (!value) return '';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}

function normalizeImportedStatus(value: string | undefined): ContentInput['status'] {
  if (CONTENT_STATUSES.includes(value as ContentInput['status'])) return value as ContentInput['status'];
  const matched = CONTENT_STATUSES.find((status) => CONTENT_STATUS_LABELS[status] === value);
  return matched ?? 'todo';
}

