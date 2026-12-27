import { load } from "cheerio";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { safeFetchPublicText } from "@/lib/security/url-guard";
import { apiError, requireUser } from "@/lib/session";

export const runtime = "nodejs";

const ImportSchema = z.object({
  url: z.string().trim().min(8).max(2048),
});

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const limit = await enforceRateLimit(`jd-import:${user.id}`, Number(process.env.ATS_CHECK_LIMIT_PER_HOUR || 30));
    if (!limit.allowed) {
      return Response.json({ error: "Too many import requests. Try again later." }, { status: 429 });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = ImportSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json({ error: "Enter a valid http(s) job URL." }, { status: 400 });
    }

    let html: string;
    try {
      html = await safeFetchPublicText(parsed.data.url, {
        maxBytes: 2 * 1024 * 1024,
        timeoutMs: 8000,
        maxRedirects: 3,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : "";
      if (/not allowed|embedded credentials/i.test(msg)) {
        return Response.json({ error: msg }, { status: 400 });
      }
      return Response.json(
        { error: "This job board blocked the import. Paste the description manually." },
        { status: 422 },
      );
    }

    const $ = load(html);
    $("script, style, nav, footer, noscript, svg, iframe").remove();
    const text = ($("article").text() || $("main").text() || $("body").text())
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (text.length < 80) {
      return Response.json(
        { error: "Could not extract a job description. Paste it manually." },
        { status: 422 },
      );
    }
    return Response.json({ text: text.slice(0, 20_000) });
  } catch (error) {
    return apiError(error);
  }
}
