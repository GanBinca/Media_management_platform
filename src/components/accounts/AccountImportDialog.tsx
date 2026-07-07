import { ClipboardList, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Account } from '../../types';
import { parseNumber } from '../../utils/format';

export interface AccountImportRow {
  platform: string;
  name: string;
  positioning: string;
  followers: number;
  owner: string;
  groupNames: string[];
  duplicate: boolean;
  valid: boolean;
}

interface AccountImportDialogProps {
  accounts: Account[];
  onCancel: () => void;
  onImport: (rows: AccountImportRow[]) => void;
}

const sampleText = `平台,账号名称,账号定位,粉丝数,负责人,分组
小红书,城市生活研究所,本地生活探店与攻略,12000,小林,本地生活号
抖音,城市生活研究所,短视频探店,36000,小林,本地生活号`;

export function AccountImportDialog({ accounts, onCancel, onImport }: AccountImportDialogProps) {
  const [text, setText] = useState(sampleText);
  const [skipDuplicate, setSkipDuplicate] = useState(true);
  const rows = useMemo(() => parseImportText(text, accounts), [accounts, text]);
  const importableRows = rows.filter((row) => row.valid && (!skipDuplicate || !row.duplicate));

  return (
    <div className="modal-backdrop">
      <div className="modal-panel account-import-modal">
        <div className="modal-header">
          <div>
            <p className="eyebrow">批量导入</p>
            <h2>导入账号业务信息</h2>
            <span className="modal-subtitle">
              只支持平台、账号名称、账号定位、粉丝数、负责人、分组。不要导入平台账号密码、验证码或其他登录凭据。
            </span>
          </div>
          <button className="icon-button" type="button" onClick={onCancel} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <label className="field field-wide">
          <span>导入文本</span>
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={8} />
        </label>

        <div className="account-import-toolbar">
          <label className="inline-check">
            <input type="checkbox" checked={skipDuplicate} onChange={(event) => setSkipDuplicate(event.target.checked)} />
            跳过重复账号
          </label>
          <span>{importableRows.length} 条可导入</span>
        </div>

        <div className="table-scroll account-import-preview">
          <table>
            <thead>
              <tr>
                <th>状态</th>
                <th>平台</th>
                <th>账号名称</th>
                <th>定位</th>
                <th>粉丝数</th>
                <th>负责人</th>
                <th>分组</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${row.platform}-${row.name}-${index}`}>
                  <td>
                    <span className={`badge ${row.valid && !row.duplicate ? 'badge-green' : row.duplicate ? 'badge-yellow' : 'badge-orange'}`}>
                      {!row.valid ? '字段缺失' : row.duplicate ? '重复' : '可导入'}
                    </span>
                  </td>
                  <td>{row.platform}</td>
                  <td>{row.name}</td>
                  <td>{row.positioning}</td>
                  <td>{row.followers}</td>
                  <td>{row.owner || '-'}</td>
                  <td>{row.groupNames.join('，') || '-'}</td>
                </tr>
              ))}
              {!rows.length ? (
                <tr>
                  <td colSpan={7}>暂无可预览数据。</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="modal-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>
            取消
          </button>
          <button className="primary-button" type="button" disabled={!importableRows.length} onClick={() => onImport(importableRows)}>
            <ClipboardList size={16} />
            导入账号
          </button>
        </div>
      </div>
    </div>
  );
}

function parseImportText(text: string, accounts: Account[]): AccountImportRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return [];

  const parsedLines = lines.map(parseDelimitedLine);
  const firstLine = parsedLines[0] ?? [];
  const hasHeader = firstLine.some((cell) => ['平台', '账号名称', '账号名', '名称'].includes(cell.trim()));
  const body = hasHeader ? parsedLines.slice(1) : parsedLines;
  const seen = new Set<string>();
  const existing = new Set(accounts.map((account) => accountKey(account.platform, account.name)));

  return body.map((cells) => {
    const [platform = '', name = '', positioning = '', followers = '', owner = '', groupText = ''] = cells;
    const key = accountKey(platform, name);
    const duplicate = existing.has(key) || seen.has(key);
    seen.add(key);
    return {
      platform: platform.trim(),
      name: name.trim(),
      positioning: positioning.trim(),
      followers: parseNumber(followers),
      owner: owner.trim(),
      groupNames: groupText
        .split(/[\/|；;、，,]/)
        .map((item) => item.trim())
        .filter(Boolean),
      duplicate,
      valid: Boolean(platform.trim() && name.trim())
    };
  });
}

function parseDelimitedLine(line: string) {
  const delimiter = line.includes('\t') ? '\t' : ',';
  const cells: string[] = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }

  cells.push(current.trim());
  return cells;
}

function accountKey(platform: string, name: string) {
  return `${platform.trim().toLowerCase()}::${name.trim().toLowerCase()}`;
}
