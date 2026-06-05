"use server";

import { createAuditEvent, prisma } from "@ai-passport/db";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireInternalUser } from "../../../lib/auth";
import { requireActiveOrganizationId } from "../../../lib/organizations";
import { generateAndSaveReport, type SavedReportType } from "../../../lib/report-generation";

async function generateReportAction(reportType: SavedReportType) {
  const user = await requireInternalUser();
  const organizationId = await requireActiveOrganizationId();
  const report = await generateAndSaveReport(organizationId, reportType);

  await createAuditEvent(prisma, {
    action: "report.generated",
    entityId: report.id,
    entityType: "Report",
    metadata: {
      reportType,
      scanId: report.scanId,
    },
    organizationId,
    userId: user.id,
  });

  revalidatePath("/dashboard/reports");
  redirect(`/dashboard/reports/${report.id}`);
}

export async function generateExecutiveReportAction() {
  await generateReportAction("EXECUTIVE");
}

export async function generateTechnicalReportAction() {
  await generateReportAction("TECHNICAL");
}
