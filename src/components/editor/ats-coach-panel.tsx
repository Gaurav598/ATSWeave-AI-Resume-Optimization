"use client";

import { useMemo } from "react";
import { CheckCircle2, Copy, Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { analyzeJobDescriptionHeuristic } from "@/lib/ats/analyze-jd";
import { scoreAts } from "@/lib/ats/score";
import { resumePlainText } from "@/lib/resume-doc/plain-text";
import type { ResumeContent } from "@/lib/types";
import { cn } from "@/lib/utils";

const MIN_JD_LENGTH = 40;

export function AtsCoachPanel({
  content,
  templateSlug,
  latexSource,
  jobDescription,
  onJobDescriptionChange,
}: {
  content: ResumeContent;
  templateSlug?: string | null;
  latexSource?: string;
  jobDescription: string;
  onJobDescriptionChange: (jd: string) => void;
}) {
  const analysis = useMemo(() => {
    if (jobDescription.trim().length < MIN_JD_LENGTH) return null;
    const parsed = analyzeJobDescriptionHeuristic(jobDescription);
    const plainText = resumePlainText(content, templateSlug);
    const breakdown = scoreAts({
      plainText,
      latexSource,
      analysis: parsed,
    });
    return { parsed, breakdown };
  }, [content, templateSlug, latexSource, jobDescription]);

  const copyMissing = async () => {
    const missing = analysis?.breakdown.missing ?? [];
    if (!missing.length) return;
    try {
      await navigator.clipboard.writeText(missing.join(", "));
      toast.success(`Copied ${missing.length} missing keywords`);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const b = analysis?.breakdown;
  const metrics = b
    ? [
        { label: "Keyword coverage", value: b.keywordCoverage },
        { label: "Must-have skills", value: b.mustHaveCoverage },
        { label: "Standard sections", value: b.sectionScore },
        { label: "Quantified bullets", value: b.quantificationScore ?? 0 },
        { label: "Action verbs", value: b.actionVerbScore ?? 0 },
        { label: "Formatting health", value: b.formattingScore },
      ]
    : [];

  return (
    <div className="space-y-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-foreground" /> Live ATS Coach
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Scored locally as you edit — no API calls required. Estimate only, not a vendor ATS score.
          </p>
        </div>
        {b ? (
          <div
            className="grid h-16 w-16 shrink-0 place-items-center rounded-full"
            style={{
              background: `conic-gradient(var(--accent) ${b.score * 3.6}deg, var(--border) 0deg)`,
            }}
            aria-label={`ATS alignment score ${b.score} out of 100`}
          >
            <div className="grid h-12 w-12 place-items-center rounded-full bg-card font-display text-lg">
              {b.score}
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="editor-jd-input" className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Target job description
        </label>
        <Textarea
          id="editor-jd-input"
          className="min-h-32 text-xs"
          placeholder="Paste the job description here to unlock live keyword gaps, action-verb checks, and bullet recommendations."
          value={jobDescription}
          onChange={(e) => onJobDescriptionChange(e.target.value)}
        />
        {jobDescription.trim().length > 0 && jobDescription.trim().length < MIN_JD_LENGTH ? (
          <p className="text-[11px] text-muted-foreground">
            Add at least {MIN_JD_LENGTH} characters for an accurate breakdown.
          </p>
        ) : null}
      </div>

      {!b ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-5 text-center text-xs text-muted-foreground">
          Paste a target job description above to see real-time keyword coverage, missing must-haves, and impact checks while you type.
        </div>
      ) : (
        <>
          <div className="grid gap-2.5 rounded-2xl border border-border bg-muted/25 p-4">
            {metrics.map((metric) => (
              <div key={metric.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{metric.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">{metric.value}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-border/80">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      metric.value >= 75
                        ? "bg-success"
                        : metric.value >= 45
                          ? "bg-foreground"
                          : "bg-amber-500",
                    )}
                    style={{ width: `${Math.max(0, Math.min(100, metric.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {b.recommendations && b.recommendations.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Top fixes</p>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {b.recommendations.map((tip) => (
                  <li key={tip} className="rounded-xl border border-border bg-background/70 px-3 py-2 leading-relaxed">
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {b.formattingIssues.length > 0 ? (
            <div className="space-y-1.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <p className="flex items-center gap-1.5 font-semibold">
                <TriangleAlert className="h-3.5 w-3.5" /> Formatting risks
              </p>
              <ul className="space-y-1 pl-4 list-disc">
                {b.formattingIssues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Matched ({b.matched.length})
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {b.matched.length ? (
                b.matched.slice(0, 24).map((keyword) => (
                  <Badge key={keyword} variant="accent">
                    {keyword}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">No matched keywords yet.</span>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Missing ({b.missing.length})
              </p>
              {b.missing.length > 0 ? (
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={copyMissing}>
                  <Copy className="h-3.5 w-3.5" /> Copy
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {b.missing.length ? (
                b.missing.slice(0, 24).map((keyword) => (
                  <Badge key={keyword} variant="outline">
                    {keyword}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  Every detected keyword is covered!
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Only add missing keywords where they genuinely reflect your experience.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
