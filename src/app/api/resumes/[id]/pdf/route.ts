import { prisma } from "@/lib/prisma";
import { injectLatex } from "@/lib/latex/inject";
import { renderResumePdf } from "@/lib/resume-doc/render";
import { requireUser, apiError } from "@/lib/session";
import type { ResumeContent } from "@/lib/types";

export const runtime = "nodejs";

function safeFilename(title: string) {
  const base = title.replace(/[^\w\- ]+/g, "").trim() || "resume";
  return `${base}.pdf`;
}

/**
 * Renders the current content on every request. Defaults to the in-process
 * React PDF engine (matching the live editor preview). Passing ?engine=tectonic
 * opts into the remote Tectonic LaTeX sidecar when configured, with automatic
 * fallback to React PDF if unavailable.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const resume = await prisma.resume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return new Response("Not found", { status: 404 });
    if (!resume.contentJson || typeof resume.contentJson !== "object") {
      return Response.json({ error: "Resume has no content to render" }, { status: 400 });
    }

    const template = await prisma.resumeTemplate.findFirst({
      where: { id: resume.templateId },
      select: { slug: true, latexSource: true },
    });

    const url = new URL(request.url);
    const engineParam = (url.searchParams.get("engine") || "auto").toLowerCase();
    const engine =
      engineParam === "tectonic" || engineParam === "react-pdf" ? engineParam : "auto";

    const content = resume.contentJson as ResumeContent;
    const latexSource = template?.latexSource
      ? injectLatex(template.latexSource, content)
      : resume.latexSource;

    const { pdf, text, engine: usedEngine, fallbackReason } = await renderResumePdf({
      content,
      templateSlug: template?.slug,
      title: resume.title,
      latexSource,
      engine,
    });

    if (resume.plainText !== text) {
      await prisma.resume.update({ where: { id }, data: { plainText: text } }).catch(() => undefined);
    }

    const download = url.searchParams.get("download");
    const headers: Record<string, string> = {
      "Content-Type": "application/pdf",
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Content-Disposition": download
        ? `attachment; filename="${safeFilename(resume.title)}"`
        : "inline",
      "X-Pdf-Engine": usedEngine,
    };
    if (fallbackReason) {
      headers["X-Pdf-Fallback"] = "1";
    }

    return new Response(new Uint8Array(pdf), { headers });
  } catch (error) {
    return apiError(error);
  }
}
