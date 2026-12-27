import { prisma } from "@/lib/prisma";
import { runAtsPipeline } from "@/lib/ai/pipeline";
import { pushJobEvent } from "@/lib/jobs/events";
import type { ResumeContent } from "@/lib/types";

export type GenerationJobPayload = {
  jobId: string;
  resumeId: string;
  userId: string;
  jd: string;
  profile: ResumeContent;
  latexTemplate: string;
  templateSlug?: string | null;
  confirmedKeywords?: string[];
};

const STEP_PROGRESS: Record<string, number> = {
  analyze: 15,
  match: 30,
  rewrite: 50,
  validate: 65,
  compile: 80,
  score: 92,
};

async function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Shared generation pipeline runner used by both the dedicated BullMQ worker
 * container (`scripts/worker.ts`) and the in-process fallback when Redis is unset.
 */
export async function processGenerationJob(payload: GenerationJobPayload): Promise<void> {
  const { jobId, resumeId, jd, profile, latexTemplate, templateSlug, confirmedKeywords } = payload;

  await prisma.aiJob.update({
    where: { id: jobId },
    data: { status: "running", step: "analyze", progress: 5 },
  });

  try {
    const result = await withTimeout(
      runAtsPipeline({
        jd,
        profile,
        latexTemplate,
        templateSlug,
        confirmedKeywords,
        // PDFs are rendered on demand by /api/resumes/[id]/pdf; skipping the
        // React PDF buffer here avoids loading @react-pdf/renderer inside the
        // standalone Node worker container while still compiling via Tectonic
        // when LATEX_PDF_ENGINE=tectonic is opted in.
        skipPdfBuffer: true,
        emit: async (event) => {
          pushJobEvent(jobId, event);
          if (event.type === "step" && event.status === "running") {
            await prisma.aiJob.update({
              where: { id: jobId },
              data: { step: event.step, progress: Math.min(95, STEP_PROGRESS[event.step] ?? 40) },
            });
          }
        },
      }),
      120_000,
      "AI generation timed out",
    );

    await prisma.resume.update({
      where: { id: resumeId },
      data: {
        latexSource: result.latexSource,
        contentJson: result.content as object,
        pdfUrl: `/api/resumes/${resumeId}/pdf`,
        plainText: result.rendered.text,
        atsScore: result.breakdown.score,
        matchedKeywords: {
          matched: result.breakdown.matched,
          missing: result.breakdown.missing,
        },
        atsBreakdown: result.breakdown as object,
      },
    });
    await prisma.resumeVersion.create({
      data: {
        resumeId,
        latexSource: result.latexSource,
        contentJson: result.content as object,
        note: "AI-generated ATS match",
      },
    });
    await prisma.aiJob.update({
      where: { id: jobId },
      data: {
        status: "done",
        step: "done",
        progress: 100,
        result: { score: result.breakdown.score, pdfEngine: result.rendered.engine } as object,
      },
    });
    // Emit "done" only after results are committed so clients never read stale rows.
    pushJobEvent(jobId, { type: "done" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Generation failed";
    pushJobEvent(jobId, { type: "error", message });
    await prisma.aiJob.update({
      where: { id: jobId },
      data: { status: "error", error: message },
    });
    throw error;
  }
}
