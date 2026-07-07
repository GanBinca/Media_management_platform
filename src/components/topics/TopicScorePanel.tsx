import type { IdeaScore } from '../../types';

type ScoreKey = keyof IdeaScore;

const scoreLabels: Array<{ key: ScoreKey; label: string; hint: string }> = [
  { key: 'audiencePain', label: '痛点强度', hint: '用户是否真的需要' },
  { key: 'productionDifficulty', label: '制作难度', hint: '分数越高越难' },
  { key: 'platformFit', label: '平台匹配', hint: '适合当前账号吗' },
  { key: 'seriesPotential', label: '系列潜力', hint: '能否继续延展' },
  { key: 'conversionValue', label: '转化价值', hint: '是否有长期价值' }
];

interface TopicScorePanelProps {
  score: IdeaScore;
  onChange?: (key: ScoreKey, value: number) => void;
}

export function TopicScorePanel({ score, onChange }: TopicScorePanelProps) {
  return (
    <div className="score-panel">
      {scoreLabels.map((item) => (
        <label key={item.key} className="score-row">
          <span>
            {item.label}
            <small>{item.hint}</small>
          </span>
          <input
            type="range"
            min="1"
            max="5"
            value={score[item.key]}
            disabled={!onChange}
            onChange={(event) => onChange?.(item.key, Number(event.target.value))}
          />
          <strong>{score[item.key]}</strong>
        </label>
      ))}
    </div>
  );
}
