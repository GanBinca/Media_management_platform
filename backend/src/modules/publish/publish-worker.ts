import type { BackendEnv } from '../../config/env.js';
import { prisma } from '../../shared/prisma.js';
import { executePublishJobById } from './publish.module.js';

interface ScheduledJobLike {
  readonly status: string;
  readonly scheduledAt: Date | null;
}

const DEFAULT_WORKER_INTERVAL_MS = 60_000;
let workerTimer: NodeJS.Timeout | null = null;
let workerRunning = false;

export function shouldExecuteScheduledPublishJob(job: ScheduledJobLike, now = new Date()): boolean {
  return job.status === 'scheduled' && job.scheduledAt instanceof Date && job.scheduledAt.getTime() <= now.getTime();
}

export function startPublishJobWorker(env: BackendEnv, intervalMs = DEFAULT_WORKER_INTERVAL_MS): void {
  if (workerTimer) return;

  workerTimer = setInterval(() => {
    executeDuePublishJobs(env).catch((error) => {
      console.error('Publish job worker failed', {
        message: error instanceof Error ? error.message : String(error)
      });
    });
  }, intervalMs);
  workerTimer.unref();
}

export function stopPublishJobWorker(): void {
  if (!workerTimer) return;
  clearInterval(workerTimer);
  workerTimer = null;
}

export async function executeDuePublishJobs(env: BackendEnv, now = new Date()): Promise<number> {
  if (workerRunning) return 0;
  workerRunning = true;

  try {
    const dueJobs = await prisma.publishJob.findMany({
      where: {
        status: 'scheduled',
        scheduledAt: {
          lte: now
        }
      },
      select: {
        id: true,
        userId: true,
        status: true,
        scheduledAt: true
      },
      take: 20,
      orderBy: {
        scheduledAt: 'asc'
      }
    });

    let executedCount = 0;
    for (const job of dueJobs) {
      if (!shouldExecuteScheduledPublishJob(job, now)) continue;
      await executePublishJobById(env, job.userId, job.id, undefined, 'publish.job.worker_execute');
      executedCount += 1;
    }

    return executedCount;
  } finally {
    workerRunning = false;
  }
}
