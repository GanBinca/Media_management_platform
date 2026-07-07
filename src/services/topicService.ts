import type { AppData, HotTopic, Topic, TopicInput } from '../types';
import { makeId } from '../utils/format';

export interface TopicMutationResult {
  data: AppData;
  topic: Topic;
}

export function addTopicToData(data: AppData, input: TopicInput): TopicMutationResult {
  const now = new Date().toISOString();
  const topic: Topic = {
    ...input,
    id: makeId('topic'),
    createdAt: now,
    updatedAt: now
  };

  return {
    topic,
    data: {
      ...data,
      topics: [topic, ...data.topics]
    }
  };
}

export function updateTopicInData(data: AppData, id: string, patch: Partial<TopicInput>) {
  const now = new Date().toISOString();
  return {
    ...data,
    topics: data.topics.map((topic) => (topic.id === id ? { ...topic, ...patch, updatedAt: now } : topic))
  };
}

export function deleteTopicFromData(data: AppData, id: string) {
  const now = new Date().toISOString();
  return {
    ...data,
    topics: data.topics.filter((topic) => topic.id !== id),
    contents: data.contents.map((content) => (content.topicId === id ? { ...content, topicId: '', updatedAt: now } : content)),
    materials: data.materials.map((material) =>
      material.topicIds.includes(id)
        ? { ...material, topicIds: material.topicIds.filter((topicId) => topicId !== id), updatedAt: now }
        : material
    )
  };
}

export function updateHotTopicInData(data: AppData, id: string, patch: Partial<HotTopic>) {
  return {
    ...data,
    hotTopics: data.hotTopics.map((hotTopic) => (hotTopic.id === id ? { ...hotTopic, ...patch } : hotTopic))
  };
}

