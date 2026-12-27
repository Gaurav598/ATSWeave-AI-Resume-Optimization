import type { ResumeContent } from "@/lib/types";
import type { SectionId } from "@/lib/resume-doc/theme";

export function codingLines(content: ResumeContent) {
  const stats = content.codingProfiles?.stats;
  const lines: string[] = [];
  if (stats?.leetcodeSolved) lines.push(`${stats.leetcodeSolved}+ LeetCode problems solved`);
  if (stats?.codeforcesRating) {
    lines.push(
      `Codeforces ${stats.codeforcesRank ? `${stats.codeforcesRank}, ` : ""}rating ${stats.codeforcesRating}`,
    );
  }
  if (stats?.gfgSolved) lines.push(`${stats.gfgSolved}+ GeeksforGeeks problems solved`);
  if (stats?.codechefRating) lines.push(`CodeChef rating ${stats.codechefRating}`);
  return lines;
}

export function skillRows(content: ResumeContent) {
  const categories = content.skillCategories;
  const rows: { label: string; value: string }[] = [];
  if (categories?.languages?.length) {
    rows.push({ label: "Languages", value: categories.languages.join(", ") });
  }
  if (categories?.frameworks?.length) {
    rows.push({ label: "Frameworks & Libraries", value: categories.frameworks.join(", ") });
  }
  if (categories?.tools?.length) {
    rows.push({ label: "Tools & Platforms", value: categories.tools.join(", ") });
  }
  if (!rows.length && content.skills?.length) {
    rows.push({ label: "", value: content.skills.filter(Boolean).join(", ") });
  }
  return rows;
}

export function cleanBullets(bullets?: string[]) {
  return (bullets ?? []).map((bullet) => bullet?.trim()).filter(Boolean) as string[];
}

export function hasSectionContent(content: ResumeContent, section: SectionId): boolean {
  switch (section) {
    case "summary":
      return Boolean(content.summary?.trim());
    case "experience":
      return (content.experience ?? []).some(
        (job) => job.company?.trim() || job.title?.trim() || cleanBullets(job.bullets).length,
      );
    case "education":
      return (content.education ?? []).some((item) => item.school?.trim() || item.degree?.trim());
    case "projects":
      return (content.projects ?? []).some(
        (project) => project.name?.trim() || cleanBullets(project.bullets).length,
      );
    case "skills":
      return skillRows(content).length > 0;
    case "coding":
      return codingLines(content).length > 0;
    case "certifications":
      return (content.certifications ?? []).some((cert) => cert.name?.trim());
  }
}
