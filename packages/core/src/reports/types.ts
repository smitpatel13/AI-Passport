import type { JsonRecord, JsonValue, RiskSeverity } from "../risk/types.js";

export const reportDisclaimer =
  "This report is an operational risk assessment and not legal advice.";

export type ReportType = "EXECUTIVE" | "TECHNICAL";

export interface ReportScanSnapshot {
  completedAt?: string | null;
  createdAt: string;
  id: string;
  startedAt?: string | null;
  status: string;
}

export interface ReportPermissionSnapshot {
  access: string[];
  category?: string | null;
  displayName: string;
  key: string;
  rawMetadata?: JsonRecord;
  scopes: string[];
  sensitivity?: string | null;
}

export interface ReportUserGrantSnapshot {
  externalUserId: string;
  grantType: string;
  rawMetadata?: JsonRecord;
  scopes: string[];
  userDisplayName?: string | null;
  userEmail?: string | null;
}

export interface ReportAppSnapshot {
  aiDetected: boolean;
  connectorSource: string;
  domain: string;
  id: string;
  name: string;
  owner?: string | null;
  passportStatus?: string | null;
  permissionCount: number;
  permissions: ReportPermissionSnapshot[];
  rawMetadata?: JsonRecord;
  riskScore: number;
  severity: RiskSeverity;
  uniqueUserCount: number;
  userGrantCount: number;
  userGrants: ReportUserGrantSnapshot[];
  vendor?: string | null;
}

export interface ReportFindingSnapshot {
  affectedAppId?: string | null;
  affectedAppName?: string | null;
  createdAt: string;
  description: string;
  id: string;
  recommendedAction: string;
  riskSignals: JsonValue[];
  severity: RiskSeverity;
  status: string;
  title: string;
}

export interface ReportGenerationInput {
  apps: ReportAppSnapshot[];
  findings: ReportFindingSnapshot[];
  generatedAt: string;
  organizationName: string;
  scan: ReportScanSnapshot;
}

export interface ReportSummaryCounts {
  criticalFindings: number;
  highRiskFindings: number;
  totalAiTools: number;
  totalApps: number;
  totalFindings: number;
  unownedApps: number;
}

export interface ExecutiveRiskSummary {
  aiDetected: boolean;
  findingCount: number;
  name: string;
  owner?: string | null;
  riskScore: number;
  severity: RiskSeverity;
  vendor?: string | null;
}

export interface ExecutiveFindingSummary {
  affectedAppName?: string | null;
  recommendedAction: string;
  severity: RiskSeverity;
  status: string;
  title: string;
}

export interface ExecutiveReport {
  aiToolsFound: ExecutiveRiskSummary[];
  disclaimer: string;
  generatedAt: string;
  highCriticalFindings: ExecutiveFindingSummary[];
  nextStepRemediationPlan: string[];
  organizationName: string;
  reportType: "EXECUTIVE";
  scan: ReportScanSnapshot;
  summaryCounts: ReportSummaryCounts;
  title: string;
  topRecommendedActions: string[];
  topRisks: ExecutiveRiskSummary[];
  unownedApps: ExecutiveRiskSummary[];
}

export interface TechnicalPermissionSummary extends ReportPermissionSnapshot {
  rawMetadataSummary: JsonValue;
}

export interface TechnicalGrantSummary extends ReportUserGrantSnapshot {
  rawMetadataSummary: JsonValue;
}

export interface TechnicalInventoryRow {
  aiDetected: boolean;
  connectorSource: string;
  domain: string;
  findings: ReportFindingSnapshot[];
  name: string;
  owner?: string | null;
  passportStatus?: string | null;
  permissions: TechnicalPermissionSummary[];
  rawMetadataSummary: JsonValue;
  riskScore: number;
  severity: RiskSeverity;
  timestamps: {
    generatedAt: string;
    scanCompletedAt?: string | null;
  };
  userGrants: TechnicalGrantSummary[];
  vendor?: string | null;
}

export interface TechnicalReport {
  connectorSources: string[];
  disclaimer: string;
  findings: ReportFindingSnapshot[];
  generatedAt: string;
  inventory: TechnicalInventoryRow[];
  organizationName: string;
  reportType: "TECHNICAL";
  scan: ReportScanSnapshot;
  title: string;
}

export type GeneratedReport = ExecutiveReport | TechnicalReport;
