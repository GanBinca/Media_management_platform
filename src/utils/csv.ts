import type { Content, Review } from '../types';

function escapeCell(value: string | number | boolean) {
  const raw = String(value ?? '');
  if (/[",\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>) {
  const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportContents(contents: Content[]) {
  downloadCsv(
    'content-plan.csv',
    ['标题', '状态', '类型', '栏目', '标签', '优先级', '计划发布时间', '备注'],
    contents.map((content) => [
      content.title,
      content.status,
      content.type,
      content.category,
      content.tags.join('|'),
      content.priority,
      content.plannedPublishAt,
      content.remark
    ])
  );
}

export function exportReviews(contents: Content[], reviews: Review[]) {
  const titleById = new Map(contents.map((content) => [content.id, content.title]));
  downloadCsv(
    'content-reviews.csv',
    ['内容标题', '表现判断', '表现原因', '可复用经验', '下次优化点', '是否做系列'],
    reviews.map((review) => [
      titleById.get(review.contentId) ?? '',
      review.performanceLevel,
      review.reason,
      review.reusableExperience,
      review.nextOptimization,
      review.makeSeries ? '是' : '否'
    ])
  );
}
