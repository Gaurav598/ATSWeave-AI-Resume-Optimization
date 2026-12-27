import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTemplateByIdOrSlug } from "@/lib/templates";

export const dynamic = "force-dynamic";
import { MarketingHeader } from "@/components/marketing-header";
import { TemplateThumbnail } from "@/components/gallery/template-thumbnail";
import { TemplateUseActions } from "@/components/templates/template-use-actions";
import { Badge } from "@/components/ui/badge";
import { siteConfig } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const template = await getTemplateByIdOrSlug(slug);
  if (!template) return { title: "Template not found" };
  return {
    title: `${template.name} LaTeX Resume Template`,
    description: template.description || `${template.name} ATS-safe LaTeX resume template on ATSWeave.`,
    alternates: { canonical: `/templates/${template.slug}` },
    openGraph: {
      title: `${template.name} | ATSWeave`,
      description: template.description || undefined,
      url: `/templates/${template.slug}`,
      images: [{ url: "/templates/preview.svg" }],
    },
  };
}

export default async function TemplateDetailPage({ params }: Props) {
  const { slug } = await params;
  const template = await getTemplateByIdOrSlug(slug);
  if (!template) notFound();
  const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  const demoConfigured = process.env.AUTH_DEMO_LOGIN === "true";

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `${template.name} Resume Template`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteConfig.url}/templates/${template.slug}`,
    description: template.description,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <MarketingHeader googleConfigured={googleConfigured} demoConfigured={demoConfigured} />
      <main className="ambient-section mx-auto grid w-full max-w-6xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start lg:py-20">
        <div className="preview-stage rounded-3xl border border-border p-5 sm:p-8">
          <div className="mx-auto max-w-[440px] overflow-hidden rounded-sm bg-white shadow-[0_28px_60px_-20px_rgba(0,0,0,0.75)]">
            <TemplateThumbnail slug={template.slug} name={template.name} eager showLabel />
          </div>
        </div>
        <div className="lg:pt-2">
          <p className="eyebrow">ATS-safe LaTeX template</p>
          <h1 className="mt-5 font-display text-4xl sm:text-5xl">{template.name}</h1>
          <div className="mt-4 flex flex-wrap gap-2">
            {template.atsSafe ? <Badge variant="success">ATS-Safe</Badge> : null}
            <Badge variant="outline">{template.category}</Badge>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {template.description}
          </p>
          {template.sourceUrl ? (
            <p className="mt-4 text-xs text-muted-foreground">
              Reference source:{" "}
              <a
                href={template.sourceUrl}
                className="text-foreground underline underline-offset-4 transition hover:opacity-70"
                rel="noreferrer"
              >
                {template.sourceUrl}
              </a>
            </p>
          ) : null}
          <div className="mt-8">
            <TemplateUseActions
              templateId={template.id}
              templateName={template.name}
              googleConfigured={googleConfigured}
              demoConfigured={demoConfigured}
            />
          </div>
          <p className="mt-5 text-xs text-muted-foreground">
            Already have a resume PDF?{" "}
            <Link href="/ats-checker" className="font-medium text-foreground underline underline-offset-4 hover:opacity-70">
              Score it against a job description
            </Link>
            .
          </p>
        </div>
      </main>
    </div>
  );
}
