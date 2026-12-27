"use client";

import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { Check, CircleAlert, CircleDashed, Download, LoaderCircle } from "lucide-react";
import { TailorDiff } from "@/components/generate/tailor-diff";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ResumePdfFrame } from "@/components/resume/resume-pdf-frame";
import { useResumePdf } from "@/components/resume/use-resume-pdf";
import {
  GENERATION_STEPS,
  type AtsBreakdown,
  type GenerationStep,
  type PipelineWarning,
  type ResumeContent,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type StepStatus = "idle" | "running" | "done" | "error";
type StepState = Record<GenerationStep, StepStatus>;

const INITIAL_STEPS: StepState = {
  analyze: "idle",
  match: "idle",
  rewrite: "idle",
  validate: "idle",
  compile: "idle",
  score: "idle",
};

type ResumePayload = {
  id: string;
  title: string;
  contentJson: ResumeContent;
  sourceContentJson?: ResumeContent | null;
  atsBreakdown?: AtsBreakdown | null;
  matchedKeywords?: { matched?: string[]; missing?: string[] } | null;
  template?: { slug: string; name: string } | null;
};

export function GenerateView({ resumeId, jobId }: { resumeId: string; jobId: string }) {
  const router = useRouter();
  const [steps, setSteps] = useState<StepState>(INITIAL_STEPS);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<PipelineWarning[]>([]);
  const [score, setScore] = useState<AtsBreakdown | null>(null);
  const [done, setDone] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const reduceMotion = useReducedMotion();
  const settled = useRef(false);

  const finish = (nextFailure?: string) => {
    if (settled.current) return;
    settled.current = true;
    if (nextFailure) {
      setFailure(nextFailure);
      setSteps((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next) as GenerationStep[]) {
          if (next[key] === "running") next[key] = "error";
        }
        return next;
      });
    } else {
      setProgress(100);
      setDone(true);
    }
  };

  useEffect(() => {
    const encodedJobId = encodeURIComponent(jobId);
    const source = new EventSource(`/api/generate/stream?jobId=${encodedJobId}`);

    source.onmessage = (message) => {
      let event: { type: string; [key: string]: unknown };
      try {
        event = JSON.parse(message.data);
      } catch {
        return;
      }
      if (event.type === "step") {
        if (!GENERATION_STEPS.some((step) => step.id === event.step) || !["running", "done", "error"].includes(String(event.status))) return;
        setSteps((prev) => ({
          ...prev,
          [event.step as GenerationStep]: event.status as StepStatus,
        }));
      }
      if (event.type === "step" && event.status === "done") {
        setProgress((current) => Math.max(current, Math.round((GENERATION_STEPS.findIndex((step) => step.id === event.step) + 1) / GENERATION_STEPS.length * 100)));
      }
      if (event.type === "provider") setProvider(event.id as string);
      if (event.type === "keywords") setKeywords(event.keywords as string[]);
      if (event.type === "warnings") setWarnings(event.warnings as PipelineWarning[]);
      if (event.type === "score") setScore(event.breakdown as AtsBreakdown);
      if (event.type === "error") {
        finish((event.message as string) || "Generation failed");
        source.close();
      }
      if (event.type === "done") {
        finish();
        source.close();
      }
    };

    source.onerror = () => {
      // The stream is best-effort; polling below is the source of truth.
      source.close();
    };

    // Durable fallback: resolves the run even if the stream never connects.
    const checkStatus = async () => {
      if (settled.current) return;
      try {
        const res = await fetch(`/api/generate/status?jobId=${encodedJobId}`, { cache: "no-store" });
        if (!res.ok) return;
        const job = (await res.json()) as { status: string; step?: string; progress?: number; error?: string | null };
        if (typeof job.progress === "number") {
          const clamped = Math.max(0, Math.min(100, job.progress));
          setProgress((current) => Math.max(current, clamped));
        }
        const currentIndex = GENERATION_STEPS.findIndex((step) => step.id === job.step);
        if (currentIndex >= 0 || job.status === "done") {
          setSteps((previous) => {
            const next = { ...previous };
            GENERATION_STEPS.forEach((step, index) => {
              if (job.status === "done" || index < currentIndex) next[step.id] = "done";
              else if (index === currentIndex && next[step.id] === "idle" && job.status === "running") next[step.id] = "running";
            });
            return next;
          });
        }
        if (job.status === "done") finish();
        if (job.status === "error") finish(job.error || "Generation failed");
      } catch {
        // transient — try again on the next tick
      }
    };
    void checkStatus();
    const poll = setInterval(checkStatus, 2500);

    return () => {
      clearInterval(poll);
      source.close();
    };
  }, [jobId]);

  const { data: resume } = useQuery<ResumePayload>({
    queryKey: ["resume", resumeId],
    queryFn: async () => (await fetch(`/api/resumes/${resumeId}`, { cache: "no-store" })).json(),
    enabled: done,
    refetchOnWindowFocus: false,
    retry: 3,
    retryDelay: 600,
  });

  const tailoredPdf = useResumePdf({
    content: resume?.contentJson ?? null,
    templateSlug: resume?.template?.slug,
    title: resume?.title,
    enabled: Boolean(resume?.contentJson),
  });

  const breakdown = score ?? resume?.atsBreakdown ?? null;
  const scoreValue = breakdown?.score ?? 0;
  const activeStep = GENERATION_STEPS.find((step) => steps[step.id] === "running");

  return (
    <div className="ambient-section relative min-h-[calc(100vh-64px)] px-6 py-10 sm:px-8">
      <div className="relative z-10 mx-auto w-full max-w-6xl">
        <p className="eyebrow">Generation pipeline</p>
        <h1 className="mt-4 font-display text-4xl sm:text-5xl">Your resume is taking shape.</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">We match your real experience to the role, check every claim, and render the final PDF. Each stage below follows the live job state.</p>

        {provider === "mock" ? (
          <div className="mt-6 rounded-2xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
            No language model is configured, so this run uses rule-based matching: your skills and bullets
            are reordered and lightly reworded around the job&apos;s keywords. Set an AI provider key for
            full rewriting.
          </div>
        ) : null}

        {failure ? (
          <div className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
            <p className="font-medium">Generation failed</p>
            <p className="mt-1 text-sm text-muted-foreground">{failure}</p>
            <div className="mt-4 flex gap-2">
              <Button size="sm" onClick={() => router.back()}>
                Try again
              </Button>
              <Button size="sm" variant="secondary" onClick={() => router.push(`/editor/${resumeId}`)}>
                Edit this resume manually
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-8 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-5 sm:px-7">
            <div><p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Live build</p>
              <h2 aria-live="polite" className="mt-1 font-display text-xl">{failure ? "The run stopped" : done ? "Your resume is ready" : activeStep?.label ?? "Waiting for the run"}</h2></div>
            <span className="rounded-full border border-border bg-muted px-3 py-1 font-mono text-xs tabular-nums text-foreground">{progress}%</span>
          </div>
          <div className="h-1 bg-muted" role="progressbar" aria-label="Generation progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <motion.div className="h-full bg-foreground" animate={{ width: `${progress}%` }} transition={reduceMotion ? { duration: 0 } : { duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <ol className="grid gap-3 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
          {GENERATION_STEPS.map((step) => {
            const status = steps[step.id];
            return (
              <motion.li
                key={step.id}
                layout={!reduceMotion}
                className={cn(
                  "relative flex min-h-[96px] items-center gap-3 overflow-hidden rounded-2xl border border-border bg-card px-4 py-4 transition-colors",
                  status === "running" && "border-foreground/50 bg-muted/60",
                  status === "done" && "border-success/25",
                  status === "error" && "border-red-500/40",
                )}
              >
                {status === "running" && !reduceMotion && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-2xl border border-foreground/40" animate={{ opacity: [0.25, 0.85, 0.25] }} transition={{ duration: 1.6, repeat: Infinity }} />}
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground", status === "running" && "bg-foreground text-background", status === "done" && "bg-success-soft text-success", status === "error" && "bg-red-500/10 text-red-600")}>
                  {status === "done" ? <Check className="h-4 w-4" /> : status === "running" ? <LoaderCircle className={cn("h-4 w-4", !reduceMotion && "animate-spin")} /> : status === "error" ? <CircleAlert className="h-4 w-4" /> : <CircleDashed className="h-4 w-4" />}
                </span>
                <span className="min-w-0"><span className="block text-sm font-medium tracking-[-0.01em]">{step.label}</span><span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{status === "idle" ? (failure ? "Not reached" : "Queued") : status === "done" ? "Complete" : status === "running" ? "In progress" : "Stopped"}</span></span>
              </motion.li>
            );
          })}
          </ol>
        </div>

        {keywords.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {keywords.map((keyword) => (
              <motion.div key={keyword} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                <Badge variant="accent">{keyword}</Badge>
              </motion.div>
            ))}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
            {warnings.slice(0, 6).map((warning) => (
              <div key={warning.message}>{warning.message}</div>
            ))}
          </div>
        )}

        {done && breakdown && (
          <div className="mt-10 grid gap-8 lg:grid-cols-[0.72fr_1.28fr]">
            <div className="grid place-items-start rounded-2xl border border-border bg-card p-6 sm:p-8">
              <div className="mx-auto">
                <div
                  className="grid h-40 w-40 place-items-center rounded-full"
                  style={{
                    background: `conic-gradient(var(--accent) ${scoreValue * 3.6}deg, var(--border) 0deg)`,
                  }}
                >
                  <div className="grid h-28 w-28 place-items-center rounded-full bg-card font-display text-3xl tabular-nums">
                    {scoreValue}
                  </div>
                </div>
              </div>
              <p className="mt-4 w-full text-center text-sm text-muted-foreground">
                Keyword &amp; structure match
              </p>
              <div className="mt-5 w-full space-y-2.5 text-xs">
                {[
                  { label: "Keywords", value: breakdown.keywordCoverage },
                  { label: "Must-have", value: breakdown.mustHaveCoverage },
                  { label: "Sections", value: breakdown.sectionScore },
                  { label: "Quantified", value: breakdown.quantificationScore ?? 0 },
                  { label: "Action verbs", value: breakdown.actionVerbScore ?? 0 },
                  { label: "Formatting", value: breakdown.formattingScore },
                ].map((metric) => (
                  <div key={metric.label} className="space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{metric.label}</span>
                      <span className="font-mono font-semibold tabular-nums">{metric.value}%</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          metric.value >= 75 ? "bg-success" : metric.value >= 45 ? "bg-foreground" : "bg-amber-500",
                        )}
                        style={{ width: `${Math.max(0, Math.min(100, metric.value))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-5 w-full text-center text-[11px] leading-relaxed text-muted-foreground">
                Our own keyword and structure analysis — not a score from Workday, Taleo, or any
                employer&apos;s ATS.
              </p>
            </div>

            <div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-2 text-sm text-muted-foreground">Before — your profile</div>
                  <BulletSnapshot content={resume?.sourceContentJson ?? null} />
                </div>
                <div>
                  <div className="mb-2 text-sm text-muted-foreground">After — tailored resume</div>
                  <ResumePdfFrame
                    blob={tailoredPdf.blob}
                    rendering={tailoredPdf.rendering}
                    error={tailoredPdf.error}
                  />
                </div>
              </div>

              <TailorDiff
                before={resume?.sourceContentJson ?? null}
                after={resume?.contentJson ?? null}
                missing={breakdown.missing ?? resume?.matchedKeywords?.missing ?? []}
              />

              <div className="mt-6 flex flex-wrap gap-2.5">
                <Button onClick={() => router.push(`/editor/${resumeId}`)}>
                  Looks good, continue to edit
                </Button>
                <Button variant="secondary" asChild>
                  <a href={`/api/resumes/${resumeId}/pdf?download=1`}>
                    <Download className="h-4 w-4" /> Download PDF
                  </a>
                </Button>
                <Button variant="outline" asChild>
                  <a href={`/api/resumes/${resumeId}/tex`}>Download .tex</a>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function allBullets(content: ResumeContent | null) {
  if (!content) return [] as string[];
  return (content.experience ?? []).flatMap((job) => (job.bullets ?? []).filter(Boolean));
}

function BulletSnapshot({ content }: { content: ResumeContent | null }) {
  const bullets = allBullets(content).slice(0, 8);
  if (!bullets.length) {
    return (
      <div className="rounded-2xl border border-border p-4 text-sm text-muted-foreground">
        No original snapshot was stored for this resume.
      </div>
    );
  }
  return (
    <ul className="space-y-2 rounded-2xl border border-border p-4 text-sm">
      {bullets.map((bullet, index) => (
        <li key={index} className="text-muted-foreground">
          {bullet}
        </li>
      ))}
    </ul>
  );
}
