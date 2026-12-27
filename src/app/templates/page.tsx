import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { listPublishedTemplates } from "@/lib/templates";

export const dynamic = "force-dynamic";
import { MarketingHeader } from "@/components/marketing-header";
import { TemplateThumbnail } from "@/components/gallery/template-thumbnail";
import { SignInButton } from "@/components/sign-in-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "LaTeX Resume Templates (Jake's, sb2nov, RenderCV)",
  description:
    "Browse real ATS-safe LaTeX resume templates — Jake's Resume, sb2nov, Engineering Resumes, ModernCV, and more.",
  alternates: { canonical: "/templates" },
};

export default async function TemplatesIndexPage() {
  const templates = await listPublishedTemplates();
  const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  const demoConfigured = process.env.AUTH_DEMO_LOGIN === "true";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <MarketingHeader googleConfigured={googleConfigured} demoConfigured={demoConfigured} />
      <main className="ambient-section mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <p className="eyebrow">Template library</p>
        <h1 className="mt-5 max-w-3xl font-display text-4xl sm:text-6xl">
          Find the right frame for your story.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Every preview below renders the same labeled example through its actual template layout.
          Open any frame to edit that exact document.
        </p>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((template) => (
            <Link
              key={template.id}
              href={`/templates/${template.slug}`}
              className="lift-card group overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div className="preview-stage border-b border-border p-4">
                <div className="overflow-hidden rounded-sm bg-white shadow-[0_14px_30px_-14px_rgba(0,0,0,0.65)]">
                  <TemplateThumbnail slug={template.slug} name={template.name} />
                </div>
              </div>
              <div className="p-4.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold tracking-[-0.02em] text-foreground">
                    {template.name}
                  </h2>
                  {template.atsSafe ? <Badge variant="success">ATS-Safe</Badge> : null}
                </div>
                <div className="mt-2">
                  <Badge variant="outline">{template.category}</Badge>
                </div>
                <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {template.description}
                </p>
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-14 flex flex-wrap items-center justify-center gap-3">
          <Suspense fallback={<Button size="lg">Continue to gallery</Button>}>
            <SignInButton
              size="lg"
              googleConfigured={googleConfigured}
              demoConfigured={demoConfigured}
              callbackUrl="/gallery"
            >
              Sign in &amp; open gallery
            </SignInButton>
          </Suspense>
          <Button size="lg" variant="secondary" asChild>
            <Link href="/ats-checker">Score an existing resume</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
