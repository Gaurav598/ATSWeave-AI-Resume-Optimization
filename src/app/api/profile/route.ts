import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireUser, apiError } from "@/lib/session";
import { ensureUserProfile } from "@/lib/profile";
import { isProfileReady, profileToContent } from "@/lib/resume-content";

function optionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function optionalJson(value: unknown): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return value as Prisma.InputJsonValue;
}

export async function GET() {
  try {
    const user = await requireUser();
    const profile = await ensureUserProfile(user.id);
    const content = profileToContent(user, profile);
    return Response.json({
      ...profile,
      name: user.name,
      email: user.email,
      image: user.image,
      // Resume-shaped view of the same data, so the editor can prefill from it.
      content,
      ready: isProfileReady(content),
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const fields = {
      phone: optionalString(body.phone),
      location: optionalString(body.location),
      linkedinUrl: optionalString(body.linkedinUrl),
      githubUrl: optionalString(body.githubUrl),
      portfolioUrl: optionalString(body.portfolioUrl),
      targetRole: optionalString(body.targetRole),
      codingProfiles: optionalJson(body.codingProfiles),
      skills: Array.isArray(body.skills) ? (body.skills as Prisma.InputJsonValue) : [],
      skillCategories: optionalJson(body.skillCategories),
      experience: Array.isArray(body.experience) ? (body.experience as Prisma.InputJsonValue) : [],
      education: Array.isArray(body.education) ? (body.education as Prisma.InputJsonValue) : [],
      projects: optionalJson(body.projects),
      certifications: optionalJson(body.certifications),
      summary: optionalString(body.summary),
      onboardingStep:
        typeof body.onboardingStep === "number" && Number.isFinite(body.onboardingStep)
          ? Math.max(0, Math.floor(body.onboardingStep))
          : 0,
    };
    const profile = await prisma.userProfile.upsert({
      where: { userId: user.id },
      update: fields,
      create: {
        userId: user.id,
        ...fields,
      },
    });
    return Response.json(profile);
  } catch (error) {
    return apiError(error);
  }
}
