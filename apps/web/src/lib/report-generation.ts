import {
  generateExecutiveReport,
  generateTechnicalReport,
  mapRiskScoreToSeverity,
  type GeneratedReport,
  type JsonRecord,
  type JsonValue,
  type ReportAppSnapshot,
  type ReportFindingSnapshot,
  type ReportGenerationInput,
  type RiskSeverity,
} from "@ai-passport/core";
import { Prisma, prisma, ReportStatus } from "@ai-passport/db";
import { appAiDetected, appConnectorSource, appDomain, metadataString } from "./dashboard-data";

export type SavedReportType = "EXECUTIVE" | "TECHNICAL";

function jsonRecord(value: Prisma.JsonValue | null): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as JsonRecord;
}

function jsonArray(value: Prisma.JsonValue | undefined, key: string): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }

  const candidate = (value as Record<string, unknown>)[key];
  return Array.isArray(candidate)
    ? candidate.filter((item): item is string => typeof item === "string")
    : [];
}

function riskSignals(value: Prisma.JsonValue): JsonValue[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }

  const candidate = (value as Record<string, Prisma.JsonValue>).riskSignals;
  return Array.isArray(candidate) ? (candidate as JsonValue[]) : [];
}

function recommendedAction(value: Prisma.JsonValue): string {
  return metadataString(value, "recommendedAction") ?? "Review and remediate this finding.";
}

async function latestReportScan(organizationId: string) {
  const scan = await prisma.scan.findFirst({
    orderBy: { createdAt: "desc" },
    where: { organizationId },
  });

  if (!scan) {
    throw new Error("Run a scan before generating a report.");
  }

  return scan;
}

export async function buildReportInput(organizationId: string): Promise<ReportGenerationInput> {
  const [organization, scan, apps, findings] = await Promise.all([
    prisma.organization.findUniqueOrThrow({
      select: { name: true },
      where: { id: organizationId },
    }),
    latestReportScan(organizationId),
    prisma.externalApp.findMany({
      include: {
        connectorAccount: true,
        passport: true,
        permissions: true,
        userGrants: true,
      },
      orderBy: [{ riskScore: "desc" }, { name: "asc" }],
      where: { organizationId },
    }),
    prisma.riskFinding.findMany({
      include: {
        externalApp: true,
      },
      orderBy: [{ severity: "desc" }, { createdAt: "desc" }],
      where: { organizationId },
    }),
  ]);
  const reportApps: ReportAppSnapshot[] = apps.map((app) => {
    const uniqueUserCount = new Set(app.userGrants.map((grant) => grant.externalUserId)).size;

    return {
      aiDetected: appAiDetected(app),
      connectorSource: appConnectorSource(app),
      domain: appDomain(app),
      id: app.id,
      name: app.name,
      owner: app.passport?.owner ?? null,
      passportStatus: app.passport?.status ?? null,
      permissionCount: app.permissions.length,
      permissions: app.permissions.map((permission) => ({
        access: jsonArray(permission.rawMetadata, "access"),
        category: permission.category,
        displayName: permission.displayName,
        key: permission.key,
        rawMetadata: jsonRecord(permission.rawMetadata),
        scopes: jsonArray(permission.rawMetadata, "scopes"),
        sensitivity: permission.sensitivity,
      })),
      rawMetadata: jsonRecord(app.rawMetadata),
      riskScore: app.riskScore,
      severity: mapRiskScoreToSeverity(app.riskScore),
      uniqueUserCount,
      userGrantCount: app.userGrants.length,
      userGrants: app.userGrants.map((grant) => ({
        externalUserId: grant.externalUserId,
        grantType: grant.grantType,
        rawMetadata: jsonRecord(grant.rawMetadata),
        scopes: jsonArray(grant.rawMetadata, "scopes"),
        userDisplayName: grant.userDisplayName,
        userEmail: grant.userEmail,
      })),
      vendor: app.vendor,
    };
  });
  const reportFindings: ReportFindingSnapshot[] = findings.map((finding) => ({
    affectedAppId: finding.externalAppId,
    affectedAppName: finding.externalApp?.name ?? null,
    createdAt: finding.createdAt.toISOString(),
    description: finding.description,
    id: finding.id,
    recommendedAction: recommendedAction(finding.remediation),
    riskSignals: riskSignals(finding.remediation),
    severity: finding.severity as RiskSeverity,
    status: finding.status,
    title: finding.title,
  }));

  return {
    apps: reportApps,
    findings: reportFindings,
    generatedAt: new Date().toISOString(),
    organizationName: organization.name,
    scan: {
      completedAt: scan.completedAt?.toISOString() ?? null,
      createdAt: scan.createdAt.toISOString(),
      id: scan.id,
      startedAt: scan.startedAt?.toISOString() ?? null,
      status: scan.status,
    },
  };
}

export async function generateAndSaveReport(organizationId: string, reportType: SavedReportType) {
  const input = await buildReportInput(organizationId);
  const report: GeneratedReport =
    reportType === "EXECUTIVE" ? generateExecutiveReport(input) : generateTechnicalReport(input);

  return prisma.report.create({
    data: {
      generatedAt: new Date(report.generatedAt),
      organizationId,
      scanId: input.scan.id,
      status: ReportStatus.GENERATED,
      summary: report as unknown as Prisma.InputJsonValue,
      title: report.title,
    },
  });
}
