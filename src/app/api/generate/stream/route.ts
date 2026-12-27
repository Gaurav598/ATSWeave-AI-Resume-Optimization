import { getJobBufferAsync, subscribeJobEvents } from "@/lib/jobs/events";
import { prisma } from "@/lib/prisma";
import { apiError, requireUser } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const jobId = new URL(request.url).searchParams.get("jobId");
    if (!jobId) return new Response("Missing jobId", { status: 400 });

    const job = await prisma.aiJob.findFirst({
      where: { id: jobId, userId: user.id },
      select: { id: true },
    });
    if (!job) return new Response("Job not found", { status: 404 });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let closed = false;
        let off = () => {};
        let heartbeat: ReturnType<typeof setInterval> | null = null;
        let hardTimeout: ReturnType<typeof setTimeout> | null = null;

        const close = () => {
          if (closed) return;
          closed = true;
          if (heartbeat) clearInterval(heartbeat);
          if (hardTimeout) clearTimeout(hardTimeout);
          off();
          request.signal.removeEventListener("abort", close);
          try {
            controller.close();
          } catch {
            // already closed
          }
        };

        const sendRaw = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            close();
          }
        };

        const send = (event: unknown) => sendRaw(`data: ${JSON.stringify(event)}\n\n`);

        request.signal.addEventListener("abort", close, { once: true });
        if (request.signal.aborted) {
          close();
          return;
        }

        // Subscribe before replaying buffered events so nothing published during
        // the replay fetch is dropped; client handlers are idempotent per step.
        off = subscribeJobEvents(jobId, send);
        for (const event of await getJobBufferAsync(jobId)) {
          send(event);
        }
        heartbeat = setInterval(() => sendRaw(`: ping\n\n`), 15_000);
        hardTimeout = setTimeout(close, 5 * 60 * 1000);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
