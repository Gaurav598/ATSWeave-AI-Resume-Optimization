import { getAIProvider } from "@/lib/ai";
import { checkRedisHealth, checkWorkerHealth, isBullMqEnabled } from "@/lib/jobs/queue";
import { checkLatexServiceHealth, getPdfEnginePreference } from "@/lib/latex/compile-remote";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  let database: "ok" | "error" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }

  let ai = "unknown";
  try {
    ai = getAIProvider().id;
  } catch {
    ai = "error";
  }

  const [redis, worker, latex] = await Promise.all([
    checkRedisHealth(),
    checkWorkerHealth(),
    checkLatexServiceHealth(),
  ]);

  const ok = database === "ok";
  return Response.json(
    {
      ok,
      name: "ATSWeave",
      database,
      redis,
      workerMode: isBullMqEnabled() ? "bullmq" : "in-process",
      worker,
      latex,
      pdfEngine: getPdfEnginePreference(),
      ai,
      demoLogin: process.env.AUTH_DEMO_LOGIN === "true",
    },
    { status: ok ? 200 : 503 },
  );
}
