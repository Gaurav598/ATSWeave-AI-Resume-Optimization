"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { TemplateThumbnail } from "@/components/gallery/template-thumbnail";

/** Matches the server's minimum for a usable job description. */
const MIN_JD_LENGTH = 40;

type ProfileResponse = {
  ready?: boolean;
  content?: { fullName?: string; email?: string };
};

export function MatchForm({ templateId }: { templateId: string }) {
  const router = useRouter();

  const { data: profile } = useQuery<ProfileResponse>({
    queryKey: ["profile"],
    queryFn: async () => (await fetch("/api/profile", { cache: "no-store" })).json(),
  });

  const { data: templates = [] } = useQuery({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch("/api/templates");
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
  });

  const template = templates.find(
    (t: { id: string; slug: string }) => t.id === templateId || t.slug === templateId,
  ) as { id: string; slug: string; name: string } | undefined;

  const [jd, setJd] = useState("");
  const [url, setUrl] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [starting, setStarting] = useState(false);

  // Mirrors the server's own readiness rule so the button never enables into a 400.
  const ready = Boolean(profile?.ready);

  const extract = useCallback(async (text: string, options?: { quiet?: boolean }) => {
    if (text.trim().length < MIN_JD_LENGTH) return;
    setExtracting(true);
    try {
      const res = await fetch("/api/jd/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jd: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (!options?.quiet) toast.error(data.error || "Could not read that job description");
        return;
      }
      const chips = Array.from(
        new Set([
          ...(data.mustHaveKeywords ?? []),
          ...(data.hardSkills ?? []),
          ...(data.tools ?? []),
        ]),
      ) as string[];
      setKeywords(chips);
      if (!chips.length && !options?.quiet) {
        toast.message("No clear keywords found — try a fuller job description.");
      }
    } catch {
      if (!options?.quiet) toast.error("Could not reach the keyword service");
    } finally {
      setExtracting(false);
    }
  }, []);

  // Keywords are promised "after you paste", so read them as the text settles
  // rather than waiting for the field to lose focus.
  useEffect(() => {
    if (jd.trim().length < MIN_JD_LENGTH) {
      setKeywords([]);
      return;
    }
    const timer = setTimeout(() => extract(jd, { quiet: true }), 600);
    return () => clearTimeout(timer);
  }, [jd, extract]);

  const importUrl = async () => {
    if (!url.trim()) return;
    setImporting(true);
    try {
      const res = await fetch("/api/jd/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok || !data.text) {
        toast.error(data.error || "Could not import. Paste the job description instead.");
        return;
      }
      setJd(data.text);
      await extract(data.text);
    } catch {
      toast.error("Import failed. Paste the job description manually.");
    } finally {
      setImporting(false);
    }
  };

  const generate = async () => {
    setStarting(true);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: template?.id || templateId,
          jd,
          confirmedKeywords: keywords,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PROFILE_REQUIRED") {
          toast.error(data.error, { description: "Opening your profile…" });
          router.push(`/profile?next=/match/${templateId}`);
          return;
        }
        toast.error(data.error || "Could not start generation");
        return;
      }
      router.push(`/generate/${data.resumeId}?jobId=${data.jobId}`);
    } catch {
      toast.error("Could not start generation");
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-12 sm:px-8 lg:py-16">
      <p className="eyebrow">AI match</p>
      <h1 className="mt-4 max-w-3xl font-display text-4xl sm:text-5xl">
        Match {template?.name ? template.name : "this template"} to the role.
      </h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[180px_1fr] lg:items-start">
        {template?.slug ? (
          <div className="preview-stage w-44 rounded-2xl border border-border p-2.5 lg:w-full">
            <div className="overflow-hidden rounded-sm bg-white shadow-lg">
              <TemplateThumbnail slug={template.slug} name={template.name} />
            </div>
          </div>
        ) : null}
        <div className="min-w-0 space-y-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Only facts from your career profile and the job description below are used. Nothing is
            invented, and skills you don&apos;t have are reported rather than claimed.
          </p>

          {!ready && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-foreground">
              <span>
                Add your name, email, and at least one role or degree first — we collect it once.
              </span>
              <Button
                size="sm"
                onClick={() => router.push(`/profile?next=/match/${templateId}`)}
              >
                Complete profile
              </Button>
            </div>
          )}

      <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-[0_12px_32px_-24px_rgba(9,9,11,0.12)]">
        <div className="grid gap-4">
          <div className="flex gap-2">
            <input
              className="h-10 flex-1 rounded-xl border border-border bg-background px-3.5 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-foreground focus:ring-2 focus:ring-ring/15"
              placeholder="Import from URL (many job boards block this — pasting is more reliable)"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <Button variant="secondary" onClick={importUrl} disabled={importing || !url.trim()}>
              {importing ? "Importing…" : "Import"}
            </Button>
          </div>

          <Textarea
            className="min-h-64"
            placeholder="Paste the full job description here."
            value={jd}
            onChange={(e) => setJd(e.target.value)}
          />

          <div className="text-xs text-muted-foreground">
            {extracting
              ? "Extracting keywords…"
              : keywords.length
                ? "Click any keyword to exclude it — the rest drive the rewrite."
                : "Paste a job description above and its keywords appear here."}
          </div>

          {keywords.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {keywords.map((keyword) => (
                <button
                  key={keyword}
                  type="button"
                  onClick={() => setKeywords((list) => list.filter((k) => k !== keyword))}
                  className="transition hover:opacity-75"
                >
                  <Badge variant="accent">{keyword} ×</Badge>
                </button>
              ))}
            </div>
          ) : null}

          <Button
            size="lg"
            disabled={!ready || jd.trim().length < MIN_JD_LENGTH || starting}
            onClick={generate}
          >
            {starting ? "Starting…" : "Generate ATS-matched resume"}
          </Button>
          {jd.trim().length > 0 && jd.trim().length < MIN_JD_LENGTH ? (
            <p className="text-xs text-muted-foreground">
              Paste a bit more of the job description (at least 40 characters).
            </p>
          ) : null}
        </div>
      </div>
      </div>
      </div>
    </div>
  );
}
