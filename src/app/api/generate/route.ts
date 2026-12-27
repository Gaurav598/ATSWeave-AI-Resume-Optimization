import { randomUUID } from "node:crypto";
import { withAiConcurrency } from "@/lib/ai/concurrency";
import { processGenerationJob, type GenerationJobPayload } from "@/lib/jobs/process-generation";
import { enqueueJob, isBullMqEnabled } from "@/lib/jobs/queue";
import { injectLatex } from "@/lib/latex/inject";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { isProfileReady, profileToContent } from "@/lib/resume-content";
import { apiError, requireUser } from "@/lib/session";
import { getTemplateByIdOrSlug } from "@/lib/templates";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Job posts lead with the role, so the opening line makes a far more useful
 * resume title than the profile's generic target role. Only that line is
 * considered — scanning further down picks up responsibility bullets.
 */
function roleFromJd(jd: string): string {
  const first = jd.split("\n").map((value) => value.trim()).find(Boolean) ?? "";
  if (first.length < 3 || first.length > 60) return "";
  if (/^[-•*\d]/.test(first)) return "";
  // Trim a trailing company or location clause: "Backend Engineer — Acme, NYC".
  const role = first.replace(/\s*[—–|,].*$/, "").trim();
  return role.split(/\s+/).length <= 8 ? role.slice(0, 48) : "";
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const hourly = await enforceRateLimit(`ai:${user.id}`, Number(process.env.AI_RATE_LIMIT_PER_HOUR || 20));
    if (!hourly.allowed) {
      return Response.json(
        { error: "AI rate limit reached (hourly). Try again later." },
        { status: 429, headers: { "Retry-After": "3600" } },
      );
    }
    const daily = await enforceRateLimit(`ai-day:${user.id}`, Number(process.env.AI_RATE_LIMIT_PER_DAY || 50), 24);
    if (!daily.allowed) {
      return Response.json({ error: "Daily AI quota reached. Upgrade or try tomorrow." }, { status: 429 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const jd = typeof body.jd === "string" ? body.jd : "";
    if (jd.trim().length < 40) {
      return Response.json({ error: "Paste a fuller job description (at least ~40 characters)." }, { status: 400 });
    }

    const template = await getTemplateByIdOrSlug(typeof body.templateId === "string" ? body.templateId : "");
    if (!template?.latexSource) {
      return Response.json({ error: "Template not found in database" }, { status: 404 });
    }

    const profile = await prisma.userProfile.findUnique({ where: { userId: user.id } });
    const content = profileToContent(user, profile);
    if (!isProfileReady(content)) {
      return Response.json(
        {
          error: "Complete your career profile first. AI only uses facts you provide — never invents jobs.",
          code: "PROFILE_REQUIRED",
        },
        { status: 400 },
      );
    }

    const latexSource = injectLatex(template.latexSource, content);
    const month = new Date().toLocaleString("en-US", { month: "short", year: "numeric" });
    const resume = await prisma.resume.create({
      data: {
        userId: user.id,
        templateId: template.id,
        title: `${roleFromJd(jd) || content.targetRole || "Resume"} — ${month}`,
        mode: "ats_matched",
        jobDescription: jd,
        latexSource,
        contentJson: content as object,
        sourceContentJson: content as object,
      },
    });

    const jobId = randomUUID();
    await prisma.aiJob.create({
      data: {
        id: jobId,
        userId: user.id,
        resumeId: resume.id,
        type: "ats_generate",
        status: "queued",
        step: "queued",
      },
    });

    const payload: GenerationJobPayload = {
      jobId,
      resumeId: resume.id,
      userId: user.id,
      jd,
      profile: content,
      latexTemplate: template.latexSource,
      templateSlug: template.slug,
      confirmedKeywords: Array.isArray(body.confirmedKeywords)
        ? body.confirmedKeywords.filter((k): k is string => typeof k === "string")
        : undefined,
    };

    let execution: "bullmq" | "in-process" = "in-process";
    if (isBullMqEnabled()) {
      try {
        await enqueueJob("generate", jobId, payload);
        execution = "bullmq";
      } catch (err) {
        console.warn(
          "[generate] BullMQ enqueue failed, falling back to in-process:",
          err instanceof Error ? err.message : err,
        );
      }
    }

    if (execution === "in-process") {
      void withAiConcurrency(() =>
        processGenerationJob(payload).catch(() => {
          // Errors are already persisted on AiJob and broadcast over SSE.
        }),
      );
    }

    return Response.json({ resumeId: resume.id, jobId, execution });
  } catch (error) {
    return apiError(error);
  }
}
