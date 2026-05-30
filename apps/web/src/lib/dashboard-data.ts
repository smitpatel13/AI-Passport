import { mapRiskScoreToSeverity, type RiskSeverity } from "@ai-passport/core";
import type {
  AgentPassportStatus,
  ConnectorProvider,
  Prisma,
  RiskFindingStatus,
  RiskSeverity as DbRiskSeverity,
} from "@ai-passport/db";

export type AiDetectedFilter = "all" | "false" | "true";
export type InventoryStatusFilter = "all" | AgentPassportStatus | "UNREVIEWED";

export interface InventoryFilters {
  aiDetected: AiDetectedFilter;
  connectorSource: string;
  severity: "all" | RiskSeverity;
  status: InventoryStatusFilter;
}

export interface FindingFilters {
  aiDetected: AiDetectedFilter;
  connectorSource: string;
  severity: "all" | DbRiskSeverity;
  status: "all" | RiskFindingStatus;
}

const allValue = "all";
const aiDetectedValues = new Set(["all", "false", "true"]);
const passportStatusValues = new Set([
  "all",
  "APPROVED",
  "BLOCKED",
  "DEPRECATED",
  "NEEDS_REVIEW",
  "UNREVIEWED",
]);
const findingStatusValues = new Set(["all", "ACKNOWLEDGED", "FALSE_POSITIVE", "OPEN", "RESOLVED"]);

export function searchParam(value: string | string[] | undefined, fallback = allValue): string {
  if (Array.isArray(value)) {
    return value[0] ?? fallback;
  }

  return value ?? fallback;
}

export function metadataBoolean(value: Prisma.JsonValue | null, key: string): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  return (value as Record<string, unknown>)[key] === true;
}

export function metadataString(value: Prisma.JsonValue | null, key: string): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "string" && candidate.trim().length > 0 ? candidate : null;
}

export function metadataNumber(
  value: Prisma.JsonValue | null | undefined,
  key: string,
): number | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const candidate = (value as Record<string, unknown>)[key];
  return typeof candidate === "number" ? candidate : null;
}

export function appAiDetected(app: { rawMetadata: Prisma.JsonValue }): boolean {
  return metadataBoolean(app.rawMetadata, "aiDetected");
}

export function appDomain(app: {
  rawMetadata: Prisma.JsonValue;
  homepageUrl: string | null;
}): string {
  return metadataString(app.rawMetadata, "domain") ?? app.homepageUrl ?? "Unknown domain";
}

export function appConnectorSource(app: {
  connectorAccount: { provider: ConnectorProvider };
  rawMetadata: Prisma.JsonValue;
}): string {
  return metadataString(app.rawMetadata, "sourceSystem") ?? app.connectorAccount.provider;
}

export function appRiskSeverity(app: { riskScore: number }): RiskSeverity {
  return mapRiskScoreToSeverity(app.riskScore);
}

export function selectedInventoryFilters(
  searchParams: Record<string, string | string[] | undefined>,
): InventoryFilters {
  const aiDetected = searchParam(searchParams.aiDetected);
  const status = searchParam(searchParams.status);

  return {
    aiDetected: aiDetectedValues.has(aiDetected) ? (aiDetected as AiDetectedFilter) : "all",
    connectorSource: searchParam(searchParams.connectorSource),
    severity: normalizeCoreSeverity(searchParam(searchParams.severity)),
    status: passportStatusValues.has(status) ? (status as InventoryStatusFilter) : "all",
  };
}

export function selectedFindingFilters(
  searchParams: Record<string, string | string[] | undefined>,
): FindingFilters {
  const aiDetected = searchParam(searchParams.aiDetected);
  const status = searchParam(searchParams.status);

  return {
    aiDetected: aiDetectedValues.has(aiDetected) ? (aiDetected as AiDetectedFilter) : "all",
    connectorSource: searchParam(searchParams.connectorSource),
    severity: normalizeDbSeverity(searchParam(searchParams.severity)),
    status: findingStatusValues.has(status) ? (status as FindingFilters["status"]) : "all",
  };
}

function normalizeCoreSeverity(value: string): InventoryFilters["severity"] {
  return ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(value) ? (value as RiskSeverity) : "all";
}

function normalizeDbSeverity(value: string): FindingFilters["severity"] {
  return ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(value) ? (value as DbRiskSeverity) : "all";
}
