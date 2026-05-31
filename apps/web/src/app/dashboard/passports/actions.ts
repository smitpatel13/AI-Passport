"use server";

import { AgentPassportStatus, createAuditEvent, Prisma, prisma } from "@ai-passport/db";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireInternalUser } from "../../../lib/auth";
import { requireActiveOrganizationId } from "../../../lib/organizations";

const reviewFrequencyValues = [
  "MONTHLY",
  "QUARTERLY",
  "SEMI_ANNUALLY",
  "ANNUALLY",
  "AD_HOC",
] as const;

const passportSchema = z.object({
  allowedActions: z.string().max(4_000).optional().default(""),
  approvalRequired: z.enum(["no", "yes"]),
  blockedActions: z.string().max(4_000).optional().default(""),
  businessPurpose: z.string().min(1, "Business purpose is required.").max(2_000),
  connectedSystems: z.string().max(4_000).optional().default(""),
  dataAccessed: z.string().max(4_000).optional().default(""),
  externalAppId: z.string().min(1, "External app is required."),
  nextReviewDate: z.string().optional().default(""),
  ownerEmail: z.string().email().or(z.literal("")).optional().default(""),
  ownerName: z.string().min(1, "Owner name is required.").max(180),
  relatedFindingIds: z.array(z.string()).optional().default([]),
  reviewFrequency: z.enum(reviewFrequencyValues),
  status: z.nativeEnum(AgentPassportStatus),
});

type PassportInput = z.infer<typeof passportSchema>;

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function formStringArray(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter(Boolean);
}

function parseList(value: string): string[] {
  return value
    .split(/\r?\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseNextReviewDate(value: string): string | null {
  if (value.length === 0) {
    return null;
  }

  const parsed = z.string().date().safeParse(value);
  if (!parsed.success) {
    throw new Error("Next review date must be a valid date.");
  }

  return value;
}

function rawObject(value: Prisma.JsonValue): Record<string, Prisma.JsonValue> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, Prisma.JsonValue>;
}

function passportMetadata(input: PassportInput): Prisma.InputJsonValue {
  return {
    allowedActions: parseList(input.allowedActions),
    approvalRequired: input.approvalRequired === "yes",
    blockedActions: parseList(input.blockedActions),
    connectedSystems: parseList(input.connectedSystems),
    dataAccessed: parseList(input.dataAccessed),
    nextReviewDate: parseNextReviewDate(input.nextReviewDate),
    ownerEmail: input.ownerEmail || null,
    relatedFindingIds: input.relatedFindingIds,
    reviewFrequency: input.reviewFrequency,
  };
}

function parsePassportForm(formData: FormData): PassportInput {
  return passportSchema.parse({
    allowedActions: formString(formData, "allowedActions"),
    approvalRequired: formString(formData, "approvalRequired") || "no",
    blockedActions: formString(formData, "blockedActions"),
    businessPurpose: formString(formData, "businessPurpose"),
    connectedSystems: formString(formData, "connectedSystems"),
    dataAccessed: formString(formData, "dataAccessed"),
    externalAppId: formString(formData, "externalAppId"),
    nextReviewDate: formString(formData, "nextReviewDate"),
    ownerEmail: formString(formData, "ownerEmail"),
    ownerName: formString(formData, "ownerName"),
    relatedFindingIds: formStringArray(formData, "relatedFindingIds"),
    reviewFrequency: formString(formData, "reviewFrequency"),
    status: formString(formData, "status"),
  });
}

async function assertExternalApp(organizationId: string, externalAppId: string) {
  const externalApp = await prisma.externalApp.findFirst({
    where: {
      id: externalAppId,
      organizationId,
    },
  });

  if (!externalApp) {
    throw new Error("Selected application was not found for this organization.");
  }

  return externalApp;
}

async function assertRelatedFindings(organizationId: string, relatedFindingIds: string[]) {
  if (relatedFindingIds.length === 0) {
    return;
  }

  const count = await prisma.riskFinding.count({
    where: {
      id: {
        in: relatedFindingIds,
      },
      organizationId,
    },
  });

  if (count !== relatedFindingIds.length) {
    throw new Error("One or more selected findings do not belong to this organization.");
  }
}

async function updateExternalAppPassportMetadata(externalAppId: string, input: PassportInput) {
  const app = await prisma.externalApp.findUniqueOrThrow({
    select: {
      rawMetadata: true,
    },
    where: { id: externalAppId },
  });

  await prisma.externalApp.update({
    data: {
      rawMetadata: {
        ...rawObject(app.rawMetadata),
        passportOwnerEmail: input.ownerEmail || null,
        passportOwnerName: input.ownerName,
        passportStatus: input.status,
      },
    },
    where: { id: externalAppId },
  });
}

async function clearExternalAppPassportMetadata(externalAppId: string) {
  const app = await prisma.externalApp.findUniqueOrThrow({
    select: {
      rawMetadata: true,
    },
    where: { id: externalAppId },
  });
  const metadata = rawObject(app.rawMetadata);
  delete metadata.passportOwnerEmail;
  delete metadata.passportOwnerName;
  delete metadata.passportStatus;

  await prisma.externalApp.update({
    data: {
      rawMetadata: metadata,
    },
    where: { id: externalAppId },
  });
}

export async function createPassportAction(formData: FormData) {
  const user = await requireInternalUser();
  const organizationId = await requireActiveOrganizationId();
  const input = parsePassportForm(formData);
  await assertExternalApp(organizationId, input.externalAppId);
  await assertRelatedFindings(organizationId, input.relatedFindingIds);

  const passport = await prisma.agentPassport.create({
    data: {
      approvedAt: input.status === AgentPassportStatus.APPROVED ? new Date() : null,
      approvedByUserId: input.status === AgentPassportStatus.APPROVED ? user.id : null,
      businessPurpose: input.businessPurpose,
      dataAccessLevel: parseList(input.dataAccessed).join(", "),
      externalAppId: input.externalAppId,
      organizationId,
      owner: input.ownerName,
      rawMetadata: passportMetadata(input),
      status: input.status,
    },
  });

  await updateExternalAppPassportMetadata(input.externalAppId, input);
  await createAuditEvent(prisma, {
    action: "passport.created",
    entityId: passport.id,
    entityType: "AgentPassport",
    metadata: {
      externalAppId: input.externalAppId,
      status: input.status,
    },
    organizationId,
    userId: user.id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/passports");
  redirect(`/dashboard/passports/${passport.id}`);
}

export async function updatePassportAction(passportId: string, formData: FormData) {
  const user = await requireInternalUser();
  const organizationId = await requireActiveOrganizationId();
  const input = parsePassportForm(formData);
  const existingPassport = await prisma.agentPassport.findFirst({
    where: {
      id: passportId,
      organizationId,
    },
  });

  if (!existingPassport) {
    throw new Error("Passport was not found for this organization.");
  }

  await assertExternalApp(organizationId, input.externalAppId);
  await assertRelatedFindings(organizationId, input.relatedFindingIds);

  const passport = await prisma.agentPassport.update({
    data: {
      approvedAt: input.status === AgentPassportStatus.APPROVED ? new Date() : null,
      approvedByUserId: input.status === AgentPassportStatus.APPROVED ? user.id : null,
      businessPurpose: input.businessPurpose,
      dataAccessLevel: parseList(input.dataAccessed).join(", "),
      externalAppId: input.externalAppId,
      owner: input.ownerName,
      rawMetadata: passportMetadata(input),
      status: input.status,
    },
    where: { id: existingPassport.id },
  });

  if (existingPassport.externalAppId !== input.externalAppId) {
    await clearExternalAppPassportMetadata(existingPassport.externalAppId);
  }

  await updateExternalAppPassportMetadata(input.externalAppId, input);
  await createAuditEvent(prisma, {
    action: "passport.updated",
    entityId: passport.id,
    entityType: "AgentPassport",
    metadata: {
      externalAppId: input.externalAppId,
      status: input.status,
    },
    organizationId,
    userId: user.id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/inventory");
  revalidatePath("/dashboard/passports");
  revalidatePath(`/dashboard/passports/${passport.id}`);
  redirect(`/dashboard/passports/${passport.id}`);
}
