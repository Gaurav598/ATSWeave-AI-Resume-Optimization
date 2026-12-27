import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { resumePlainText } from "@/lib/resume-doc/plain-text";
import { requireUser, apiError } from "@/lib/session";
import type { ResumeContent } from "@/lib/types";

const RestoreSchema = z.object({
  restoreId: z.string().trim().min(1),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const resume = await prisma.resume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return Response.json({ error: "Not found" }, { status: 404 });
    const versions = await prisma.resumeVersion.findMany({
      where: { resumeId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, note: true, createdAt: true },
    });
    return Response.json(versions);
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await params;

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const parsed = RestoreSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json({ error: "restoreId is required" }, { status: 400 });
    }

    const resume = await prisma.resume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return Response.json({ error: "Not found" }, { status: 404 });

    const version = await prisma.resumeVersion.findFirst({
      where: { id: parsed.data.restoreId, resumeId: id },
    });
    if (!version) return Response.json({ error: "Version not found" }, { status: 404 });

    const template = await prisma.resumeTemplate.findFirst({
      where: { id: resume.templateId },
      select: { slug: true },
    });

    // Snapshot what is on screen now so restoring is itself undoable.
    await prisma.resumeVersion.create({
      data: {
        resumeId: id,
        latexSource: resume.latexSource,
        contentJson: (resume.contentJson ?? undefined) as object | undefined,
        note: "before restore",
      },
    });

    const plainText =
      version.contentJson && typeof version.contentJson === "object"
        ? resumePlainText(version.contentJson as ResumeContent, template?.slug)
        : resume.plainText;

    const updated = await prisma.resume.update({
      where: { id },
      data: {
        latexSource: version.latexSource,
        contentJson: (version.contentJson ?? undefined) as object | undefined,
        plainText,
      },
    });

    const versions = await prisma.resumeVersion.findMany({
      where: { resumeId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, note: true, createdAt: true },
    });

    return Response.json({ ...updated, versions });
  } catch (error) {
    return apiError(error);
  }
}
