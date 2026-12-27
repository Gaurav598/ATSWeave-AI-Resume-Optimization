import { renderToBuffer } from "@react-pdf/renderer";
import {
  compileLatexRemote,
  getPdfEnginePreference,
  isLatexServiceConfigured,
  type PdfEngine,
} from "@/lib/latex/compile-remote";
import { ResumeDocument } from "@/lib/resume-doc/document";
import { resumePlainText } from "@/lib/resume-doc/plain-text";
import type { ResumeContent } from "@/lib/types";

export type RenderedResume = {
  pdf: Buffer;
  text: string;
  engine: PdfEngine;
  fallbackReason?: string;
};

/**
 * Renders the resume PDF via the in-process @react-pdf/renderer engine by
 * default, or via the opt-in Tectonic LaTeX sidecar when requested/configured.
 * Always falls back cleanly to @react-pdf/renderer if Tectonic fails.
 */
export async function renderResumePdf(options: {
  content: ResumeContent;
  templateSlug?: string | null;
  title?: string;
  latexSource?: string | null;
  engine?: PdfEngine | "auto";
}): Promise<RenderedResume> {
  const requestedEngine: PdfEngine =
    options.engine === "tectonic" || options.engine === "react-pdf"
      ? options.engine
      : getPdfEnginePreference();

  let fallbackReason: string | undefined;

  if (requestedEngine === "tectonic") {
    if (!isLatexServiceConfigured()) {
      fallbackReason = "LATEX_SERVICE_URL is not configured";
    } else if (!options.latexSource?.trim()) {
      fallbackReason = "No LaTeX source available for compilation";
    } else {
      try {
        const compiled = await compileLatexRemote(options.latexSource);
        const text =
          compiled.text.trim() || resumePlainText(options.content, options.templateSlug);
        return {
          pdf: compiled.pdf,
          text,
          engine: "tectonic",
        };
      } catch (error) {
        fallbackReason = error instanceof Error ? error.message : "Tectonic compilation failed";
        console.warn(`[pdf] Tectonic compile failed, falling back to react-pdf: ${fallbackReason}`);
      }
    }
  }

  const pdf = await renderToBuffer(
    ResumeDocument({
      content: options.content,
      templateSlug: options.templateSlug,
      title: options.title,
    }),
  );
  return {
    pdf: Buffer.from(pdf),
    text: resumePlainText(options.content, options.templateSlug),
    engine: "react-pdf",
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}
