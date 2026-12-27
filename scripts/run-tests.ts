import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { coerceRewriteResult } from "../src/lib/ai/parse";
import { getJobBuffer, pushJobEvent, subscribeJobEvents } from "../src/lib/jobs/events";
import { findUnsafeLatexDirective } from "../src/lib/latex/compile-remote";
import { createMockProvider } from "../src/lib/ai/mock";
import { analyzeMatch } from "../src/lib/ai/match";
import { stripFabrications, validateRewrite } from "../src/lib/ai/validate";
import { analyzeJobDescriptionHeuristic } from "../src/lib/ats/analyze-jd";
import { scoreAts } from "../src/lib/ats/score";
import { injectLatex } from "../src/lib/latex/inject";
import { SAMPLE_RAZORPAY_JD } from "../src/lib/sample-jd";
import { isBlockedIp, validatePublicHttpUrlSync } from "../src/lib/security/url-guard";
import type { ResumeContent } from "../src/lib/types";
import { escapeLatex, formatInlineLatex } from "../src/lib/utils";

const baseProfile: ResumeContent = {
  fullName: "Alex Rivera",
  email: "alex@example.com",
  phone: "555-010-9999",
  summary: "Backend engineer focused on TypeScript, Node.js, and PostgreSQL payment systems.",
  skills: ["TypeScript", "Node.js", "PostgreSQL", "Redis", "Docker", "AWS"],
  skillCategories: {
    languages: ["TypeScript", "SQL"],
    frameworks: ["Node.js"],
    tools: ["PostgreSQL", "Redis", "Docker", "AWS"],
  },
  experience: [
    {
      company: "Northline Payments",
      title: "Software Engineer",
      startDate: "2022",
      endDate: "Present",
      bullets: [
        "Led redesign of checkout API in TypeScript/Node.js, reducing p95 latency by 40%.",
        "Built Redis caching layer handling 12k RPS across multi-region AWS clusters.",
      ],
    },
    {
      company: "Harbor Labs",
      title: "Junior Engineer",
      startDate: "2020",
      endDate: "2022",
      bullets: ["Engineered PostgreSQL reporting pipelines that cut query time by 35%."],
    },
  ],
  education: [{ school: "University of Washington", degree: "B.S.", field: "Computer Science" }],
};

test("validateRewrite flags fabricated employers, schools, skills, and metrics without flagging plain action verbs", () => {
  const rewritten: ResumeContent = {
    ...baseProfile,
    summary: "Engineered distributed systems achieving 99.99% uptime.",
    skills: [...baseProfile.skills, "Kubernetes"],
    experience: [
      {
        company: "Fake Corp",
        title: "Staff Engineer",
        startDate: "2023",
        bullets: ["Architected GraphQL services cutting costs by 75%."],
      },
    ],
    education: [{ school: "Imaginary University", degree: "M.S.", field: "AI" }],
  };

  const warnings = validateRewrite(baseProfile, rewritten);
  const evidences = warnings.map((w) => w.evidence);
  assert.ok(evidences.includes("Fake Corp"), "should flag fake employer");
  assert.ok(evidences.includes("Imaginary University"), "should flag fake school");
  assert.ok(evidences.includes("Kubernetes"), "should flag unowned skill");
  assert.ok(evidences.includes("75%"), "should flag fabricated metric");
  assert.ok(!evidences.includes("Engineered"), "should not flag plain English action verb");
  assert.ok(!evidences.includes("Architected"), "should not flag plain English action verb");
});

test("stripFabrications matches reordered experience by company and strips fabricated summary metrics", () => {
  const rewritten: ResumeContent = {
    ...baseProfile,
    summary: "Scaled revenue by 999% with TypeScript.",
    skills: ["TypeScript", "Kubernetes", "Redis"],
    experience: [
      {
        company: "Harbor Labs",
        title: "Junior Engineer",
        startDate: "2020",
        bullets: ["Optimized PostgreSQL reporting pipelines cutting query time by 35%."],
      },
      {
        company: "Northline Payments",
        title: "Software Engineer",
        startDate: "2022",
        bullets: ["Spearheaded checkout API redesign in TypeScript/Node.js, reducing p95 latency by 40%."],
      },
    ],
  };

  const sanitized = stripFabrications(baseProfile, rewritten);
  assert.equal(sanitized.summary, baseProfile.summary, "fabricated summary metric should fall back to original");
  assert.deepEqual(sanitized.skills, ["TypeScript", "Redis"], "fabricated skill should be stripped");
  assert.equal(sanitized.experience[0].company, "Northline Payments");
  assert.ok(
    sanitized.experience[0].bullets[0].includes("checkout API"),
    "Northline bullets must stay attached to Northline even when AI reorders roles",
  );
  assert.equal(sanitized.experience[1].company, "Harbor Labs");
  assert.ok(
    sanitized.experience[1].bullets[0].includes("PostgreSQL reporting"),
    "Harbor Labs bullets must stay attached to Harbor Labs",
  );
});

test("coerceRewriteResult preserves AI-reordered skillCategories", () => {
  const raw = {
    content: {
      fullName: baseProfile.fullName,
      email: baseProfile.email,
      skills: ["Redis", "TypeScript"],
      skillCategories: {
        languages: ["SQL", "TypeScript"],
        frameworks: ["Node.js"],
        tools: ["AWS", "Docker", "Redis", "PostgreSQL"],
      },
    },
    warnings: [],
  };

  const coerced = coerceRewriteResult(raw, baseProfile);
  assert.deepEqual(coerced.content.skillCategories?.languages, ["SQL", "TypeScript"]);
  assert.deepEqual(coerced.content.skillCategories?.tools, ["AWS", "Docker", "Redis", "PostgreSQL"]);
});

test("scoreAts exposes actionVerbScore and detects formatting risks", () => {
  const analysis = analyzeJobDescriptionHeuristic(SAMPLE_RAZORPAY_JD);
  const plainText = [
    "Alex Rivera",
    "alex@example.com | 555-010-9999",
    "Experience",
    "Led checkout API redesign in TypeScript and Node.js reducing p95 latency by 40%.",
    "Built Redis caching and PostgreSQL pipelines on AWS and Docker.",
    "Education",
    "B.S. Computer Science",
    "Skills",
    "TypeScript, Node.js, PostgreSQL, Redis, Docker, AWS",
    "Projects",
    "Launched payment webhook service handling 10k events per day.",
  ].join("\n");

  const breakdown = scoreAts({ plainText, analysis });
  assert.ok(breakdown.score > 0 && breakdown.score <= 100);
  assert.equal(typeof breakdown.actionVerbScore, "number");
  assert.ok((breakdown.actionVerbScore ?? 0) > 0);
  assert.ok(breakdown.matched.length > 0);
});

test("url-guard blocks private, loopback, metadata, and internal Docker hosts", () => {
  assert.equal(isBlockedIp("127.0.0.1"), true);
  assert.equal(isBlockedIp("10.0.0.5"), true);
  assert.equal(isBlockedIp("172.16.0.1"), true);
  assert.equal(isBlockedIp("192.168.1.10"), true);
  assert.equal(isBlockedIp("169.254.169.254"), true);
  assert.equal(isBlockedIp("::1"), true);
  assert.equal(isBlockedIp("::ffff:127.0.0.1"), true);
  assert.equal(isBlockedIp("93.184.216.34"), false);

  assert.throws(() => validatePublicHttpUrlSync("file:///etc/passwd"));
  assert.throws(() => validatePublicHttpUrlSync("http://localhost:3000/api/health"));
  assert.throws(() => validatePublicHttpUrlSync("http://postgres:5432"));
  assert.throws(() => validatePublicHttpUrlSync("http://169.254.169.254/latest/meta-data/"));
  assert.throws(() => validatePublicHttpUrlSync("http://user:pass@example.com/job"));
  assert.equal(validatePublicHttpUrlSync("https://example.com/careers/123").hostname, "example.com");
});

test("injectLatex escapes special characters and formats inline styles cleanly", () => {
  assert.equal(escapeLatex("50% & $100 #1"), "50\\% \\& \\$100 \\#1");
  assert.equal(formatInlineLatex("Built **fast** *API* __core__"), "Built \\textbf{fast} \\textit{API} \\underline{core}");

  const template = JSON.parse(
    readFileSync(path.join(process.cwd(), "prisma/data/templates/jakes.json"), "utf8"),
  ) as { latexSource: string };
  const latex = injectLatex(template.latexSource, baseProfile);
  assert.ok(latex.includes("Alex Rivera"));
  assert.ok(latex.includes("Northline Payments"));
  assert.ok(latex.includes("40\\%"));
});

test("mock provider leaves uppercase acronyms like LED intact when upgrading verbs", async () => {
  const profileWithLed: ResumeContent = {
    ...baseProfile,
    experience: [
      {
        company: "Acme Hardware",
        title: "Engineer",
        startDate: "2021",
        bullets: ["Led firmware rollout for LED display controller."],
      },
    ],
  };
  const ai = createMockProvider();
  const analysis = {
    ...(await ai.analyzeJobDescription(SAMPLE_RAZORPAY_JD)),
    keyResponsibilities: ["Lead backend reliability initiatives"],
  };
  const match = analyzeMatch(profileWithLed, analysis);
  const rewritten = await ai.rewriteResume({ profile: profileWithLed, jd: SAMPLE_RAZORPAY_JD, analysis, match });
  const bullet = rewritten.content.experience[0].bullets[0];
  assert.ok(bullet.includes("Spearheaded"), "should upgrade 'Led'");
  assert.ok(bullet.includes("LED display"), "must not mutate uppercase acronym 'LED'");
});

test("findUnsafeLatexDirective blocks shell-escape, Lua, and traversal primitives", () => {
  assert.ok(findUnsafeLatexDirective("\\immediate\\write18{id}"));
  assert.ok(findUnsafeLatexDirective("\\directlua{os.execute('ls')}"));
  assert.ok(findUnsafeLatexDirective("\\input{/etc/passwd}"));
  assert.ok(findUnsafeLatexDirective("\\include{../secret}"));
  assert.ok(findUnsafeLatexDirective("\\openin\\myread=file.tex"));
  assert.equal(findUnsafeLatexDirective("\\documentclass{article}\\begin{document}Hello\\end{document}"), null);
});

test("job event bus buffers and notifies subscribers in-memory without Redis", () => {
  const prevRedis = process.env.REDIS_URL;
  delete process.env.REDIS_URL;
  try {
    const jobId = `test-job-${Date.now()}`;
    const received: unknown[] = [];
    const off = subscribeJobEvents(jobId, (event) => received.push(event));
    pushJobEvent(jobId, { type: "step", step: "analyze", status: "running" });
    pushJobEvent(jobId, { type: "done" });
    off();
    pushJobEvent(jobId, { type: "ignored" });

    assert.equal(received.length, 2, "subscriber should receive events until unsubscribed");
    assert.equal(getJobBuffer(jobId).length, 3, "buffer should retain pushed events for replay");
  } finally {
    if (prevRedis !== undefined) process.env.REDIS_URL = prevRedis;
  }
});
