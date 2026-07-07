import { Archive, Ban, CalendarPlus, ChevronDown, Edit3, Link as LinkIcon, PauseCircle, Sparkles, Trash2, Video } from 'lucide-react';
import type { Content, IdeaScore, Topic } from '../../types';
import { CONTENT_STATUS_LABELS, TOPIC_STAGE_LABELS } from '../../types';
import { formatDateTime } from '../../utils/date';
import { PriorityBadge } from '../StatusBadge';
import { TopicScorePanel } from './TopicScorePanel';

export interface TopicCardItem {
  topic: Topic;
  content?: Content;
  platformNames: string[];
  score: IdeaScore;
  total: number;
}

interface TopicCardProps {
  item: TopicCardItem;
  accountNames: string;
  compact?: boolean;
  onScoreChange: (topic: Topic, key: keyof IdeaScore, value: number) => void;
  onOpenProduction: (topic: Topic, content?: Content) => void;
  onOpenAiDraft?: (topic: Topic) => void;
  onOpenSchedule: (topic: Topic, content?: Content) => void;
  onSaveMaterial?: (topic: Topic) => void;
  onChangeStage?: (topic: Topic, stage: Topic['stage']) => void;
  onEdit: (topic: Topic) => void;
  onDeleteTopic: (topic: Topic) => void;
  onDeleteContent: (content: Content) => void;
}

export function TopicCard({
  item,
  accountNames,
  compact = false,
  onScoreChange,
  onOpenProduction,
  onOpenAiDraft,
  onOpenSchedule,
  onSaveMaterial,
  onChangeStage,
  onEdit,
  onDeleteTopic,
  onDeleteContent
}: TopicCardProps) {
  const { topic, content, score, total, platformNames } = item;
  const scoreInsight = getScoreInsight(score);

  return (
    <article className={`idea-card ${compact ? 'topic-board-card' : ''}`} data-navigation-id={topic.id}>
      <div className="idea-card-header">
        <div>
          <span className="badge badge-green">{TOPIC_STAGE_LABELS[topic.stage]}</span>
          <PriorityBadge priority={topic.priority} />
          {content ? <span className="badge badge-blue">{CONTENT_STATUS_LABELS[content.status]}</span> : null}
        </div>
        <div className="idea-score">
          <strong>{total}</strong>
          <span>推荐分</span>
        </div>
      </div>

      <div className="idea-title-block">
        <strong>{topic.title}</strong>
        <p>{topic.source || '可以补充这个想法来自评论区、私信、热点或自己的观察。'}</p>
      </div>

      <div className="idea-meta">
        <span>{accountNames}</span>
        <span>{topic.type}</span>
        <span>{topic.tags.join(' / ') || topic.category || '未设置标签'}</span>
      </div>

      <div className="topic-core-stack">
        <InfoBlock label="目标人群" value={topic.targetAudience} />
        <InfoBlock label="用户痛点" value={topic.audiencePainPoint} />
        <InfoBlock label="内容角度" value={topic.contentAngle} />
      </div>

      <div className="topic-info-grid topic-secondary-info-grid">
        <InfoBlock label="预期互动点" value={topic.expectedInteraction} />
        <InfoBlock label="适合平台" value={platformNames.join(' / ') || '未设置'} />
        <InfoBlock label="参考链接" value={topic.referenceLink || '未设置'} />
      </div>

      {!compact ? (
        <details className="topic-score-details">
          <summary>
            <span>
              <strong>评分摘要</strong>
              <small>
                优势：{scoreInsight.strength} · 短板：{scoreInsight.weakness}
              </small>
            </span>
            <ChevronDown size={16} />
          </summary>
          <TopicScorePanel score={score} onChange={(key, value) => onScoreChange(topic, key, value)} />
        </details>
      ) : null}

      <div className="idea-card-actions idea-card-actions-compact">
        <div className="topic-action-primary">
          <button className="primary-button" type="button" onClick={() => onOpenProduction(topic, content)}>
            <Video size={15} />
            {content ? '查看生产' : '生成内容'}
          </button>
          <button className="secondary-button topic-schedule-button" type="button" onClick={() => onOpenSchedule(topic, content)}>
            <CalendarPlus size={15} />
            {topic.plannedPublishAt ? '调整排期' : '加入日历'}
          </button>
          {onOpenAiDraft ? (
            <button className="secondary-button" type="button" onClick={() => onOpenAiDraft(topic)}>
              <Sparkles size={15} />
              AI 生成文案/脚本
            </button>
          ) : null}
          {onSaveMaterial ? (
            <button className="secondary-button" type="button" onClick={() => onSaveMaterial(topic)}>
              <Archive size={15} />
              保存为素材
            </button>
          ) : null}
          {onChangeStage && !['paused', 'abandoned'].includes(topic.stage) ? (
            <button className="secondary-button" type="button" onClick={() => onChangeStage(topic, 'paused')}>
              <PauseCircle size={15} />
              暂缓
            </button>
          ) : null}
          {onChangeStage && topic.stage !== 'abandoned' ? (
            <button className="secondary-button" type="button" onClick={() => onChangeStage(topic, 'abandoned')}>
              <Ban size={15} />
              放弃
            </button>
          ) : null}
        </div>
        <div className="topic-action-secondary">
          <button className="icon-button" type="button" onClick={() => onEdit(topic)} aria-label="编辑选题信息" title="编辑信息">
            <Edit3 size={15} />
          </button>
          {content ? (
            <button className="icon-button danger" type="button" onClick={() => onDeleteContent(content)} aria-label="删除关联作品" title="删除作品">
              <Trash2 size={15} />
            </button>
          ) : (
            <button className="icon-button danger" type="button" onClick={() => onDeleteTopic(topic)} aria-label="删除选题" title="删除选题">
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>

      {topic.plannedPublishAt ? <p className="idea-schedule-note">已排期：{formatDateTime(topic.plannedPublishAt)}</p> : null}
    </article>
  );
}

function getScoreInsight(score: IdeaScore) {
  const scoreItems: Array<{ key: keyof IdeaScore; label: string; value: number }> = [
    { key: 'audiencePain', label: '痛点强度', value: score.audiencePain },
    { key: 'platformFit', label: '平台匹配', value: score.platformFit },
    { key: 'seriesPotential', label: '系列潜力', value: score.seriesPotential },
    { key: 'conversionValue', label: '转化价值', value: score.conversionValue },
    { key: 'productionDifficulty', label: '制作难度', value: 6 - score.productionDifficulty }
  ];
  const sorted = [...scoreItems].sort((a, b) => b.value - a.value);
  return {
    strength: sorted[0]?.label ?? '待补充',
    weakness: sorted[sorted.length - 1]?.label ?? '待补充'
  };
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <span>
      <small>{label}</small>
      {label === '参考链接' && value.startsWith('http') ? (
        <a href={value} target="_blank" rel="noreferrer">
          打开链接 <LinkIcon size={12} />
        </a>
      ) : (
        <strong>{value || '未设置'}</strong>
      )}
    </span>
  );
}
