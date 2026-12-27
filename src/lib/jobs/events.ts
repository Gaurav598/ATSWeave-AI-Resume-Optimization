import IORedis from "ioredis";
import { emitJobEvent, getRedisClient, jobChannel, onJobEvent, redisUrl } from "@/lib/jobs/queue";

type Buffered = { events: unknown[]; touchedAt: number };

const BUFFER_TTL_MS = 30 * 60 * 1000;
const BUFFER_TTL_SECONDS = 30 * 60;
const MAX_EVENTS_PER_JOB = 200;

const globalForEvents = globalThis as unknown as {
  __atsweaveEventBuffers?: Map<string, Buffered>;
  __atsweaveEventSub?: IORedis;
  __atsweaveSubListeners?: Map<string, Set<(event: unknown) => void>>;
};

function buffers(): Map<string, Buffered> {
  if (!globalForEvents.__atsweaveEventBuffers) {
    globalForEvents.__atsweaveEventBuffers = new Map();
  }
  return globalForEvents.__atsweaveEventBuffers;
}

function bufferKey(jobId: string): string {
  return `atsweave:job-events:${jobId}`;
}

function sweep() {
  const map = buffers();
  const cutoff = Date.now() - BUFFER_TTL_MS;
  for (const [jobId, buffer] of map) {
    if (buffer.touchedAt < cutoff) map.delete(jobId);
  }
}

function getSubscriber(): IORedis | null {
  const url = redisUrl();
  if (!url) return null;
  if (!globalForEvents.__atsweaveSubListeners) {
    globalForEvents.__atsweaveSubListeners = new Map();
  }
  if (!globalForEvents.__atsweaveEventSub) {
    const sub = new IORedis(url, { maxRetriesPerRequest: null, lazyConnect: true });
    sub.on("error", (err) => {
      console.error("[redis:sub] connection error:", err.message);
    });
    sub.on("message", (channel, message) => {
      const set = globalForEvents.__atsweaveSubListeners?.get(channel);
      if (!set?.size) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(message);
      } catch {
        return;
      }
      for (const listener of set) {
        try {
          listener(parsed);
        } catch {
          // ignore listener failure
        }
      }
    });
    globalForEvents.__atsweaveEventSub = sub;
  }
  return globalForEvents.__atsweaveEventSub;
}

export function pushJobEvent(jobId: string, event: unknown) {
  const map = buffers();
  const buffer = map.get(jobId) ?? { events: [], touchedAt: Date.now() };
  buffer.events.push(event);
  if (buffer.events.length > MAX_EVENTS_PER_JOB) {
    buffer.events.splice(0, buffer.events.length - MAX_EVENTS_PER_JOB);
  }
  buffer.touchedAt = Date.now();
  map.set(jobId, buffer);
  sweep();

  const redis = getRedisClient();
  if (redis) {
    const serialized = JSON.stringify(event);
    const key = bufferKey(jobId);
    const channel = jobChannel(jobId);
    void (async () => {
      try {
        if (redis.status === "wait") await redis.connect();
        await redis
          .multi()
          .rpush(key, serialized)
          .ltrim(key, -MAX_EVENTS_PER_JOB, -1)
          .expire(key, BUFFER_TTL_SECONDS)
          .publish(channel, serialized)
          .exec();
      } catch (err) {
        console.error("[events] redis publish failed:", err instanceof Error ? err.message : err);
      }
    })();
    return;
  }

  emitJobEvent(jobId, event);
}

export function getJobBuffer(jobId: string): unknown[] {
  return buffers().get(jobId)?.events ?? [];
}

export async function getJobBufferAsync(jobId: string): Promise<unknown[]> {
  const redis = getRedisClient();
  if (redis) {
    try {
      if (redis.status === "wait") await redis.connect();
      const rows = await redis.lrange(bufferKey(jobId), 0, -1);
      if (rows.length) {
        return rows
          .map((row) => {
            try {
              return JSON.parse(row);
            } catch {
              return null;
            }
          })
          .filter((item): item is unknown => item !== null);
      }
    } catch {
      // fall through to local buffer
    }
  }
  return getJobBuffer(jobId);
}

export function subscribeJobEvents(
  jobId: string,
  listener: (event: unknown) => void,
): () => void {
  const sub = getSubscriber();
  if (!sub) {
    return onJobEvent(jobId, listener);
  }

  const channel = jobChannel(jobId);
  const listeners = globalForEvents.__atsweaveSubListeners!;
  let set = listeners.get(channel);
  const isFirst = !set || set.size === 0;
  if (!set) {
    set = new Set();
    listeners.set(channel, set);
  }
  set.add(listener);

  if (isFirst) {
    void (async () => {
      try {
        if (sub.status === "wait") await sub.connect();
        await sub.subscribe(channel);
      } catch (err) {
        console.error("[events] redis subscribe failed:", err instanceof Error ? err.message : err);
      }
    })();
  }

  const offLocal = onJobEvent(jobId, listener);

  return () => {
    offLocal();
    const current = listeners.get(channel);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      listeners.delete(channel);
      void sub.unsubscribe(channel).catch(() => undefined);
    }
  };
}

export async function closeEventBus(): Promise<void> {
  if (globalForEvents.__atsweaveEventSub) {
    await globalForEvents.__atsweaveEventSub.quit().catch(() => undefined);
    globalForEvents.__atsweaveEventSub = undefined;
  }
  globalForEvents.__atsweaveSubListeners?.clear();
}

export { onJobEvent };
