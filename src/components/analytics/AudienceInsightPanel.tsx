import { Clock, MapPin, Tags, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Account, AudienceInsight, Distribution } from '../../types';

interface AudienceInsightPanelProps {
  accounts: Account[];
  insight: AudienceInsight | null;
  selectedAccountId: string;
  onSelectAccount: (accountId: string) => void;
}

export function AudienceInsightPanel({ accounts, insight, selectedAccountId, onSelectAccount }: AudienceInsightPanelProps) {
  const account = accounts.find((item) => item.id === selectedAccountId);
  return (
    <div className="panel panel-large audience-panel">
      <div className="panel-header audience-header">
        <div>
          <p className="eyebrow">粉丝分析</p>
          <h2>{account ? `${account.platform}/${account.name} 粉丝画像` : '粉丝画像'}</h2>
          <p className="muted">当前为演示画像数据，后续可替换为平台授权后的真实用户画像。</p>
        </div>
        <select value={selectedAccountId} onChange={(event) => onSelectAccount(event.target.value)}>
          {accounts.length ? (
            accounts.map((item) => (
              <option key={item.id} value={item.id}>
                {item.platform}/{item.name}
              </option>
            ))
          ) : (
            <option value="">暂无账号</option>
          )}
        </select>
      </div>
      {insight ? (
        <div className="audience-grid">
          <DistributionBlock title="性别分布" icon={<Users size={17} />} data={insight.genderDistribution} />
          <DistributionBlock title="年龄分布" icon={<Users size={17} />} data={insight.ageDistribution} />
          <DistributionBlock title="地域分布" icon={<MapPin size={17} />} data={insight.regionDistribution} />
          <DistributionBlock title="活跃时间段" icon={<Clock size={17} />} data={insight.activeHours} />
          <div className="audience-card audience-interest-card">
            <div className="audience-card-title">
              <Tags size={17} />
              <strong>兴趣标签</strong>
            </div>
            <div className="interest-list">
              {insight.interests.map((interest) => (
                <span key={interest}>{interest}</span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <p className="muted">当前账号还没有粉丝画像数据。</p>
      )}
    </div>
  );
}

function DistributionBlock({ title, icon, data }: { title: string; icon: ReactNode; data: Distribution }) {
  const entries = Object.entries(data);
  return (
    <div className="audience-card">
      <div className="audience-card-title">
        {icon}
        <strong>{title}</strong>
      </div>
      <div className="distribution-list">
        {entries.map(([label, value]) => (
          <div key={label} className="distribution-row">
            <span>{label}</span>
            <div className="distribution-bar">
              <i style={{ width: `${Math.min(value, 100)}%` }} />
            </div>
            <strong>{value}%</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
