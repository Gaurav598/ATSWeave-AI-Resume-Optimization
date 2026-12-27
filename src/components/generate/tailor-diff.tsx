"use client";

import { ArrowRight, Copy } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ResumeContent } from "@/lib/types";

type BulletChange = {
  company: string;
  before?: string;
  after: string;
  kind: "reworded" | "added";
};

function computeBulletChanges(before: ResumeContent | null, after: ResumeContent | null): BulletChange[] {
  if (!after) return [];
  const changes: BulletChange[] = [];
  const beforeJobs = before?.experience ?? [];
  const afterJobs = after.experience ?? [];

  for (const job of afterJobs) {
    const key = job.company.trim().toLowerCase();
    const orig = beforeJobs.find((candidate) => candidate.company.trim().toLowerCase() === key);
    const origBullets = (orig?.bullets ?? []).filter(Boolean);
    const origSet = new Set(origBullets);
    const nextBullets = (job.bullets ?? []).filter(Boolean);
    const usedOrig = new Set<number>();

    nextBullets.forEach((bullet, idx) => {
      if (origSet.has(bullet)) {
        const matchIdx = origBullets.indexOf(bullet);
        if (matchIdx >= 0) usedOrig.add(matchIdx);
        return;
      }
      const candidateIdx =
        idx < origBullets.length && !usedOrig.has(idx) && !nextBullets.includes(origBullets[idx])
          ? idx
          : origBullets.findIndex((item, j) => !usedOrig.has(j) && !nextBullets.includes(item));
      if (candidateIdx >= 0) {
        usedOrig.add(candidateIdx);
        changes.push({
          company: job.company,
          before: origBullets[candidateIdx],
          after: bullet,
          kind: "reworded",
        });
      } else {
        changes.push({
          company: job.company,
          after: bullet,
          kind: "added",
        });
      }
    });
  }
  return changes;
}

export function TailorDiff({
  before,
  after,
  missing,
}: {
  before: ResumeContent | null;
  after: ResumeContent | null;
  missing: string[];
}) {
  const summaryChanged =
    Boolean(after?.summary?.trim()) && (before?.summary ?? "").trim() !== (after?.summary ?? "").trim();
  const changes = computeBulletChanges(before, after);

  const beforeSkills = (before?.skills ?? []).slice(0, 10).join(", ");
  const afterSkills = (after?.skills ?? []).slice(0, 10).join(", ");
  const skillsReordered = Boolean(afterSkills) && beforeSkills !== afterSkills;

  const copyMissing = async () => {
    try {
      await navigator.clipboard.writeText(missing.join(", "));
      toast.success(`Copied ${missing.length} missing keywords`);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  return (
    <div className="mt-5 space-y-4 rounded-2xl border border-border bg-card/70 p-4 text-sm">
      {summaryChanged ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Summary updated</p>
          {before?.summary?.trim() ? (
            <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground line-through decoration-muted-foreground/50">
              {before.summary}
            </p>
          ) : null}
          <p className="rounded-lg border border-accent/25 bg-accent/10 px-3 py-2 text-xs text-foreground">
            {after?.summary}
          </p>
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {changes.length
            ? `${changes.length} bullet${changes.length === 1 ? "" : "s"} tailored`
            : "Experience bullets preserved"}
        </p>
        {changes.length ? (
          <ul className="space-y-2.5">
            {changes.slice(0, 8).map((change, index) => (
              <li key={`${change.company}-${index}`} className="space-y-1.5 rounded-xl border border-border bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-muted-foreground">
                  <span>{change.company}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {change.kind === "reworded" ? "Reworded" : "Added"}
                  </Badge>
                </div>
                {change.before ? (
                  <p className="text-xs text-muted-foreground line-through decoration-muted-foreground/50">
                    {change.before}
                  </p>
                ) : null}
                <p className="flex items-start gap-1.5 text-xs text-foreground">
                  <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{change.after}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            Your existing bullet wording already aligned well with this job description — no invented rewrites were made.
          </p>
        )}
      </div>

      {skillsReordered ? (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Skills prioritized</p>
          <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-foreground">
            {(after?.skills ?? []).slice(0, 12).join(" · ")}
          </p>
        </div>
      ) : null}

      {missing.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Requested by this job but absent from your profile (not claimed):
            </p>
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={copyMissing}>
              <Copy className="h-3.5 w-3.5" /> Copy missing
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {missing.slice(0, 12).map((keyword) => (
              <Badge key={keyword} variant="outline">
                {keyword}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
