import { Bookmark, Heart, MessageCircle, Play } from 'lucide-react';
import type { PlatformPublishConfig, PlatformPublishPayload } from '../../types';

export interface PlatformPublishPreviewProps {
  config: PlatformPublishConfig;
  payload: PlatformPublishPayload;
  accountName: string;
}

export function DouyinPublishPreview({ payload, accountName }: PlatformPublishPreviewProps) {
  return (
    <article className="platform-preview platform-preview-douyin">
      <div className="douyin-phone">
        <div className="vertical-cover">
          <span>{payload.coverUrl ? '封面已填写' : '竖屏封面'}</span>
          <Play size={30} />
        </div>
        <div className="douyin-side-actions">
          <PreviewAvatar label={accountName} />
          <Heart size={18} />
          <MessageCircle size={18} />
          <Bookmark size={18} />
        </div>
        <div className="douyin-copy">
          <strong>@{accountName}</strong>
          <p>{payload.body || payload.title || '填写文案后展示抖音信息流预览。'}</p>
          <PreviewTags tags={payload.topics} prefix="#" />
        </div>
      </div>
    </article>
  );
}

export function BilibiliPublishPreview({ payload }: PlatformPublishPreviewProps) {
  const category = readSpecialText(payload, 'category', '待选择分区');
  const collection = readSpecialText(payload, 'collection', '未加入合集');
  return (
    <article className="platform-preview platform-preview-bilibili">
      <div className="bili-upload-card">
        <div className="wide-cover">{payload.coverUrl ? '横屏封面已填写' : '16:9 横屏封面'}</div>
        <div className="bili-meta">
          <span className="badge badge-blue">{category}</span>
          <h3>{payload.title || '填写标题后展示 B站投稿预览'}</h3>
          <p>{payload.body || '简介会展示在视频详情页和投稿信息里。'}</p>
          <PreviewTags tags={payload.topics} />
          <div className="preview-hint-row">
            <span>{collection}</span>
            <span>{payload.enableScheduled ? '已设置定时发布' : '未设置定时发布'}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function XiaohongshuPublishPreview({ payload, accountName }: PlatformPublishPreviewProps) {
  const location = readSpecialText(payload, 'location', '未填写地点');
  const product = readSpecialText(payload, 'product', '未关联商品');
  const collection = readSpecialText(payload, 'collection', '未加入合集');
  return (
    <article className="platform-preview platform-preview-xhs">
      <div className="xhs-card">
        <div className="xhs-image-grid">
          {(payload.materialUrls.length ? payload.materialUrls.slice(0, 4) : ['首图', '图 2', '图 3']).map((item, index) => (
            <span key={`${item}-${index}`}>{index === 0 ? '封面' : `图 ${index + 1}`}</span>
          ))}
        </div>
        <h3>{payload.title || '填写标题后展示小红书笔记卡片'}</h3>
        <p>{payload.body || '正文会保留经验细节、关键词和行动建议。'}</p>
        <PreviewTags tags={payload.topics} prefix="#" />
        <div className="xhs-footer">
          <span>{accountName}</span>
          <span>{location}</span>
        </div>
        <div className="preview-hint-row">
          <span>{product}</span>
          <span>{collection}</span>
        </div>
      </div>
    </article>
  );
}

export function WechatChannelsPublishPreview({ payload, accountName }: PlatformPublishPreviewProps) {
  const location = readSpecialText(payload, 'location', '未填写位置');
  const visibility = readSpecialText(payload, 'visibility', '公开可见');
  const original = payload.specialFields.isOriginal === true ? '原创声明：已勾选' : '原创声明：未勾选';
  return (
    <article className="platform-preview platform-preview-channels">
      <div className="channels-card">
        <div className="channels-video">
          <Play size={34} />
          <span>{payload.coverUrl ? '视频封面已填写' : '竖屏视频预览'}</span>
        </div>
        <div className="channels-info">
          <PreviewAvatar label={accountName} />
          <strong>{accountName}</strong>
          <p>{payload.body || payload.title || '描述会展示在视频号卡片下方。'}</p>
          <div className="preview-hint-row">
            <span>{location}</span>
            <span>{visibility}</span>
            <span>{original}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function WechatOfficialAccountPublishPreview({ payload, accountName }: PlatformPublishPreviewProps) {
  const author = readSpecialText(payload, 'author', accountName);
  const summary = readSpecialText(payload, 'summary', '摘要会影响会话列表和转发卡片的阅读预期。');
  return (
    <article className="platform-preview platform-preview-mp">
      <div className="mp-editor">
        <div className="mp-cover">{payload.coverUrl ? '公众号封面已填写' : '文章封面'}</div>
        <h3>{payload.title || '填写标题后展示公众号文章预览'}</h3>
        <div className="mp-byline">
          <span>{author}</span>
          <span>{accountName}</span>
        </div>
        <p className="mp-summary">{summary}</p>
        <div className="mp-body">
          {(payload.body || '正文段落会在这里展示。建议检查小标题、图片和移动端阅读节奏。')
            .split('\n')
            .filter(Boolean)
            .slice(0, 4)
            .map((paragraph, index) => (
              <p key={`${paragraph}-${index}`}>{paragraph}</p>
            ))}
        </div>
        <div className="preview-hint-row">
          <span>手机预览后再群发</span>
          <span>{payload.enableScheduled ? '已设置定时群发提示' : '未设置定时群发'}</span>
        </div>
      </div>
    </article>
  );
}

function PreviewAvatar({ label }: { label: string }) {
  return <span className="preview-avatar">{label.slice(0, 1) || '账'}</span>;
}

function PreviewTags({ tags, prefix = '' }: { tags: string[]; prefix?: string }) {
  const visibleTags = tags.length ? tags : ['待填写标签'];
  return (
    <div className="preview-tags">
      {visibleTags.slice(0, 8).map((tag) => (
        <span key={tag}>
          {prefix}
          {tag}
        </span>
      ))}
    </div>
  );
}

function readSpecialText(payload: PlatformPublishPayload, key: keyof PlatformPublishPayload['specialFields'], fallback: string) {
  const value = payload.specialFields[key];
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}
