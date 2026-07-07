import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldExecuteScheduledPublishJob } from './publish-worker.js';

test('定时发布 worker 只执行已到点的 scheduled 任务', () => {
  const now = new Date('2026-06-29T12:00:00.000Z');

  assert.equal(
    shouldExecuteScheduledPublishJob({ status: 'scheduled', scheduledAt: new Date('2026-06-29T11:59:59.000Z') }, now),
    true
  );
  assert.equal(
    shouldExecuteScheduledPublishJob({ status: 'scheduled', scheduledAt: new Date('2026-06-29T12:00:01.000Z') }, now),
    false
  );
  assert.equal(
    shouldExecuteScheduledPublishJob({ status: 'success', scheduledAt: new Date('2026-06-29T11:59:59.000Z') }, now),
    false
  );
  assert.equal(
    shouldExecuteScheduledPublishJob({ status: 'scheduled', scheduledAt: null }, now),
    false
  );
});
