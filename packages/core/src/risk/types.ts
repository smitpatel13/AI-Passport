export type JsonPrimitive = boolean | null | number | string;

export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export type JsonRecord = Record<string, JsonValue>;

export type RiskSeverity = "CRITICAL" | "HIGH" | "LOW" | "MEDIUM";

export type RiskFindingType =
  | "ADMIN_WIDE_CONSENT"
  | "AI_TOOL_DETECTED"
  | "BROAD_READ_ACCESS"
  | "NO_OWNER"
  | "OFFLINE_ACCESS"
  | "SENSITIVE_SYSTEM_ACCESS"
  | "SERVICE_PRINCIPAL_ACCESS"
  | "STALE_REVIEW"
  | "UNKNOWN_VENDOR"
  | "WRITE_OR_SEND_ACCESS";

export type PermissionRiskCategory =
  | "ADMIN_WIDE_CONSENT"
  | "BROAD_READ_ACCESS"
  | "LOW_RISK_READ"
  | "OFFLINE_ACCESS"
  | "SENSITIVE_SYSTEM_ACCESS"
  | "WRITE_OR_SEND_ACCESS";

export interface RiskSignal {
  key: string;
  label: string;
  value?: JsonValue;
}

export interface RiskPermission {
  access?: readonly string[];
  category?: string;
  description?: string;
  displayName?: string;
  key: string;
  rawMetadata?: JsonRecord;
  scopes?: readonly string[];
  sensitivity?: string;
}

export interface RiskUserGrant {
  externalUserId: string;
  grantType?: string;
  rawMetadata?: JsonRecord;
  scopes?: readonly string[];
  userDisplayName?: string;
  userEmail?: string;
}

export interface RiskEvaluatedApp {
  aiDetected?: boolean;
  aiDetectionSignals?: readonly string[];
  category?: string;
  domain?: string;
  externalId?: string;
  name: string;
  permissions?: readonly RiskPermission[];
  rawMetadata?: JsonRecord;
  sourceSystem?: string;
  userGrants?: readonly RiskUserGrant[];
  vendor?: string;
}

export interface RiskEvaluationContext {
  adminWideConsent?: boolean;
  lastReviewedAt?: Date | string | null;
  now?: Date | string;
  owner?: string | null;
  reviewStaleAfterDays?: number;
}

export interface RiskFinding {
  evidence: JsonRecord;
  explanation: string;
  recommendedAction: string;
  riskSignals: RiskSignal[];
  severity: RiskSeverity;
  title: string;
  type: RiskFindingType;
}

export interface RiskAssessment {
  findings: RiskFinding[];
  riskSignals: RiskSignal[];
  score: number;
  severity: RiskSeverity;
}
