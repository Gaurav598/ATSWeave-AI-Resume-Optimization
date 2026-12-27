export type PdfEngine = "react-pdf" | "tectonic";

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const COMPILE_TIMEOUT_MS = 45_000;
const HEALTH_TIMEOUT_MS = 3_000;

const UNSAFE_TEX_PATTERNS = [
  /\\write\s*18\b/i,
  /\\immediate\s*\\write\s*18\b/i,
  /\\directlua\b/i,
  /\\luaexec\b/i,
  /\\openin\b/i,
  /\\openout\b/i,
  /\\newwrite\b/i,
  /\\newread\b/i,
  /\\(input|include)\s*\{[^}]*(?:\/|\.\.|~)/i,
  /\\catcode\b/i,
];

export function latexServiceUrl(): string {
  return (process.env.LATEX_SERVICE_URL || "").trim().replace(/\/+$/, "");
}

export function isLatexServiceConfigured(): boolean {
  return Boolean(latexServiceUrl());
}

export function getPdfEnginePreference(): PdfEngine {
  const value = (process.env.LATEX_PDF_ENGINE || "react-pdf").trim().toLowerCase();
  return value === "tectonic" && isLatexServiceConfigured() ? "tectonic" : "react-pdf";
}

export function findUnsafeLatexDirective(latex: string): string | null {
  for (const pattern of UNSAFE_TEX_PATTERNS) {
    const match = latex.match(pattern);
    if (match) return match[0];
  }
  return null;
}

export async function checkLatexServiceHealth(): Promise<"disabled" | "ok" | "error"> {
  const baseUrl = latexServiceUrl();
  if (!baseUrl) return "disabled";
  try {
    const res = await fetch(`${baseUrl}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    if (!res.ok) return "error";
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean };
    return data.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}

export async function compileLatexRemote(latex: string): Promise<{ pdf: Buffer; text: string }> {
  const baseUrl = latexServiceUrl();
  if (!baseUrl) {
    throw new Error("LATEX_SERVICE_URL is not configured");
  }
  const blocked = findUnsafeLatexDirective(latex);
  if (blocked) {
    throw new Error(`Blocked unsafe LaTeX directive: ${blocked}`);
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = (process.env.LATEX_SERVICE_TOKEN || "").trim();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}/compile`, {
    method: "POST",
    headers,
    body: JSON.stringify({ latex }),
    signal: AbortSignal.timeout(COMPILE_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `LaTeX service returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as { pdfBase64?: unknown; text?: unknown };
  if (typeof data.pdfBase64 !== "string" || !data.pdfBase64.length) {
    throw new Error("LaTeX service returned empty PDF");
  }
  const pdf = Buffer.from(data.pdfBase64, "base64");
  if (!pdf.length || pdf.length > MAX_PDF_BYTES) {
    throw new Error("Compiled PDF size out of bounds");
  }
  if (pdf.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error("LaTeX service response is not a valid PDF");
  }
  return {
    pdf,
    text: typeof data.text === "string" ? data.text : "",
  };
}
