import { Edit3, ExternalLink, Trash2 } from 'lucide-react';
import type { Content, Material, MaterialType, Topic } from '../../types';

interface MaterialCardProps {
  material: Material;
  linkedTopics: Topic[];
  linkedContents: Content[];
  onEdit: (material: Material) => void;
  onDelete: (material: Material) => void;
}

export function MaterialCard({ material, linkedTopics, linkedContents, onEdit, onDelete }: MaterialCardProps) {
  const hasArchive = Boolean(material.archivedTitle || material.archivedContent || material.archivedImageUrl);
  const usageTags = inferUsageTags(material, linkedTopics.length, linkedContents.length);
  const summary = getMaterialSummary(material);
  const linkedCount = linkedTopics.length + linkedContents.length;

  return (
    <article className="material-card">
      <div className="account-card-head">
        <div>
          <span className={`material-type-label ${materialTypeClass(material.type)}`}>{formatMaterialType(material.type)}</span>
          <h2>{material.name}</h2>
        </div>
        <div className="row-actions">
          <button className="icon-button" type="button" onClick={() => onEdit(material)} aria-label="编辑素材">
            <Edit3 size={16} />
          </button>
          <button className="icon-button danger" type="button" onClick={() => onDelete(material)} aria-label="删除素材">
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <p className="material-card-summary">{summary}</p>
      <div className="tag-list">
        {hasArchive ? <span className="badge badge-purple">已保存快照</span> : null}
        {linkedCount ? <span className="badge badge-blue">已关联 {linkedCount}</span> : null}
        {usageTags.map((tag) => (
          <span key={tag.label} className={`badge ${tag.className}`}>
            {tag.label}
          </span>
        ))}
        {material.tags.map((tag) => (
          <span key={tag} className="badge badge-gray">
            {tag}
          </span>
        ))}
        {!material.tags.length ? <span className="badge badge-yellow">未加标签</span> : null}
      </div>
      {material.sourceUrl ? (
        <a className="text-link" href={material.sourceUrl} target="_blank" rel="noreferrer">
          打开来源 <ExternalLink size={12} />
        </a>
      ) : null}
    </article>
  );
}

function formatMaterialType(type: MaterialType) {
  if (type === 'link') return '外部链接';
  if (type === 'case') return '案例快照';
  return type;
}

function materialTypeClass(type: MaterialType) {
  const classMap: Record<MaterialType, string> = {
    选题资料: 'material-type-topic',
    图片素材: 'material-type-image',
    视频素材: 'material-type-video',
    参考账号: 'material-type-account',
    数据案例: 'material-type-data',
    其他: 'material-type-other',
    link: 'material-type-link',
    case: 'material-type-case'
  };
  return classMap[type];
}

function getMaterialSummary(material: Material) {
  const candidates = [material.remark, material.archivedContent, material.archivedTitle, material.sourceUrl].map((item) => item?.trim() ?? '');
  const summary = candidates.find(Boolean) ?? '这条素材还没有补充简介，可编辑后添加一句话用途说明。';
  return summary.length > 72 ? `${summary.slice(0, 72)}...` : summary;
}

function inferUsageTags(material: Material, topicCount: number, contentCount: number) {
  const text = `${material.name} ${material.type} ${material.tags.join(' ')} ${material.remark}`.toLowerCase();
  const tags: Array<{ label: string; className: string }> = [];

  if (material.type === '选题资料' || topicCount > 0 || text.includes('选题')) {
    tags.push({ label: '可做选题', className: 'badge-green' });
  }
  if (text.includes('开头') || text.includes('标题') || text.includes('钩子') || text.includes('hook')) {
    tags.push({ label: '可做开头', className: 'badge-blue' });
  }
  if (material.type === '图片素材' || text.includes('封面') || text.includes('图片')) {
    tags.push({ label: '可做封面', className: 'badge-yellow' });
  }
  if (material.type === 'case' || material.type === '数据案例' || text.includes('案例')) {
    tags.push({ label: '可做案例', className: 'badge-purple' });
  }
  if (contentCount > 0 || text.includes('复盘') || text.includes('经验')) {
    tags.push({ label: '可做复盘引用', className: 'badge-orange' });
  }

  return uniqueUsageTags(tags).slice(0, 5);
}

function uniqueUsageTags(tags: Array<{ label: string; className: string }>) {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    if (seen.has(tag.label)) return false;
    seen.add(tag.label);
    return true;
  });
}
