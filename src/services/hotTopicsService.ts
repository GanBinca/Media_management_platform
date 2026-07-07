import type { AppData, HotTopic, HotTopicPlatform } from '../types';

export type HotTopicSort = 'heatDesc' | 'growthDesc' | 'capturedDesc';
export type HotTopicPlatformFilter = 'all' | HotTopicPlatform;

export interface HotTopicsQuery {
  platform: HotTopicPlatformFilter;
  keyword: string;
  category: string;
  sortBy: HotTopicSort;
}

export const HOT_TOPIC_PLATFORM_LABELS: Record<HotTopicPlatform, string> = {
  baidu: '百度',
  weibo: '微博',
  xiaohongshu: '小红书',
  douyin: '抖音',
  bilibili: 'B站'
};

export const HOT_TOPIC_TREND_LABELS: Record<HotTopic['trend'], string> = {
  rising: '上升',
  stable: '平稳',
  falling: '回落'
};

export function getHotTopics(data: AppData, query: HotTopicsQuery) {
  const keyword = query.keyword.trim().toLowerCase();
  return data.hotTopics
    .filter((hotTopic) => {
      const matchPlatform = query.platform === 'all' || hotTopic.platform === query.platform;
      const matchCategory = query.category === 'all' || hotTopic.category === query.category;
      const matchKeyword =
        !keyword ||
        hotTopic.name.toLowerCase().includes(keyword) ||
        hotTopic.category.toLowerCase().includes(keyword) ||
        hotTopic.keywords.join(',').toLowerCase().includes(keyword);
      return matchPlatform && matchCategory && matchKeyword;
    })
    .sort((a, b) => sortHotTopics(a, b, query.sortBy));
}

function sortHotTopics(a: HotTopic, b: HotTopic, sortBy: HotTopicSort) {
  if (sortBy === 'growthDesc') return b.growthRate - a.growthRate;
  if (sortBy === 'capturedDesc') return new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime();
  return b.heat - a.heat;
}
