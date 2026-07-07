import { Edit3, Plus, Save, Trash2, X } from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import type { Account, AccountGroup, AccountGroupInput } from '../../types';
import { useFeedback } from '../../context/FeedbackContext';

interface AccountGroupManagerProps {
  groups: AccountGroup[];
  accounts: Account[];
  onCancel: () => void;
  onAdd: (input: AccountGroupInput) => void;
  onUpdate: (id: string, patch: Partial<AccountGroupInput>) => void;
  onDelete: (id: string) => void;
}

const emptyForm: AccountGroupInput = {
  name: '',
  description: '',
  accountIds: []
};

export function AccountGroupManager({ groups, accounts, onCancel, onAdd, onUpdate, onDelete }: AccountGroupManagerProps) {
  const feedback = useFeedback();
  const [form, setForm] = useState<AccountGroupInput>(emptyForm);
  const [editingId, setEditingId] = useState('');
  const accountMap = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) return;
    const input = {
      name: form.name.trim(),
      description: form.description.trim(),
      accountIds: form.accountIds
    };
    if (editingId) {
      onUpdate(editingId, input);
      feedback.success('分组已保存', `「${input.name}」已更新。`);
    } else {
      onAdd(input);
      feedback.success('分组已新增', `「${input.name}」已创建。`);
    }
    setForm(emptyForm);
    setEditingId('');
  };

  const startEdit = (group: AccountGroup) => {
    setEditingId(group.id);
    setForm({
      name: group.name,
      description: group.description,
      accountIds: group.accountIds
    });
  };

  const confirmDelete = async (group: AccountGroup) => {
    const confirmed = await feedback.confirm({
      title: `删除分组「${group.name}」？`,
      description: '账号不会被删除，只会解除这个分组关系。',
      details: [{ label: '关联账号数', value: group.accountIds.length }],
      confirmLabel: '确认删除',
      loadingLabel: '删除中',
      variant: 'danger'
    });
    if (!confirmed) return;
    onDelete(group.id);
    feedback.success('分组已删除', `「${group.name}」已删除，账号保留。`);
  };

  const toggleAccount = (accountId: string) => {
    setForm((current) => ({
      ...current,
      accountIds: current.accountIds.includes(accountId)
        ? current.accountIds.filter((id) => id !== accountId)
        : [...current.accountIds, accountId]
    }));
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel account-manager-modal">
        <div className="modal-header">
          <div>
            <p className="eyebrow">分组管理</p>
            <h2>维护账号矩阵分组</h2>
            <span className="modal-subtitle">分组用于筛选账号，也可以批量把账号加入同一运营小组。</span>
          </div>
          <button className="icon-button" type="button" onClick={onCancel} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <form className="form-grid account-group-form" onSubmit={submit}>
          <label className="field">
            <span>分组名称 *</span>
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </label>
          <label className="field">
            <span>分组说明</span>
            <input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </label>
          <div className="field field-wide">
            <span>包含账号</span>
            <div className="checkbox-grid">
              {accounts.map((account) => (
                <label className="check-card" key={account.id}>
                  <input type="checkbox" checked={form.accountIds.includes(account.id)} onChange={() => toggleAccount(account.id)} />
                  <strong>{account.name}</strong>
                  <small>{account.platform}</small>
                </label>
              ))}
            </div>
          </div>
          <div className="modal-actions">
            {editingId ? (
              <button
                className="secondary-button"
                type="button"
                onClick={() => {
                  setEditingId('');
                  setForm(emptyForm);
                }}
              >
                取消编辑
              </button>
            ) : null}
            <button className="primary-button" type="submit">
              {editingId ? <Save size={16} /> : <Plus size={16} />}
              {editingId ? '保存分组' : '新增分组'}
            </button>
          </div>
        </form>

        <div className="account-group-list">
          {groups.map((group) => {
            const linkedAccounts = group.accountIds.map((accountId) => accountMap.get(accountId)).filter((account): account is Account => Boolean(account));
            return (
              <article className="account-group-card" key={group.id}>
                <div>
                  <strong>{group.name}</strong>
                  <p>{group.description || '暂无说明'}</p>
                  <small>{linkedAccounts.length ? linkedAccounts.map((account) => `${account.platform}/${account.name}`).join('，') : '暂未关联账号'}</small>
                </div>
                <div className="row-actions">
                  <button className="icon-button" type="button" onClick={() => startEdit(group)} aria-label="编辑分组">
                    <Edit3 size={16} />
                  </button>
                  <button className="icon-button danger" type="button" onClick={() => void confirmDelete(group)} aria-label="删除分组">
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            );
          })}
          {!groups.length ? <p className="muted">还没有分组，可以先创建一个“核心增长号”或“私域承接号”。</p> : null}
        </div>
      </div>
    </div>
  );
}
