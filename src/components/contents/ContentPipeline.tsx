import { AlertTriangle, ArrowRight, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Content, ContentStatus } from '../../types';
import { CONTENT_STATUS_LABELS } from '../../types';
import { daysBetween } from '../../utils/date';
import { ContentStatusBadge } from './ContentStatusBadge';

export interface PipelineNode {
  status: ContentStatus;
  count: number;
  stalled: number;
  percentage: number;
  to: string;
}

interface ContentPipelineProps {
  nodes: PipelineNode[];
  staleContents: Content[];
  getContentLinkState?: (contentId: string) => Record<string, unknown>;
  onContentNavigate?: (contentId: string) => void;
  onNodeNavigate?: () => void;
}

export function ContentPipeline({ nodes, staleContents, getContentLinkState, onContentNavigate, onNodeNavigate }: ContentPipelineProps) {
  const attentionNode = [...nodes]
    .filter((node) => node.status !== 'archived')
    .sort((a, b) => b.stalled - a.stalled || b.count - a.count)[0];

  return (
    <section className="flow-overview panel" id="content-flow" data-navigation-id="content-flow">
      <div className="panel-header flow-overview-header">
        <div>
          <p className="eyebrow">内容流程概览</p>
          <h2>内容进度一览</h2>
          <p className="muted">看看每条内容进行到哪一步，点击相应阶段即可继续处理。</p>
        </div>
        <div className="flow-attention">
          <Workflow size={18} />
          <span>内容最多的阶段</span>
          <strong>{attentionNode ? CONTENT_STATUS_LABELS[attentionNode.status] : '暂无内容'}</strong>
        </div>
      </div>

      <div className="flow-track">
        {nodes.map((node, index) => (
          <div className="flow-step-wrap" key={node.status}>
            <Link
              className={`flow-step ${attentionNode?.status === node.status ? 'flow-step-attention' : ''}`}
              to={node.to}
              onClick={onNodeNavigate}
            >
              <div className="flow-step-top">
                <ContentStatusBadge status={node.status} />
                <strong>{node.count}</strong>
              </div>
              <div className="flow-step-bar">
                <span style={{ width: `${node.percentage}%` }} />
              </div>
              <div className="flow-step-meta">
                <span>{node.percentage}%</span>
                <span className={node.stalled ? 'flow-stalled' : ''}>
                  {node.stalled ? `${node.stalled} 条待处理` : '进展正常'}
                </span>
              </div>
            </Link>
            {index < nodes.length - 1 ? <ArrowRight className="flow-arrow" size={17} /> : null}
          </div>
        ))}
      </div>

      {staleContents.length ? (
        <div className="flow-risk-band">
          <div className="flow-risk-title">
            <AlertTriangle size={17} />
            <div>
              <strong>长时间未更新</strong>
              <span>这些内容已有 7 天没有更新，可以继续处理或调整计划</span>
            </div>
          </div>
          <div className="flow-risk-list">
            {staleContents.map((content) => (
              <Link
                key={content.id}
                to={`/contents/${content.id}`}
                state={getContentLinkState?.(content.id)}
                data-navigation-id={content.id}
                onClick={() => onContentNavigate?.(content.id)}
              >
                <ContentStatusBadge status={content.status} />
                <span>{content.title}</span>
                <small>{daysBetween(content.updatedAt)} 天未更新</small>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="flow-health-band">
          <CheckHealthIcon />
          <p className="muted">很好，目前没有长时间未更新的内容。</p>
        </div>
      )}
    </section>
  );
}

function CheckHealthIcon() {
  return <span className="flow-health-dot" aria-hidden="true" />;
}
