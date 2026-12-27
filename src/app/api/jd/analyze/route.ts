import { z } from "zod";
import { getAIProvider } from "@/lib/ai";
import { coerceJdAnalysis } from "@/lib/ai/parse";
import { analyzeJobDescriptionHeuristic } from "@/lib/ats/analyze-jd";
import { enforceRateLimit } from "@/lib/rate-limit";
import { apiError, requireUser } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 30;

const AnalyzeSchema = z.object({
  jd: z.string().trim().min(10, "Paste a fuller job description").max(25_000, "Job description is too long"),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const limit = await enforceRateLimit(
      `jd-analyze:${user.id}`,
      Number(process.env.AI_RATE_LIMIT_PER_HOUR || 20) * 3,
    );
    if (!limit.allowed) {
      return Response.json({ error: "Too many analysis requests. Try again later." }, { status: 429 });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = AnalyzeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0]?.message || "Invalid job description" }, { status: 400 });
    }

    const ai = getAIProvider();
    try {
      const analysis = coerceJdAnalysis(
        await Promise.race([
          ai.analyzeJobDescription(parsed.data.jd),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 20_000)),
        ]),
      );
      return Response.json({ ...analysis, analysisSource: ai.id === "mock" ? "heuristic" : "ai" });
    } catch {
      const analysis = analyzeJobDescriptionHeuristic(parsed.data.jd);
      return Response.json({ ...analysis, analysisSource: "heuristic" });
    }
  } catch (error) {
    return apiError(error);
  }
}
