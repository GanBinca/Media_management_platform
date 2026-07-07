import { Save, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { ACCOUNT_STATUSES, ACCOUNT_STATUS_LABELS, type Account, type AccountGroup, type AccountInput, type AccountStatus } from '../types';
import { emptyAuthState } from '../services/accountAuthService';
import { parseNumber } from '../utils/format';
import { useFeedback } from '../context/FeedbackContext';

interface AccountFormProps {
  initial?: Account;
  groups?: AccountGroup[];
  onCancel: () => void;
  onSubmit: (input: AccountInput) => void;
}

const emptyAccount: AccountInput = {
  platformId: '',
  platform: '',
  name: '',
  positioning: '',
  profileUrl: '',
  followers: 0,
  owner: '',
  status: 'active',
  groupIds: [],
  credential: null,
  auth: emptyAuthState(),
  remark: ''
};

export function AccountForm({ initial, groups = [], onCancel, onSubmit }: AccountFormProps) {
  const feedback = useFeedback();
  const base = useMemo<AccountInput>(() => {
    if (!initial) return emptyAccount;
    const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } = initial;
    return rest;
  }, [initial]);
  const [form, setForm] = useState(base);
  const baseSnapshot = useMemo(() => JSON.stringify(buildAccountSnapshot(base)), [base]);
  const currentSnapshot = useMemo(() => JSON.stringify(buildAccountSnapshot(form)), [form]);
  const isDirty = baseSnapshot !== currentSnapshot;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.platform.trim() || !form.name.trim()) return;
    onSubmit({
      ...form,
      platform: form.platform.trim(),
      platformId: form.platformId || createPlatformId(form.platform),
      name: form.name.trim(),
      positioning: form.positioning.trim(),
      profileUrl: form.profileUrl.trim(),
      followers: parseNumber(form.followers),
      owner: form.owner.trim(),
      status: form.status,
      groupIds: form.groupIds,
      credential: form.credential ?? null,
      auth: form.auth ?? emptyAuthState(),
      remark: form.remark.trim()
    });
  };

  const toggleGroup = (groupId: string) => {
    setForm((current) => ({
      ...current,
      groupIds: current.groupIds.includes(groupId)
        ? current.groupIds.filter((item) => item !== groupId)
        : [...current.groupIds, groupId]
    }));
  };

  const requestClose = async () => {
    if (isDirty) {
      const confirmed = await feedback.confirm({
        title: '关闭账号表单？',
        description: '当前账号表单有未保存修改，关闭后本次编辑不会保留。',
        confirmLabel: '确认关闭',
        variant: 'danger'
      });
      if (!confirmed) return;
    }
    onCancel();
  };

  return (
    <div className="modal-backdrop" onClick={() => void requestClose()}>
      <form className="modal-panel form-grid" onSubmit={handleSubmit} onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <p className="eyebrow">{initial ? '编辑账号' : '新增账号'}</p>
            <h2>{initial ? initial.name : '添加一个运营账号'}</h2>
          </div>
          <button className="icon-button" type="button" onClick={() => void requestClose()} aria-label="关闭">
            <X size={18} />
          </button>
        </div>
        <label className="field">
          <span>平台 *</span>
          <input value={form.platform} onChange={(event) => setForm({ ...form, platform: event.target.value })} required />
        </label>
        <label className="field">
          <span>账号名称 *</span>
          <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
        </label>
        <label className="field field-wide">
          <span>账号定位</span>
          <input value={form.positioning} onChange={(event) => setForm({ ...form, positioning: event.target.value })} />
        </label>
        <label className="field">
          <span>主页链接</span>
          <input value={form.profileUrl} onChange={(event) => setForm({ ...form, profileUrl: event.target.value })} />
        </label>
        <label className="field">
          <span>粉丝数</span>
          <input
            type="number"
            min="0"
            value={form.followers}
            onChange={(event) => setForm({ ...form, followers: parseNumber(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>负责人</span>
          <input value={form.owner} onChange={(event) => setForm({ ...form, owner: event.target.value })} placeholder="例如：小陈" />
        </label>
        <label className="field">
          <span>账号状态</span>
          <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as AccountStatus })}>
            {ACCOUNT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ACCOUNT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <p className="muted field-wide">
          本系统不会要求你填写平台账号密码或验证码。保存账号资料后，可在账号矩阵点击授权按钮，并在对应平台的官方页面完成登录、扫码和确认授权。
        </p>
        {groups.length ? (
          <div className="field field-wide">
            <span>所属分组</span>
            <div className="checkbox-grid">
              {groups.map((group) => (
                <label className="check-card" key={group.id}>
                  <input type="checkbox" checked={form.groupIds.includes(group.id)} onChange={() => toggleGroup(group.id)} />
                  <strong>{group.name}</strong>
                  <small>{group.description || '暂无描述'}</small>
                </label>
              ))}
            </div>
          </div>
        ) : null}
        <label className="field field-wide">
          <span>备注</span>
          <textarea value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} rows={3} />
        </label>
        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={() => void requestClose()}>
            取消
          </button>
          <button className="primary-button" type="submit">
            <Save size={16} />
            保存账号
          </button>
        </div>
      </form>
    </div>
  );
}

function createPlatformId(platform: string) {
  const normalized = platform.trim().toLowerCase().replace(/\s+/g, '-');
  return normalized ? `platform-${normalized}` : '';
}

function buildAccountSnapshot(input: AccountInput) {
  return {
    ...input,
    platform: input.platform.trim(),
    name: input.name.trim(),
    positioning: input.positioning.trim(),
    profileUrl: input.profileUrl.trim(),
    owner: input.owner.trim(),
    remark: input.remark.trim()
  };
}
