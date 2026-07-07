import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface ComparePoint {
  name: string;
  views: number;
  interactions: number;
  followersGained: number;
  conversion: number;
}

interface PlatformCompareChartProps {
  title: string;
  description?: string;
  data: ComparePoint[];
}

const chartTooltipStyle = {
  background: 'var(--chart-tooltip-bg)',
  border: '1px solid var(--chart-tooltip-border)',
  borderRadius: '8px',
  color: 'var(--chart-tooltip-text)',
};

const chartTextStyle = {
  color: 'var(--chart-tooltip-text)',
};

export function PlatformCompareChart({ title, description, data }: PlatformCompareChartProps) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">对比分析</p>
          <h2>{title}</h2>
          {description ? <p className="muted">{description}</p> : null}
        </div>
      </div>
      <div className="chart-box compact-chart-box">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={data}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'var(--chart-axis)', fontSize: 11 }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--chart-axis)' }} />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTextStyle} itemStyle={chartTextStyle} />
            <Bar dataKey="views" name="播放/阅读" fill="var(--accent-700)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="interactions" name="互动" fill="var(--accent-500)" radius={[6, 6, 0, 0]} />
            <Bar dataKey="followersGained" name="涨粉" fill="var(--accent-300)" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
