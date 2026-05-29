"use server";

import {
  ConnectorAccountStatus,
  ConnectorProvider,
  createAuditEvent,
  createOrganizationWithOwner,
  prisma,
  ScanStatus,
} from "@ai-passport/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  activeOrganizationCookie,
  requireActiveOrganizationId,
  validateOrganizationAccess,
} from "../../lib/organizations";
import { requireInternalUser } from "../../lib/auth";
import { enqueueScanJob } from "../../lib/scan-queue";

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);

  return typeof value === "string" ? value.trim() : "";
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "organization";
}

async function uniqueOrganizationSlug(name: string): Promise<string> {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;

  while (await prisma.organization.findUnique({ where: { slug } })) {
    slug = `${base}-${suffix}`;
    suffix += 1;
  }

  return slug;
}

function setActiveOrganizationCookie(organizationId: string) {
  cookies().set(activeOrganizationCookie, organizationId, {
    httpOnly: true,
    path: "/dashboard",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

export async function createOrganizationAction(formData: FormData) {
  const user = await requireInternalUser();
  const name = formString(formData, "name");

  if (name.length === 0) {
    redirect("/dashboard/settings");
  }

  const organization = await createOrganizationWithOwner(prisma, {
    name,
    slug: await uniqueOrganizationSlug(name),
    userId: user.id,
  });

  setActiveOrganizationCookie(organization.id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function selectOrganizationAction(formData: FormData) {
  const user = await requireInternalUser();
  const organizationId = formString(formData, "organizationId");

  await validateOrganizationAccess(user.id, organizationId);
  setActiveOrganizationCookie(organizationId);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}

export async function connectMockConnectorAction() {
  const user = await requireInternalUser();
  const organizationId = await requireActiveOrganizationId();

  const connectorAccount = await prisma.connectorAccount.upsert({
    create: {
      displayName: "Mock SaaS and AI App Inventory",
      externalAccountId: "mock-local",
      organizationId,
      provider: ConnectorProvider.MOCK,
      rawMetadata: {
        connectedBy: user.id,
        sourceSystem: "mock_connector",
      },
      status: ConnectorAccountStatus.CONNECTED,
    },
    update: {
      displayName: "Mock SaaS and AI App Inventory",
      rawMetadata: {
        connectedBy: user.id,
        reconnectedAt: new Date().toISOString(),
        sourceSystem: "mock_connector",
      },
      status: ConnectorAccountStatus.CONNECTED,
    },
    where: {
      organizationId_provider_externalAccountId: {
        externalAccountId: "mock-local",
        organizationId,
        provider: ConnectorProvider.MOCK,
      },
    },
  });

  await createAuditEvent(prisma, {
    action: "connector.connected",
    entityId: connectorAccount.id,
    entityType: "ConnectorAccount",
    metadata: {
      provider: ConnectorProvider.MOCK,
    },
    organizationId,
    userId: user.id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/connectors");
}

export async function runScanAction(formData: FormData) {
  const user = await requireInternalUser();
  const organizationId = await requireActiveOrganizationId();
  const connectorAccountId = formString(formData, "connectorAccountId");
  const connectorAccount = await prisma.connectorAccount.findFirst({
    where: {
      id: connectorAccountId,
      organizationId,
    },
  });

  if (!connectorAccount) {
    throw new Error("Connector account was not found for this organization.");
  }

  const scan = await prisma.scan.create({
    data: {
      connectorAccountId: connectorAccount.id,
      organizationId,
      rawMetadata: {
        enqueuedByUserId: user.id,
        provider: connectorAccount.provider,
      },
      status: ScanStatus.QUEUED,
    },
  });

  await createAuditEvent(prisma, {
    action: "scan.enqueued",
    entityId: scan.id,
    entityType: "Scan",
    metadata: {
      connectorAccountId: connectorAccount.id,
      provider: connectorAccount.provider,
    },
    organizationId,
    userId: user.id,
  });

  await enqueueScanJob({
    connectorAccountId: connectorAccount.id,
    enqueuedByUserId: user.id,
    organizationId,
    scanId: scan.id,
  });

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/connectors");
}
