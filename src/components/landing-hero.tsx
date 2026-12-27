"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Download,
  FileCheck2,
  FileText,
  Gauge,
  Menu,
  PenLine,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { TemplateThumbnail } from "@/components/gallery/template-thumbnail";
import { LandingResumeSlider } from "@/components/gallery/landing-resume-slider";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { canSignIn, continueUrlFromSearch, startSignIn } from "@/lib/auth-client";

const EASE = [0.22, 1, 0.36, 1] as const;

const WORKFLOW = [
  {
    n: "01",
    title: "Select a proven layout",
    detail: "Start from Jake’s, sb2nov, Harvard, RenderCV, or five other ATS-safe structures.",
    icon: FileText,
    href: "/templates",
  },
  {
    n: "02",
    title: "Edit beside the real PDF",
    detail: "Every field updates the exact document you download — no compile step or mockup drift.",
    icon: PenLine,
    href: "/gallery",
  },
  {
    n: "03",
    title: "Tailor to any role",
    detail: "Paste a job description to prioritize matching skills and refine your real bullets.",
    icon: WandSparkles,
    href: "/gallery",
  },
  {
    n: "04",
    title: "Audit every claim",
    detail: "Built-in validation blocks invented employers, schools, skills, and fabricated metrics.",
    icon: ShieldCheck,
    href: "/gallery",
  },
  {
    n: "05",
    title: "Score before sending",
    detail: "Live ATS Coach tracks keywords, must-haves, action verbs, and formatting risks.",
    icon: ScanSearch,
    href: "/ats-checker",
  },
  {
    n: "06",
    title: "Export PDF or LaTeX",
    detail: "Download the clean text-based PDF, plain text for forms, or .tex for Overleaf.",
    icon: Download,
    href: "/gallery",
  },
];

const PRINCIPLES = [
  {
    title: "What you see is the file",
    detail: "The editor preview and exported download render from the same document component.",
  },
  {
    title: "Zero invented experience",
    detail: "Employers, titles, dates, degrees, and unverified metrics stay strictly grounded in your profile.",
  },
  {
    title: "Transparent scoring math",
    detail: "Six visible dimensions explain every point — never a mysterious black-box percentage.",
  },
];

function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 18 }}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

export function LandingHero({
  googleConfigured,
  demoConfigured,
}: {
  googleConfigured: boolean;
  demoConfigured: boolean;
}) {
  const search = useSearchParams();
  const router = useRouter();
  const { data: session, status } = useSession();
  const from = continueUrlFromSearch(search);
  const needsContinue = Boolean(search.get("from"));
  const authReady = canSignIn(googleConfigured, demoConfigured);
  const [mounted, setMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const signingIn = useRef(false);
  const showcaseRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: showcaseRef,
    offset: ["start end", "end start"],
  });
  const frameY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [26, -18]);
  const frameScale = useTransform(scrollYProgress, [0, 0.45, 1], reduceMotion ? [1, 1, 1] : [0.985, 1, 0.995]);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (status === "authenticated" && needsContinue) router.replace(from);
  }, [status, needsContinue, from, router]);
  useEffect(() => {
    if (!mounted || status === "loading" || status === "authenticated") return;
    if (!needsContinue || !authReady || signingIn.current) return;
    signingIn.current = true;
    void startSignIn({ googleConfigured, demoConfigured, callbackUrl: from });
  }, [mounted, status, needsContinue, authReady, googleConfigured, demoConfigured, from]);

  const start = () => startSignIn({ googleConfigured, demoConfigured, callbackUrl: from });
  const authed = mounted && status === "authenticated" && Boolean(session?.user);
  const authPending = !mounted || status === "loading";
  const mainHref = authed ? "/gallery" : "/templates";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <BrandMark />
          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {[
              ["Workflow", "#workflow"],
              ["Templates", "/templates"],
              ["ATS Checker", "/ats-checker"],
            ].map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="rounded-full px-3.5 py-1.5 text-[13px] text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {authPending ? (
              <Button size="sm" disabled className="invisible">
                Get started
              </Button>
            ) : authed ? (
              <Button size="sm" asChild>
                <Link href="/gallery">
                  Open workspace <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            ) : authReady ? (
              <Button size="sm" onClick={start}>
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button size="sm" asChild>
                <Link href="/templates">
                  Explore <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-full text-foreground transition hover:bg-muted md:hidden"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen ? (
            <motion.nav
              aria-label="Mobile navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: EASE }}
              className="overflow-hidden border-t border-border bg-card md:hidden"
            >
              <div className="grid gap-1 px-5 py-3">
                {[
                  ["Workflow", "#workflow"],
                  ["Templates", "/templates"],
                  ["ATS Checker", "/ats-checker"],
                ].map(([label, href]) => (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-xl px-3 py-2 text-sm text-foreground transition hover:bg-muted"
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>

      <main>
        {needsContinue && !authPending && !authed ? (
          <div className="mx-auto max-w-6xl px-5 pt-5 sm:px-8">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
              <span>Signing you in so you can edit that resume.</span>
              {authReady ? (
                <Button size="sm" onClick={start}>
                  Continue <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <span className="text-muted-foreground">Authentication is not configured on this server.</span>
              )}
            </div>
          </div>
        ) : null}

        {/* Editorial Hero */}
        <section className="relative overflow-hidden px-5 pb-20 pt-20 sm:px-8 sm:pt-28 lg:pb-28">
          <div className="surface-grid pointer-events-none absolute inset-x-0 top-0 h-[560px]" aria-hidden />
          <div className="surface-mesh pointer-events-none absolute inset-x-0 top-0 h-[420px]" aria-hidden />

          <div className="relative mx-auto max-w-4xl text-center">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
            >
              <span className="eyebrow">
                <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
                ATS-safe resume studio
              </span>
            </motion.div>

            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.06, ease: EASE }}
              className="mx-auto mt-7 max-w-4xl font-display text-[clamp(2.8rem,6.5vw,5.4rem)] leading-[1.02] tracking-[-0.048em] text-foreground"
            >
              Precision resumes.
              <br />
              <span className="text-muted-foreground">Zero noise. Zero guesswork.</span>
            </motion.h1>

            <motion.p
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.14, ease: EASE }}
              className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[17px]"
            >
              Build on proven LaTeX layouts, tailor your real experience to every job description, and
              export the exact PDF you inspect in the editor.
            </motion.p>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.22, ease: EASE }}
              className="mt-9 flex flex-wrap items-center justify-center gap-3"
            >
              {authPending ? (
                <Button size="lg" disabled className="invisible">
                  Build your resume <ArrowRight className="h-4 w-4" />
                </Button>
              ) : authed ? (
                <Button size="lg" asChild>
                  <Link href="/gallery">
                    Open template gallery <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : authReady ? (
                <Button size="lg" onClick={start}>
                  Build your resume <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button size="lg" asChild>
                  <Link href="/templates">
                    Explore templates <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              )}
              <Button size="lg" variant="secondary" asChild>
                <Link href="/ats-checker">
                  <Gauge className="h-4 w-4" /> Free ATS checker
                </Link>
              </Button>
            </motion.div>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.34 }}
              className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground"
            >
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-success" /> 9 ATS-safe templates
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-success" /> No fabricated claims
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-success" /> PDF &amp; Overleaf .tex
              </span>
            </motion.div>
          </div>

          {/* Scroll-linked Live Product Frame */}
          <div ref={showcaseRef} className="relative mx-auto mt-16 max-w-5xl sm:mt-20">
            <motion.div
              style={{ y: frameY, scale: frameScale }}
              className="glass-panel overflow-hidden rounded-[22px] sm:rounded-[26px]"
            >
              <div className="flex items-center justify-between border-b border-border bg-card px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                  <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                  <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
                  <span className="ml-3 font-mono text-[11px] text-muted-foreground">
                    atsweave / editor / jakes-resume
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/20 bg-success-soft px-2.5 py-0.5 font-mono text-[10px] font-medium text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" /> Live PDF
                </span>
              </div>

              <div className="grid gap-3 bg-muted/60 p-3 sm:grid-cols-[0.72fr_1fr] sm:gap-4 sm:p-5">
                <div className="flex flex-col rounded-2xl border border-border bg-card p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                      Sections
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-foreground">
                      ATS Coach
                    </span>
                  </div>
                  <div className="mt-4 space-y-2">
                    {[
                      ["01", "Contact & links"],
                      ["02", "Experience"],
                      ["03", "Skills & tools"],
                      ["04", "Selected projects"],
                      ["05", "Education"],
                    ].map(([idx, label]) => (
                      <div
                        key={idx}
                        className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-xs"
                      >
                        <span className="font-mono text-[10px] text-muted-foreground">{idx}</span>
                        <span className="font-medium text-foreground">{label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-auto pt-4">
                    <div className="rounded-xl border border-border bg-muted/50 p-3">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Alignment estimate</span>
                        <span className="font-mono font-semibold text-foreground">92 / 100</span>
                      </div>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
                        <div className="h-full w-[92%] rounded-full bg-foreground" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-desk p-3 sm:p-5">
                  <div className="mb-2.5 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
                    <span>preview.pdf</span>
                    <span>US Letter · 1 page</span>
                  </div>
                  <div className="mx-auto max-w-[360px] overflow-hidden rounded-sm bg-white shadow-[0_24px_48px_-20px_rgba(9,9,11,0.28)] ring-1 ring-black/5">
                    <TemplateThumbnail slug="jakes" name="Jake's Resume" eager />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-5 py-3 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <FileCheck2 className="h-3.5 w-3.5 text-success" />
                  Rendered directly from the live PDF component
                </span>
                <Link
                  href={mainHref}
                  className="inline-flex items-center gap-1 font-medium text-foreground transition hover:opacity-70"
                >
                  Open studio <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Principles Strip */}
        <section className="border-y border-border bg-card px-5 py-16 sm:px-8">
          <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-3 md:gap-12">
            {PRINCIPLES.map((item, idx) => (
              <Reveal key={item.title} delay={idx * 0.06}>
                <div className="font-mono text-[11px] text-muted-foreground">0{idx + 1}</div>
                <h2 className="mt-3 text-base font-semibold tracking-[-0.02em] text-foreground">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* Connected Workflow Bento Grid */}
        <section id="workflow" className="px-5 py-24 sm:px-8 lg:py-28">
          <div className="mx-auto max-w-6xl">
            <Reveal className="max-w-xl">
              <p className="eyebrow">Workflow</p>
              <h2 className="mt-5 font-display text-3xl sm:text-5xl">
                Built like a quiet, sharp tool.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Every stage stays connected — layout, content, AI matching, claim checks, scoring,
                and export.
              </p>
            </Reveal>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {WORKFLOW.map((step, i) => (
                <Reveal key={step.n} delay={(i % 3) * 0.05}>
                  <Link
                    href={step.href}
                    className="lift-card group flex h-full flex-col justify-between rounded-2xl border border-border bg-card p-6"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-muted/60 text-foreground transition group-hover:bg-foreground group-hover:text-background">
                          <step.icon className="h-4 w-4" strokeWidth={1.8} />
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">{step.n}</span>
                      </div>
                      <h3 className="mt-6 text-base font-semibold tracking-[-0.02em] text-foreground">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {step.detail}
                      </p>
                    </div>
                    <span className="mt-6 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition group-hover:text-foreground">
                      Open <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Real Templates Showcase */}
        <section className="px-5 pb-24 sm:px-8 lg:pb-28">
          <div className="mx-auto max-w-6xl">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-xl">
                <p className="eyebrow">Templates</p>
                <h2 className="mt-5 font-display text-3xl sm:text-5xl">
                  Nine timeless, ATS-safe frames.
                </h2>
              </div>
              <Button variant="secondary" asChild>
                <Link href="/templates">
                  View all templates <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </Reveal>

            <Reveal className="preview-stage mt-10 overflow-hidden rounded-[24px] border border-border/40 p-4 sm:p-8">
              <LandingResumeSlider />
            </Reveal>
          </div>
        </section>

        {/* Calm High-Contrast Closing CTA */}
        <section className="px-5 pb-24 sm:px-8">
          <Reveal className="mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-border bg-ink px-7 py-14 text-ink-foreground sm:px-14 sm:py-16">
            <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-zinc-400">
                  <Sparkles className="h-3.5 w-3.5" /> Free · No signup needed
                </span>
                <h2 className="mt-4 font-display text-3xl text-white sm:text-4xl">
                  Check how your resume reads before you apply.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400 sm:text-base">
                  Upload any PDF or paste text alongside a job description to see keyword coverage,
                  action-verb strength, and formatting risks.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  size="lg"
                  className="bg-white text-zinc-950 hover:bg-zinc-200"
                  asChild
                >
                  <Link href="/ats-checker">
                    Open ATS checker <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-border bg-background px-5 py-9 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
          <BrandMark />
          <div className="flex items-center gap-6">
            <Link href="/templates" className="transition hover:text-foreground">
              Templates
            </Link>
            <Link href="/ats-checker" className="transition hover:text-foreground">
              ATS Checker
            </Link>
            <Link href="/gallery" className="transition hover:text-foreground">
              Workspace
            </Link>
          </div>
          <span className="font-mono text-[11px]">© {new Date().getFullYear()} ATSWeave</span>
        </div>
      </footer>
    </div>
  );
}
