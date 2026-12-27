import "dotenv/config";
import { closeEventBus } from "@/lib/jobs/events";
import { processGenerationJob, type GenerationJobPayload } from "@/lib/jobs/process-generation";
import {
  WORKER_HEARTBEAT_KEY,
  closeQueueResources,
  createWorker,
  getRedisClient,
  redisUrl,
} from "@/lib/jobs/queue";
import { prisma } from "@/lib/prisma";

const HEARTBEAT_INTERVAL_MS = 10_000;
const HEARTBEAT_TTL_SECONDS = 30;

async function writeHeartbeat() {
  const client = getRedisClient();
  if (!client) return;
  if (client.status === "wait") await client.connect();
  await client.set(
    WORKER_HEARTBEAT_KEY,
    JSON.stringify({ pid: process.pid, updatedAt: new Date().toISOString() }),
    "EX",
    HEARTBEAT_TTL_SECONDS,
  );
}

async function main() {
  if (!redisUrl()) {
    console.error("[worker] REDIS_URL is not configured. Exiting.");
    process.exit(1);
  }

  const worker = createWorker(async (job) => {
    console.log(`[worker] starting job=${job.data.jobId} name=${job.name}`);
    if (job.name === "generate") {
      await processGenerationJob(job.data as GenerationJobPayload);
      console.log(`[worker] finished job=${job.data.jobId}`);
      return;
    }
    throw new Error(`Unsupported job type: ${job.name}`);
  });

  if (!worker) {
    console.error("[worker] Failed to create BullMQ worker.");
    process.exit(1);
  }

  worker.on("failed", (job, err) => {
    console.error(`[worker] failed job=${job?.id ?? "unknown"}:`, err.message);
  });

  await writeHeartbeat().catch((err) => {
    console.warn("[worker] initial heartbeat failed:", err instanceof Error ? err.message : err);
  });
  const heartbeat = setInterval(() => {
    void writeHeartbeat().catch(() => undefined);
  }, HEARTBEAT_INTERVAL_MS);

  console.log("[worker] ATSWeave BullMQ worker ready and listening on queue 'atsweave'");

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[worker] received ${signal}, shutting down gracefully...`);
    clearInterval(heartbeat);
    await worker.close().catch(() => undefined);
    const client = getRedisClient();
    if (client) await client.del(WORKER_HEARTBEAT_KEY).catch(() => undefined);
    await closeEventBus();
    await closeQueueResources();
    await prisma.$disconnect().catch(() => undefined);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  console.error("[worker] fatal error:", error);
  process.exit(1);
});
