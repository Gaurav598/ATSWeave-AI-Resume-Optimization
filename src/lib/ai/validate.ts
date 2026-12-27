import type { PipelineWarning, ResumeContent } from "@/lib/types";

const NUMBER = /(\d+(?:\.\d+)?%?|\b\d{2,}\+?\b)/g;
const TECH_TOKEN = /\b(?:[A-Z]{2,}[A-Za-z0-9.+#/-]*|[A-Z][a-z]+[A-Z][A-Za-z0-9.+#/-]*|[A-Z][A-Za-z0-9]*[.#+][A-Za-z0-9.+#/-]+)\b/g;

const COMMON_ACRONYMS = new Set([
  "API",
  "APIS",
  "CI",
  "CD",
  "CI/CD",
  "CS",
  "GPA",
  "HTTP",
  "HTTPS",
  "JSON",
  "REST",
  "SDK",
  "SLA",
  "SLO",
  "SQL",
  "UI",
  "UX",
  "URL",
  "USA",
  "UTC",
]);

function corpus(content: ResumeContent) {
  return [
    content.summary,
    ...(content.skills ?? []),
    ...(content.skillCategories?.languages ?? []),
    ...(content.skillCategories?.frameworks ?? []),
    ...(content.skillCategories?.tools ?? []),
    ...(content.experience ?? []).flatMap((j) => [j.company, j.title, j.location, ...(j.bullets ?? [])]),
    ...(content.projects ?? []).flatMap((p) => [p.name, p.description, ...(p.bullets ?? []), ...(p.tech ?? [])]),
    ...(content.education ?? []).flatMap((e) => [e.school, e.degree, e.field]),
    ...(content.certifications ?? []).flatMap((c) => [c.name, c.issuer]),
  ]
    .filter(Boolean)
    .join(" \n ");
}

function sourceSkillSet(original: ResumeContent): Set<string> {
  return new Set(
    [
      ...(original.skills ?? []),
      ...(original.skillCategories?.languages ?? []),
      ...(original.skillCategories?.frameworks ?? []),
      ...(original.skillCategories?.tools ?? []),
      ...(original.projects ?? []).flatMap((p) => p.tech ?? []),
    ]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Checks a rewritten resume against the original profile for unsupported
 * employers, schools, skills, metrics, or technical tool tokens.
 */
export function validateRewrite(original: ResumeContent, rewritten: ResumeContent): PipelineWarning[] {
  const warnings: PipelineWarning[] = [];
  const source = corpus(original);
  const sourceLower = source.toLowerCase();

  const origCompanies = new Set((original.experience ?? []).map((j) => j.company.trim().toLowerCase()));
  for (const job of rewritten.experience ?? []) {
    if (job.company && !origCompanies.has(job.company.trim().toLowerCase())) {
      warnings.push({
        type: "fabricated_claim",
        message: `New employer "${job.company}" was not in your profile and was blocked.`,
        evidence: job.company,
      });
    }
  }

  const origSchools = new Set((original.education ?? []).map((e) => e.school.trim().toLowerCase()));
  for (const ed of rewritten.education ?? []) {
    if (ed.school && !origSchools.has(ed.school.trim().toLowerCase())) {
      warnings.push({
        type: "fabricated_claim",
        message: `New school "${ed.school}" was not in your profile and was blocked.`,
        evidence: ed.school,
      });
    }
  }

  const allowedSkills = sourceSkillSet(original);
  const claimedSkills = [
    ...(rewritten.skills ?? []),
    ...(rewritten.skillCategories?.languages ?? []),
    ...(rewritten.skillCategories?.frameworks ?? []),
    ...(rewritten.skillCategories?.tools ?? []),
  ];
  for (const skill of claimedSkills) {
    const key = skill.trim().toLowerCase();
    if (key && !allowedSkills.has(key) && !sourceLower.includes(key)) {
      warnings.push({
        type: "fabricated_claim",
        message: `Added skill "${skill}" was not in your profile and was removed.`,
        evidence: skill,
      });
    }
  }

  const newText = corpus(rewritten);
  const numbers = newText.match(NUMBER) ?? [];
  for (const n of numbers) {
    if (!source.includes(n) && !sourceLower.includes(n.toLowerCase())) {
      warnings.push({
        type: "fabricated_claim",
        message: `Metric "${n}" does not appear in your original profile — verify before sending.`,
        evidence: n,
      });
    }
  }

  const tokens = newText.match(TECH_TOKEN) ?? [];
  for (const token of tokens) {
    const clean = token.replace(/[.,;:]+$/, "");
    if (!clean || COMMON_ACRONYMS.has(clean.toUpperCase())) continue;
    if (!sourceLower.includes(clean.toLowerCase())) {
      warnings.push({
        type: "fabricated_claim",
        message: `"${clean}" does not appear in your original profile — verify before sending.`,
        evidence: clean,
      });
    }
  }

  return warnings;
}

export function stripFabrications(original: ResumeContent, rewritten: ResumeContent): ResumeContent {
  const allowedSkills = sourceSkillSet(original);
  const sourceLower = corpus(original).toLowerCase();
  const keepSkill = (skill: string) => {
    const key = skill.trim().toLowerCase();
    return Boolean(key && (allowedSkills.has(key) || sourceLower.includes(key)));
  };

  // Match rewritten experience entries by normalized company (+ title tiebreak)
  // so reordering roles in the AI output never mixes bullets across employers.
  const rewrittenByCompany = new Map<string, (typeof rewritten.experience)[number][]>();
  for (const job of rewritten.experience ?? []) {
    const key = (job.company ?? "").trim().toLowerCase();
    if (!key) continue;
    const bucket = rewrittenByCompany.get(key) ?? [];
    bucket.push(job);
    rewrittenByCompany.set(key, bucket);
  }

  const hasOriginalCategories = Boolean(
    original.skillCategories &&
      (original.skillCategories.languages?.length ||
        original.skillCategories.frameworks?.length ||
        original.skillCategories.tools?.length),
  );

  const sanitizedSummary = (() => {
    const candidate = rewritten.summary?.trim();
    if (!candidate) return original.summary;
    const newNumbers = (candidate.match(NUMBER) ?? []).filter(
      (n) => !corpus(original).includes(n) && !sourceLower.includes(n.toLowerCase()),
    );
    // Reject summaries that introduce unverified numeric metrics; keep original.
    return newNumbers.length ? original.summary : candidate;
  })();

  return {
    ...original,
    fullName: original.fullName,
    email: original.email,
    phone: original.phone,
    location: original.location,
    linkedinUrl: original.linkedinUrl,
    githubUrl: original.githubUrl,
    portfolioUrl: original.portfolioUrl,
    codingProfiles: original.codingProfiles,
    summary: sanitizedSummary,
    skills: (rewritten.skills ?? original.skills).filter(keepSkill),
    skillCategories: hasOriginalCategories
      ? {
          languages: (rewritten.skillCategories?.languages ?? original.skillCategories?.languages ?? []).filter(keepSkill),
          frameworks: (rewritten.skillCategories?.frameworks ?? original.skillCategories?.frameworks ?? []).filter(keepSkill),
          tools: (rewritten.skillCategories?.tools ?? original.skillCategories?.tools ?? []).filter(keepSkill),
        }
      : original.skillCategories,
    experience: (original.experience ?? []).map((orig) => {
      const key = (orig.company ?? "").trim().toLowerCase();
      const bucket = rewrittenByCompany.get(key);
      if (!bucket?.length) return orig;
      const titleMatchIndex = bucket.findIndex(
        (candidate) => (candidate.title ?? "").trim().toLowerCase() === (orig.title ?? "").trim().toLowerCase(),
      );
      const next = titleMatchIndex >= 0 ? bucket.splice(titleMatchIndex, 1)[0] : bucket.shift();
      if (!next) return orig;
      return {
        ...orig,
        bullets: (next.bullets?.length ? next.bullets : orig.bullets)
          .filter((b) => typeof b === "string" && b.trim())
          .slice(0, Math.max(orig.bullets.length, 6)),
      };
    }),
    education: original.education,
    projects: original.projects,
    certifications: original.certifications,
  };
}
