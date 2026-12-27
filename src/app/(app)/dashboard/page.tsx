"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import { PdfCanvas } from "@/components/resume/pdf-canvas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ResumeCard = {
  id: string;
  title: string;
  mode: string;
  atsScore?: number | null;
  updatedAt: string;
  template?: { id?: string; name: string; slug?: string } | null;
};

/** Stored modes read like database values; these are what a person calls them. */
const MODE_LABELS: Record<string, string> = {
  manual: "Written by you",
  ats_matched: "Matched to a job",
};

type FilterMode = "all" | "ats_matched" | "manual";
type SortMode = "updated" | "score" | "title";

export default function DashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [sortBy, setSortBy] = useState<SortMode>("updated");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["resumes"],
    queryFn: async () => {
      const res = await fetch("/api/resumes", { cache: "no-store" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || "Could not load your resumes");
      return Array.isArray(body) ? (body as ResumeCard[]) : [];
    },
  });
  const resumes = useMemo(() => (Array.isArray(data) ? data : []), [data]);

  const stats = useMemo(() => {
    const scored = resumes.map((r) => r.atsScore).filter((s): s is number => typeof s === "number");
    return {
      total: resumes.length,
      tailored: resumes.filter((r) => r.mode === "ats_matched").length,
      avgScore: scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null,
      bestScore: scored.length ? Math.max(...scored) : null,
    };
  }, [resumes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return resumes
      .filter((resume) => {
        if (filterMode !== "all" && resume.mode !== filterMode) return false;
        if (!q) return true;
        return (
          resume.title.toLowerCase().includes(q) ||
          (resume.template?.name ?? "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === "score") return (b.atsScore ?? -1) - (a.atsScore ?? -1);
        if (sortBy === "title") return a.title.localeCompare(b.title);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [resumes, search, filterMode, sortBy]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["resumes"] });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/resumes/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Could not delete this resume");
      }
    },
    onMutate: (id: string) => setPendingId(id),
    onSettled: () => setPendingId(null),
    onSuccess: () => {
      refresh();
      toast.success("Resume deleted");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const duplicate = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ duplicateOf: id }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || "Could not duplicate this resume");
      return body as { id: string };
    },
    onMutate: (id: string) => setPendingId(id),
    onSettled: () => setPendingId(null),
    onSuccess: (copy) => {
      refresh();
      router.push(`/editor/${copy.id}`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Workspace</p>
          <h1 className="mt-4 font-display text-4xl sm:text-5xl">Your resumes.</h1>
        </div>
        <Button asChild>
          <Link href="/gallery">New from template</Link>
        </Button>
      </div>

      {!isLoading && !isError && resumes.length > 0 ? (
        <>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Total resumes" value={String(stats.total)} />
            <StatCard label="AI-tailored" value={String(stats.tailored)} />
            <StatCard label="Average ATS" value={stats.avgScore !== null ? `${stats.avgScore}` : "—"} />
            <StatCard label="Best ATS" value={stats.bestScore !== null ? `${stats.bestScore}` : "—"} />
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by title or template…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-full border border-border bg-card/80 p-1">
              {(
                [
                  ["all", "All"],
                  ["ats_matched", "Matched"],
                  ["manual", "Manual"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={
                    filterMode === mode
                      ? "rounded-full bg-foreground px-3 py-1 text-xs font-medium text-background"
                      : "rounded-full px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <select
              aria-label="Sort resumes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground"
            >
              <option value="updated">Sort: Recently updated</option>
              <option value="score">Sort: Highest ATS score</option>
              <option value="title">Sort: Title (A–Z)</option>
            </select>
          </div>
        </>
      ) : null}

      <div className="mt-6 grid gap-4">
        {isLoading && (
          <div className="rounded-3xl border border-dashed border-border p-10 text-center text-muted-foreground">
            Loading your resumes…
          </div>
        )}
        {isError && (
          <div className="rounded-3xl border border-red-500/30 bg-red-500/10 p-10 text-center text-sm">
            Could not load your resumes. Refresh the page or sign in again.
          </div>
        )}
        {!isLoading && !isError && resumes.length === 0 && (
          <div className="rounded-3xl border border-dashed border-border p-10 text-center text-muted-foreground">
            Nothing yet. Pick a template and either edit or match to a job.
          </div>
        )}
        {!isLoading && !isError && resumes.length > 0 && filtered.length === 0 && (
          <div className="rounded-3xl border border-dashed border-border p-10 text-center text-muted-foreground">
            No resumes match your search or filter.
          </div>
        )}
        {filtered.map((resume) => (
          <div
            key={resume.id}
            className="lift-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
          >
            <Link
              href={`/editor/${resume.id}`}
              className="flex min-w-0 flex-1 basis-60 items-center gap-4"
            >
              <div className="w-[72px] shrink-0 overflow-hidden rounded-sm border border-border bg-white">
                <PdfCanvas
                  key={resume.id}
                  source={{ kind: "url", url: `/api/resumes/${resume.id}/pdf` }}
                />
              </div>
              <div className="min-w-0">
                <div className="truncate font-medium">{resume.title}</div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {resume.template?.name ? `${resume.template.name} · ` : ""}
                  {new Date(resume.updatedAt).toLocaleString()}
                </div>
              </div>
            </Link>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Badge variant="outline">{MODE_LABELS[resume.mode] ?? resume.mode}</Badge>
              {typeof resume.atsScore === "number" && (
                <Badge variant={resume.atsScore >= 75 ? "success" : "accent"}>
                  {resume.atsScore} ATS
                </Badge>
              )}
              <Button variant="outline" size="sm" asChild>
                <a href={`/api/resumes/${resume.id}/pdf?download=1`}>
                  <Download className="h-3.5 w-3.5" /> PDF
                </a>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <a href={`/api/resumes/${resume.id}/tex`}>.tex</a>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pendingId === resume.id}
                onClick={() => duplicate.mutate(resume.id)}
              >
                Duplicate
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={pendingId === resume.id}
                onClick={() => {
                  if (!window.confirm(`Delete “${resume.title}”? This cannot be undone.`)) return;
                  remove.mutate(resume.id);
                }}
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-5 py-4">
      <div className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-1.5 font-display text-3xl tabular-nums text-foreground">{value}</div>
    </div>
  );
}
