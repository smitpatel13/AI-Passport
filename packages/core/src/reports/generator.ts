import type { JsonRecord, JsonValue, RiskSeverity } from "../risk/types.js";
import {
  type ExecutiveFindingSummary,
  type ExecutiveReport,
  type ExecutiveRiskSummary,
  type GeneratedReport,
  type ReportAppSnapshot,
  type ReportFindingSnapshot,
  type ReportGenerationInput,
  type ReportSummaryCounts,
  reportDisclaimer,
  type TechnicalReport,
} from "./types.js";

const severityRank: Record<RiskSeverity, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const secretKeyPattern =
  /auth|authorization|credential|iv|key|password|refresh|secret|session|token/i;

function sortBySeverityAndDate(
  findings: readonly ReportFindingSnapshot[],
): ReportFindingSnapshot[] {
  return [...findings].sort((a, b) => {
    const severityDelta = severityRank[b.severity] - severityRank[a.severity];

    if (severityDelta !== 0) {
      return severityDelta;
    }

    return b.createdAt.localeCompare(a.createdAt);
  });
}

function appFindingCount(
  app: ReportAppSnapshot,
  findings: readonly ReportFindingSnapshot[],
): number {
  return findings.filter((finding) => finding.affectedAppId === app.id).length;
}

function riskSummary(
  app: ReportAppSnapshot,
  findings: readonly ReportFindingSnapshot[],
): ExecutiveRiskSummary {
  return {
    aiDetected: app.aiDetected,
    findingCount: appFindingCount(app, findings),
    name: app.name,
    owner: app.owner ?? null,
    riskScore: app.riskScore,
    severity: app.severity,
    vendor: app.vendor ?? null,
  };
}

export function summarizeReportCounts(input: ReportGenerationInput): ReportSummaryCounts {
  return {
    criticalFindings: input.findings.filter((finding) => finding.severity === "CRITICAL").length,
    highRiskFindings: input.findings.filter((finding) => finding.severity === "HIGH").length,
    totalAiTools: input.apps.filter((app) => app.aiDetected).length,
    totalApps: input.apps.length,
    totalFindings: input.findings.length,
    unownedApps: input.apps.filter((app) => !app.owner || app.owner.trim().length === 0).length,
  };
}

function uniqueRecommendedActions(findings: readonly ReportFindingSnapshot[]): string[] {
  const seen = new Set<string>();
  const actions: string[] = [];

  for (const finding of sortBySeverityAndDate(findings)) {
    const action = finding.recommendedAction.trim();

    if (action.length > 0 && !seen.has(action)) {
      seen.add(action);
      actions.push(action);
    }
  }

  return actions;
}

function remediationPlan(counts: ReportSummaryCounts): string[] {
  const plan = [
    "Review and assign accountable owners for all AI tools and unowned applications.",
    "Prioritize remediation of critical and high severity findings before approving new app usage.",
    "Validate high-risk permissions, offline access, service principals, and admin-wide consent.",
    "Update Agent Passports with approved use cases, data access, and review dates.",
    "Schedule recurring reviews and track closure of recommended actions.",
  ];

  if (counts.criticalFindings > 0) {
    plan.unshift("Address critical findings immediately and document compensating controls.");
  }

  if (counts.unownedApps > 0) {
    plan.unshift("Assign owners to unowned apps before allowing continued operational use.");
  }

  return plan;
}

function findingSummary(finding: ReportFindingSnapshot): ExecutiveFindingSummary {
  return {
    affectedAppName: finding.affectedAppName ?? null,
    recommendedAction: finding.recommendedAction,
    severity: finding.severity,
    status: finding.status,
    title: finding.title,
  };
}

export function generateExecutiveReport(input: ReportGenerationInput): ExecutiveReport {
  const summaryCounts = summarizeReportCounts(input);
  const sortedApps = [...input.apps].sort(
    (a, b) => b.riskScore - a.riskScore || a.name.localeCompare(b.name),
  );
  const highCriticalFindings = sortBySeverityAndDate(input.findings)
    .filter((finding) => finding.severity === "CRITICAL" || finding.severity === "HIGH")
    .map(findingSummary);

  return {
    aiToolsFound: sortedApps
      .filter((app) => app.aiDetected)
      .map((app) => riskSummary(app, input.findings)),
    disclaimer: reportDisclaimer,
    generatedAt: input.generatedAt,
    highCriticalFindings,
    nextStepRemediationPlan: remediationPlan(summaryCounts),
    organizationName: input.organizationName,
    reportType: "EXECUTIVE",
    scan: input.scan,
    summaryCounts,
    title: "Executive AI Risk Report",
    topRecommendedActions: uniqueRecommendedActions(input.findings).slice(0, 10),
    topRisks: sortedApps.slice(0, 10).map((app) => riskSummary(app, input.findings)),
    unownedApps: sortedApps
      .filter((app) => !app.owner || app.owner.trim().length === 0)
      .map((app) => riskSummary(app, input.findings)),
  };
}

function redactMetadataValue(key: string, value: JsonValue): JsonValue {
  if (secretKeyPattern.test(key)) {
    return "[REDACTED]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactMetadataValue(key, item));
  }

  if (value && typeof value === "object") {
    return summarizeRawMetadata(value as JsonRecord);
  }

  return value;
}

export function summarizeRawMetadata(metadata: JsonRecord | undefined): JsonValue {
  if (!metadata) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(metadata)
      .slice(0, 25)
      .map(([key, value]) => [key, redactMetadataValue(key, value)]),
  ) as JsonRecord;
}

export function generateTechnicalReport(input: ReportGenerationInput): TechnicalReport {
  const connectorSources = [...new Set(input.apps.map((app) => app.connectorSource))].sort();

  return {
    connectorSources,
    disclaimer: reportDisclaimer,
    findings: sortBySeverityAndDate(input.findings),
    generatedAt: input.generatedAt,
    inventory: input.apps
      .map((app) => ({
        aiDetected: app.aiDetected,
        connectorSource: app.connectorSource,
        domain: app.domain,
        findings: sortBySeverityAndDate(
          input.findings.filter((finding) => finding.affectedAppId === app.id),
        ),
        name: app.name,
        owner: app.owner ?? null,
        passportStatus: app.passportStatus ?? null,
        permissions: app.permissions.map((permission) => ({
          ...permission,
          rawMetadataSummary: summarizeRawMetadata(permission.rawMetadata),
        })),
        rawMetadataSummary: summarizeRawMetadata(app.rawMetadata),
        riskScore: app.riskScore,
        severity: app.severity,
        timestamps: {
          generatedAt: input.generatedAt,
          scanCompletedAt: input.scan.completedAt ?? null,
        },
        userGrants: app.userGrants.map((grant) => ({
          ...grant,
          rawMetadataSummary: summarizeRawMetadata(grant.rawMetadata),
        })),
        vendor: app.vendor ?? null,
      }))
      .sort((a, b) => b.riskScore - a.riskScore || a.name.localeCompare(b.name)),
    organizationName: input.organizationName,
    reportType: "TECHNICAL",
    scan: input.scan,
    title: "Technical AI Risk Report",
  };
}

export function generateReport(
  input: ReportGenerationInput,
  reportType: "EXECUTIVE" | "TECHNICAL",
): GeneratedReport {
  return reportType === "EXECUTIVE"
    ? generateExecutiveReport(input)
    : generateTechnicalReport(input);
}
