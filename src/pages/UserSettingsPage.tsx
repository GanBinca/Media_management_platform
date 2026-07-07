import {
  Database,
  Download,
  Info,
  LayoutGrid,
  LogOut,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Upload,
  UserRoundCog
} from 'lucide-react';
import { ChangeEvent, FormEvent, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import packageInfo from '../../package.json';
import { DEMO_USER_ID } from '../auth/authStorage';
import { PageHeader } from '../components/PageHeader';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { useTheme } from '../context/ThemeContext';
import { useUserPreference } from '../context/UserPreferenceContext';
import {
  CONTENT_DISPLAY_MODE_OPTIONS,
  CONTENT_DISPLAY_PAGE_IDS,
  type ContentDisplayMode,
  type ContentDisplayPageId,
  type FilterNavigationMode,
  type InformationDensity
} from '../preferences/userPreferenceStorage';
import { apiClientConfig } from '../services/apiClient';
import { THEME_ACCENTS, type ThemeAccent } from '../theme/themeStorage';
import type { AppData } from '../types';
import { formatDateTime } from '../utils/date';

type SettingsTab = 'security' | 'display' | 'data' | 'about';

const appDataKeys: Array<keyof AppData> = [
  'platforms',
  'accounts',
  'accountGroups',
  'topics',
  'contents',
  'tasks',
  'materials',
  'metrics',
  'reviews',
  'publishJobs',
  'audienceInsights',
  'hotTopics'
];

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
  table: '列表',
  board: '看板'
};

const densityLabels: Record<InformationDensity, string> = {
  comfortable: '舒适',
  standard: '标准',
  compact: '紧凑'
};

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = normalizeSettingsTab(searchParams.get('tab'));

  const setActiveTab = (tab: SettingsTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader
        eyebrow="设置"
        title="个人设置"
        description="管理你的显示偏好、数据备份、登录安全和系统信息。平台账号请在账号矩阵中维护。"
      />

      <div className="settings-tabs" role="tablist" aria-label="设置分类">
        <SettingsTabButton active={activeTab === 'security'} icon={<UserRoundCog size={17} />} label="个人信息" onClick={() => setActiveTab('security')} />
        <SettingsTabButton active={activeTab === 'display'} icon={<LayoutGrid size={17} />} label="页面显示" onClick={() => setActiveTab('display')} />
        <SettingsTabButton active={activeTab === 'data'} icon={<Database size={17} />} label="数据与备份" onClick={() => setActiveTab('data')} />
        <SettingsTabButton active={activeTab === 'about'} icon={<Info size={17} />} label="关于系统" onClick={() => setActiveTab('about')} />
      </div>

      {activeTab === 'display' ? <DisplaySettings /> : null}
      {activeTab === 'data' ? <DataBackupSettings /> : null}
      {activeTab === 'security' ? <AccountSecuritySettings /> : null}
      {activeTab === 'about' ? <AboutSystemSettings /> : null}
    </>
  );
}

function SettingsTabButton({ active, icon, label, onClick }: { active: boolean; icon: JSX.Element; label: string; onClick: () => void }) {
  return (
    <button className={active ? 'active' : ''} type="button" role="tab" aria-selected={active} onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}

function PersonalInfoCard() {
  const { user, updateProfile } = useAuth();
  const feedback = useFeedback();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(user?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!user) return null;

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setError('');

    try {
      await updateProfile({ name, avatarUrl });
      setMessage('个人资料已保存。');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '个人资料保存失败。');
    }
  };

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('请选择图片文件。');
      feedback.warning('头像上传失败', '请选择图片文件。');
      return;
    }

    if (file.size > 1024 * 1024) {
      setError('头像图片不能超过 1MB。');
      feedback.warning('头像上传失败', '头像图片不能超过 1MB。');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setAvatarUrl(dataUrl);
      setMessage('头像已选择，保存后生效。');
      setError('');
    } catch (readError) {
      const errorMessage = readError instanceof Error ? readError.message : '头像读取失败。';
      setError(errorMessage);
      feedback.error('头像上传失败', errorMessage);
    }
  };

  return (
    <form className="profile-settings-card panel" onSubmit={(event) => void handleSave(event)}>
      <button className="profile-settings-avatar-button" type="button" onClick={() => avatarInputRef.current?.click()} aria-label="上传头像">
        {avatarUrl.trim() ? (
          <img className="profile-settings-avatar profile-settings-avatar-image" src={avatarUrl.trim()} alt={`${name || user.name}头像`} />
        ) : (
          <span className="profile-settings-avatar">{(name || user.name).slice(0, 1).toUpperCase()}</span>
        )}
        <span>上传头像</span>
      </button>
      <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={(event) => void handleAvatarChange(event)} />
      <div className="profile-settings-fields">
        <label className="field">
          <span>昵称</span>
          <input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={30} required />
        </label>
        <small>{user.email}</small>
        {message ? <p className="success-message">{message}</p> : null}
        {error ? <p className="danger-text">{error}</p> : null}
      </div>
      <div className="button-stack profile-settings-actions">
        <button className="primary-button" type="submit">
          保存资料
        </button>
      </div>
    </form>
  );
}

function ThemeDisplaySettings() {
  const { preference, setMode, setAccent } = useTheme();

  return (
    <div className="panel appearance-settings-panel">
      <div className="appearance-setting-block">
        <div>
          <p className="eyebrow">主题</p>
          <h2>选择界面明暗模式</h2>
        </div>
        <div className="theme-mode-grid">
          <button className={preference.mode === 'light' ? 'theme-choice active' : 'theme-choice'} type="button" onClick={() => setMode('light')}>
            <Sun size={18} />
            <span>白天模式</span>
          </button>
          <button className={preference.mode === 'dark' ? 'theme-choice active' : 'theme-choice'} type="button" onClick={() => setMode('dark')}>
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
  );
}

function DisplaySettings() {
  const {
    preference,
    setAllFilterNavigationModes,
    setContentDisplayMode,
    setInformationDensity,
    resetUserPreference
  } = useUserPreference();

  return (
    <section className="settings-section">
      <SettingsSectionHeader
        title="页面显示"
        description="统一管理筛选区、主内容视图和信息密度。"
        action={
          <button className="secondary-button" type="button" onClick={resetUserPreference}>
            <RotateCcw size={16} />
            恢复默认
          </button>
        }
      />

      <div className="habit-settings-grid">
        <ThemeDisplaySettings />

        <div className="panel habit-settings-panel">
          <div className="habit-module-heading">
            <div>
              <p className="eyebrow">筛选区显示方式</p>
              <h2>选择筛选控件的呈现方式</h2>
            </div>
          </div>
          <div className="settings-choice-grid">
            <DisplayChoice
              active={areAllFilterModes(preference.filterNavigationModes, 'select')}
              title="下拉筛选"
              description="适合筛选项多、页面更简洁。"
              onClick={() => setAllFilterNavigationModes('select')}
            />
            <DisplayChoice
              active={areAllFilterModes(preference.filterNavigationModes, 'chips')}
              title="标签筛选"
              description="适合高频点击、状态一眼可见。"
              onClick={() => setAllFilterNavigationModes('chips')}
            />
          </div>
        </div>

        <div className="panel habit-settings-panel">
          <div className="habit-module-heading">
            <div>
              <p className="eyebrow">主内容展示方式</p>
              <h2>页面单独设置</h2>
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

        <div className="panel habit-settings-panel">
          <div className="habit-module-heading">
            <div>
              <p className="eyebrow">信息密度</p>
              <h2>调整页面内容的疏密程度</h2>
            </div>
          </div>
          <div className="segmented-control settings-inline-control">
            {(['comfortable', 'standard', 'compact'] as InformationDensity[]).map((density) => (
              <button
                className={preference.informationDensity === density ? 'active' : ''}
                key={density}
                type="button"
                onClick={() => setInformationDensity(density)}
              >
                {densityLabels[density]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="settings-note">以上设置只影响页面展示方式，不改变账号分组、内容状态、发布记录、素材分类等业务数据。</p>
    </section>
  );
}

function DataBackupSettings() {
  const { data, replaceData, resetDemoData, clearCurrentUserData } = useAppData();
  const { user } = useAuth();
  const feedback = useFeedback();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState('');
  const [showTechnicalInfo, setShowTechnicalInfo] = useState(false);
  const recentSavedAt = useMemo(() => resolveLatestUpdatedAt(data), [data]);

  const handleExportBackup = () => {
    const payload = {
      version: 'media-ops-backup-v1',
      exportedAt: new Date().toISOString(),
      data
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `自媒体运营数据备份-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    feedback.success('备份已导出', '当前用户数据已导出为备份文件。');
  };

  const handleImportBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const rawText = await file.text();
      const parsed: unknown = JSON.parse(rawText);
      const backupData = readBackupData(parsed);
      if (!backupData) {
        throw new Error('备份文件格式不正确。');
      }

      const confirmed = await feedback.confirm({
        title: '导入数据备份？',
        description: '导入后会替换当前登录用户的本地数据。请确认已经导出当前需要保留的数据。',
        confirmLabel: '确认导入',
        loadingLabel: '导入中',
        variant: 'danger'
      });
      if (!confirmed) return;

      replaceData(backupData);
      setMessage('数据备份已导入。');
      feedback.success('导入成功', '当前用户数据已替换为备份文件中的内容。');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '导入数据备份失败。';
      setMessage(errorMessage);
      feedback.error('导入失败', errorMessage);
    }
  };

  const handleReset = async () => {
    const confirmed = await feedback.confirm({
      title: '恢复演示数据？',
      description: '当前登录用户的数据会被演示数据覆盖。账号、内容、素材、发布记录和复盘记录都会回到演示状态。',
      confirmLabel: '恢复演示数据',
      loadingLabel: '恢复中',
      variant: 'danger'
    });
    if (!confirmed) return;
    resetDemoData();
    setMessage('已恢复演示数据。');
    feedback.success('已恢复演示数据', '当前用户数据已重置为演示数据。');
  };

  const handleClear = async () => {
    const confirmed = await feedback.confirm({
      title: '清空当前用户数据？',
      description: '该操作会清空当前登录用户的账号、分组、选题、内容、素材、发布记录、数据记录和复盘知识。其他登录用户的数据不会受影响。',
      confirmLabel: '清空当前用户数据',
      loadingLabel: '清空中',
      variant: 'danger'
    });
    if (!confirmed) return;
    clearCurrentUserData();
    setMessage('当前用户数据已清空。');
    feedback.success('已清空数据', '当前登录用户的业务数据已清空。');
  };

  return (
    <section className="settings-section">
      <SettingsSectionHeader title="数据与备份" description="查看数据概况，导出或导入当前用户的数据备份。" />

      <div className="dashboard-grid">
        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">数据概况</p>
              <h2>当前数据状态</h2>
            </div>
          </div>
          <div className="settings-summary-list">
            <SummaryItem label="当前数据来源" value={apiClientConfig.useMock ? '本地数据' : '后端数据'} />
            <SummaryItem label="当前用户" value={user ? `${user.name}（${user.email}）` : '未登录'} />
            <SummaryItem label="最近保存时间" value={formatDateTime(recentSavedAt, '暂无保存记录')} />
            <SummaryItem label="数据版本" value="用户数据 v2" />
          </div>
          <button className="text-link" type="button" onClick={() => setShowTechnicalInfo((current) => !current)}>
            {showTechnicalInfo ? '收起技术信息' : '查看技术信息'}
          </button>
          {showTechnicalInfo ? (
            <div className="settings-technical-info">
              <span>数据集合：{appDataKeys.length} 类</span>
              <span>备份格式：JSON</span>
            </div>
          ) : null}
        </div>

        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">备份数据</p>
              <h2>导出或导入备份</h2>
            </div>
          </div>
          <div className="button-stack">
            <button className="secondary-button" type="button" onClick={handleExportBackup}>
              <Download size={16} />
              导出数据备份
            </button>
            <button className="secondary-button" type="button" onClick={() => fileInputRef.current?.click()}>
              <Upload size={16} />
              导入数据备份
            </button>
            <input ref={fileInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => void handleImportBackup(event)} />
          </div>
          {message ? <p className="success-message">{message}</p> : null}
        </div>

        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">恢复数据</p>
              <h2>回到演示数据</h2>
            </div>
          </div>
          <p className="muted">适合重新体验完整流程，恢复前建议先导出备份。</p>
          <button className="secondary-button" type="button" onClick={() => void handleReset()}>
            <RotateCcw size={16} />
            恢复演示数据
          </button>
        </div>

        <div className="panel settings-card settings-danger-zone">
          <div className="panel-header">
            <div>
              <p className="eyebrow">危险操作区</p>
              <h2>清空当前用户数据</h2>
            </div>
          </div>
          <p>仅清空当前登录用户的业务数据，不影响其他用户。该操作需要二次确认。</p>
          <button className="secondary-button danger-text" type="button" onClick={() => void handleClear()}>
            清空当前用户数据
          </button>
        </div>
      </div>
    </section>
  );
}

function AccountSecuritySettings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <section className="settings-section">
      <SettingsSectionHeader title="个人信息" description="管理你的头像、昵称、登录状态和账号安全说明。" />

      <PersonalInfoCard />

      <div className="dashboard-grid">
        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">当前登录用户</p>
              <h2>{user?.name ?? '未登录'}</h2>
            </div>
          </div>
          <div className="settings-summary-list">
            <SummaryItem label="邮箱" value={user?.email ?? '暂无'} />
            <SummaryItem label="登录方式" value={user?.id === DEMO_USER_ID ? '演示登录' : '本地账号'} />
          </div>
          <button className="secondary-button danger-text" type="button" onClick={handleLogout}>
            <LogOut size={16} />
            退出登录
          </button>
        </div>

        <div className="panel settings-card settings-security-note">
          <ShieldCheck size={22} />
          <div>
            <h2>授权安全提醒</h2>
            <p>
              平台账号授权不会要求你在本系统内输入抖音、B站、小红书、视频号或微信公众号的账号密码。正式授权会跳转到对应平台的官方授权页面完成。
            </p>
          </div>
        </div>

        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">本地数据隔离</p>
              <h2>按登录用户分别保存</h2>
            </div>
          </div>
          <p className="muted">当前演示环境会把不同登录用户的数据分开保存。切换用户后，看到的是该用户自己的账号矩阵、内容和复盘记录。</p>
        </div>
      </div>
    </section>
  );
}

function AboutSystemSettings() {
  const features = ['账号矩阵', '选题策划', '内容生产', '素材资料库', '发布辅助', '数据分析', '复盘知识库'];

  return (
    <section className="settings-section">
      <SettingsSectionHeader title="关于系统" description="查看当前版本和可用功能。" />

      <div className="dashboard-grid">
        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">产品信息</p>
              <h2>自媒体运营管理平台</h2>
            </div>
          </div>
          <div className="settings-summary-list">
            <SummaryItem label="产品名称" value="自媒体运营管理平台" />
            <SummaryItem label="当前版本" value={packageInfo.version} />
            <SummaryItem label="当前运行模式" value={apiClientConfig.useMock ? '本地演示' : '正式服务'} />
          </div>
        </div>

        <div className="panel settings-card">
          <div className="panel-header">
            <div>
              <p className="eyebrow">功能概览</p>
              <h2>当前可用能力</h2>
            </div>
          </div>
          <div className="tag-list">
            {features.map((feature) => (
              <span className="badge badge-gray" key={feature}>
                {feature}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function SettingsSectionHeader({ title, description, action }: { title: string; description: string; action?: JSX.Element }) {
  return (
    <div className="settings-section-header">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function DisplayChoice({ active, title, description, onClick }: { active: boolean; title: string; description: string; onClick: () => void }) {
  return (
    <button className={active ? 'settings-choice active' : 'settings-choice'} type="button" onClick={onClick}>
      <strong>{title}</strong>
      <span>{description}</span>
    </button>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="settings-summary-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function normalizeSettingsTab(value: string | null): SettingsTab {
  if (value === 'display' || value === 'data' || value === 'security' || value === 'about') return value;
  if (value === 'preferences' || value === 'profile') return 'security';
  if (value === 'habits' || value === 'appearance') return 'display';
  return 'security';
}

function areAllFilterModes(modes: Record<string, FilterNavigationMode>, target: FilterNavigationMode) {
  return Object.values(modes).every((mode) => mode === target);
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

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }
      reject(new Error('头像读取失败。'));
    });
    reader.addEventListener('error', () => reject(new Error('头像读取失败。')));
    reader.readAsDataURL(file);
  });
}

function resolveLatestUpdatedAt(data: AppData) {
  const timestamps: number[] = [];

  appDataKeys.forEach((key) => {
    data[key].forEach((item: unknown) => {
      if (!isRecord(item) || typeof item.updatedAt !== 'string') return;
      const timestamp = new Date(item.updatedAt).getTime();
      if (Number.isFinite(timestamp)) timestamps.push(timestamp);
    });
  });

  if (!timestamps.length) return '';
  return new Date(Math.max(...timestamps)).toISOString();
}

function readBackupData(value: unknown): AppData | null {
  if (isAppData(value)) return value;
  if (!isRecord(value)) return null;
  const data = value.data;
  return isAppData(data) ? data : null;
}

function isAppData(value: unknown): value is AppData {
  if (!isRecord(value)) return false;
  return appDataKeys.every((key) => Array.isArray(value[key]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
