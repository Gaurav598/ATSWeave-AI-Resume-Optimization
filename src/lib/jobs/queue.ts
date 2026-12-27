import { EventEmitter } from "node:events";
import { Queue, Worker, type JobsOptions } from "bullmq";
import IORedis from "ioredis";

export const QUEUE_NAME = "atsweave";
export const WORKER_HEARTBEAT_KEY = "atsweave:worker:heartbeat";

export type JobName = "compile" | "generate";
export type JobPayload = Record<string, unknown>;

const emitter = new EventEmitter();
emitter.setMaxListeners(200);

const globalForQueue = globalThis as unknown as {
  __atsweaveQueueRedis?: IORedis;
  __atsweaveQueue?: Queue;
};

const localJobs = new Map<string, JobPayload & { name: JobName }>();

export function redisUrl(): string {
  return process.env.REDIS_URL?.trim() || "";
}

export function isBullMqEnabled(): boolean {
  const mode = (process.env.JOB_EXECUTION_MODE || "").trim().toLowerCase();
  return Boolean(redisUrl()) && mode !== "in-process";
}

export function getRedisClient(): IORedis | null {
  const url = redisUrl();
  if (!url) return null;
  if (!globalForQueue.__atsweaveQueueRedis) {
    globalForQueue.__atsweaveQueueRedis = new IORedis(url, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
    globalForQueue.__atsweaveQueueRedis.on("error", (err) => {
      console.error("[redis] connection error:", err.message);
    });
  }
  return globalForQueue.__atsweaveQueueRedis;
}

function getQueue(): Queue | null {
  const connection = getRedisClient();
  if (!connection) return null;
  if (!globalForQueue.__atsweaveQueue) {
    globalForQueue.__atsweaveQueue = new Queue(QUEUE_NAME, { connection });
  }
  return globalForQueue.__atsweaveQueue;
}

export function jobChannel(jobId: string): string {
  return `atsweave:job:${jobId}`;
}

export function onJobEvent(jobId: string, listener: (event: unknown) => void) {
  const channel = jobChannel(jobId);
  emitter.on(channel, listener);
  return () => emitter.off(channel, listener);
}

export function emitJobEvent(jobId: string, event: unknown) {
  emitter.emit(jobChannel(jobId), event);
}

export async function checkRedisHealth(): Promise<"disabled" | "ok" | "error"> {
  const client = getRedisClient();
  if (!client) return "disabled";
  try {
    if (client.status === "wait") await client.connect();
    const pong = await Promise.race([
      client.ping(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
    ]);
    return pong === "PONG" ? "ok" : "error";
  } catch {
    return "error";
  }
}

export async function checkWorkerHealth(): Promise<"in-process" | "ok" | "offline"> {
  if (!isBullMqEnabled()) return "in-process";
  const client = getRedisClient();
  if (!client) return "offline";
  try {
    if (client.status === "wait") await client.connect();
    const raw = await Promise.race([
      client.get(WORKER_HEARTBEAT_KEY),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
    ]);
    return raw ? "ok" : "offline";
  } catch {
    return "offline";
  }
}

export async function enqueueJob(
  name: JobName,
  jobId: string,
  payload: JobPayload,
  opts?: JobsOptions,
): Promise<void> {
  const q = getQueue();
  if (q) {
    await q.add(
      name,
      { jobId, ...payload },
      {
        jobId,
        attempts: 1,
        removeOnComplete: 50,
        removeOnFail: 50,
        ...opts,
      },
    );
    return;
  }
  localJobs.set(jobId, { name, jobId, ...payload });
}

export function consumeLocalJob(jobId: string) {
  const job = localJobs.get(jobId);
  localJobs.delete(jobId);
  return job;
}

export function createWorker(
  processor: (job: { name: string; data: JobPayload & { jobId: string } }) => Promise<void>,
) {
  const url = redisUrl();
  if (!url) return null;
  const connection = new IORedis(url, { maxRetriesPerRequest: null });
  connection.on("error", (err) => {
    console.error("[worker:redis] connection error:", err.message);
  });
  const concurrency = Math.max(1, Number(process.env.WORKER_CONCURRENCY || process.env.AI_MAX_CONCURRENCY || 4));
  return new Worker(
    QUEUE_NAME,
    async (job) => {
      await processor({ name: job.name, data: job.data as JobPayload & { jobId: string } });
    },
    { connection, concurrency },
  );
}

export async function closeQueueResources(): Promise<void> {
  if (globalForQueue.__atsweaveQueue) {
    await globalForQueue.__atsweaveQueue.close().catch(() => undefined);
    globalForQueue.__atsweaveQueue = undefined;
  }
  if (globalForQueue.__atsweaveQueueRedis) {
    await globalForQueue.__atsweaveQueueRedis.quit().catch(() => undefined);
    globalForQueue.__atsweaveQueueRedis = undefined;
  }
}
