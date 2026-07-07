import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface TrendPoint {
  name: string;
  views: number;
  interactions: number;
  followersGained: number;
}

interface AccountTrendChartProps {
  data: TrendPoint[];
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

export function AccountTrendChart({ data }: AccountTrendChartProps) {
  return (
    <div className="panel panel-large analytics-trend-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">趋势图</p>
          <h2>播放/阅读、互动与涨粉趋势</h2>
        </div>
      </div>
      <div className="chart-box analytics-main-chart">
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={data}>
            <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'var(--chart-axis)' }} />
            <YAxis tickLine={false} axisLine={false} tick={{ fill: 'var(--chart-axis)' }} />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={chartTextStyle} itemStyle={chartTextStyle} />
            <Line type="monotone" dataKey="views" name="播放/阅读" stroke="var(--accent-700)" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="interactions" name="互动" stroke="var(--accent-500)" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="followersGained" name="涨粉" stroke="var(--accent-300)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
