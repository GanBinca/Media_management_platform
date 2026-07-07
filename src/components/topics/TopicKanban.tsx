import { Archive, CalendarPlus, Edit3, RotateCcw, Trash2, Video } from 'lucide-react';
import type { Content, Topic, TopicStage } from '../../types';
import { CONTENT_STATUS_LABELS, TOPIC_STAGES, TOPIC_STAGE_LABELS } from '../../types';
import { formatDateTime } from '../../utils/date';
import { PriorityBadge } from '../StatusBadge';
import type { TopicCardItem } from './TopicCard';

interface TopicKanbanProps {
  items: TopicCardItem[];
  getAccountNames: (topic: Topic) => string;
  onOpenProduction: (topic: Topic, content?: Content) => void;
  onOpenSchedule: (topic: Topic, content?: Content) => void;
  onSaveMaterial?: (topic: Topic) => void;
  onChangeStage?: (topic: Topic, stage: Topic['stage']) => void;
  onEdit: (topic: Topic) => void;
  onDeleteTopic: (topic: Topic) => void;
  onDeleteContent: (content: Content) => void;
}

export function TopicKanban({
  items,
  getAccountNames,
  onOpenProduction,
  onOpenSchedule,
  onSaveMaterial,
  onChangeStage,
  onEdit,
  onDeleteTopic,
  onDeleteContent
}: TopicKanbanProps) {
  return (
    <section className="topic-board">
      {TOPIC_STAGES.map((stage) => (
        <TopicKanbanColumn
          key={stage}
          stage={stage}
          items={items.filter(({ topic }) => topic.stage === stage)}
          getAccountNames={getAccountNames}
          onOpenProduction={onOpenProduction}
          onOpenSchedule={onOpenSchedule}
          onSaveMaterial={onSaveMaterial}
          onChangeStage={onChangeStage}
          onEdit={onEdit}
          onDeleteTopic={onDeleteTopic}
          onDeleteContent={onDeleteContent}
        />
      ))}
    </section>
  );
}

function TopicKanbanColumn({
  stage,
  items,
  getAccountNames,
  onOpenProduction,
  onOpenSchedule,
  onSaveMaterial,
  onChangeStage,
  onEdit,
  onDeleteTopic,
  onDeleteContent
}: TopicKanbanProps & { stage: TopicStage }) {
  return (
    <div className="topic-board-column">
      <div className="topic-board-head">
        <div>
          <strong>{TOPIC_STAGE_LABELS[stage]}</strong>
          <div className="topic-board-tags">
            {getColumnTags(items).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </div>
        <span>{items.length}</span>
      </div>
      <div className="topic-board-list">
        {items.length ? (
          items.map((item) => (
            <TopicBoardCard
              key={item.topic.id}
              item={item}
              accountNames={getAccountNames(item.topic)}
              onOpenProduction={onOpenProduction}
              onOpenSchedule={onOpenSchedule}
              onSaveMaterial={onSaveMaterial}
              onChangeStage={onChangeStage}
              onEdit={onEdit}
              onDeleteTopic={onDeleteTopic}
              onDeleteContent={onDeleteContent}
            />
          ))
        ) : (
          <p className="muted">暂无选题</p>
        )}
      </div>
    </div>
  );
}

function TopicBoardCard({
  item,
  accountNames,
  onOpenProduction,
  onOpenSchedule,
  onSaveMaterial,
  onChangeStage,
  onEdit,
  onDeleteTopic,
  onDeleteContent
}: Omit<TopicKanbanProps, 'items' | 'getAccountNames'> & {
  item: TopicCardItem;
  accountNames: string;
}) {
  const { topic, content, platformNames, total } = item;
  const isInactive = topic.stage === 'paused' || topic.stage === 'abandoned';
  const primaryLabel = isInactive ? '重新启用' : content ? '查看生产' : '生成内容';
  const visibleTags = getCardTags(topic);

  return (
    <article className="topic-board-card" data-navigation-id={topic.id}>
      <div className="topic-board-card-head">
        <div>
          <PriorityBadge priority={topic.priority} />
          {content ? <span className="badge badge-blue">{CONTENT_STATUS_LABELS[content.status]}</span> : null}
        </div>
        <span className="topic-board-score">{total}</span>
      </div>

      <strong className="topic-board-title">{topic.title}</strong>
      <p className="topic-board-summary">{topic.audiencePainPoint || topic.contentAngle || topic.source || '补充痛点后再判断是否进入生产。'}</p>

      <div className="topic-board-tags">
        {visibleTags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>

      <div className="topic-board-meta">
        <span>{platformNames.join(' / ') || '未设置平台'}</span>
        <span>{accountNames}</span>
        {topic.plannedPublishAt ? <span>{formatDateTime(topic.plannedPublishAt)}</span> : null}
      </div>

      <div className="topic-board-actions">
        <button
          className="primary-button"
          type="button"
          onClick={() => {
            if (isInactive) {
              onChangeStage?.(topic, 'validated');
              return;
            }
            onOpenProduction(topic, content);
          }}
        >
          {isInactive ? <RotateCcw size={15} /> : <Video size={15} />}
          {primaryLabel}
        </button>
        {!isInactive ? (
          <button className="secondary-button topic-schedule-button" type="button" onClick={() => onOpenSchedule(topic, content)} title={topic.plannedPublishAt ? '调整排期' : '加入日历'}>
            <CalendarPlus size={15} />
          </button>
        ) : null}
        {onSaveMaterial ? (
          <button className="secondary-button" type="button" onClick={() => onSaveMaterial(topic)} title="保存为素材">
            <Archive size={15} />
          </button>
        ) : null}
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
    </article>
  );
}

function getColumnTags(items: TopicCardItem[]) {
  const counts = new Map<string, number>();
  items.forEach(({ topic }) => {
    getCardTags(topic).forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1));
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, 4)
    .map(([tag]) => tag);
}

function getCardTags(topic: Topic) {
  const tags = topic.tags.length ? topic.tags : [topic.category].filter(Boolean);
  return tags.slice(0, 4);
}
